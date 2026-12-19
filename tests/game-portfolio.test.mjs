import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { metricBreakdown } from '../src/game-metrics.js';
import { MARKET_STUDIOS, gameRankings, studioRankings } from '../src/market-model.js';
import { recordFinance } from '../src/finance-model.js';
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
import { openGameOffice, openGameWorkspace, switchGame } from '../src/portfolio-ui.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { selectLiveTab, selectCEOTab, selectDepartment, selectDepartmentTab } from '../src/navigation.js';
import { departmentNavigationBar } from '../src/department-navigation.js';
import { openNewLiveUpdate, submitNewLiveUpdate } from '../src/live-update-creation.js';
import { advanceCEOEvents, resolveCEOEvent, ceoTemplate } from '../src/ceo-events.js';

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

test('background CEO decisions pause both games, identify the title and resume after a reply',t=>{
  const {state:s,fields}=studio(t);
  visitOther(s,other=>{
    other.ceoEvents.nextDay=other.d;
    assert.ok(advanceCEOEvents(other));
  });
  assert.equal(otherDecision(s).kind,'ceo-event');
  assert.equal(setSpeed(1),false);
  assert.match(fields.get('#hint').innerHTML,/Roadmap studio/);
  assert.equal(switchGame(),true);
  const event=s.ceoEvents.entries.at(-1);
  const free=ceoTemplate(event.templateId).choices.find(option=>!option.cost);
  s.cash=-1;
  assert.equal(resolveCEOEvent(s,event.id,free.id).ok,true);
  assert.equal(setSpeed(1),true);
  setSpeed(0);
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
