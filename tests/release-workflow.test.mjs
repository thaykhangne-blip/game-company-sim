import { planBeforeCommission, savePlannedRelease } from './helpers/planned-live-work.mjs';
import { legacyFeatureDraft } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime } from '../src/state.js';
import { currentStage } from '../src/development.js';
import { improve as rawImprove } from './legacy-improvement.mjs';
import { stageCatalog, approveDesign } from '../src/design.js';
import { createRosterJob, rosterCatalog, approveRosterStage } from '../src/roster-production.js';
import { work, commissionUpdate as rawCommissionUpdate } from '../src/simulation.js';
import { saveBanner, bannerPlanningStatus, activeBanners } from '../src/banners.js';
import { saveReleasePlan as rawSaveReleasePlan, startReleaseQA, publishReleasePlan, availableReleaseContent, setReleaseBannerChoice, setReleaseBannerLinked } from '../src/release-planning.js';
import { resetRosterForFramework } from '../src/roster-framework.js';
import { load } from '../src/storage.js';
import { gameFixture } from './helpers/game-fixture.mjs';
import { dailySalesDemand, releaseSalesMomentum } from '../src/sales-variation.js';

const commissionUpdate = (...args) => { planBeforeCommission(runtime.S, args[0]); return rawCommissionUpdate(...args); };
const improve = (...args) => { planBeforeCommission(runtime.S, 'improvement'); return rawImprove(...args); };
const saveReleasePlan = (...args) => savePlannedRelease(...args);
const week = state => Math.floor(state.d / 7) + 1;
function develop(state, key) {
  for (let count = 0; state.jobs[key] && !state.jobs[key].releaseReady && count < 100; count++) {
    const job = state.jobs[key], active = currentStage(job);
    assert.ok(active);
    if (!active.stage.approved) {
      const roster = key.startsWith('r:');
      const catalog = roster ? rosterCatalog(job, active.index) : stageCatalog(key, job, active.index);
      const option = catalog.options.find(option => option.cost === 0);
      const result = roster ? approveRosterStage(state, job.itemId, active.index, option.id, 'balanced') :
        approveDesign(state, key, active.index, option.id, 'balanced');
      assert.equal(result.ok, true, result.error);
    }
    state.d += 7; work();
  }
  assert.ok(!state.jobs[key] || state.jobs[key].releaseReady);
}
function qa(state, plan) {
  const result = startReleaseQA(state, plan.id);
  assert.equal(result.ok, true, result.error);
  for (let count = 0; state.jobs['releaseqa:' + plan.id] && count < 100; count++) {
    state.d += 7; work();
  }
  assert.equal(state.jobs['releaseqa:' + plan.id], undefined);
  // QA takes time: banners commissioned before it can expire. Prepare the
  // commercial launch window only AFTER the content quality gate passes.
  for (const id of plan.__testBanners || []) {
    const banner = state.bans.find(entry => entry.id === id);
    if (banner && !banner.startedDay && banner.s <= week(state)) banner.s = week(state) + 1;
  }
  const setup = saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], bannerChoice: plan.__testBanners?.length > 0,
    bannerIds: plan.__testBanners || [], targetWeek: Math.max(week(state), plan.__testWeek || 1) }, plan.id);
  assert.equal(setup.ok, true, setup.error);
}
function draft(state, contentKeys, extra = {}) {
  const result = saveReleasePlan(state, { name: 'Coordinated release', notes: 'New content and fixes.',
    contentKeys, targetWeek: null });
  assert.equal(result.ok, true, result.error);
  // Release configuration is deferred until QA passes.
  Object.defineProperty(result.plan, '__testBanners', { value: extra.bannerIds || [], configurable: true });
  Object.defineProperty(result.plan, '__testWeek', { value: extra.targetWeek ?? week(state), configurable: true });
  return result.plan;
}
function readyHero(state) {
  const item = { id: ++state.iid, t: '5c', r: 5, n: 'Aurora', e: '✦', role: 'Damage',
    type: 'Sword', element: 'Flame', need: 16, cost: 14000, productionCost: 14000, done: 0 };
  state.items.push(item);
  state.jobs['r:' + item.id] = { ...createRosterJob(item), releaseManaged: true };
  develop(state, 'r:' + item.id);
  return item;
}

test('real update work holds effects and rewards until engineer QA and the chosen publication week', t => {
  const { state } = gameFixture(t);
  assert.equal(commissionUpdate('patch'), true);
  const update = state.updates[0], before = { sat: state.sat, points: state.research.points,
    designs: structuredClone(state.designDelivered), releases: state.releases.length };
  develop(state, 'u:' + update.id);
  assert.equal(update.ready, true);
  assert.equal(update.done, false);
  assert.deepEqual({ sat: state.sat, points: state.research.points, designs: state.designDelivered,
    releases: state.releases.length }, before);
  const plan = draft(state, ['u:' + update.id], { targetWeek: week(state) + 3 });
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  qa(state, plan);
  assert.equal(publishReleasePlan(state, plan.id).ok, false, 'QA does not bypass the chosen week');
  state.d = (plan.targetWeek - 1) * 7;
  assert.equal(publishReleasePlan(state, plan.id).ok, true);
  assert.equal(update.done, true);
  assert.equal(state.research.points, before.points + 10);
  assert.equal(state.releases.length, before.releases + 1);
  assert.equal(state.reviews.length, 3);
  const completed = JSON.stringify(state);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  assert.equal(JSON.stringify(state), completed);
});

test('a bundle publishes an improvement and developed hero once while linked banners wait', t => {
  const { state } = gameFixture(t);
  legacyFeatureDraft(state,'Coordinated release');
  const hero = readyHero(state);
  assert.equal(hero.done, 1);
  assert.equal(hero.releasePending, true);
  assert.equal(state.research.points, 0);
  assert.equal(bannerPlanningStatus(state).editable, false, 'banner planning must wait for QA and Yes');
  assert.equal(improve('gameplay'), true);
  develop(state, 'i:gameplay');
  assert.equal(state.q.gameplay, 3, 'finished improvement has not reached players');
  const content = availableReleaseContent(state).filter(content => content.ready);
  const plan = draft(state, content.map(content => content.key), { targetWeek: week(state) + 1 });
  assert.equal(activeBanners(state).length, 0);
  qa(state, plan);
  assert.equal(setReleaseBannerChoice(state, plan.id, true).ok, true);
  assert.equal(bannerPlanningStatus(state).editable, true, 'QA and the Yes choice unlock banner setup');
  hero.bannerTier='limited';
  const supports=[1,2,3].map(()=>({id:++state.iid,n:'Support '+state.iid,t:'4c',r:4,done:1}));
  state.items.push(...supports);
  const banner = saveBanner(state, { kind: 'limited', name: 'Aurora debut', pool: [hero.id,...supports.map(i=>i.id)], s: plan.targetWeek, w: 3 });
  assert.equal(banner.ok, true, banner.error);
  assert.equal(setReleaseBannerLinked(state, plan.id, banner.banner.id, true).ok, true);
  assert.equal(activeBanners(state).length, 0, 'calendar advancement cannot publish roster content');
  assert.equal(publishReleasePlan(state, plan.id).ok, true);
  assert.equal(state.q.gameplay, 4);
  assert.equal(hero.releasePending, false);
  assert.equal(state.research.points, 22);
  assert.equal(state.releases.length, 1, 'one bundle makes one version');
  assert.equal(state.releases[0].contentKeys.length, 2);
  const delivered=state.releases[0];
  assert.equal(delivered.updateKind,'major','a bundled feature release retains its type');
  assert.match(delivered.version,/^\d+\.\d+\.0$/);
  assert.ok(releaseSalesMomentum({d:delivered.day,releases:[delivered]})>=.56,
    'a feature-series release led by a roster item still has a real update-day sales boost');
  const bare={d:delivered.day+1,g:state.g,releases:[]};
  const boosted={...bare,releases:[delivered]};
  assert.ok(dailySalesDemand(boosted)>dailySalesDemand(bare)*1.5,
    'the first full day of real Finance demand must reflect the published version');
  assert.equal(activeBanners(state).length, 1);
  assert.equal(banner.banner.s, week(state), 'delayed publication preserves the banner run');
  assert.equal(banner.banner.w, 3);
});

test('pending release content and QA survive loading without shipping or replaying rewards', t => {
  const { state } = gameFixture(t);
  commissionUpdate('patch'); develop(state, 'u:1');
  const plan = draft(state, ['u:1']);
  assert.equal(startReleaseQA(state, plan.id).ok, true);
  const balance = state.cash;
  assert.equal(load(JSON.stringify(state)), true);
  const restored = runtime.S;
  assert.equal(restored.cash, balance);
  assert.equal(restored.updates[0].done, false);
  assert.equal(restored.research.points, 0);
  restored.d += 7; work();
  assert.equal(restored.releases.length, 0);
  const reloadedPlan = restored.releasePlans.find(entry => entry.id === plan.id);
  assert.equal(saveReleasePlan(restored, { name: reloadedPlan.name, notes: reloadedPlan.notes,
    contentKeys: [...reloadedPlan.contentKeys], bannerChoice: false, targetWeek: week(restored) },
    reloadedPlan.id).ok, true);
  assert.equal(publishReleasePlan(restored, plan.id).ok, true);
  const points = restored.research.points;
  assert.equal(load(JSON.stringify(restored)), true);
  work();
  assert.equal(runtime.S.research.points, points);
  assert.equal(runtime.S.releases.length, 1);
});

test('framework resets make affected release drafts unpublishable and retain a valid save', t => {
  const { state } = gameFixture(t);
  const hero = readyHero(state), plan = draft(state, ['r:' + hero.id]);
  qa(state, plan);
  resetRosterForFramework(state);
  assert.equal(publishReleasePlan(state, plan.id).ok, false);
  assert.equal(state.releases.length, 0);
  assert.equal(state.research.points, 0);
  assert.equal(load(JSON.stringify(state)), true, 'a legitimate reset cannot corrupt its saved release drafts');
});
