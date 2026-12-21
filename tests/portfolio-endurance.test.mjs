import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { startSecondGame } from '../src/game-portfolio.js';
import { swapTitles } from '../src/portfolio-state.js';
import { recordRelease } from '../src/releases.js';
import { recordFinance, annualGameSales, validFinanceState, YEAR_DAYS } from '../src/finance-model.js';
import { queueCompletedSalesReports, acknowledgeSalesReport, reportGames } from '../src/sales-reports.js';
import { splitSave, assembleSave, diffSave, applySaveDelta } from '../src/cloud-sections.js';
import { parseGameSave } from '../src/storage.js';

const json = state => JSON.parse(JSON.stringify(state));
const book = (state, amount, kind, category) => {
  state.cash += amount;
  recordFinance(state, amount, kind, category);
};

// This deterministic ledger/serialization endurance test is intentionally
// separate from real-time UI smoke and MongoDB transport tests.
test('three calendar years of two-title revenue, expenses and cloud deltas reconcile exactly', t => {
  let {state} = gameFixture(t);
  recordRelease(state,{type:'launch',key:'launch',name:state.g.n});
  assert.equal(startSecondGame(state,{n:'Second title',logo:'🌊',col:'#147af0'},true),'');
  state.ph=3;
  recordRelease(state,{type:'launch',key:'launch',name:state.g.n});
  // Begin on a fresh year boundary. Initial hiring transactions stay in year 1.
  state.d=YEAR_DAYS;
  const start=state.d, opening=state.cash;
  let previous=json(state), parts=splitSave(previous);
  let reports=0, saves=0;
  for(let i=0;i<YEAR_DAYS*3;i++) {
    state.d=start+i;
    if(state.gameId!==1) swapTitles(state);
    book(state,100,'revenue','Base game sales');
    book(state,-10,'expense','Payroll');
    swapTitles(state);
    book(state,200,'revenue','Gacha purchases');
    book(state,-20,'expense','Payroll');
    state.d++;
    if(state.d%7===0) {
      const [report]=queueCompletedSalesReports(state);
      const days=report.kind==='year'?YEAR_DAYS:report.kind==='month'?28:7;
      assert.equal(report.total,days*300);
      assert.deepEqual(reportGames(state,report).map(g=>g.total),[days*100,days*200]);
      reports++;
      // Retain one pending result through each monthly cloud sync.
      if(state.d%28!==0) acknowledgeSalesReport(state);
    }
    if(state.d%28===0) {
      if(saves%2===0) swapTitles(state);
      const current=json(state);
      const assembled=applySaveDelta(parts,diffSave(previous,current));
      parts=splitSave(assembled);
      assert.deepEqual(assembleSave(parts),assembled);
      assert.equal(JSON.stringify(assembled),JSON.stringify(current));
      assert.ok(validFinanceState(assembled));
      state=parseGameSave(JSON.stringify(assembled));
      previous=current;
      assert.ok(state.salesReports.pending.length);
      acknowledgeSalesReport(state);
      saves++;
    }
  }
  assert.equal(reports,144);
  assert.equal(saves,36);
  assert.equal(state.cash-opening,270*YEAR_DAYS*3);
  for(let year=2;year<=4;year++)
    assert.deepEqual(annualGameSales(state,year),{
      revenue:300*YEAR_DAYS,byGame:{1:100*YEAR_DAYS,2:200*YEAR_DAYS}
    });
  assert.equal(state.finance.entries.length,1500);
});
