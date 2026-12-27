import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { metricBreakdown } from '../src/game-metrics.js';
import { MARKET_STUDIOS, gameRankings, studioRankings } from '../src/market-model.js';
import { companyStaff, staffSummary, qaWorkRate, trainEmployees, upgradeFacility } from '../src/studio-staff.js';
import { projectCash, projectResearch, setReservations } from '../src/company-resources.js';
import { hrTeamSupport } from '../src/employee-wellbeing.js';
import { hireIntern } from '../src/workforce-teams.js';
import { unlockResearch } from '../src/research.js';
import { appointManager, removeManager } from '../src/department-managers.js';
import { ALLOCATION, controlsAllocation, forecastReservations } from '../src/finance-allocation.js';
import { delegateFinanceAllocation, stopFinanceAllocation, advanceDepartmentAutomationWeek,
  setDepartmentAutomationPolicy, reviewManagerRequest, pendingManagerRequests } from '../src/department-automation.js';
import { departmentSubtabs } from '../src/navigation.js';
import { staffScreen } from '../src/staff-ui.js';
import { reserveTransfer, recordFinance } from '../src/finance-model.js';
import { runtime } from '../src/state.js';
import { startSecondGame, canExpand, moveEmployee, otherDecision } from '../src/game-portfolio.js';
import { swapTitles, otherTitle, visitOther } from '../src/portfolio-state.js';
import { parseGameSave } from '../src/storage.js';
import { tick, setSpeed } from '../src/simulation.js';
import { mc } from '../src/ui.js';
import { roleCapacity, hireBaselineEmployee, staffPayroll, trainEmployee } from '../src/studio-staff.js';
import { saveBanner } from '../src/banners.js';
import { queueCompletedSalesReports } from '../src/sales-reports.js';
import { weeklyPlatformFees } from '../src/platform-fees.js';
import { splitSave, assembleSave, diffSave, applySaveDelta } from '../src/cloud-sections.js';
import { recordRelease } from '../src/releases.js';
import { openGameOffice, openGameWorkspace, switchGame, switchSocialGame, switchToPendingGame } from '../src/portfolio-ui.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { selectLiveTab, selectCEOTab, selectSocialTab, selectDepartment, selectDepartmentTab } from '../src/navigation.js';
import { departmentNavigationBar } from '../src/department-navigation.js';
import { openNewLiveUpdate, submitNewLiveUpdate } from '../src/live-update-creation.js';
import { openStudioChat, renderAdvisorChat, respondCEOEvent, selectChatChannel } from '../src/advisor-chat-view.js';
import { advanceCEOEvents, ceoTemplate } from '../src/ceo-events.js';

const game={n:'Dawn Harbor',logo:'🌊',col:'#147af0'};
const reload=state=>parseGameSave(JSON.stringify(state));
function studio(t,crew=true) {
  const fixture=gameFixture(t);
  const s=fixture.state;
  recordRelease(s,{type:'launch',key:'launch',name:s.g.n});
  assert.equal(startSecondGame(s,game,crew),'');
  runtime.tab=s.ui.tab;
  return fixture;
}

test('expansion is optional for an existing live studio and never restarts the tutorial or grants cash',t=>{
  const {state:s}=gameFixture(t,2);
  assert.equal(canExpand(s),false);
  s.ph=3;
  const old=reload(s);
  assert.equal(old.otherGame,undefined);
  assert.equal(canExpand(old),true);
  old.firstGameGuide={version:1,intro:2};
  assert.equal(canExpand(old),false);
  assert.doesNotMatch(departmentNavigationBar(old),/data-ceo-nav|Create new game/);
  delete old.firstGameGuide;
  assert.match(departmentNavigationBar(old),/data-ceo-nav.*data-office-game="1".*Create new game/);
  assert.match(startSecondGame(old,{...game,n:old.g.n.toUpperCase()}),/different/);
  const {d,cash,settings,research,finance}=old;
  assert.equal(startSecondGame(old,game),'');
  assert.equal(old.d,d);
  assert.equal(old.cash,cash);
  assert.equal(old.finance,finance);
  assert.equal(old.settings,settings);
  assert.equal(old.research,research);
  assert.equal(old.staff.employees.length,0);
  assert.equal(old.otherGame.staff.employees.length,20);
  assert.equal(old.ph,0);
  assert.deepEqual(old.releases,[]);
  assert.equal(old.firstGameGuide,undefined);
  assert.equal(canExpand(old),false);
  assert.equal(reload(old).otherGame.g.n,s.g.n);
});

test('CEO Office lists games in launch order and shows only the selected workspace',t=>{
  const {state:s,fields}=studio(t);
  assert.equal(openGameOffice(1),true);
  assert.equal(s.ui.ceoTab,'overview');
  const update=createUpdatePlan(s,'Update 1.1.0','major','minor',20);
  assert.ok(update.ok,update.error);
  assert.equal(openGameWorkspace(2,0),true);
  assert.equal(s.ui.tab,'dev');
  const nav=fields.get('#nav').innerHTML;
  assert.match(nav,/data-office-game="1".*data-office-game="2"/);
  assert.doesNotMatch(nav,/data-project-tab="update"|Update 1\.1\.0/);
  assert.match(nav,/data-project-tab="launch" data-game-id="2".*Dawn Harbor - Launch-a-Game/);
  assert.doesNotMatch(nav,/Create new game/);
  assert.equal(openGameWorkspace(1,update.plan.id+1),false);
  assert.equal(s.gameId,2);
  assert.equal(openGameWorkspace(1,update.plan.id),true);
  assert.equal(s.ui.tab,'live');
  assert.equal(openGameOffice(2),true);
  assert.equal(s.ui.tab,'ceo');
  assert.match(fields.get('#main').innerHTML,/Manage teams/);
  assert.doesNotMatch(fields.get('#top').innerHTML,/game-switch/);
});

test('the overview follows the selected title through development, launch and switching',t=>{
  const {state:s,fields}=studio(t);
  Object.assign(s.otherGame,{mau:31000,sat:85,drev:2900,lr:16500});
  s.lw=18;
  s.socialPublicity.hype=38;
  s.items=[{t:'5c',done:true},{t:'4c',done:false},{t:'5w',done:true}];
  const overview=id=>{
    assert.equal(openGameOffice(id),true);
    const html=fields.get('#main').innerHTML;
    assert.ok(html.includes('<h2>CEO Office - '+s.g.n+'</h2>'));
    assert.ok(html.includes('<h3>'+s.g.n+' at a glance</h3>'));
    const cards=html.split('ceo-game-overview')[1].split('</section>')[0];
    return Object.fromEntries([...cards.matchAll(/<span class="mu">([^<]+)<\/span><b>([^<]+)<\/b>/g)]
      .map(([,label,value])=>[label,value]));
  };
  assert.deepEqual(overview(2),{
    Stage:'Pre-production','Launch week':'Week 18','5★ characters ready':'1 / 3',
    '4★ characters ready':'0 / 5','Active players':'—',Satisfaction:'—',Hype:'38/100','Team size':'5'
  });
  const first=overview(1);
  assert.deepEqual(first,{
    'Live version':'1.0.0','Active players':'31.0K',Satisfaction:'85%',Hype:'0/100',
    'Sales today':'$2.9K','Sales last week':'$16.5K','Team size':'20'
  });
  Object.assign(s.otherGame,{ph:3,mau:439,sat:62,drev:128,lr:900});
  assert.deepEqual(overview(2),{
    'Live version':'1.0.0','Active players':'439',Satisfaction:'62%',Hype:'38/100',
    'Sales today':'$128','Sales last week':'$900','Team size':'5'
  });
  assert.deepEqual(overview(1),first);
});

test('two updates with the same plan ID retain their own workspace across switches and save reload',t=>{
  const {state:s,fields}=studio(t);
  s.ph=3;
  recordRelease(s,{type:'launch',key:'launch',name:game.n});
  const second=createUpdatePlan(s,'Harvest Moon','major','minor',20);
  assert.ok(second.ok,second.error);
  selectLiveTab('features');
  assert.equal(openGameOffice(1),true);
  const first=createUpdatePlan(s,'A New Dawn','major','minor',22);
  assert.ok(first.ok,first.error);
  assert.equal(first.plan.id,second.plan.id);
  selectLiveTab('releases');
  assert.equal(openGameWorkspace(2,second.plan.id),true);
  assert.equal(s.ui.liveTab,'features');
  assert.match(fields.get('#nav').innerHTML,/Dawn Harbor - Harvest Moon/);
  assert.doesNotMatch(fields.get('#nav').innerHTML,/A New Dawn/);
  runtime.S=reload(s);
  assert.equal(openGameWorkspace(1,first.plan.id),true);
  assert.equal(runtime.S.gameId,1);
  assert.equal(runtime.S.ui.liveTab,'releases');
  assert.match(fields.get('#nav').innerHTML,/Roadmap studio - A New Dawn/);
  assert.doesNotMatch(fields.get('#nav').innerHTML,/Harvest Moon/);
  runtime.S.otherGame.releasePlans[0].status='published';
  assert.equal(openGameWorkspace(2,second.plan.id),false);
  assert.doesNotMatch(departmentNavigationBar(runtime.S),/data-project-tab="update" data-game-id="2"/);
});

test('the update dialog targets one game even if its state changes before submission',t=>{
  const {state:s,fields}=studio(t);
  s.ph=3;
  recordRelease(s,{type:'launch',key:'launch',name:game.n});
  assert.equal(openNewLiveUpdate(),true);
  assert.match(fields.get('#md').innerHTML,/Create new update · Dawn Harbor/);
  assert.equal(openGameOffice(1),false);
  fields.set('#new-live-update-name',{value:'Harvest Moon'});
  fields.set('#new-live-release-week',{value:'20'});
  swapTitles(s);
  assert.equal(submitNewLiveUpdate(),false);
  assert.equal(s.releasePlans.length,0);
  assert.equal(s.otherGame.releasePlans.length,0);
});

test('teams have their own capacity and managers, transfers preserve careers, advisor stays unique',t=>{
  const {state:s}=studio(t);
  assert.equal(s.staff.employees.length,5);
  assert.equal(s.finance.entries.filter(row=>row.category==='Staff recruitment').length,5);
  assert.equal(staffPayroll(s),4000);
  const engineer=s.staff.employees.find(e=>e.role==='eng');
  const initial=roleCapacity(otherTitle(s),'eng');
  const profile=s.employeeWellbeing.employees[engineer.id];
  profile.happiness=78;
  assert.equal(moveEmployee(s,2,engineer.id),'');
  assert.equal(roleCapacity(s,'eng'),0);
  assert.ok(roleCapacity(otherTitle(s),'eng')>initial);
  assert.equal(s.otherGame.employeeWellbeing.employees[engineer.id].happiness,78);
  assert.equal(moveEmployee(s,1,engineer.id),'');
  assert.equal(trainEmployee(s,engineer.id).ok,true);
  assert.match(moveEmployee(s,2,engineer.id),/training/);
  assert.equal(hireBaselineEmployee(s,'advisor').ok,true);
  swapTitles(s);
  assert.equal(hireBaselineEmployee(s,'advisor').ok,false);
  const hire=hireBaselineEmployee(s,'tester');
  assert.equal(hire.ok,true);
  assert.ok(!s.otherGame.staff.employees.some(e=>e.id===hire.employee.id));
  const person=hire.employee;
  s.organization.managerIds.hr=person.id;
  assert.match(moveEmployee(s,1,person.id),/manager/);
  s.organization.managerIds.hr=null;
  assert.equal(reload(s).otherGame.employeeWellbeing.employees[engineer.id].happiness,78);
});

test('one clock advances background sales, both payrolls and savings exactly once with one report',t=>{
  const {state:s,fields}=studio(t);
  s.d=76;
  s.finance.savings=48000;
  s.ceoEvents.nextDay=s.otherGame.ceoEvents.nextDay=200;
  const opening=s.cash;
  runtime.speed=1;
  tick();
  assert.equal(s.d,77);
  assert.equal(s.gameId,2);
  assert.equal(s.lastProcessedWeek,12);
  assert.equal(s.otherGame.lastProcessedWeek,12);
  assert.ok(s.otherGame.drev>0);
  assert.equal(s.otherGame.playerEconomy.lastReport.day,77);
  assert.equal(s.drev,0);
  const entries=s.finance.entries.filter(e=>e.day===77);
  assert.equal(entries.filter(e=>e.category==='Payroll').length,2);
  assert.equal(entries.filter(e=>e.kind==='interest').length,1);
  assert.equal(s.finance.savings,48020);
  const delta=entries.filter(e=>e.kind!=='interest').reduce((n,e)=>n+e.amount,0);
  assert.ok(Math.abs(s.cash-opening-delta)<.05);
  assert.equal(s.salesReports.pending.length,1);
  assert.match(fields.get('#md').innerHTML,/Studio sales report/);
  tick();
  assert.equal(s.d,77);
  assert.equal(reload(s).salesReports.pending.length,1);
});

function requestFor(game, templateId, day) {
  const template=ceoTemplate(templateId);
  const employee=template.employee && game.staff.employees[0];
  const entry={id:game.ceoEvents.nextId++,day,channel:template.channel,templateId,
    status:'pending',sender:template.sender || employee.name};
  if (employee) entry.employeeId=employee.id;
  game.ceoEvents.entries.push(entry);
  return entry;
}

test('a background request opens from the pause notice without leaving the launch editor',t=>{
  const {state:s,fields}=studio(t);
  fields.set('#advisor-chat-root',{innerHTML:''});
  renderAdvisorChat();
  const editor=fields.get('#main');
  editor.innerHTML='unfinished draft';
  visitOther(s,other=>{
    other.ceoEvents.nextDay=other.d;
    assert.ok(advanceCEOEvents(other));
  });
  assert.equal(otherDecision(s).kind,'ceo-event');
  assert.equal(setSpeed(1),false);
  assert.match(fields.get('#hint').innerHTML,/Roadmap studio.*openStudioChat\(\)/);
  assert.doesNotMatch(fields.get('#hint').innerHTML,/switchGame/);
  const root=fields.get('#advisor-chat-root');
  assert.match(root.innerHTML,/studio-chat-bang/);
  assert.ok(openStudioChat());
  assert.match(root.innerHTML,/data-ceo-game="1".*studio-chat-game">Roadmap studio/);
  const event=s.otherGame.ceoEvents.entries.at(-1);
  const free=ceoTemplate(event.templateId).choices.find(option=>!option.cost);
  s.cash=-1;
  assert.ok(respondCEOEvent(event.id,free.id,1));
  assert.equal(event.status,'resolved');
  assert.equal(runtime.speed,0);
  assert.deepEqual([s.gameId,runtime.tab,s.ui.devTab],[2,'dev','brief']);
  assert.equal(editor.innerHTML,'unfinished draft');
  assert.doesNotMatch(root.innerHTML,/studio-chat-bang/);
  assert.equal(setSpeed(1),true);
  setSpeed(0);
});

test('same-ID requests share a channel but spend only their own budget and affect their own team',t=>{
  const {state:s,fields}=studio(t);
  const root={innerHTML:''};
  fields.set('#advisor-chat-root',root);
  const local=requestFor(s,'prototype-review',s.d);
  const remote=requestFor(s.otherGame,'prototype-review',s.d);
  const localSkill=s.staff.employees[0].skill;
  const colleague=s.otherGame.staff.employees[0];
  const [cash,skill,sat,otherSat]=[s.cash,colleague.skill,s.sat,s.otherGame.sat];
  const limits=structuredClone(s.studioResources);
  limits[2].cash=cash-1000;
  assert.equal(setReservations(s,limits),'');
  assert.equal(setSpeed(2),false);
  assert.match(fields.get('#hint').innerHTML,/Roadmap studio and Dawn Harbor/);
  assert.ok(openStudioChat());
  assert.match(root.innerHTML,/studio-chat-bang"[^>]*>2</);
  assert.match(root.innerHTML,/studio-chat-pending"[^>]*>2</);
  assert.match(root.innerHTML,/respondCEOEvent\(1,'support',1\)" disabled/);
  assert.match(root.innerHTML,/respondCEOEvent\(1,'support',2\)">/);
  assert.equal(respondCEOEvent(1,'support'),false,'ambiguous reply');
  assert.equal(respondCEOEvent(1,'support',1),false,'reserved for game 2');
  assert.equal(s.cash,cash);
  limits[1].cash=7000;
  limits[2].cash=cash-7000;
  assert.equal(setReservations(s,limits),'');
  renderAdvisorChat();
  assert.match(root.innerHTML,/respondCEOEvent\(1,'support',1\)">/);
  assert.ok(respondCEOEvent(1,'support',1));
  assert.equal(local.status,'pending');
  assert.equal(remote.status,'resolved');
  assert.equal(setSpeed(1),false);
  assert.equal(respondCEOEvent(1,'support',1),false,'duplicate reply');
  assert.equal(s.cash,cash-6000);
  assert.equal(s.studioResources[1].cash,1000);
  assert.equal(s.studioResources[2].cash,cash-7000);
  assert.deepEqual([s.sat,s.ceoEvents.salesMultiplier,s.staff.employees[0].skill],[sat,1,localSkill]);
  assert.deepEqual([s.otherGame.sat,s.otherGame.ceoEvents.salesMultiplier,colleague.skill],[otherSat+1,1.07,skill+1]);
  const saved=reload(assembleSave(splitSave(JSON.parse(JSON.stringify(s)))));
  assert.equal(saved.otherGame.ceoEvents.entries[0].choiceId,'support');
  assert.equal(saved.ceoEvents.entries[0].status,'pending');
  assert.ok(switchGame());
  assert.ok(respondCEOEvent(1,'focus',2));
  assert.equal(s.gameId,1);
  assert.equal(local.choiceId,'focus');
  assert.equal(s.otherGame.sat,sat-1);
  assert.equal(root.innerHTML.match(/studio-chat-result/g).length,2);
  assert.doesNotMatch(root.innerHTML,/studio-chat-bang/);
  assert.equal(reload(s).otherGame.ceoEvents.entries[0].choiceId,'focus');
});

test('shared chat visits the oldest pending channel first and keeps unrelated project alerts separate',t=>{
  const {state:s,fields}=studio(t);
  const root={innerHTML:''};
  fields.set('#advisor-chat-root',root);
  assert.ok(openStudioChat());
  fields.set('#advisor-chat-input',{value:'Draft for Dawn Harbor'});
  requestFor(s,'publisher-offer',s.d);
  requestFor(s.otherGame,'first-interview',s.d-1);
  renderAdvisorChat();
  assert.match(root.innerHTML,/id="advisor-chat-fab"[^>]*onclick="openStudioChat\(\)"/);
  fields.delete('#advisor-chat-input');
  assert.ok(openStudioChat());
  assert.match(root.innerHTML,/Interview invitation/);
  assert.ok(respondCEOEvent(1,'interview',1));
  assert.match(root.innerHTML,/Partnership proposal/);
  assert.match(root.innerHTML,/studio-chat-bang/);
  assert.ok(respondCEOEvent(1,'independent',2));
  assert.equal(s.gameId,2);
  assert.ok(selectChatChannel('press'));
  assert.match(root.innerHTML,/Roadmap studio.*Give a candid interview/);
  assert.ok(selectChatChannel('advisor'));
  assert.doesNotMatch(root.innerHTML,/data-ceo-event/);
  assert.match(root.innerHTML,/Draft for Dawn Harbor/);
  assert.ok(visitOther(s,game=>createUpdatePlan(game,'Next release','major','minor',20)).ok);
  assert.equal(setSpeed(1),false);
  assert.match(fields.get('#hint').innerHTML,/other-game.*Feature update needs content.*switchToPendingGame\(1,'release-package','releases',1\).*selectLiveTab\('releases'\)/);
});

test('second title launches in the background and both games book their own sales and fees',t=>{
  const {state:s,fields}=studio(t);
  s.d=76;
  Object.assign(s,{ph:2,lw:12,mk:0,qa:1,
    items:Array.from({length:8},(_,i)=>({id:i+1,n:'Hero '+i,t:i<3?'5c':'4c',r:i<3?5:4,done:1,pw:70})),
    iid:8,q:{...s.otherGame.q},gacha:{...s.otherGame.gacha}});
  const banner=saveBanner(s,{name:'Launch pool',kind:'standard',pool:[1,2],s:12,w:null});
  assert.ok(banner.ok,banner.error);
  swapTitles(s);
  runtime.tab=s.ui.tab='ceo';
  tick();
  assert.equal(s.gameId,2);
  assert.equal(s.ph,3);
  assert.equal(s.releases[0].type,'launch');
  assert.match(fields.get('#md').innerHTML,/Launch results.*Dawn Harbor/);
  assert.equal(s.otherGame.releases[0].name,'Roadmap studio');
  for(const game of [s,otherTitle(s)]){
    assert.ok(game.drev>0);
    assert.ok(Math.abs(gameRankings(s).find(row=>row.gameId===game.gameId).revenue-game.drev)<.02);
    assert.ok(Math.abs(weeklyPlatformFees(game)-game.drev*.22)<.02);
  }
  mc(0);
  const first=structuredClone(s);
  tick();
  const expected=structuredClone(s);
  runtime.S=first;
  swapTitles(first);
  tick();
  swapTitles(first);
  assert.equal(first.cash,expected.cash);
  assert.equal(first.mau,expected.mau);
  assert.equal(first.otherGame.mau,expected.otherGame.mau);
  assert.equal(first.releases.length,1);
});

test('both titles round trip through incremental cloud sync without resending histories on switch',t=>{
  const {state:s}=studio(t);
  s.otherGame.posts=Array.from({length:160},(_,id)=>({id,text:'history-'.repeat(50)}));
  const before=JSON.parse(JSON.stringify(s));
  swapTitles(s);
  const current=JSON.parse(JSON.stringify(s));
  const patch=diffSave(before,current);
  assert.ok(!Object.keys(patch.set).some(key=>key.includes('posts')));
  assert.ok(JSON.stringify(patch).length<4000);
  assert.equal(JSON.stringify(assembleSave(splitSave(current))),JSON.stringify(s));
  assert.equal(JSON.stringify(applySaveDelta(splitSave(before),patch)),JSON.stringify(s));
  const bad=structuredClone(current);
  bad.otherGame.cash=99999;
  assert.throws(()=>reload(bad),/validation/);
  delete bad.otherGame.cash;
  bad.otherGame.ph=9;
  assert.throws(()=>reload(bad),/validation/);
  bad.otherGame.ph=0;
  bad.otherGame.otherGame={};
  assert.throws(()=>reload(bad),/validation/);
});

test('a same-day pair of result screens survives a reload and is shown before the studio report',t=>{
  const {state:s,fields}=studio(t);
  s.ph=3;
  const release=recordRelease(s,{type:'launch',key:'launch',name:game.n});
  s.pendingResultId=release.id;
  s.otherGame.pendingResultId=s.otherGame.releases[0].id;
  assert.equal(queueCompletedSalesReports(s).length,1);
  runtime.S=reload(s);
  const day=s.d;
  tick();
  assert.match(fields.get('#md').innerHTML,/Launch results.*Dawn Harbor/);
  assert.equal(runtime.S.pendingResultId,release.id);
  mc(0);
  assert.match(fields.get('#md').innerHTML,/Launch results.*Roadmap studio/);
  assert.equal(runtime.S.gameId,1);
  assert.equal(runtime.S.otherGame.pendingResultId,undefined);
  mc(0);
  assert.equal(runtime.S.pendingResultId,undefined);
  assert.match(fields.get('#md').innerHTML,/Studio sales report/);
  mc(0);
  assert.equal(runtime.S.d,day);
  assert.equal(runtime.modalOpen,false);
});

test('a transfer never duplicates an employee or charges another hiring fee',t=>{
  const {state:s}=studio(t);
  const cost=s.cash, employees=s.staff.employees;
  const wrong=structuredClone(s);
  wrong.otherGame.staff.employees[0].id=employees[0].id;
  assert.throws(()=>reload(wrong),/validation/);
  for(const employee of employees) {
    assert.equal(moveEmployee(s,2,employee.id),'');
    assert.match(moveEmployee(s,2,employee.id),/unavailable/);
  }
  assert.equal(s.staff.employees.length,0);
  assert.equal(reload(s).otherGame.staff.employees.length,25);
  assert.equal(s.cash,cost);
});

test('the header follows the selected title and keeps the studio resources in a separate group',t=>{
  const {state:s,fields}=studio(t);
  s.research.points=42;
  s.socialPublicity.hype=17;
  s.otherGame.socialPublicity.hype=79;
  Object.assign(s.otherGame,{mau:47321,sat:93});
  const top = id=>{
    openGameOffice(id);
    const html=fields.get('#top').innerHTML;
    const [shared,selected]=html.split('class="hud-group hud-game"');
    assert.match(shared,/data-stat="cash".*data-stat="date".*data-stat="research".*42 RP/);
    assert.match(selected,/data-stat="phase".*data-stat="players".*data-stat="satisfaction".*data-stat="hype"/);
    assert.equal((selected.match(/aria-controls="game-metrics"/g)||[]).length,3);
    return selected;
  };
  assert.match(top(1),/47\.3K.*93%.*79\/100/);
  const launch=top(2);
  assert.match(launch,/Pre-production.*—.*—.*17\/100/);
  assert.doesNotMatch(launch,/47\.3K|79\/100/);
  const detail=metricBreakdown(s,'players');
  assert.match(detail,/Roadmap studio.*47,321.*93%.*79\/100.*Dawn Harbor.*Pre-production.*17\/100/);
  assert.doesNotMatch(detail,/average|avg /i);
  assert.equal((detail.match(/class="metric-selected"/g)||[]).length,2);
});

test('CEO and department subtabs are remembered independently per game, including after reload',t=>{
  const {state:s,fields}=studio(t);
  openGameOffice(1);
  selectCEOTab('performance');
  selectDepartment('hr'); selectDepartmentTab('facilities');
  selectDepartment('market-research'); selectDepartmentTab('games');
  selectDepartment('finance'); selectDepartmentTab('analytics');
  openGameOffice(2);
  assert.equal(s.ui.ceoTab,'overview');
  selectDepartment('hr'); assert.equal(s.ui.departmentTab,'metrics');
  selectDepartmentTab('teams');
  openGameOffice(1);
  assert.equal(s.ui.ceoTab,'performance');
  selectDepartment('hr');
  assert.equal(s.ui.departmentTab,'facilities');
  assert.match(fields.get('#main').innerHTML,/id="training-facilities"/);
  selectDepartment('finance');
  assert.equal(s.ui.departmentTab,'analytics');
  runtime.S=reload(s);
  selectDepartment('market-research');
  assert.equal(runtime.S.ui.departmentTab,'games');
  assert.match(fields.get('#main').innerHTML,/Yearly game ranking/);
  openGameOffice(2);
  selectDepartment('hr');
  assert.equal(runtime.S.ui.departmentTab,'teams');
  selectDepartmentTab('metrics');
  selectDepartment('development');
  selectDepartment('hr');
  assert.equal(runtime.S.ui.departmentTab,'metrics');
});

test('annual leaderboards share one market and separate titles without double counting studio income',t=>{
  const {state:s}=studio(t);
  const sale = (amount,category='Base game sales')=>{
    s.cash+=amount;
    recordFinance(s,amount,'revenue',category);
  };
  const first=s.otherGame;
  first.market.lastDay=s.d;
  first.market.years[1]={orbit:5000};
  s.market.years[1]={orbit:100};
  swapTitles(s);
  sale(2900);
  swapTitles(s);
  assert.equal(gameRankings(s).length,MARKET_STUDIOS.length+1);
  assert.deepEqual(gameRankings(s).filter(r=>r.player).map(r=>r.name),['Roadmap studio']);
  s.ph=3;
  recordRelease(s,{type:'launch',key:'launch',name:game.n});
  s.studio={name:'River Works',ceo:'Sam'};
  sale(3200,'Gacha purchases');
  sale(800,'Other income');
  const snapshot=JSON.stringify(s), games=gameRankings(s), studios=studioRankings(s);
  assert.equal(studios.length,MARKET_STUDIOS.length+1);
  assert.equal(studios[0].name,'River Works');
  assert.equal(studios[0].revenue,6100);
  assert.equal(games.length,MARKET_STUDIOS.length+2);
  assert.deepEqual(games.slice(0,3).map(r=>[r.rank,r.name,r.revenue]),[
    [1,'Astral Terminal',5000],[2,'Dawn Harbor',3200],[3,'Roadmap studio',2900]
  ]);
  assert.equal(JSON.stringify(s),snapshot);
  swapTitles(s);
  assert.deepEqual(gameRankings(s),games);
  assert.deepEqual(studioRankings(s),studios);
  delete s.finance.years[1].gameSales;
  const restored=reload(s);
  assert.deepEqual(restored.finance.years[1].gameSales,{1:2900,2:3200});
  assert.deepEqual(gameRankings(restored),games);
  for(let i=0;i<1501;i++) {
    restored.cash--;
    recordFinance(restored,-1,'expense','Payroll');
  }
  assert.deepEqual(gameRankings(reload(restored)),games);
  delete restored.finance.years[1].gameSales;
  assert.ok(gameRankings(restored).filter(r=>r.player).every(r=>r.partial && r.revenue===0));
});

test('rankings follow the year, exclude future launches and keep a chosen past year',t=>{
  const {state:s}=studio(t);
  s.d=350; s.ph=3;
  recordRelease(s,{type:'launch',key:'launch',name:game.n});
  selectDepartment('market-research');
  assert.equal(s.ui.marketRankingYear,2);
  assert.equal(gameRankings(s,1).filter(row=>row.player).length,1);
  assert.equal(gameRankings(s,2).filter(row=>row.player).length,2);
  s.ui.marketRankingHistory=true; s.ui.marketRankingYear=1;
  selectDepartmentTab('games');
  assert.equal(s.ui.marketRankingYear,1);
  s.ui.departmentTabs.hr='not-a-tab';
  selectDepartment('hr');
  assert.equal(s.ui.departmentTab,'metrics');
});

test('HR keeps the whole studio roster while project production follows assignments',t=>{
  const {state:s}=studio(t,false);
  const original=companyStaff(s);
  assert.equal(original.headcount,20);
  assert.equal(staffSummary(s).headcount,0);
  const id=original.employees.find(e=>e.role==='eng').id;
  assert.equal(moveEmployee(s,1,id),'');
  assert.equal(companyStaff(s).headcount,20);
  assert.equal(companyStaff(s).payroll,original.payroll);
  assert.ok(roleCapacity(s,'eng')>0);
  assert.equal(hireBaselineEmployee(s,'hr').ok,true);
  const recovery=hrTeamSupport(s).fatigueRecovery;
  assert.ok(recovery>0);
  for (let i=0;i<2;i++) {
    const html=staffScreen();
    assert.match(html,/Studio headcount.*21 \/ 40/);
    assert.equal((html.match(/data-staff-employee-id=/g)||[]).length,21);
    assert.match(html,/Assign staff/);
    assert.doesNotMatch(html,/Allocate resources|openStudioResources/);
    assert.equal(hrTeamSupport(s).fatigueRecovery,recovery);
    swapTitles(s);
  }
  assert.equal(companyStaff(reload(s)).headcount,21);
});

test('office, internship and training reservations count actual occupants and reject overbooking atomically',t=>{
  const {state:s}=studio(t);
  const limits=structuredClone(s.studioResources);
  Object.assign(limits[1],{office:35,training:3,interns:4});
  assert.equal(setReservations(s,limits),'');
  assert.match(hireBaselineEmployee(s,'ops').error,/reserved/);
  assert.match(moveEmployee(s,1,s.otherGame.staff.employees[0].id),/reserved/);
  assert.equal(hireIntern(s,'eng').ok,false);
  const before=s.cash;
  const ids=s.staff.employees.map(e=>e.id);
  assert.equal(trainEmployees(s,ids.slice(0,2)).ok,false);
  assert.equal(s.cash,before);
  assert.equal(trainEmployee(s,ids[0]).ok,true);
  const invalid=structuredClone(limits);
  invalid[1].training=4;
  assert.match(setReservations(s,invalid),/Training slots/);
  invalid[1].training=-1;
  assert.match(setReservations(s,invalid),/whole numbers/);
  assert.deepEqual(s.studioResources,limits);
  swapTitles(s);
  assert.equal(hireIntern(s,'eng').ok,true);
  assert.equal(trainEmployees(s,s.staff.employees.slice(0,3).map(e=>e.id)).ok,true);
  assert.equal(companyStaff(s).trainingCount,4);
  assert.equal(trainEmployee(s,s.staff.employees[4].id).ok,false);
  assert.ok(upgradeFacility(s,'training').ok);
  assert.ok(upgradeFacility(s,'office').ok);
  swapTitles(s);
  assert.equal(hireBaselineEmployee(s,'ops').ok,true);
  assert.equal(trainEmployee(s,ids[1]).ok,true);
  assert.equal(companyStaff(s).trainingSlots,6);
  assert.deepEqual(reload(s).studioResources,limits);
});

test('project spending consumes its own reservation, protects the other title and preserves shared research',t=>{
  const {state:s}=studio(t);
  s.research.points=s.research.earned=100;
  const limits=structuredClone(s.studioResources);
  Object.assign(limits[1],{cash:Math.floor(s.cash)-1000,research:96});
  assert.equal(setReservations(s,limits),'');
  const starting=s.cash;
  assert.equal(projectCash(s),1000);
  assert.equal(hireBaselineEmployee(s,'hr').ok,false);
  assert.equal(upgradeFacility(s,'qa').ok,false);
  assert.equal(reserveTransfer(s,1100,'deposit').ok,false);
  assert.equal(s.cash,starting);
  assert.equal(projectResearch(s),4);
  s.ph=3;
  assert.equal(unlockResearch(s,'learn-hdr').ok,false);
  assert.equal(s.research.points,100);
  swapTitles(s);
  const hire=hireBaselineEmployee(s,'hr');
  assert.ok(hire.ok);
  assert.equal(s.studioResources[1].cash,limits[1].cash-hire.cost);
  assert.ok(unlockResearch(s,'learn-hdr').ok);
  assert.equal(s.studioResources[1].research,96-(100-s.research.points));
  swapTitles(s);
  assert.ok(s.research.unlocked['learn-hdr']);
  assert.equal(projectResearch(s),4);
  assert.equal(projectCash(s),1000);
  s.cash-=3000;
  recordFinance(s,-3000,'expense','Payroll','Scheduled payroll');
  assert.equal(projectCash(s),0);
  assert.equal(s.studioResources[1].cash,s.cash);
  const saved=reload(assembleSave(splitSave(JSON.parse(JSON.stringify(s)))));
  assert.deepEqual(saved.studioResources,s.studioResources);
  assert.ok(!Object.hasOwn(saved.otherGame,'studioResources'));
  saved.studioResources[1].training=999;
  assert.throws(()=>reload(saved),/validation/);
});

test('an older studio merges facilities once, shares upgrades and pays a single upkeep',t=>{
  const {state:s}=studio(t);
  delete s.studioResources;
  Object.assign(s.staff.facilities,{office:2,training:1,qa:5});
  Object.assign(s.otherGame.staff.facilities,{office:1,training:1,qa:6});
  const merged=reload(s);
  assert.deepEqual(merged.staff.facilities,{office:3,training:2,qa:10});
  assert.deepEqual(merged.otherGame.staff.facilities,merged.staff.facilities);
  assert.deepEqual(reload(merged).staff.facilities,merged.staff.facilities);
  assert.equal(companyStaff(merged).headcount,25);
  const single=staffSummary({...merged,studioResources:undefined,otherGame:undefined});
  assert.equal(companyStaff(merged).facilityUpkeep,single.facilityUpkeep);
  const limits=structuredClone(merged.studioResources);
  limits[1].qa=80;limits[2].qa=20;
  assert.equal(setReservations(merged,limits),'');
  assert.equal(qaWorkRate(merged),1.07);
  swapTitles(merged);
  assert.equal(qaWorkRate(merged),1.28);
  limits[1].qa=81;
  assert.match(setReservations(merged,limits),/QA lab/);
  assert.equal(qaWorkRate(merged),1.28);
  assert.equal(setReservations(merged,reload(s).studioResources),'');
  merged.jobs.qa={need:12,prog:0};
  merged.otherGame.jobs['releaseqa:2']={need:12,prog:1};
  assert.equal(qaWorkRate(merged),1.175);
});

test('legacy concurrent courses stay intact above the shared limit and cannot be overbooked',t=>{
  const {state:s}=studio(t);
  delete s.studioResources;
  const other=otherTitle(s);
  for (const title of [other,{...s,otherGame:undefined}]) {
    assert.ok(trainEmployees(title,title.staff.employees.slice(0,4).map(e=>e.id)).ok);
  }
  const restored=reload(s);
  assert.equal(companyStaff(restored).trainingCount,8);
  assert.equal(companyStaff(restored).trainingSlots,4);
  const limits=structuredClone(restored.studioResources);
  limits[2].training=1;
  assert.match(setReservations(restored,limits),/Training slots/);
  assert.equal(trainEmployee(restored,restored.staff.employees[4].id).ok,false);
  assert.equal(companyStaff(reload(restored)).trainingCount,8);
});

function financeHead(s) {
  const manager=hireBaselineEmployee(s,'finance').employee;
  assert.ok(appointManager(s,'finance',manager.id).ok);
  return manager;
}

test('only Finance has allocation controls and the subtab survives navigation and reload',t=>{
  const {state:s,fields}=studio(t);
  assert.ok(!departmentSubtabs(otherTitle(s),'finance').includes('resources'));
  assert.ok(departmentSubtabs(s,'finance').includes('resources'));
  openGameOffice(2);
  assert.doesNotMatch(fields.get('#main').innerHTML,/openStudioResources/);
  selectDepartment('hr');
  for (const tab of ['recruitment','teams','staff','facilities']) {
    selectDepartmentTab(tab);
    assert.doesNotMatch(fields.get('#main').innerHTML,/openStudioResources/);
  }
  selectDepartment('finance');
  selectDepartmentTab('resources');
  assert.match(fields.get('#main').innerHTML,/Resource allocation.*Allocate resources.*Appoint manager/);
  selectDepartment('hr');
  selectDepartment('finance');
  assert.equal(s.ui.departmentTab,'resources');
  assert.equal(reload(s).ui.financeTab,'resources');
});

test('a Finance manager can rebalance both games from either workspace without spending or moving employees',t=>{
  const {state:s}=studio(t);
  assert.equal(delegateFinanceAllocation(s,2).ok,false);
  financeHead(s);
  s.research.points=s.research.earned=100;
  const current=s.gameId, cash=s.cash, staff=JSON.stringify(companyStaff(s).employees);
  const forecast=forecastReservations(s);
  assert.equal(forecast[2].research,0);
  assert.ok(forecast[1].research>0 && forecast[1].research<100);
  assert.ok(forecast[2].qa>forecast[1].qa);
  assert.ok(forecast[1].cash+forecast[2].cash<cash);
  swapTitles(s);
  assert.deepEqual(forecastReservations(s),forecast);
  assert.equal(delegateFinanceAllocation(s,current).ok,true);
  assert.equal(s.gameId,1);
  assert.deepEqual(s.studioResources,forecast);
  assert.ok(controlsAllocation(s.otherGame));
  assert.equal(reload(s).otherGame.departmentAutomation.policies.finance.mode,'autonomous');
  swapTitles(s);
  assert.equal(s.cash,cash);
  assert.equal(JSON.stringify(companyStaff(s).employees),staff);
  assert.equal(advanceDepartmentAutomationWeek(s).count,0);
  assert.equal(pendingManagerRequests(s).length,0);
  s.d+=7;
  s.research.points=s.research.earned=200;
  assert.equal(advanceDepartmentAutomationWeek(s).count,1);
  assert.equal(s.studioResources[1].research,120);
  assert.equal(advanceDepartmentAutomationWeek(s).count,0);
  assert.equal(s.departmentAutomation.audit.filter(row=>row.action===ALLOCATION && row.outcome==='executed').length,2);
  const saved=reload(assembleSave(splitSave(JSON.parse(JSON.stringify(s)))));
  assert.deepEqual(saved.studioResources,s.studioResources);
});

test('delegation has one owner, pauses for unavailable managers and yields to manual edits',t=>{
  const {state:s}=studio(t);
  financeHead(s);
  assert.ok(delegateFinanceAllocation(s,2).ok);
  swapTitles(s);
  const head=financeHead(s);
  assert.ok(delegateFinanceAllocation(s,1).ok);
  assert.ok(!controlsAllocation(s.otherGame));
  s.d+=7;
  s.employeeWellbeing.employees[head.id].leave={type:'recovery',startWeek:12,endWeek:12,weeks:1,approvedWeek:11};
  assert.equal(advanceDepartmentAutomationWeek(s).count,0);
  s.d+=7;
  assert.equal(advanceDepartmentAutomationWeek(s).count,1);
  stopFinanceAllocation(s);
  const manual=structuredClone(s.studioResources);
  manual[1].qa=manual[2].qa=50;
  assert.equal(setReservations(s,manual),'');
  s.d+=7;
  assert.equal(advanceDepartmentAutomationWeek(s).count,0);
  assert.deepEqual(s.studioResources,manual);
  assert.ok(removeManager(s,'finance').ok);
  assert.equal(delegateFinanceAllocation(s,1).ok,false);
});

test('supervised Finance only proposes, rechecks current resources on approval and respects revoked permission',t=>{
  const {state:s}=studio(t);
  financeHead(s);
  const before=structuredClone(s.studioResources);
  const policy={mode:'supervised',permissions:[ALLOCATION]};
  assert.ok(setDepartmentAutomationPolicy(s,'finance',policy).ok);
  const [req]=pendingManagerRequests(s);
  assert.equal(req.action,ALLOCATION);
  s.d+=7;
  assert.equal(advanceDepartmentAutomationWeek(s).count,0);
  assert.equal(pendingManagerRequests(s).length,1);
  assert.deepEqual(s.studioResources,before);
  s.cash=1200;
  assert.ok(reviewManagerRequest(s,req.id,'approve').ok);
  assert.equal(s.studioResources[2].cash,0);
  assert.equal(s.studioResources[1].cash,0);
  s.d+=7;
  assert.equal(advanceDepartmentAutomationWeek(s).count,1);
  const [next]=pendingManagerRequests(s);
  stopFinanceAllocation(s);
  assert.equal(reviewManagerRequest(s,next.id,'approve').ok,false);
  assert.equal(pendingManagerRequests(s).length,0);
});

test('a background Finance manager reallocates on the weekly simulation boundary',t=>{
  const {state:s}=studio(t);
  financeHead(s);
  assert.ok(delegateFinanceAllocation(s,2).ok);
  swapTitles(s);
  s.d=76;
  s.ceoEvents.nextDay=s.otherGame.ceoEvents.nextDay=200;
  s.research.points=s.research.earned=500;
  runtime.speed=1;
  tick();
  assert.equal(s.d,77);
  assert.equal(s.gameId,1);
  assert.equal(s.studioResources[1].research,300);
  assert.equal(s.otherGame.departmentAutomation.audit.filter(row=>row.action===ALLOCATION).length,2);
  assert.deepEqual(reload(s).studioResources,s.studioResources);
});

test('Social switches title on every subtab while retaining each game’s own data and view settings',t=>{
  const {state:s,fields}=studio(t);
  const first=s.otherGame.g.n, second=s.g.n;
  s.ui.watchFilter='featured';
  const {research,cash}=s;
  for(const tab of ['media','watch','reviews','critics']){
    selectSocialTab(tab);
    const html=()=>fields.get('#main').innerHTML;
    assert.ok(html().includes('Switch to '+first));
    assert.equal(switchSocialGame(1),true);
    assert.equal(s.gameId,1);
    assert.equal(s.ui.socialTab,tab);
    assert.equal(s.ui.departmentTab,tab);
    assert.equal(s.ui.departmentId,'social-community');
    assert.ok(html().includes('Switch to '+second));
    assert.equal(switchSocialGame(1),false,'ignore a stale switch');
    assert.equal(switchSocialGame(2),true);
    assert.equal(s.ui.socialTab,tab);
    assert.equal(s.ui.departmentTabs['social-community'],tab);
    assert.equal(s.ui.watchFilter,'featured');
    assert.equal(s.research,research);
    assert.equal(s.cash,cash);
  }
  assert.equal(reload(s).ui.socialTab,'critics');
});

test('Social hides the switch for a single title',t=>{
  const {fields}=gameFixture(t);
  selectSocialTab('media');
  assert.doesNotMatch(fields.get('#main').innerHTML,/switchSocialGame/);
  assert.equal(switchSocialGame(2),false);
});

test('a stale shortcut cannot switch games after a change of plan, task or title',t=>{
  const {state:s}=studio(t);
  const day=s.d, cash=s.cash;
  assert.ok(visitOther(s,other=>createUpdatePlan(other,'Prologue','major','minor',20)).ok);
  const task=otherDecision(s);
  const open=()=>switchToPendingGame(1,task.kind,task.area,task.planId);
  assert.equal(switchToPendingGame(1,task.kind,task.area,99),false);
  assert.equal(switchToPendingGame(1,'release-qa',task.area,task.planId),false);
  assert.equal(switchToPendingGame(1,task.kind,'events',task.planId),false);
  runtime.modalOpen=true;
  assert.equal(open(),false);
  runtime.modalOpen=false;
  assert.equal(s.gameId,2);
  assert.equal(open(),true);
  assert.equal(open(),false);
  assert.equal(s.gameId,1);
  assert.equal(s.cash,cash);
  assert.equal(s.d,day);
  assert.equal(runtime.speed,0);
});
