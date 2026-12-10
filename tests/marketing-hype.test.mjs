import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { migrateStaffState } from '../src/studio-staff.js';
import { runtime } from '../src/state.js';
import { DEVELOPMENT_TABS, selectDevelopmentTab, selectLiveTab } from '../src/navigation.js';
import { developmentScreen } from '../src/ui.js';
import { liveScreen } from '../src/live-ui.js';
import { marketingActivityScreen, startMarketingCampaign } from '../src/marketing-activity-ui.js';
import { MARKETING_ACTIVITIES, initialMarketingActivities, marketingActivitiesStatus,
  quoteMarketingActivity, startMarketingActivity, advanceMarketingActivities,
  validMarketingActivities, hypeDemandMultiplier, marketingHype, releaseMarketingStatus } from '../src/marketing-activities.js';
import { createUpdatePlan, releaseReadiness, startReleaseQA } from '../src/release-planning.js';
import { pendingDecision } from '../src/pending-decision.js';
import { liveProjectReadiness } from '../src/live-project-readiness.js';
import { releasePlannerScreen } from '../src/release-planning-ui.js';
import { publishStudioPost, decaySocialPublicity, launchSocialReach,
  liveSocialAcquisition } from '../src/social-publicity.js';
import { load, save, describeInvalidGameState } from '../src/storage.js';
import { live, week } from '../src/simulation.js';

test('starting a live release marketing campaign is save-safe at advanced game days', t => {
  const {state,stored}=gameFixture(t,3);
  state.d=136;
  const result=createUpdatePlan(state,'Marketing save safety','major','minor',
    Math.floor(state.d/7)+9);
  assert.equal(result.ok,true,result.error);
  const before=JSON.stringify(state);
  assert.equal(load(before),true,'pre-campaign release draft is structurally valid');
  assert.equal(save({force:true}),true,'baseline persisted');
  const previous=stored.get('gachaTycoon080');
  const campaign=startMarketingActivity(runtime.S,'dev-diary');
  assert.equal(campaign.ok,true,campaign.error);
  assert.equal(campaign.entry.planId,result.plan.id);
  assert.equal(load(JSON.stringify(runtime.S)),true,
    'a just-started linked marketing activity must remain a valid save');
  assert.equal(save({force:true}),true,'campaign state saves without recovery protection');
  assert.equal(runtime.saveProtection,null);
  assert.notEqual(stored.get('gachaTycoon080'),previous);
  runtime.S.d=campaign.entry.endDay;
  advanceMarketingActivities(runtime.S);
  assert.equal(load(JSON.stringify(runtime.S)),true,'finished campaign stays valid');
  assert.equal(save({force:true}),true);
});

test('bad transient memory cannot overwrite a valid browser save or trigger recovery', t => {
  const {state,stored}=gameFixture(t,3);
  assert.equal(save({force:true}),true);
  const previous=stored.get('gachaTycoon080');
  state.marketingActivities={version:1,nextId:1,lastDay:state.d,history:[
    {id:1,type:'dev-diary',day:state.d,endDay:state.d+999,
      phase:3,cost:5000,gain:8,delivered:0}]};
  runtime.speed=1;
  assert.equal(save({force:true}),false);
  assert.equal(runtime.speed,0,'prevent further unsaved simulation time');
  assert.equal(stored.get('gachaTycoon080'),previous);
  assert.equal(runtime.saveProtection,null,'only persisted storage failures start Save recovery');
  assert.match(runtime.saveValidationError?.message||'',/Marketing Campaigns/);
  assert.match(describeInvalidGameState(state),/Marketing Campaigns/);
  state.marketingActivities=initialMarketingActivities();
  assert.equal(save({force:true}),true,'a corrected state can retry autosave');
  assert.equal(runtime.saveValidationError,null);
});

test('week 86 marketing progression does not invalidate an autosave', t => {
  const {state}=gameFixture(t,3);
  state.d=595; // User-reported failure point: Year 2, Week 86.
  state.lastProcessedWeek=85;
  migrateStaffState(state);
  state.staff.lastWeek=85; // Only the current week should be processed.
  const planned=createUpdatePlan(state,'Midgame content','major','minor',95);
  assert.equal(planned.ok,true,planned.error);
  const started=startMarketingActivity(state,'dev-diary');
  assert.equal(started.ok,true,started.error);
  assert.equal(validMarketingActivities(state),true);
  assert.equal(save({force:true}),true,'a campaign linked to a midgame release saves immediately');
  const before=runtime.saveProtection;
  week();
  assert.equal(validMarketingActivities(state),true,'marketing history remains valid after weekly processing');
  assert.equal(save({force:true}),true,'weekly simulation state remains serializable and valid');
  assert.equal(runtime.saveProtection,before,'no save recovery triggered by weekly marketing');
  assert.equal(load(JSON.stringify(state)),true,'weekly marketing save can be reloaded');
});

test('new releases require one completed linked campaign while legacy plans remain compatible', t => {
  const { state } = gameFixture(t, 3);
  const plan = createUpdatePlan(state, 'Community update', 'major', 'minor',
    Math.floor(state.d / 7) + 9).plan;
  assert.equal(plan.marketingRequired, true);
  assert.equal(releaseMarketingStatus(state, plan).ready, false);
  assert.doesNotMatch(releasePlannerScreen(), /data-release-marketing=|<b>Release Marketing<\/b>/,
    'Marketing requirement remains in the Marketing ring, not a duplicate planner panel');
  assert.equal(liveProjectReadiness(state).tiles.find(tile => tile.id === 'marketing').percent, 0);
  const legacy = { id: 999, status: 'draft' };
  assert.equal(releaseMarketingStatus(state, legacy).ready, true);

  const campaign = startMarketingActivity(state, 'dev-diary');
  assert.equal(campaign.ok, true);
  assert.equal(campaign.entry.planId, plan.id);
  assert.equal(releaseMarketingStatus(state, plan).ready, false);
  state.d += 5;
  advanceMarketingActivities(state);
  assert.ok(releaseMarketingStatus(state, plan).percent > 0);
  assert.ok(releaseMarketingStatus(state, plan).percent < 100);
  assert.equal(validMarketingActivities(state), true);
  state.d = campaign.entry.endDay;
  advanceMarketingActivities(state);
  assert.equal(releaseMarketingStatus(state, plan).percent, 100);
  assert.equal(releaseMarketingStatus(state, plan).ready, true);
  assert.equal(releaseReadiness(state, plan).marketingReady, true);
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(releaseMarketingStatus(runtime.S, runtime.S.releasePlans[0]).ready, true);
});

test('Release QA is denied without the release marketing milestone', t => {
  const { state } = gameFixture(t, 3);
  const plan = createUpdatePlan(state, 'Repair season', 'hotfix').plan;
  state.liveHealth = {version:1,lastDay:state.d,nextId:2,issues:
    [{id:1,type:'crashes',severity:1,introducedDay:0,observedDay:0}]};
  const issue = state.liveHealth.issues[0];
  plan.bugFixIds = [issue.id];
  state.jobs['bugfix:1'] = {need:24,prog:24,roles:['eng'],lb:'Fix',releaseManaged:true};
  assert.equal(releaseReadiness(state,plan).contentReady,true);
  assert.equal(releaseReadiness(state,plan).marketingReady,false);
  assert.equal(pendingDecision(state)?.kind,'release-marketing');
  assert.equal(startReleaseQA(state,plan.id).ok,false);
  const campaign = startMarketingActivity(state,'dev-diary');
  assert.equal(campaign.ok,true);
  assert.notEqual(pendingDecision(state)?.kind,'release-marketing',
    'time may advance during marketing production');
  state.d = campaign.entry.endDay;
  advanceMarketingActivities(state);
  assert.equal(pendingDecision(state)?.kind,'release-qa');
  assert.equal(startReleaseQA(state,plan.id).ok,true);
});

test('marketing is accessible in Development throughout prelaunch and Live Operations after launch', t => {
  const { state } = gameFixture(t, 0);
  assert.ok(DEVELOPMENT_TABS.some(([id]) => id === 'marketing'));
  for (const phase of [0, 1, 2]) {
    state.ph = phase;
    selectDevelopmentTab('marketing');
    assert.equal(state.ui.devTab, 'marketing');
    const html = developmentScreen();
    assert.match(html, /data-marketing-hype="true"/);
    assert.match(html, /data-marketing-activity="dev-diary"/);
    assert.match(html, /Marketing/);
  }
  state.ph = 3;
  selectDevelopmentTab('marketing');
  assert.equal(state.ui.liveTab, 'marketing');
  assert.equal(runtime.tab, 'live');
  selectLiveTab('marketing');
  assert.match(liveScreen(), /aria-current="page" onclick="selectLiveTab\('marketing'\)"/);
  assert.match(liveScreen(), /data-marketing-hype="true"/);
  assert.match(liveScreen(), /Version reveal livestream/);
});

test('marketing activities have phase rules, real costs, cooldowns, active slots and finance entries', t => {
  const { state } = gameFixture(t, 0);
  const cash = state.cash, ledgerCount = state.finance.entries.length;
  assert.equal(quoteMarketingActivity(state, 'cinematic-trailer').ok, false);
  assert.equal(quoteMarketingActivity(state, 'preregistration').ok, true);
  const first = startMarketingActivity(state, 'preregistration');
  assert.ok(first.ok);
  assert.equal(state.cash, cash - first.activity.cost);
  assert.equal(state.finance.entries.length, ledgerCount + 1);
  assert.ok(first.gain > 0);
  assert.equal(marketingActivitiesStatus(state).active.length, 1);
  assert.equal(startMarketingActivity(state, 'preregistration').ok, false);
  assert.equal(state.cash, cash - first.activity.cost, 'no repeated charge on rejected campaign');
  const second = startMarketingActivity(state, 'dev-diary');
  assert.ok(second.ok);
  assert.equal(marketingActivitiesStatus(state).active.length, 2);
  assert.equal(startMarketingActivity(state, 'studio-reveal').ok, false);
  assert.ok(validMarketingActivities(state));
});

test('public hype fades on inactive days but running campaigns sustain it without infinite boosts', t => {
  const { state } = gameFixture(t, 0);
  assert.equal(marketingHype(state), 0);
  startMarketingActivity(state, 'studio-reveal');
  const starting = marketingHype(state);
  assert.equal(starting, 0, 'no one-time hype on campaign creation');
  state.d += 1;
  decaySocialPublicity(state);
  const afterDecay = marketingHype(state);
  advanceMarketingActivities(state);
  assert.ok(marketingHype(state) > afterDecay, 'campaign work builds hype every day');
  const firstDay = marketingHype(state);
  const progress = marketingActivitiesStatus(state).active[0];
  assert.equal(progress.progress, 10);
  assert.ok(progress.delivered > 0 && progress.delivered < progress.gain);
  advanceMarketingActivities(state);
  assert.equal(marketingHype(state), firstDay, 'daily campaign effect is not duplicated');
  for (let i = 0; i < 9; i++) {
    state.d++;
    decaySocialPublicity(state);
    advanceMarketingActivities(state);
  }
  const peak = marketingHype(state);
  assert.ok(peak > firstDay, 'hype grew throughout production');
  assert.equal(marketingActivitiesStatus(state).active.length, 0);
  for (let i = 0; i < 20; i++) {
    state.d++;
    decaySocialPublicity(state);
    advanceMarketingActivities(state);
  }
  const faded = marketingHype(state);
  assert.ok(faded < peak, 'hype fades once campaigns end');
  assert.equal(marketingActivitiesStatus(state).active.length, 0);
  assert.ok(MARKETING_ACTIVITIES.length >= 10, 'a varied marketing catalog is available');
});

test('Social posts and campaigns share hype; launch and live outcomes respond within bounds', t => {
  const { state } = gameFixture(t, 0);
  const originalLaunch = launchSocialReach(state);
  const originalDemand = hypeDemandMultiplier(state);
  startMarketingActivity(state, 'studio-reveal');
  state.d++;
  advanceMarketingActivities(state);
  const campaignHype = marketingHype(state);
  assert.ok(campaignHype > 0);
  const post = publishStudioPost(state, 'hype');
  assert.ok(post.ok);
  assert.ok(marketingHype(state) > campaignHype);
  assert.ok(launchSocialReach(state) > originalLaunch);
  assert.ok(hypeDemandMultiplier(state) > originalDemand);
  assert.ok(hypeDemandMultiplier(state) <= 1.18);
  state.ph = 3;
  state.mau = 50000;
  const discovery = liveSocialAcquisition(state);
  assert.ok(discovery > 0);
  assert.ok(discovery < 1000, 'hype cannot create unbounded new players');
  assert.equal(state.marketingActivities.history.length, 1);
});

test('active marketing campaigns and hype survive save/load; older saves migrate with no free rewards', t => {
  const { state } = gameFixture(t, 1);
  const result = startMarketingActivity(state, 'gameplay-teaser');
  assert.equal(result.ok, true);
  const earned = marketingHype(state), cost = state.cash;
  const original = JSON.stringify(state);
  assert.equal(load(original), true);
  assert.equal(marketingHype(runtime.S), earned);
  assert.equal(runtime.S.cash, cost);
  assert.equal(runtime.S.marketingActivities.history.length, 1);
  assert.equal(startMarketingCampaign('gameplay-teaser'), false);
  assert.equal(runtime.S.cash, cost);
  const old = JSON.parse(original);
  delete old.marketingActivities;
  assert.equal(load(JSON.stringify(old)), true);
  assert.deepEqual(runtime.S.marketingActivities, initialMarketingActivities());
  assert.equal(marketingHype(runtime.S), earned, 'legacy Social hype is retained');
  assert.equal(runtime.S.cash, cost, 'migration never recharges campaigns');
});

test('hype affects genuine live revenue and player acquisition without creating free cash', t => {
  const { state } = gameFixture(t, 3);
  state.d = 70;
  const low = structuredClone(state), high = structuredClone(state);
  low.socialPublicity.hype = 0;
  high.socialPublicity.hype = 85;
  runtime.S = low;
  live();
  const lowSales = low.drev, lowPlayers = low.mau;
  runtime.S = high;
  live();
  assert.ok(high.drev > lowSales, 'marketing hype improves simulated paid activity');
  assert.ok(high.mau > lowPlayers, 'marketing hype increases player discovery');
  const lowRecorded = low.finance.entries.filter(entry => entry.kind === 'revenue' &&
    entry.day === low.d).reduce((sum, entry) => sum + entry.amount, 0);
  const highRecorded = high.finance.entries.filter(entry => entry.kind === 'revenue' &&
    entry.day === high.d).reduce((sum, entry) => sum + entry.amount, 0);
  assert.ok(Math.abs(lowRecorded - low.drev) < .02);
  assert.ok(Math.abs(highRecorded - high.drev) < .02);
});


test('major 2.0 and 3.0 updates require their own completed marketing campaign',t=>{
  const {state}=gameFixture(t,3);
  const major=createUpdatePlan(state,'Major expansion 2.0','major','major',
    Math.floor(state.d/7)+12);
  assert.equal(major.ok,true,major.error);
  const plan=major.plan;
  assert.equal(plan.marketingRequired,true);
  assert.equal(releaseMarketingStatus(state,plan).required,true);
  assert.equal(releaseReadiness(state,plan).marketingReady,false);
  assert.doesNotMatch(releasePlannerScreen(),/data-release-marketing-required="/,
    "marketing requirement remains enforced without a redundant planner prompt");
  // Saves created before the marketing flag existed still require an x.0
  // campaign; already-published versions remain untouched.
  delete plan.marketingRequired;
  assert.equal(releaseMarketingStatus(state,plan).required,true);
  assert.equal(releaseMarketingStatus(state,plan).ready,false);
  assert.equal(load(JSON.stringify(state)),true,'legacy major planning saves remain valid');
  const restored=runtime.S.releasePlans.find(row=>row.id===plan.id);
  assert.equal(releaseMarketingStatus(runtime.S,restored).ready,false);
  const campaign=startMarketingActivity(runtime.S,'dev-diary');
  assert.equal(campaign.ok,true);
  assert.equal(campaign.entry.planId,restored.id);
  assert.equal(releaseMarketingStatus(runtime.S,restored).ready,false,
    'starting a campaign is not completing it');
  runtime.S.d=campaign.entry.endDay;
  advanceMarketingActivities(runtime.S);
  assert.equal(releaseMarketingStatus(runtime.S,restored).ready,true);
  assert.equal(releaseReadiness(runtime.S,restored).marketingReady,true);
});


test('historical minor hotfix updates never require marketing, even if flagged by an older save',t=>{
  const {state}=gameFixture(t,3);
  const minor=createUpdatePlan(state,'Old maintenance patch','hotfix','minor',
    Math.floor(state.d/7)+8);
  assert.equal(minor.ok,true,minor.error);
  assert.equal(minor.plan.marketingRequired,true,'older save shape may still carry this flag');
  assert.equal(releaseMarketingStatus(state,minor.plan).required,false);
  assert.equal(releaseMarketingStatus(state,minor.plan).ready,true);
  assert.equal(releaseReadiness(state,minor.plan).marketingReady,true);
  assert.doesNotMatch(releasePlannerScreen(),/data-release-marketing-required="/,
    'a legacy hotfix must not show an unnecessary Marketing task');
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(releaseMarketingStatus(runtime.S,runtime.S.releasePlans[0]).required,false);
});
