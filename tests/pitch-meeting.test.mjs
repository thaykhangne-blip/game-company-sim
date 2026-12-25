import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime, freshState } from '../src/state.js';
import { setup, mc } from '../src/ui.js';
import { openNewLiveUpdate, refreshNewLiveVersionChoices } from '../src/live-update-creation.js';
import { pitchAction } from '../src/pitch-meeting-ui.js';
import { pitchAgenda, preparePitch } from '../src/pitch-meeting.js';
import { recordRelease } from '../src/releases.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { migrateExecutivePlanning, validExecutivePlanningState } from '../src/executive-planning.js';
import { migrateStaffState } from '../src/studio-staff.js';
import { migrateOrganizationState } from '../src/organization-model.js';
import { migrateEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { appointManager, hireManagerCandidate } from '../src/department-managers.js';
import { selectTrainingTab, HR_TABS } from '../src/navigation.js';
import { refreshRecruitment, recruitStaff } from '../src/staff-ui.js';
import { parseGameSave } from '../src/storage.js';
import { splitSave, assembleSave } from '../src/cloud-sections.js';
import { crewCost, startSecondGame } from '../src/game-portfolio.js';
import { swapTitles } from '../src/portfolio-state.js';
import { validLaunchFeatures } from '../src/launch-features.js';

const title={n:'Moonlight Harbor',logo:'⭐',col:'#7c5cff'};
const details={name:'The Aurora',series:'minor',targetWeek:21};
const saved=state=>parseGameSave(JSON.stringify(state));

function fixture(t,first=false) {
  const {state,fields}=gameFixture(t);
  if(first)runtime.S=freshState();
  else recordRelease(state,{type:'launch',key:'launch',name:state.g.n});
  for(const id of ['pitch-results','pitch-room','pitch-error','pitch-field-error','pitch-list','modal-title',
    'new-live-update-error','studio-create-error'])fields.set('#'+id,{innerHTML:'',textContent:''});
  for(const [key,value] of Object.entries({'#studio-name':'Nova <R&D>','#ceo-name':'CEO','#gn':title.n,
    'input[name=lg]:checked':title.logo,'input[name=cl]:checked':title.col,'#new-live-update-name':details.name,
    'input[name="new-live-version-bump"]:checked':'minor','#new-live-release-week':'21'}))fields.set(key,{value});
  return {s:runtime.S,fields,result:()=>fields.get('#pitch-results').innerHTML};
}
function manager(s) {
  migrateStaffState(s);migrateOrganizationState(s);migrateEmployeeWellbeing(s);
  const employee=s.staff.employees.find(e=>e.role==='des');
  assert.ok(appointManager(s,'development',employee.id).ok);
  return employee;
}

test('a saved studio keeps early hires, spending and manager pitches through cancellation and game creation',t=>{
  const {s,fields}=fixture(t,true);
  setup();mc(0);
  assert.equal(s.g,null);
  const startingCash=s.cash;
  selectTrainingTab('recruitment');
  assert.equal(refreshRecruitment(),true);
  assert.equal(recruitStaff(s.staff.candidates.find(c=>c.role==='eng').id),true);
  const lead=hireManagerCandidate(s,'development',s.staff.candidates.find(c=>c.role==='des').id);
  assert.ok(lead.ok,lead.error);
  for(const [tab] of HR_TABS) {
    selectTrainingTab(tab);
    assert.equal(s.ui.departmentTab,tab);
    assert.match(fields.get('#main').innerHTML,/Create a game/);
  }
  assert.ok(s.cash<startingCash-lead.fee);
  const restored=runtime.S=saved(assembleSave(splitSave(s)));
  assert.equal(restored.g,null);
  assert.equal(restored.cash,s.cash);
  assert.equal(restored.staff.employees.length,2);
  const before=structuredClone(restored);
  setup();mc(0);mc(1);
  assert.deepEqual(restored,before);
  setup();mc(0);mc(0);
  assert.equal(restored.g.n,title.n);
  assert.deepEqual(restored.studio,before.studio);
  assert.equal(restored.cash,before.cash);
  assert.deepEqual(restored.finance,before.finance);
  assert.deepEqual(restored.staff.employees,before.staff.employees);
  assert.equal(restored.organization.managerIds.development,lead.employee.id);
  const brief=saved(restored).executivePlanning.launch;
  assert.equal(brief.pitch.find(p=>p.id==='development').speaker,lead.employee.name);
  assert.equal(brief.directives.budget,pitchAgenda(before,'first').values.budget);
});

test('founders can edit department terms, return from results and save a single launch brief',t=>{
  const {s,fields,result}=fixture(t,true);
  fields.get('#studio-name').value='Nova Studios';
  setup();mc(0);
  setup();
  const before=structuredClone(s);
  assert.equal(fields.get('#md').innerHTML.match(/data-pitch="/g).length,6);
  assert.ok(pitchAction('ok','hr'));
  assert.ok(pitchAction('edit','development'));
  for(const [id,value] of Object.entries({theme:'space',mechanics:'turn-based-rpg',pack:'expanded',characters:'4',weapons:'4'}))
    fields.set('#pitch-'+id,{value});
  assert.ok(pitchAction('save','development'));
  mc(0);
  assert.match(result(),/Space · Turn-Based RPG/);
  assert.match(result(),/Boss encounters/);
  assert.deepEqual(s,before);
  pitchAction('revise','');
  pitchAction('edit','finance');
  fields.set('#pitch-budget',{value:'920000'});
  mc(0);
  assert.match(result(),/\$920,000/);
  assert.deepEqual(s,before);
  mc(0);
  assert.equal(s.g.theme,'space');
  assert.equal(s.launchFeatures.length,10);
  assert.ok(validLaunchFeatures(s));
  const brief=s.executivePlanning.launch;
  assert.equal(brief.directives.budget,920000);
  assert.equal(brief.directives.targets.characters,4);
  assert.equal(brief.directives.targets.features,10);
  assert.equal(brief.status,'draft');
  assert.deepEqual(brief.pitch.filter(p=>p.edited).map(p=>p.id),['development','finance']);
  assert.equal(s.cash,before.cash);
  assert.equal(s.ph,0);
  assert.equal(s.ui.devTab,'brief');
  assert.match(fields.get('#main').innerHTML,/Pitch meeting · 6 departments · 2 edited/);
  assert.deepEqual(saved(s).executivePlanning.launch,brief);
});

test('real heads pitch once, while an unavailable head falls back to the CEO',t=>{
  const {s,fields}=fixture(t);
  const lead=manager(s);
  lead.name='Rio <Iris>';
  const before=structuredClone(s);
  openNewLiveUpdate();
  assert.match(fields.get('#md').innerHTML,/Rio &lt;Iris&gt;/);
  assert.doesNotMatch(fields.get('#md').innerHTML,/Rio <Iris>/);
  const proposal=pitchAgenda(s,'update','minor',21);
  assert.equal(proposal.areas[0].speaker,lead.name);
  mc(0);
  assert.deepEqual(s,before);
  mc(1);
  assert.deepEqual(s,before);
  lead.training={};
  assert.equal(pitchAgenda(s,'update','minor',21).areas[0].speaker,null);
});

test('invalid edits stay in the meeting, and switching versions preserves separate decisions',t=>{
  const {s,fields,result}=fixture(t);
  openNewLiveUpdate();
  pitchAction('edit','finance');
  fields.set('#pitch-budget',{value:'-1'});
  mc(0);
  assert.match(fields.get('#pitch-field-error').textContent,/Budget ceiling/);
  assert.equal(result(),'');
  fields.get('#pitch-budget').value='800000';
  pitchAction('save','finance');
  const series=fields.get('input[name="new-live-version-bump"]:checked');
  series.value='major';
  refreshNewLiveVersionChoices();
  assert.match(fields.get('#pitch-list').innerHTML,/2 5★ heroes/);
  series.value='minor';
  refreshNewLiveVersionChoices();
  assert.match(fields.get('#pitch-list').innerHTML,/\$800,000/);
  mc(0);
  assert.equal(s.releasePlans.length,0);
  mc(0);
  const plan=s.releasePlans[0];
  assert.equal(plan.executive.directives.budget,800000);
  assert.equal(plan.executive.status,'draft');
  assert.deepEqual(plan.contentKeys,[]);
  assert.equal(s.ui.liveTab,'brief');
  assert.equal(s.releasePlanId,1);
  assert.equal(s.releasePlans.length,1);
  assert.deepEqual(saved(s).releasePlans[0].executive,plan.executive);
});

test('major pitches enforce roster and flagship rules, carry edited goals and never spend approval funds',t=>{
  const {s}=fixture(t);
  const before=structuredClone(s);
  const proposal=pitchAgenda(s,'update','major',22);
  const data={...details,series:'major',targetWeek:22};
  for(const [key,bad] of Object.entries({characters:1,features:4,events:6,budget:1.5,workforce:'anything'})) {
    const copy={...proposal,values:{...proposal.values,[key]:bad}};
    assert.ok(preparePitch(s,copy,data).error,key);
  }
  Object.assign(proposal.values,{quality:'polish',strategy:'roster',marketing:'yes',livestream:'no',characters4:'yes'});
  const {next,plan}=preparePitch(s,proposal,data);
  assert.equal(plan.executive.directives.targets.weapons,2);
  assert.deepEqual(plan.executive.directives.goals,{marketing:1,livestream:0});
  assert.equal(plan.executive.directives.rosterExtras.characters4,true);
  assert.equal(plan.executive.directives.quality,'polish');
  assert.equal(next.cash,s.cash);
  assert.deepEqual(s,before);
  const roundtrip=assembleSave(splitSave(next));
  assert.deepEqual(saved(roundtrip).releasePlans[0].executive.pitch,plan.executive.pitch);
  plan.executive.pitch[0].edited='maybe';
  assert.equal(validExecutivePlanningState(next),false);
});

test('second-title cancellation costs nothing and the confirmed crew is hired exactly once',t=>{
  const {s,fields,result}=fixture(t);
  fields.set('#hire-launch-crew',{checked:true});
  const before=structuredClone(s);
  setup(true);
  mc(0);
  assert.match(result(),/Hire 5 employees/);
  assert.deepEqual(s,before);
  mc(1);
  assert.deepEqual(s,before);
  setup(true);
  const stale=runtime.MB[0];
  mc(0);mc(0);
  assert.equal(s.cash,before.cash-crewCost);
  assert.equal(s.gameId,2);
  assert.equal(s.staff.employees.length,5);
  assert.equal(s.otherGame.g.n,before.g.n);
  assert.equal(s.ui.devTab,'brief');
  assert.equal(s.executivePlanning.launch.pitch.length,6);
  assert.equal(stale(),false);
  assert.equal(s.cash,before.cash-crewCost);
  assert.equal(saved(s).gameId,2);
});

test('a different title or an intervening release invalidates a reviewed meeting',t=>{
  const {s}=fixture(t);
  openNewLiveUpdate();mc(0);
  assert.ok(createUpdatePlan(s,'Existing','major','minor',22).ok);
  mc(0);
  assert.equal(s.releasePlans.length,1);
  assert.equal(s.releasePlans[0].name,'Existing');
  mc(1);
  assert.equal(startSecondGame(s,title),'');
  swapTitles(s);
  s.releasePlans[0].status='cancelled';
  openNewLiveUpdate();mc(0);
  swapTitles(s);
  const before=structuredClone(s);
  mc(0);
  assert.deepEqual(s,before);
});

test('appointing a head after the meeting preserves the existing CEO decisions',t=>{
  const {s}=fixture(t);
  migrateExecutivePlanning(s);
  const offer=pitchAgenda(s,'update','minor',21);
  offer.values.features=4;
  const {next,plan}=preparePitch(s,offer,details);
  const terms=structuredClone(plan.executive.directives);
  manager(next);
  assert.ok(plan.executive.managerPlan);
  assert.deepEqual(plan.executive.directives,terms);
});
