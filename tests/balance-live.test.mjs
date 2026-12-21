import { developmentCost } from '../src/development-costs.js';
import { legacyFeatureDraft, planBeforeCommission, savePlannedRelease } from './helpers/planned-live-work.mjs';
import { baseSalesFactor } from './helpers/sales-expectations.mjs';
import { mc } from '../src/ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP, C, MON, RO, UPDATE_TYPES } from '../src/config.js';
import { runtime, init, wk } from '../src/state.js';
import { hire, pay, setMk, launchGame, currentStage } from '../src/development.js';
import { tick, live, commissionUpdate as rawCommissionUpdate } from '../src/simulation.js';
import { stageCatalog, approveDesign } from '../src/design.js';
import { saveBanner } from '../src/banners.js';
import { setEventWeek } from '../src/live-event-calendar.js';
import { unlockResearch } from '../src/research.js';
import { RELEASE_REWARDS } from '../src/releases.js';
import { setReleaseBannerLinked, startReleaseQA, publishReleasePlan } from '../src/release-planning.js';
import { SPENDING_PROFILES } from '../src/player-economy.js';
import { save, load } from '../src/storage.js';
import { resetCashFeedback } from '../src/cash-feedback.js';

function commissionUpdate(type) {
  if(type==='event') legacyFeatureDraft(runtime.S,'Event');
  else planBeforeCommission(runtime.S,type);
  return rawCommissionUpdate(type);
}
const saveReleasePlan = (...args) => savePlannedRelease(...args);
const close = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= Math.max(1e-7, Math.abs(expected) * 1e-10),
  `${label}: ${actual} should equal ${expected}`);

function fixture(t) {
  const originalRuntime = { ...runtime };
  const originals = ['document', 'matchMedia', 'localStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const fields = new Map(['#main', '#top', '#side', '#wrap', '#nav', '#feed', '#hint', '#md'].map(key =>
    [key, { innerHTML: '', hidden: false, style: {} }]));
  const stored = new Map();
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    hidden: false, activeElement: null, querySelector: selector => fields.get(selector) ?? null,
    querySelectorAll: () => [], documentElement: { style: { setProperty() {} }, setAttribute() {} }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, value) => stored.set(key, value), getItem: key => stored.get(key) ?? null
  } });
  init();
  Object.assign(runtime.S, {
    rs: 1234,
    // This is a constrained post-production runway, after prior development
    // spending. It deliberately tests a much smaller reserve than a new game.
    cash: 250000,
    g: { n: 'Sustained live studio', logo: '⭐', genre: 'Fantasy RPG', mon: 1, col: '#7c5cff' },
    ph: 2, qa: 1, mk: null, lw: 1,
    q: Object.fromEntries(ASP.map(([key]) => [key, 3])),
    inv: Object.fromEntries(ASP.map(([key]) => [key, 1])),
    framework: { roles: ['Damage', 'Support'], elements: ['Flame', 'Tide'], types: ['Sword', 'Bow'], functions: ['Damage', 'Support'] },
    gacha: { currency: 'Crystals', access: 'Earned and purchased', cost: 160,
      rate: .8, mid: 5.1, pity: 90, featured: 50, carry: true, featuredGuarantee: true },
    items: ['4c', '5c', '4w', '5w'].map((type, index) => ({
      id: index + 1, t: type, r: RO[type][1], n: 'Released roster ' + (index + 1),
      e: type.endsWith('w') ? '⚔️' : '✦', done: 1, pw: 70,
      role: index % 2 ? 'Support' : 'Damage', type: index % 2 ? 'Bow' : 'Sword',
      ...(type.endsWith('c') ? { element: index % 2 ? 'Tide' : 'Flame' } : {}),
      quality: { visuals: 60, identity: 60, combat: 60, polish: 60 }
    })).concat(Array.from({ length: 6 }, (_, index) => ({
      ...(index<2?{bannerTier:'limited'}:{}),
      id: index + 5, t: index < 2 ? '5c' : '4c', r: index < 2 ? 5 : 4,
      n: 'Launch character ' + (index + 5), e: '✦', done: 1, pw: 70,
      role: index % 2 ? 'Support' : 'Damage', type: 'Sword', element: 'Flame',
      quality: { visuals: 60, identity: 60, combat: 60, polish: 60 }
    }))), iid: 10
  });
  runtime.tab = 'dev'; runtime.modalOpen = false; runtime.speed = 0; runtime.timer = null;
  resetCashFeedback();
  t.after(() => {
    clearInterval(runtime.timer); resetCashFeedback(); Object.assign(runtime, originalRuntime);
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  for (const role of ['des', 'art', 'eng', 'cm']) {
    hire(role, 1); hire(role, 1);
    assert.equal(runtime.S.st[role], 2);
  }
  const banner = saveBanner(runtime.S, { kind: 'standard', name: 'Permanent starting roster',
    pool: [1, 2, 3, 4], s: 1, w: null });
  assert.equal(banner.ok, true, banner.error);
  setMk(0);
  assert.equal(runtime.S.mk, 0);
  assert.equal(launchGame(), true);
  runtime.modalOpen = false;
  assert.equal(runtime.S.research.points, RELEASE_REWARDS.launch);
  assert.equal(unlockResearch(runtime.S, 'events').ok, true);
  return { stored };
}

function operatingState(state) {
  const keys = ['d', 'cash', 'mau', 'sat', 'drev', 'bannerRevenue', 'wr', 'lr', 'lc', 'hist',
    'jobs', 'bans', 'research', 'releases', 'reviews', 'reviewKeys', 'playerEconomy', 'gachaPulls',
    'staff', 'st', 'quality', 'lastProcessedWeek', 'rs'];
  return structuredClone(Object.fromEntries(keys.map(key => [key, state[key]])));
}

for(const promote of [false,true]) test('four planned releases with payroll and QA ' +
  (promote?'and paid event banners':'without event banners'), t => {
  const { stored } = fixture(t);
  const opening = { cash: runtime.S.cash, players: runtime.S.mau, day: runtime.S.d };
  close(opening.cash, 250000 - 8 * C.fee - C.bannerCost, 'recruitment and launch banner are genuinely paid');
  const purchaseCapPerPlayer = SPENDING_PROFILES.reduce((sum, profile) => sum + profile.share * profile.weeklyBudgetCap, 0);
  const totals = { revenue: 0, purchaseRevenue: 0, payroll: 0, salaries: 0, serverCosts: 0, commissions: 0, weeks: 0, days: 0 };
  let minimumCash = opening.cash;
  const releaseRows = [];

  function runDay() {
    const state = runtime.S, before = { day: state.d, cash: state.cash, players: state.mau,
      satisfaction: state.sat, spendingFactor: baseSalesFactor({...state,d:state.d+1}) };
    tick();
    if(runtime.modalOpen && (state.pendingResultId || state.salesReports.pending.length)) mc(0);
    assert.equal(runtime.S, state);
    assert.equal(state.d, before.day + 1, 'the real simulation clock advances exactly one day');
    assert.equal(runtime.modalOpen, false, 'the scenario must not stall behind bankruptcy or an unexpected modal');
    assert.equal(state.over, 0);
    for (const key of ['cash', 'mau', 'sat', 'drev', 'bannerRevenue', 'wr']) assert.ok(Number.isFinite(state[key]), key + ' remains finite');
    assert.ok(state.cash > 0 && state.cash < 20000000, 'cash remains solvent and within a broad runaway-money bound');
    assert.ok(state.mau > 0 && state.mau < opening.players * 20, 'the population remains positive and bounded');
    assert.ok(state.sat >= 0 && state.sat <= 100);
    const economy = state.playerEconomy.lastReport, pulls = state.gachaPulls.lastReport;
    assert.equal(economy.day, state.d);
    assert.equal(pulls.day, state.d);
    assert.equal(pulls.sample.pulls, economy.samplePulls, 'every funded sample pull resolves once');
    close(state.bannerRevenue, economy.revenue, 'paid banner revenue is actual currency/ticket purchasing');
    close(pulls.revenue, economy.revenue, 'pull reporting does not manufacture extra revenue');
    assert.ok(economy.revenue <= before.players * purchaseCapPerPlayer + 1e-6, 'purchases stay within saved seven-day profile allowances');
    const baseRevenue = before.players * .15 * MON[state.g.mon][1] * (.6 + before.satisfaction / 125) *
      before.spendingFactor;
    close(state.drev, baseRevenue + economy.revenue, 'baseline and paid purchase revenue are each counted once');
    const weekly = state.d % 7 === 0, cost = weekly ? state.lc : 0;
    close(state.cash, before.cash + state.drev - cost, 'daily cash reconciles with sales and the weekly invoice');
    if (weekly) {
      close(cost, pay(), 'the weekly invoice uses real current payroll, hosting and service costs');
      assert.ok(cost >= 8 * C.sal);
      totals.weeks++;
      totals.payroll += cost;
      totals.salaries += 8 * C.sal;
      totals.serverCosts += cost - 8 * C.sal;
    }
    totals.revenue += state.drev;
    totals.purchaseRevenue += economy.revenue;
    totals.days++;
    minimumCash = Math.min(minimumCash, state.cash);
    assert.ok(totals.days <= 420, 'four releases and retention must not become an endless development loop');
  }

  function waitFor(predicate, label, limit = 98) {
    let days = 0;
    while (!predicate()) {
      assert.ok(days++ < limit, label + ' completes within a generous repair-work allowance');
      runDay();
    }
  }

  for (const [index, type] of ['patch', 'event', 'patch', 'event'].entries()) {
    let state = runtime.S;
    const pointsBefore = state.research.points, cashBefore = state.cash, startDay = state.d;
    assert.equal(commissionUpdate(type), true);
    const commissionCost = developmentCost(state, UPDATE_TYPES[type].cost);
    totals.commissions += commissionCost;
    close(state.cash, cashBefore - commissionCost, 'the configured update commission is paid once');
    minimumCash = Math.min(minimumCash, state.cash);
    const updateId = state.updates.at(-1).id, key = 'u:' + updateId;
    const drafted = saveReleasePlan(state, { name: 'Planned ' + type + ' ' + (index + 1),
      notes: 'A tested update for the continuing live game.', contentKeys: [key], targetWeek: null });
    assert.equal(drafted.ok, true, drafted.error);
    const planId = drafted.plan.id;
    assert.equal(publishReleasePlan(state, planId).ok, false);
    assert.equal(startReleaseQA(state, planId).ok, false, 'unfinished development cannot skip into release QA');
    while (!state.updates.find(update => update.id === updateId).ready) {
      assert.ok(state.d - startDay < 98, 'development finishes despite bounded test repairs');
      const job = state.jobs[key], active = currentStage(job);
      assert.ok(active, 'unfinished update retains an active production stage');
      if (!active.stage.approved) {
        const option = stageCatalog(key, job, active.index).options.find(option => option.cost === 0);
        const beforeApproval = state.cash;
        const approval = approveDesign(state, key, active.index, option.id, 'balanced');
        assert.equal(approval.ok, true, approval.error);
        assert.equal(state.cash, beforeApproval, 'free baseline approval stays free even when QA later adds repairs');
      }
      runDay();
    }
    assert.equal(state.research.points, pointsBefore, 'developed content has not awarded publication research');
    const qa = startReleaseQA(state, planId);
    assert.equal(qa.ok, true, qa.error);
    waitFor(() => !runtime.S.jobs['releaseqa:' + planId], 'release QA', 35);
    state = runtime.S;
    const scheduled = saveReleasePlan(state, { name: drafted.plan.name, notes: drafted.plan.notes,
      contentKeys: [...drafted.plan.contentKeys], bannerChoice: promote && type==='event', autoPublish: false, targetWeek: Math.max(wk()+1,drafted.plan.minimumReleaseWeek||0) }, planId);
    assert.equal(scheduled.ok, true, scheduled.error);
    if(promote && type==='event'){
      const beforeFee=state.cash;
      const banner=saveBanner(state,{kind:'limited',name:'Festival '+index,pool:[index===1?5:6,1,7,8],
        s:scheduled.plan.targetWeek,w:3});
      assert.ok(banner.ok,banner.error);
      const linked=setReleaseBannerLinked(state,planId,banner.banner.id,true);
      assert.ok(linked.ok,linked.error);
      close(beforeFee-state.cash,C.bannerCost,'each event commissions one paid limited lineup');
      totals.commissions+=C.bannerCost;
    }
    if (type === 'event') assert.equal(
      setEventWeek(state, updateId, scheduled.plan.targetWeek).ok, true,
      'post-QA event must be explicitly placed on the calendar');
    waitFor(() => wk() >= runtime.S.releasePlans.find(plan => plan.id === planId).targetWeek, 'scheduled release date');
    state = runtime.S;
    assert.equal(state.research.points, pointsBefore, 'QA completion does not award research');
    const published = publishReleasePlan(state, planId);
    assert.equal(published.ok, true, published.error);
    assert.equal(state.research.points, pointsBefore + RELEASE_REWARDS[type]);
    assert.equal(state.updates.find(update => update.id === updateId).done, true);
    assert.equal(state.releasePlans.find(plan => plan.id === planId).status, 'published');
    assert.ok(state.d - startDay <= 98, 'an entire release stays within fourteen weeks, including repairs');
    const afterPublication = operatingState(state);
    assert.equal(publishReleasePlan(state, planId).ok, false);
    assert.deepEqual(operatingState(state), afterPublication, 'publishing a version twice cannot repeat its reward or effects');
    releaseRows.push({ day: state.d, players: state.mau, cash: state.cash, type });

    if (index === 1) {
      assert.equal(save({ force: true }), true);
      const saved = stored.get('gachaTycoon080'), before = operatingState(state);
      // Preview one actual next tick, reload the preceding save, and continue
      // through the same tick once in the measured scenario.
      tick();
      const uninterrupted = operatingState(runtime.S);
      assert.equal(load(saved), true);
      assert.deepEqual(operatingState(runtime.S), before, 'loading neither pays payroll nor completes production or pulls');
      runDay();
      assert.deepEqual(operatingState(runtime.S), uninterrupted, 'saved RNG, funds, outcomes and release history continue exactly');
      const processed = operatingState(runtime.S);
      live(); live();
      assert.deepEqual(operatingState(runtime.S), processed, 'repeated processing of one live day cannot add sales, pulls or progression');
    }
  }

  const atLastRelease = runtime.S.mau;
  for (let day = 0; day < 28; day++) runDay();
  const state = runtime.S;
  const awarded = RELEASE_REWARDS.launch + 2 * RELEASE_REWARDS.patch + 2 * RELEASE_REWARDS.event;
  assert.equal(state.releases.length, 5, 'one initial launch plus four actual published bundles');
  assert.equal(new Set(state.releases.map(release => release.key)).size, 5);
  assert.equal(state.research.earned, awarded);
  assert.equal(state.research.points, awarded - 20, 'only the event-development unlock spends research in this scenario');
  assert.equal(state.releasePlans.filter(plan => plan.status === 'published').length, 4);
  assert.equal(state.updates.filter(update => update.done).length, 4);
  assert.ok(state.reviews.length >= 5);
  assert.equal(totals.weeks, Math.floor(state.d / 7) - Math.floor(opening.day / 7));
  close(totals.salaries, totals.weeks * 8 * C.sal, 'eight baseline salaries are paid once per elapsed weekly cycle');
  assert.ok(totals.serverCosts > 0 && totals.purchaseRevenue > 0);
  close(state.playerEconomy.totals.revenue, totals.purchaseRevenue, 'economy purchase history reconciles across save continuation');
  close(state.gachaPulls.totals.revenue, totals.purchaseRevenue, 'outcome reports do not charge wallets again');
  close(state.cash, opening.cash - totals.commissions + totals.revenue - totals.payroll, 'the complete run closes its cash ledger');
  assert.ok(minimumCash > 0, 'a well-managed studio remains solvent through four releases');
  assert.ok(state.cash > 0, 'revenue and spending support continued operations, not a free win');
  const retention=state.mau/atLastRelease;
  if(promote)assert.ok(retention>=.75 && retention<=1.5,'four-week retention with paid events stays within a broad stable-population band');
  else assert.ok(retention>.65 && retention<.75,'shallow event releases alone lose more than a quarter of the audience');
  assert.ok(state.sat >= 35, 'routine balanced releases do not collapse satisfaction');
  t.diagnostic(JSON.stringify({ releaseDays: releaseRows.map(row => row.day), days: totals.days,
    retention, minimumCash: Math.round(minimumCash), endingCash: Math.round(state.cash), players: Math.round(state.mau),
    satisfaction: Number(state.sat.toFixed(2)), purchaseRevenue: Math.round(totals.purchaseRevenue),
    payroll: Math.round(totals.payroll), researchEarned: state.research.earned }));
});
