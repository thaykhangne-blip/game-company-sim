import { planBeforeCommission, savePlannedRelease } from './helpers/planned-live-work.mjs';
import { liveScreen, liveOverview } from '../src/live-ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP } from '../src/config.js';
import { runtime, wk } from '../src/state.js';
import { beginProd, currentStage, toPost, stagedJob, avgQ, launchGame } from '../src/development.js';
import { improve as rawImprove } from './legacy-improvement.mjs';
import { stageCatalog, approveDesign, releaseDesigns } from '../src/design.js';
import { stageEditStatus } from '../src/stage-edit.js';
import { saveGacha } from '../src/gacha.js';
import { commission as rawCommission } from '../src/roster.js';
import { rosterCatalog, approveRosterStage, completeRosterJob } from '../src/roster-production.js';
import { work, live, week, commissionUpdate as rawCommissionUpdate } from '../src/simulation.js';
import { completeReleaseContent, completeReleaseQA, saveReleasePlan as rawSaveReleasePlan, startReleaseQA, publishReleasePlan,
  availableReleaseContent, releaseReadiness } from '../src/release-planning.js';
import { finishStageTest, finishReleaseQATest, qualitySummary, qualityJobReady, rosterComposition } from '../src/quality.js';
import { quoteMarketingCampaign, marketingLaunchPlayers } from '../src/marketing.js';
import { selectMarketingCampaign } from '../src/marketing-ui.js';
import { stageView, developmentScreen } from '../src/ui.js';
import { initialLaunchRelease } from '../src/releases.js';
import { load } from '../src/storage.js';
import { gameFixture } from './helpers/game-fixture.mjs';

const commissionUpdate = (...args) => { planBeforeCommission(runtime.S, args[0]); return rawCommissionUpdate(...args); };
const commission = (...args) => { planBeforeCommission(runtime.S, 'roster'); return rawCommission(...args); };
const improve = (...args) => { planBeforeCommission(runtime.S, 'improvement'); return rawImprove(...args); };
const saveReleasePlan = (...args) => savePlannedRelease(...args);
function approveCurrent(state, key, priority = 'balanced') {
  const job = state.jobs[key], active = job?.stages && currentStage(job);
  if (!active || active.stage.approved) return;
  const roster = key.startsWith('r:');
  const catalog = roster ? rosterCatalog(job, active.index) : stageCatalog(key, job, active.index);
  const option = catalog.options.find(option => option.cost === 0) || catalog.options[0];
  const result = roster ? approveRosterStage(state, job.itemId, active.index, option.id, priority) :
    approveDesign(state, key, active.index, option.id, priority);
  assert.equal(result.ok, true, result.error);
}

function develop(state, key) {
  for (let attempt = 0; state.jobs[key] && !state.jobs[key].releaseReady && attempt < 200; attempt++) {
    approveCurrent(state, key);
    state.d += 7; work();
  }
  assert.ok(!state.jobs[key] || state.jobs[key].releaseReady, key + ' must finish with bounded repair work');
}

function chooseFailingSeed(state, key, index) {
  for (let seed = 0; seed < 2000; seed++) {
    const copy = structuredClone(state), job = copy.jobs[key];
    copy.rs = seed;
    job.prog = index === -1 ? job.need : job.stages.slice(0, index + 1).reduce((sum, stage) => sum + stage.need, 0);
    const result = index === -1 ? finishReleaseQATest(copy, Number(key.slice(10))) : finishStageTest(copy, key, index);
    if (result.status === 'rework') { state.rs = seed; return; }
  }
  assert.fail('The deterministic fixture must exercise a failed quality gate.');
}

function readyMember(state, id = 1) {
  const item = { id, t: '5c', r: 5, n: 'Launch hero ' + id, e: '⭐', pw: 70, done: 1,
    role: 'Damage', element: 'Flame', type: 'Sword', quality: { visuals: 60, identity: 60, combat: 60, polish: 60 } };
  state.items.push(item); state.iid = Math.max(state.iid, id); return item;
}

function finishReleaseSetup(state, plan) {
  const result = saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], bannerChoice: false,
    targetWeek: Math.floor(state.d / 7) + 1 }, plan.id);
  assert.equal(result.ok, true, result.error);
}
function draft(state, keys) {
  const result = saveReleasePlan(state, { name: 'Quality checked update', notes: 'Verified repairs and new content.',
    contentKeys: keys, targetWeek: null });
  assert.equal(result.ok, true, result.error);
  return result.plan;
}

test('new user-created production, roster, gacha, launch QA, improvement and update jobs opt into quality gates', t => {
  const { state, fields } = gameFixture(t, 0);
  state.q = {};
  beginProd();
  assert.equal(state.ph, 1);
  assert.equal(Object.keys(state.jobs).length, ASP.length);
  assert.ok(Object.values(state.jobs).every(job => job.qualityManaged === true));
  for (const [key, value] of Object.entries({ '#gc': 'Crystals', '#ga': 'Earned and purchased', '#gp': '160',
    '#gr': '.8', '#gm': '5', '#gh': '90', '#gf': '50' })) fields.set(key, { value });
  fields.set('#gy', { checked: true });
  state.gacha = null;
  saveGacha();
  assert.equal(state.jobs.gacha.qualityManaged, true);
  for (const [key, value] of Object.entries({ '#rn': 'Commissioned hero', '#rc': '0', '#rr': 'Damage',
    '#rt': 'Sword', '#rs': 'Heroic', '#rl': 'A playable hero.', '#re': 'Flame' })) fields.set(key, { value });
  commission('4c');
  assert.equal(state.jobs['r:1'].qualityManaged, true);
  state.items[0].done = 1;
  state.items.push(...Array.from({length:3},(_,i)=>({id:i+2,t:'5c',r:5,n:'Five '+i,done:1})),
    ...Array.from({length:4},(_,i)=>({id:i+5,t:'4c',r:4,n:'Four '+i,done:1})));
  state.jobs = {};
  state.q = Object.fromEntries(ASP.map(([key]) => [key, 3]));
  assert.equal(toPost(),true);
  assert.equal(state.jobs.qa.qualityManaged, true);
  state.ph = 3;
  planBeforeCommission(state,'improvement');
  assert.equal(commissionUpdate('patch'), true);
  assert.equal(state.jobs['u:1'].qualityManaged, true);
  assert.equal(improve('gameplay'), true);
  assert.equal(state.jobs['i:gameplay'].qualityManaged, true);
});

test('real weekly work tests its captured stage boundary, preserves progress on failure and keeps completed stages locked', t => {
  const { state } = gameFixture(t, 0);
  state.inv = Object.fromEntries(ASP.map(([key]) => [key, key === 'gameplay' ? 1 : 0]));
  state.q = {};
  beginProd();
  approveCurrent(state, 'a:gameplay', 'fast-delivery');
  const job = state.jobs['a:gameplay'], stage = job.stages[0];
  chooseFailingSeed(state, 'a:gameplay', 0);
  const oldNeed = job.need, oldBoundary = stage.need, cash = state.cash;
  state.d += 7; work();
  assert.equal(stage.qualityTest.status, 'rework');
  assert.equal(job.prog, oldBoundary, 'work stops at the stage boundary before repair time is added');
  assert.ok(Math.abs(job.need - oldNeed - stage.qualityTest.reworkWork) < 1e-8);
  assert.equal(state.q.gameplay, undefined);
  assert.equal(state.cash, cash);
  assert.equal(currentStage(job).index, 0);
  assert.match(stageView(job, 'aspect:gameplay'), /Findings · repairs in progress/);
  state.d += 7; work();
  assert.equal(stage.qualityTest.status, 'passed');
  assert.equal(currentStage(job).index, 1);
  assert.equal(stageEditStatus(job, 0).editable, false);
  const stable = structuredClone(state);
  assert.equal(approveDesign(state, 'a:gameplay', 0, 'turn-based', 'player-care').ok, false);
  assert.deepEqual(state, stable);
  develop(state, 'a:gameplay');
  assert.equal(state.q.gameplay, 1.5);
  assert.equal(qualitySummary(state).history.length, 5);
  assert.ok(qualitySummary(state).history.every(report => report.status === 'passed'));
});

test('revising a failed live stage retains repair work and delays delivery without a second quality charge', t => {
  const { state } = gameFixture(t);
  state.research.unlocked.events=true;
  commissionUpdate('event');
  approveCurrent(state, 'u:1', 'fast-delivery');
  const job = state.jobs['u:1'];
  chooseFailingSeed(state, 'u:1', 0);
  work();
  const failed = job.stages[0], oldNeed = job.need, progress = job.prog, cash = state.cash;
  assert.equal(failed.qualityTest.status, 'rework');
  const catalog = stageCatalog('u:1', job, 0);
  const alternative = catalog.options.find(option => option.id !== failed.design.optionId);
  const revised = approveDesign(state, 'u:1', 0, alternative.id, 'player-care');
  assert.equal(revised.ok, true, revised.error);
  assert.ok(job.need >= oldNeed + revised.quote.reworkWork);
  assert.equal(job.prog, progress);
  assert.equal(state.cash, cash - revised.quote.cost);
  const paid = state.cash;
  develop(state, 'u:1');
  assert.equal(state.cash, paid, 'testing and repair do not add an undisclosed invoice');
  assert.equal(state.updates[0].done, false, 'finished development still waits for publication');
  assert.equal(state.research.points, 0);
  assert.equal(job.stages[0].qualityTest.history[0].status, 'passed');
  assert.equal(qualityJobReady(job), true);
});

test('new managed content cannot bypass testing through direct completion helpers at exact full progress', t => {
  const { state, fields } = gameFixture(t, 1);
  for (const [key, value] of Object.entries({ '#rn': 'Unchecked hero', '#rc': '0', '#rr': 'Damage',
    '#rt': 'Sword', '#rs': 'Heroic', '#rl': '', '#re': 'Flame' })) fields.set(key, { value });
  commission('4c');
  const job = state.jobs['r:1'];
  job.stages.forEach(stage => { stage.approved = true; });
  job.prog = job.need;
  assert.equal(completeRosterJob(state, 'r:1'), null);
  assert.equal(state.items[0].done, 0);
  state.ph = 3; job.releaseManaged = true;
  assert.equal(completeReleaseContent(state, 'r:1', job), false);
  assert.equal(releaseDesigns(state, 'r:1', job), 0);
  assert.equal(state.releases.length, 0);
});

test('failed publication QA remains blocked across save/reload and publishes once after actual repair work', t => {
  const { state } = gameFixture(t);
  commissionUpdate('patch'); develop(state, 'u:1');
  const plan = draft(state, ['u:1']);
  assert.equal(startReleaseQA(state, plan.id).ok, true);
  const job = state.jobs['releaseqa:' + plan.id];
  assert.equal(job.qualityManaged, true);
  job.prog = job.need;
  assert.equal(completeReleaseQA(state, plan.id).ok, false, 'direct completion cannot skip its test');
  job.prog = 0;
  chooseFailingSeed(state, 'releaseqa:' + plan.id, -1);
  state.d += 7; work();
  assert.equal(job.qualityTest.status, 'rework');
  assert.equal(releaseReadiness(state, plan).qa.need, job.need);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  assert.equal(state.research.points, 0);
  const balance = state.cash, repair = structuredClone(job.qualityTest);
  assert.equal(load(JSON.stringify(state)), true);
  const restored = runtime.S, restoredPlan = restored.releasePlans.find(entry => entry.id === plan.id);
  assert.deepEqual(restored.jobs['releaseqa:' + plan.id].qualityTest, repair);
  assert.equal(restored.cash, balance);
  assert.equal(publishReleasePlan(restored, plan.id).ok, false);
  restored.d += 7; work();
  assert.equal(restored.jobs['releaseqa:' + plan.id], undefined);
  assert.equal(restoredPlan.qa.quality.status, 'passed');
  assert.equal(restoredPlan.qa.quality.roll, repair.roll);
  finishReleaseSetup(restored, restoredPlan);
  assert.equal(publishReleasePlan(restored, plan.id).ok, true);
  assert.equal(restored.research.points, 10);
  assert.equal(restored.releases.length, 1);
  const published = JSON.stringify(restored);
  work(); assert.equal(publishReleasePlan(restored, plan.id).ok, false);
  assert.equal(JSON.stringify(restored), published);
});

test('old active stages and completed QA retain original work, outcomes and launch reach on load', t => {
  const { state } = gameFixture(t, 1);
  const job = state.jobs['a:gameplay'] = stagedJob('gameplay', 20, 'Legacy gameplay');
  approveCurrent(state, 'a:gameplay');
  job.prog = 1;
  const savedNeed = job.need, savedCash = state.cash;
  assert.equal(load(JSON.stringify(state)), true);
  const restored = runtime.S, oldJob = restored.jobs['a:gameplay'];
  assert.equal(oldJob.qualityManaged, undefined);
  work();
  assert.equal(oldJob.need, savedNeed);
  assert.equal(oldJob.stages[0].qualityTest, undefined);
  assert.equal(restored.cash, savedCash);
  assert.equal(qualitySummary(restored).tested, 0);
  restored.jobs = {};
  for (let id = 1; id <= 8; id++) { const item = readyMember(restored, id); if (id > 3) { item.t = '4c'; item.r = 4; } }
  Object.assign(restored, { ph: 2, qa: 1, mk: 2, lw: wk() });
  restored.bans = [{ id: 1, kind: 'standard', name: 'Launch Standard pool',
    pool: [1], item: 1, s: restored.lw, w: null, rate: .8 }];
  const expected = 1000 + 8000 + avgQ() * 1500;
  assert.equal(launchGame(), true);
  assert.equal(restored.mau, expected);
  assert.equal(restored.marketingCampaign, undefined);
});

test('completed update and release QA history are validated atomically during import', t => {
  const { state } = gameFixture(t);
  commissionUpdate('patch'); develop(state, 'u:1');
  const plan = draft(state, ['u:1']);
  startReleaseQA(state, plan.id);
  for (let attempt = 0; state.jobs['releaseqa:' + plan.id] && attempt < 10; attempt++) { state.d += 7; work(); }
  finishReleaseSetup(state, plan);
  assert.equal(publishReleasePlan(state, plan.id).ok, true);
  assert.ok(state.updates[0].production.stages[0].qualityTest);
  const before = structuredClone(state), corrupted = structuredClone(state);
  corrupted.updates[0].production.stages[0].qualityTest.roll = -1;
  assert.equal(load(JSON.stringify(corrupted)), false);
  assert.equal(runtime.S, state);
  assert.deepEqual(state, before);
  const missingGate = structuredClone(state);
  delete missingGate.releasePlans[0].qa.quality;
  assert.equal(load(JSON.stringify(missingGate)), false);
  assert.deepEqual(state, before);
  const uncheckedBoundary = structuredClone(state);
  uncheckedBoundary.updates.push({ id: 98, type: 'patch', name: 'Unchecked imported patch', done: false, bonus: 3 });
  uncheckedBoundary.jobs['u:98'] = { need: 10, prog: 10, qualityManaged: true, releaseManaged: true, roles: [],
    lb: 'Unchecked imported patch', stages: [{ name: 'Verification', role: 'eng', need: 10, baseNeed: 10, approved: true }] };
  assert.equal(load(JSON.stringify(uncheckedBoundary)), true,
    'recoverable final QA omissions are accepted without automatically passing quality');
  assert.equal(qualityJobReady(runtime.S.jobs['u:98']), false);
  assert.equal(completeReleaseContent(runtime.S, 'u:98', runtime.S.jobs['u:98']), false,
    'missing quality still cannot bypass the publication gate');
  runtime.S.d += 7;
  work();
  assert.ok(runtime.S.jobs['u:98'].stages[0].qualityTest,
    'the next tick runs the missed final quality test');
  assert.equal(load(JSON.stringify(state)), true, 'restoring a known-good save remains supported');
  assert.deepEqual(state, before);
  delete uncheckedBoundary.jobs['u:98'].qualityManaged;
  assert.equal(load(JSON.stringify(uncheckedBoundary)), true, 'legacy unmarked completed work keeps its original rules');
});

test('the committed campaign is charged once and its quoted reach is used by the actual launch', t => {
  const { state } = gameFixture(t, 2);
  state.g.genre = 'Fantasy RPG';
  for (let id = 1; id <= 8; id++) { const item = readyMember(state, id); if (id > 3) { item.t = '4c'; item.r = 4; } }
  state.qa = 1; state.lw = wk();
  state.bans = [{ id: 1, kind: 'standard', name: 'Launch Standard pool',
    pool: [1], item: 1, s: state.lw, w: null, rate: .8 }];
  const quote = quoteMarketingCampaign(state, 'community'), cash = state.cash;
  assert.equal(selectMarketingCampaign('community'), true);
  assert.equal(state.cash, cash - quote.cost);
  assert.equal(selectMarketingCampaign('showcase'), false);
  assert.equal(marketingLaunchPlayers(state), quote.reach);
  const expected = 1000 + quote.reach + avgQ() * 1500;
  assert.equal(launchGame(), true);
  assert.equal(state.mau, expected);
  assert.equal(state.research.points, 40);
  assert.equal(state.releases.length, 1);
  assert.equal(state.cash, cash - quote.cost);
  assert.equal(launchGame(), false);
  assert.equal(state.releases.length, 1);
  runtime.S.ui.devTab = 'overview';
  runtime.S.ui.liveTab = 'overview';
  assert.match(liveOverview(state), /Live performance/);
  assert.match(developmentScreen(), /Launch-a-Game archive/);
});

test('a modest live studio sustains three gated releases while salaries, retention and purchases keep running', t => {
  const { state } = gameFixture(t);
  Object.assign(state, { d: 70, cash: 100000, mau: 5000, st: { des: 1, art: 1, eng: 1, cm: 1 } });
  const hero = readyMember(state);
  state.bans = [{ id: 1, kind: 'standard', name: 'Core lineup', pool: [hero.id], item: hero.id, s: wk(), w: null, rate: .8 }];
  state.bid = 1;
  initialLaunchRelease(state);
  let currentPlan = null, completed = 0;
  for (let elapsed = 0; completed < 3 && elapsed < 365; elapsed++) {
    if (!currentPlan && !Object.keys(state.jobs).some(key => key.startsWith('u:'))) assert.equal(commissionUpdate('patch'), true);
    for (const key of Object.keys(state.jobs)) approveCurrent(state, key);
    state.d++; live();
    if (state.d % 7 === 0) week();
    assert.equal(state.over, 0, 'the studio must be able to pay its active operating costs');
    const ready = availableReleaseContent(state).filter(content => content.ready && content.reservedBy === null);
    if (!currentPlan && ready.length) {
      currentPlan = draft(state, ready.map(content => content.key));
      assert.equal(startReleaseQA(state, currentPlan.id).ok, true);
    }
    if (currentPlan && releaseReadiness(state, currentPlan).qaPassed && currentPlan.bannerChoice === null)
      finishReleaseSetup(state, currentPlan);
    if (currentPlan && releaseReadiness(state, currentPlan).ready) {
      assert.equal(publishReleasePlan(state, currentPlan.id).ok, true);
      currentPlan = null; completed++;
    }
  }
  assert.equal(completed, 3);
  assert.equal(state.releases.length, 4);
  assert.equal(state.research.points, 70);
  assert.ok(state.cash > 0 && state.mau > 0);
  assert.ok(state.hist.length >= 3);
  assert.ok(state.playerEconomy.history.length > 7);
  assert.ok(qualitySummary(state).passed >= 12);
  assert.equal(rosterComposition(state).demandMultiplier, 1);
  const points = state.research.points, releases = state.releases.length;
  assert.equal(load(JSON.stringify(state)), true);
  work();
  assert.equal(runtime.S.research.points, points);
  assert.equal(runtime.S.releases.length, releases);
});
