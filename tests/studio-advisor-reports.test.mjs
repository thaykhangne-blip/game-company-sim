import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { startSecondGame } from '../src/game-portfolio.js';
import { swapTitles } from '../src/portfolio-state.js';
import { recordRelease } from '../src/releases.js';
import { parseGameSave } from '../src/storage.js';
import { assembleSave, splitSave } from '../src/cloud-sections.js';
import { companyStaff, hireBaselineEmployee, trainEmployee } from '../src/studio-staff.js';
import { advisorStatus, recommendStage } from '../src/advisor-engine.js';
import { askStudioAdvisor, applyStudioAdvisor } from '../src/advisor-ui.js';
import { selectAdvisorGame, advisorChatQuick, openAdvisorChat, sendAdvisorChatMessage,
  renderAdvisorChat } from '../src/advisor-chat-view.js';
import { recordFinance, validFinanceState } from '../src/finance-model.js';
import { queueCompletedSalesReports, reportGames } from '../src/sales-reports.js';
import { salesReportMarkup } from '../src/sales-report-ui.js';

function portfolio(t, live = false) {
  const {state:s, fields} = gameFixture(t);
  recordRelease(s,{type:'launch',key:'launch',name:s.g.n});
  assert.equal(startSecondGame(s,{n:'Blue River',logo:'🌊',col:'#147af0'},true),'');
  runtime.tab=s.ui.tab;
  if (live) {
    s.ph=3;
    recordRelease(s,{type:'launch',key:'launch',name:s.g.n});
  }
  const chat={innerHTML:''};
  fields.set('#advisor-chat-root',chat);
  return {s,chat,fields};
}
const reload=s=>parseGameSave(JSON.stringify(assembleSave(splitSave(JSON.parse(JSON.stringify(s))))));

test('one advisor serves both editors and both chat histories without moving staff or the workspace', t=>{
  const {s,chat,fields}=portfolio(t);
  assert.equal(advisorStatus(s).hired,false);
  const {employee}=hireBaselineEmployee(s,'advisor');
  employee.skill=3;
  employee.salary=1200;
  assert.ok(trainEmployee(s,employee.id).ok);
  const payroll=companyStaff(s).payroll;
  swapTitles(s);
  assert.equal(advisorStatus(s).skill,2);
  assert.ok(recommendStage(s,'gameplay:0'));
  assert.equal(hireBaselineEmployee(s,'advisor').ok,false);
  swapTitles(s);
  const cash=s.cash;
  assert.ok(askStudioAdvisor('theme'));
  assert.match(chat.innerHTML,/id="advisor-game".*Blue River/);
  assert.match(chat.innerHTML,/Apply to editor/);
  fields.set('#advisor-chat-input',{value:'Game 2 draft',dataset:{advisorGame:'2'}});
  assert.equal(selectAdvisorGame(8),false);
  assert.ok(selectAdvisorGame('1'));
  fields.delete('#advisor-chat-input');
  assert.doesNotMatch(chat.innerHTML,/Game 2 draft|Apply to editor/);
  assert.equal(applyStudioAdvisor(),false);
  delete s.otherGame.advisorChat;
  sendAdvisorChatMessage('How is satisfaction?');
  assert.match(chat.innerHTML,/Current player satisfaction: 65%/);
  assert.doesNotMatch(chat.innerHTML,/Apply to editor/,'same message ID in another game');
  advisorChatQuick('budget');
  assert.match(chat.innerHTML,/Roadmap studio can spend/);
  assert.equal(s.otherGame.advisorChat.messages.length,4);
  assert.equal(s.advisorChat.messages.length,2);
  assert.equal(s.gameId,2);
  assert.equal(s.ui.devTab,'brief');
  assert.equal(s.cash,cash);
  assert.equal(companyStaff(s).payroll,payroll);
  selectAdvisorGame(2);
  assert.match(chat.innerHTML,/Game 2 draft/);
  assert.doesNotMatch(chat.innerHTML,/Current player satisfaction/);
  selectAdvisorGame(1);
  assert.ok(askStudioAdvisor('mechanics'));
  assert.match(chat.innerHTML,/value="2" selected/);
  const restored=reload(s);
  assert.equal(restored.advisorChat.messages.length,4);
  assert.equal(restored.otherGame.advisorChat.messages.length,4);
  assert.equal(companyStaff(restored).counts.advisor,1);
});

test('an advisor hired on the other roster answers for the selected project and respects reservations', t=>{
  const {s,chat}=portfolio(t,true);
  const {employee}=hireBaselineEmployee(s,'advisor');
  s.sat=41;
  swapTitles(s);
  runtime.tab=s.ui.tab;
  s.studioResources[2].cash=s.cash-1200;
  renderAdvisorChat();
  assert.ok(openAdvisorChat());
  advisorChatQuick('budget');
  assert.match(chat.innerHTML,/Roadmap studio can spend \$1.2K/);
  assert.ok(selectAdvisorGame(2));
  sendAdvisorChatMessage('quality');
  assert.match(chat.innerHTML,/Current player satisfaction: 41%/);
  assert.equal(s.otherGame.advisorChat.messages.at(-1).name,employee.name);
  assert.equal(s.gameId,1);
  assert.equal(s.advisorChat.messages.length,2);
});

function book(s,amount,category='Base game sales') {
  s.cash+=amount;
  recordFinance(s,amount,'revenue',category);
}

for (const [kind,day,buckets] of [['week',77,7],['month',84,4],['year',336,12]]) {
  test(kind+' report splits every interval, excludes other income and survives a pending save',t=>{
    const {s}=portfolio(t,true);
    s.d=day-1;
    book(s,60,'Gacha purchases');
    swapTitles(s);
    book(s,35);
    s.d=day-1;
    book(s,5,'Gacha purchases');
    book(s,800,'Other income');
    s.d=day;
    book(s,999); // opening-day sales belong to the next period
    const cash=s.cash;
    const [report]=queueCompletedSalesReports(s);
    assert.equal(report.kind,kind);
    assert.equal(report.total,100);
    assert.equal(report.points.length,buckets);
    const games=reportGames(s,report);
    assert.deepEqual(games.map(g=>[g.name,g.total]),[['Roadmap studio',40],['Blue River',60]]);
    for (const [i,point] of report.points.entries())
      assert.equal(games[0].points[i]+games[1].points[i],point.value);
    const html=salesReportMarkup(report,1,s);
    assert.match(html,/Roadmap studio.*40\.0%.*Blue River.*60\.0%/s);
    assert.match(html,/<rect [^>]*data-sales-game="2"/);
    swapTitles(s);
    assert.equal(salesReportMarkup(report,1,s),html);
    assert.equal(queueCompletedSalesReports(s).length,0);
    assert.equal(s.cash,cash);
    const restored=reload(s);
    assert.deepEqual(reportGames(restored,restored.salesReports.pending[0]),games);
    delete s.finance.gameSalesDays;
    const legacy=reload(s);
    assert.deepEqual(reportGames(legacy,legacy.salesReports.pending[0]),games);
  });
}

test('yearly contributions outlast the transaction cap and missing legacy details are never guessed',t=>{
  const {s}=portfolio(t,true);
  book(s,12.34);
  swapTitles(s);
  book(s,32.10);
  s.d=336;
  for (let i=0;i<1501;i++) {
    s.cash--;
    recordFinance(s,-1,'expense','Payroll');
  }
  const [report]=queueCompletedSalesReports(s);
  assert.equal(report.total,44.44);
  assert.deepEqual(reportGames(reload(s),report).map(g=>g.total),[32.10,12.34]);
  const legacy=structuredClone(s);
  delete legacy.finance.gameSalesDays;
  assert.deepEqual(reportGames(reload(legacy),report).map(g=>g.total),[0,0,44.44]);
  assert.match(salesReportMarkup(report,1,legacy),/Unattributed/);
  const broken=structuredClone(s);
  broken.finance.gameSalesDays[70][2]=-5;
  assert.equal(validFinanceState(broken),false);
  s.d=435;
  book(s,9);
  assert.equal(s.finance.gameSalesDays[70],undefined);
  assert.ok(validFinanceState(s));
});

test('the report includes a title in development without crediting it with sales', t=>{
  const {s}=portfolio(t);
  swapTitles(s);
  s.d=76;
  book(s,80);
  s.d=77;
  const [report]=queueCompletedSalesReports(s);
  assert.match(salesReportMarkup(report,1,s),/Blue River.*In development/);
  assert.deepEqual(reportGames(s,report).map(g=>g.total),[80,0]);
});
