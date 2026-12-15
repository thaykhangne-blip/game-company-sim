import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { ceoOfficeScreen } from '../src/ceo-office-ui.js';
import { CEO_TABS, selectTab, selectCEOTab, normalizeNavigation } from '../src/navigation.js';
import { motionViewKey } from '../src/motion.js';

test('CEO subtabs stay within their allowed phase and old saves default to Overview',t=>{
  const {state}=gameFixture(t,0);
  assert.deepEqual(CEO_TABS.map(([id])=>id),['overview','performance','reviews','decisions']);
  assert.equal(selectCEOTab('performance'),false);
  assert.equal(selectCEOTab('reviews'),false);
  assert.equal(selectCEOTab('__proto__'),false);
  assert.equal(selectCEOTab('decisions'),true);
  assert.match(ceoOfficeScreen(),/data-ceo-office-section="decisions"/);
  const nav=ceoOfficeScreen();
  assert.doesNotMatch(nav,/onclick="selectCEOTab\('performance'\)"/);
  assert.doesNotMatch(nav,/onclick="selectCEOTab\('reviews'\)"/);
  state.ui.ceoTab='garbage';
  normalizeNavigation(state);
  assert.equal(state.ui.ceoTab,'overview');
  assert.match(ceoOfficeScreen(),/data-ceo-office-section="overview"/);
});

test('CEO subtab navigation survives save/load and animates as a separate workspace',t=>{
  const {state}=gameFixture(t,3);
  selectTab('ceo');
  const before={cash:state.cash,day:state.d,satisfaction:state.sat};
  assert.equal(selectCEOTab('reviews'),true);
  assert.equal(state.ui.ceoTab,'reviews');
  assert.notEqual(motionViewKey('ceo',{ceoTab:'overview'}),motionViewKey('ceo',state.ui));
  assert.match(ceoOfficeScreen(),/aria-current="page">Post-release reviews/);
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(runtime.S.ui.ceoTab,'reviews');
  assert.equal(selectCEOTab('overview'),true);
  assert.equal(runtime.S.ui.ceoTab,'overview');
  assert.equal(selectCEOTab('not-a-tab'),false);
  assert.equal(runtime.S.ui.ceoTab,'overview');
  assert.deepEqual({cash:runtime.S.cash,day:runtime.S.d,satisfaction:runtime.S.sat},before,
    'changing CEO subtabs never modifies the simulation');
});

test('manager approvals remain discoverable in the CEO Decisions tab',t=>{
  const {state}=gameFixture(t,3);
  state.ui.ceoTab='overview';
  state.departmentAutomation ||= {requests:[]};
  state.departmentAutomation.requests ||= [];
  state.departmentAutomation.requests.push({id:999,status:'pending'});
  const before=JSON.stringify(state);
  const html=ceoOfficeScreen();
  assert.match(html,/aria-label="Decisions: 1 manager approval pending"/);
  assert.match(html,/<span class="pending-design-mark" aria-hidden="true">!<\/span>/);
  assert.doesNotMatch(html,/data-ceo-manager-approvals/,
    'pending manager queue is not duplicated on Overview');
  assert.equal(JSON.stringify(state),before,'navigation badge is read-only');
});

test('post-release review has a coherent surface and still shows approved-versus-delivered table',t=>{
  const {state}=gameFixture(t,3);
  state.releasePlans=[{id:201,status:'published',version:'3.2.0',
    publishedDay:state.d,publishedWeek:Math.floor(state.d/7)+1,
    originalTargetWeek:Math.floor(state.d/7),qa:{status:'passed'},
    polishScore:67,satisfactionGain:2.94,delayCount:1,
    contents:[{type:'feature',key:'u:1'}]}];
  state.ui.ceoTab='reviews';
  const before=JSON.stringify(state);
  const html=ceoOfficeScreen();
  assert.match(html,/data-ceo-office-section="reviews"/);
  assert.match(html,/data-executive-release-reviews/);
  assert.match(html,/3\.2\.0/);
  assert.match(html,/ceo-release-review-body/);
  assert.match(html,/Approved/);
  assert.match(html,/Delivered/);
  assert.match(html,/Release QA/);
  assert.doesNotMatch(html,/data-ceo-live-overview|ceo-company-overview/);
  assert.equal(JSON.stringify(state),before,'review is only a snapshot');
  const css=readFileSync(new URL('../src/studio-os.css',import.meta.url),'utf8');
  const pattern=/(#main \.ceo-office-content \.ceo-release-review-body \.staff-table-scroll)\{([^}]+)\}/;
  const [,selector,rule]=css.match(pattern)||[];
  assert.ok(selector,'review table has a scoped surface override');
  assert.match(rule,/background:var\(--ui-surface-raised\)/);
  assert.match(rule,/max-height:none/);
  assert.match(css,/#main \.ceo-office-content \.ceo-release-review-body \.staff-table\{/);
  assert.match(css,/#main \.ceo-office-content \.ceo-release-reviews \.ceo-release-review\{/);
});
