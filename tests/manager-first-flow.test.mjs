import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { migrateStaffState } from '../src/studio-staff.js';
import { migrateOrganizationState } from '../src/organization-model.js';
import { migrateEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { appointManager } from '../src/department-managers.js';
import { managerPlanningAdvice, managerProposalDraft, validManagerProposal } from '../src/manager-proposals.js';
import { migrateExecutivePlanning, initializeNewExecutivePlanning,
  collectManagerProposals, decideManagerProposal, approveExecutivePlan,
  validExecutivePlanningState, manualPlanningReport, saveExecutiveDirectives } from '../src/executive-planning.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { executiveWorkspace, applyManagerAlternative, respondManagerAdvice } from '../src/executive-directives-ui.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';

function managed(t,phase=3) {
  const {state}=gameFixture(t,phase);
  state.st={des:2,art:1,eng:1,cm:1};
  migrateStaffState(state);
  migrateOrganizationState(state);
  migrateEmployeeWellbeing(state);
  const lead=state.staff.employees.find(employee=>employee.role==='des');
  const result=appointManager(state,'development',lead.id);
  assert.equal(result.ok,true,result.error);
  return state;
}
function create(state,name='Manager-first update') {
  migrateExecutivePlanning(state);
  const result=createUpdatePlan(state,name,'major','minor',Math.floor(state.d/7)+9);
  assert.equal(result.ok,true,result.error);
  return result.plan;
}

function checkHeaderEdit(html) {
  const header=html.match(/<div class="workspace-header ceo-proposal-heading">(.*?)<\/div>/)?.[1];
  assert.ok(header?.includes('<h3>Department proposal</h3>'));
  assert.match(header,/class="research-status"[^>]*>[^<]+<\/span><button [^>]*ceo-scope-toggle[^>]*>Edit<\/button>/);
  assert.equal((html.match(/ceo-scope-toggle/g)||[]).length,1);
}

test('manager-led updates submit owned-scope proposals before optional CEO directions',t=>{
  const state=managed(t),plan=create(state);
  const draft=plan.executive.managerPlan;
  assert.ok(draft?.entries?.length,'available managers propose without a CEO strategy input');
  assert.equal(validManagerProposal(draft),true);
  assert.equal(plan.executive.status,'draft');
  const features=draft.entries.find(row=>row.department==='development'&&row.key==='features');
  assert.ok(features,'development manager has a stable recommendation');
  assert.equal(features.baseline,1);
  assert.equal(features.recommended,2);
  assert.equal(features.decision,'pending');
  assert.equal(plan.executive.directives.targets.features,2,'managers author the initial scope without commissioning any content');
  const before=JSON.stringify(state);
  const html=executiveWorkspace(state);
  assert.equal(JSON.stringify(state),before,'rendering proposals has no game side effects');
  assert.match(html,/data-manager-first="live"/);
  assert.match(html,/<h3>Department proposal<\/h3>/);
  assert.match(html,/ceo-manager-primary-grid/);
  assert.match(html,/Proposed update scope/);
  assert.doesNotMatch(html,/Request edits|ceo-manager-revision/);
  checkHeaderEdit(html);
  assert.ok(html.indexOf('data-manager-first="live"')<html.indexOf('data-ceo-directives="live"'));
  assert.ok(html.indexOf('data-ceo-directives="live"')<html.indexOf('data-ceo-approval="'));
  assert.match(html,/Approve &amp; save update plan/);
  assert.equal(validExecutivePlanningState(state),true);
});
test('Department proposal table follows all eleven Release Planner rings',t=>{
  const state=managed(t),plan=create(state,'Full production proposal');
  const before=JSON.stringify(state);
  const html=executiveWorkspace(state);
  assert.equal(JSON.stringify(state),before,'the proposal table is read-only');
  assert.match(html,/data-proposal-scope="live"/);
  assert.match(html,/<table class="ceo-proposal-table"/);
  const ids=[...html.matchAll(/<tr data-proposal-ring="([^"]+)"/g)]
    .map(match=>match[1]);
  assert.deepEqual(ids,[
    'features','roster','improvements','cosmetics','endgame','events',
    'promotions','bugfix','qa','banners','marketing'
  ]);
  assert.match(html,/<th scope="col">Release area<\/th>/);
  assert.match(html,/<th scope="col">Proposal<\/th>/);
  assert.match(html,/<th scope="col">Lead<\/th>/);
  assert.match(html,/<th scope="col">Status<\/th>/);
  assert.match(html,/Features &amp; Patches/);
  assert.match(html,/New Characters &amp; Weapons/);
  assert.match(html,/quality patches/);
  assert.match(html,/Watch livestream/);
  assert.match(html,/Required release test/);
  assert.match(html,/After QA/);
  assert.match(html,/data-proposal-ring="cosmetics"/);
  assert.match(html,/data-proposal-ring="endgame"/);
  assert.match(html,/data-proposal-ring="promotions"/);
  assert.match(html,/data-proposal-ring="bugfix"/);
  assert.equal((html.match(/data-proposal-ring="/g)||[]).length,11);
  assert.equal((html.match(/class="ceo-manager-parameter"/g)||[]).length,0,
    'the old six-card target grid must not also appear');
  assert.match(html,/class="bt ceo-scope-toggle"[^>]*>Edit<\/button>/);
  assert.equal(validExecutivePlanningState(state),true);
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  const balance=state.cash,contents=[...plan.contentKeys];
  const updated=executiveWorkspace(state);
  assert.equal(state.cash,balance,'rendering approved table never spends money');
  assert.deepEqual(plan.contentKeys,contents);
  assert.equal((updated.match(/data-proposal-ring="/g)||[]).length,11);
  assert.match(updated,/data-proposal-scope="live"/);
  assert.equal(validExecutivePlanningState(state),true);
});

test('using one proposal changes the target exactly once, clears pending count and persists',t=>{
  const state=managed(t),plan=create(state,'Proposal ratchet regression');
  const entry=plan.executive.managerPlan.entries.find(row=>row.key==='features');
  assert.ok(entry);
  const target=entry.recommended,original=entry.baseline;
  const cash=state.cash,revision=plan.executive.revision;
  const accepted=decideManagerProposal(state,plan.id,'development','features','accepted');
  assert.equal(accepted.ok,true,accepted.error);
  assert.equal(plan.executive.directives.targets.features,target);
  assert.equal(plan.executive.revision,revision,'the already-applied manager proposal must not change the draft twice');
  assert.equal(entry.decision,'accepted');
  const after=JSON.stringify(state);
  assert.equal(decideManagerProposal(state,plan.id,'development','features','accepted').ok,false,
    'double-click or replay must not increase another unit');
  assert.equal(JSON.stringify(state),after,'replayed proposal has no mutation or new history');
  const html=executiveWorkspace(state);
  assert.match(html,/data-manager-first="live"/);
  assert.match(html,/Proposed update scope/);
  assert.doesNotMatch(html,/onclick="applyManagerAlternative\([0-9]+,'development','features'\)"/,
    'adopted recommendation no longer offers Use proposal');
  assert.equal(state.cash,cash,'reviewing a draft does not spend company cash');
  assert.equal(validExecutivePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'manager proposal survives existing IndexedDB JSON migration');
  const restored=runtime.S.releasePlans.find(row=>row.id===plan.id);
  assert.equal(restored.executive.managerPlan.entries.find(row=>row.key==='features').decision,'accepted');
  assert.equal(restored.executive.directives.targets.features,target);
  assert.equal(decideManagerProposal(runtime.S,plan.id,'development','features','accepted').ok,false);
  assert.equal(runtime.S.releasePlans.find(row=>row.id===plan.id).executive.directives.targets.features,target);
  assert.equal(approveExecutivePlan(runtime.S,plan.id).ok,true);
  assert.equal(runtime.S.releasePlans.find(row=>row.id===plan.id).executive.approvedReport.directives.targets.features,target);
  assert.equal(original,1);
});
test('declined proposals remain declined, and previous CEO feedback guides the next update',t=>{
  const state=managed(t),plan=create(state);
  const entry=plan.executive.managerPlan.entries.find(row=>row.key==='features');
  assert.equal(decideManagerProposal(state,plan.id,'development','features','kept').ok,true);
  assert.equal(plan.executive.directives.targets.features,entry.baseline);
  assert.equal(entry.decision,'kept');
  const after=JSON.stringify(state);
  assert.equal(decideManagerProposal(state,plan.id,'development','features','accepted').ok,false);
  assert.equal(JSON.stringify(state),after);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  plan.status='published';
  const subsequent=create(state,'Next version based on previous management choices');
  const newEntry=subsequent.executive.managerPlan?.entries.find(row=>row.key==='features');
  assert.ok(newEntry);
  assert.equal(newEntry.baseline,1);
  assert.equal(newEntry.recommended,2,'manager submits a fresh per-update quote, not a repeated ratchet');
});
test('existing CEO-first drafts automatically receive one frozen manager plan after appointment',t=>{
  const {state}=gameFixture(t,3);
  migrateExecutivePlanning(state);
  const plan=create(state,'Old save compatibility');
  assert.equal(plan.executive.managerPlan,null);
  state.st={des:2,art:1,eng:1,cm:1};
  migrateStaffState(state);migrateOrganizationState(state);migrateEmployeeWellbeing(state);
  const employee=state.staff.employees.find(item=>item.role==='des');
  assert.equal(appointManager(state,'development',employee.id).ok,true);
  assert.ok(plan.executive.managerPlan,'manager appointment produces a fixed initial proposal');
  assert.match(executiveWorkspace(state),/<h3>Department proposal<\/h3>/);
  assert.equal(plan.executive.status,'draft','automatic proposal does not approve the plan');
  assert.equal(plan.executive.directives.targets.features,2,'manager adds a prefilled feature target');
  assert.equal(collectManagerProposals(state,plan.id).ok,false,'cannot rebase a moving target repeatedly');
  assert.equal(validExecutivePlanningState(state),true);
});
test('CEO Brief Use proposal callback does not ratchet or add duplicate history',t=>{
  const state=managed(t),plan=create(state,'Use proposal UI regression');
  state.ui.tab='live';state.ui.liveTab='brief';runtime.tab='live';
  const originalTarget=plan.executive.directives.targets.features;
  const row=plan.executive.managerPlan.entries.find(item=>item.key==='features');
  assert.ok(row);
  const accepted=applyManagerAlternative(plan.id,'development','features');
  assert.equal(accepted,true,'the first CEO click records the existing manager target');
  assert.equal(plan.executive.directives.targets.features,row.recommended);
  assert.equal(originalTarget,row.recommended,'the manager proposal is visible without an extra adoption click');
  const after=JSON.stringify(state.managementLegacy.entries);
  const revision=plan.executive.revision;
  assert.equal(applyManagerAlternative(plan.id,'development','features'),false,
    'stale double click cannot request another unit');
  assert.equal(plan.executive.directives.targets.features,row.recommended);
  assert.equal(plan.executive.revision,revision);
  assert.equal(JSON.stringify(state.managementLegacy.entries),after);
  assert.equal(respondManagerAdvice(plan.id,'development','features','reject'),false,
    'a resolved proposal cannot be silently rejected again');
  const html=executiveWorkspace(state);
  assert.match(html,/data-manager-first="live"/);
  assert.doesNotMatch(html,/onclick="applyManagerAlternative\([0-9]+,'development','features'\)"/,
    'adopted recommendation no longer offers Use proposal');
});

test('zero-manager founder workflow still has editable directives and normal CEO approval',t=>{
  const {state}=gameFixture(t,0);
  state.g.theme='fantasy';state.g.mechanics='action-rpg';
  initializeNewExecutivePlanning(state);
  assert.equal(managerProposalDraft(state,state.executivePlanning.launch.directives),null);
  const html=executiveWorkspace(state);
  assert.doesNotMatch(html,/data-manager-first/);
  assert.match(html,/Direction &amp; budget/);
  assert.match(html,/id="ceo-strategy"/);
  assert.match(html,/Approve &amp; save launch plan/);
  assert.equal(approveExecutivePlan(state).ok,true);
  assert.equal(validExecutivePlanningState(state),true);
});
test('manager brief has one proposal, no numbered heading or standalone CEO direction form',t=>{
  const state=managed(t),plan=create(state,'Unified manager briefing');
  const html=executiveWorkspace(state);
  assert.match(html,/<h3>Department proposal<\/h3>/);
  assert.doesNotMatch(html,/1 · Department proposals|2 · CEO adjustments/);
  assert.doesNotMatch(html,/ceo-brief-directives/);
  assert.match(html,/ceo-manager-primary-grid/);
  assert.match(html,/id="ceo-strategy"/);
  assert.doesNotMatch(html,/Request edits|ceo-manager-revision/);
  assert.match(html,/toggleCEOProposal\(this,/);
  assert.equal(plan.executive.status,'draft');
  const expected=structuredClone(plan.executive.directives);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  assert.deepEqual(plan.executive.approvedReport.directives,expected);
  assert.ok(plan.executive.managerPlan.entries.every(item=>item.decision!=='pending'));
  assert.equal(validExecutivePlanningState(state),true);
});
test('manager-target edits remain explicit, with no automatic ratcheting',t=>{
  const state=managed(t),plan=create(state,'Edited manager proposal');
  const original=plan.executive.directives.targets.features;
  const revised={...plan.executive.directives,
    targets:{...plan.executive.directives.targets,features:original+1}};
  const result=saveExecutiveDirectives(state,revised,plan.id);
  assert.equal(result.ok,true,result.error);
  assert.equal(plan.executive.directives.targets.features,original+1);
  assert.equal(approveExecutivePlan(state,plan.id).ok,true);
  assert.equal(plan.executive.approvedReport.directives.targets.features,original+1);
  assert.equal(validExecutivePlanningState(state),true);
});

test('malformed proposal snapshots cannot silently corrupt a saved approval',t=>{
  const state=managed(t),plan=create(state);
  assert.equal(validExecutivePlanningState(state),true);
  plan.executive.managerPlan.entries[0].recommended=-20;
  assert.equal(validExecutivePlanningState(state),false);
  plan.executive.managerPlan=null;
  assert.equal(validExecutivePlanningState(state),true);
});

test('inline scope edits cover every release area and the title, then survive approval and reload',t=>{
  const state=managed(t),plan=create(state);
  const html=executiveWorkspace(state);
  assert.match(html,/data-release-week="19"/);
  assert.match(html,/id="ceo-version-name"/);
  const rows=[...html.matchAll(/<tr data-proposal-ring="([^"]+)">([\s\S]*?)<\/tr>/g)];
  assert.equal(rows.length,11);
  for(const [,id,row] of rows)assert.match(row,/<input|<select/,id+' has an inline control');
  const before=JSON.stringify(state),auth=plan.executive;
  const goals={cosmetics:0,endgame:0,promotions:0,marketing:0,livestream:0,bugfix:0,banners:3};
  const draft={...auth.directives,goals};
  assert.equal(saveExecutiveDirectives(state,draft,plan.id,'   ').ok,false);
  assert.equal(saveExecutiveDirectives(state,{...draft,goals:{banners:0}},plan.id,'Bad').ok,false);
  assert.equal(saveExecutiveDirectives(state,{...draft,goals:{bugfix:99}},plan.id,'Bad').ok,false);
  assert.equal(JSON.stringify(state),before);
  const funds=state.cash;
  assert.equal(saveExecutiveDirectives(state,draft,plan.id,'  Moon <light>  ').ok,true);
  assert.equal(plan.name,'Moon <light>');
  assert.equal(state.cash,funds);
  assert.equal(plan.status,'draft');
  assert.equal(plan.targetWeek,19);
  assert.match(executiveWorkspace(state),/Moon &lt;light&gt;/);
  const approved=approveExecutivePlan(state,plan.id);
  assert.equal(approved.ok,true,approved.error);
  assert.equal(plan.executive.approvedReport.name,plan.name);
  assert.deepEqual(plan.executive.approvedReport.directives.goals,goals);
  assert.equal((state.updates||[]).some(update=>update.type==='cosmetic'),false);
  assert.equal(state.marketingActivities?.history?.length||0,0);
  assert.equal((state.livePromotions||[]).length,0);
  assert.notEqual(plan.livestream,true);
  assert.equal(validExecutivePlanningState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
  const restored=runtime.S.releasePlans.find(row=>row.id===plan.id);
  assert.equal(restored.name,plan.name);
  assert.deepEqual(restored.executive.directives.goals,goals);
});

test('launch and update briefs share a single Edit control and preserve required choices',t=>{
  const state=managed(t,0);
  initializeNewExecutivePlanning(state);
  const html=executiveWorkspace(state);
  assert.match(html,/Proposed launch scope/);
  assert.doesNotMatch(html,/Request edits|Submit requested edits/);
  checkHeaderEdit(html);
  assert.doesNotMatch(html,/Quality patches|Improvements|ceo-target-(patches|improvements|features)/i);
  assert.match(html,/data-proposal-target="features"[^]*? selected<\/td><\/tr>/);
  assert.doesNotMatch(html,/Open catalog|selectDevelopmentTab\('features'\)|Launch planning/);
  for(const key of ['characters','weapons','events']){
    const row=html.split('data-proposal-target="'+key+'"')[1]?.split('</tr>')[0];
    assert.ok(row?.includes('id="ceo-target-'+key+'"'),key+' is editable in its table row');
  }
  assert.match(html,/data-release-week=""/);
  state.ph=1;
  assert.doesNotMatch(executiveWorkspace(state),/class="bt ceo-scope-toggle"/);
});

test('manager-first budget respects the other game reserve without spending or auto-approving', async t => {
  const state=managed(t);
  const {startSecondGame}=await import('../src/game-portfolio.js');
  const {swapTitles}=await import('../src/portfolio-state.js');
  const {recordRelease}=await import('../src/releases.js');
  const {projectCash}=await import('../src/company-resources.js');
  recordRelease(state,{type:'launch',key:'launch',name:state.g.n});
  assert.equal(startSecondGame(state,{n:'Second title',logo:'🌙',col:'#123456'}),'');
  swapTitles(state);
  state.studioResources[2].cash=state.cash-10000;
  const opening=state.cash;
  const plan=create(state);
  assert.ok(plan.executive.directives.budget<=projectCash(state));
  assert.equal(plan.executive.status,'draft');
  assert.equal(state.cash,opening);
});

test('past successful scope does not ratchet up a cash-constrained or fatigued development team', async t => {
  const state=managed(t), plan=create(state);
  const {recordManagementDecision}=await import('../src/management-legacy.js');
  const directives=structuredClone(plan.executive.directives);
  directives.targets.features=1;
  recordManagementDecision(state,{actor:'ceo',kind:'update-approval',planId:plan.id,
    summary:'Previously approved more features',details:{strategy:directives.strategy,targets:['features:5']}});
  const quote=()=>managerPlanningAdvice(state,directives,plan).sections
    .find(row=>row.id==='development').targets.features;
  assert.equal(quote().alternative,5);
  const opening=state.cash;
  state.cash=10000;
  const lowCashBefore=JSON.stringify(state);
  assert.equal(quote().alternative,null);
  assert.match(quote().explanation,/cash is tight/);
  assert.equal(JSON.stringify(state),lowCashBefore);
  state.cash=opening;
  for(const employee of state.staff.employees)
    state.employeeWellbeing.employees[employee.id].fatigue=75;
  assert.equal(quote().alternative,null);
  assert.match(quote().explanation,/fatigued/);
  for(const employee of state.staff.employees)
    state.employeeWellbeing.employees[employee.id].fatigue=10;
  assert.equal(quote().alternative,5,'recovery allows historically successful scope again');
  assert.equal(plan.executive.status,'draft');
});
