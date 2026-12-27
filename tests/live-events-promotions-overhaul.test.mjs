import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { LIVE_FEATURES, LIVE_FEATURE_GROUPS } from '../src/config.js';
import { LIVE_EVENT_PRESETS } from '../src/live-content-catalog.js';
import { commissionUpdate, live } from '../src/simulation.js';
import { createUpdatePlan, saveReleasePlan, cancelReleasePlan } from '../src/release-planning.js';
import { eventCalendarScreen, openEventSchedule, selectLiveEvent } from '../src/live-events-ui.js';
import { liveScreen, LIVE_TABS } from '../src/live-ui.js';
import { eventRows, eventSchedule, setEventWeek, clearEventWeek,
  assignedFlagships, validFlagshipPackage, proposeAdvisorEventSchedule, applyAdvisorEventSchedule,
  eventAcquisitionBonus, validateEventCalendarState } from '../src/live-event-calendar.js';
import { PROMOTION_PRESETS, quotePromotion, addPromotion, removePromotion, promotionStatus,
  promotionPackOffer, advanceLivePromotions, recommendPromotion, validatePromotionState,
  migratePromotions } from '../src/live-promotions.js';
import { availablePacks, chooseEconomyPack } from '../src/economy-packs.js';
import { load } from '../src/storage.js';

function setupEvents(t) {
  const { state } = gameFixture(t, 3);
  const plan = createUpdatePlan(state, 'Festival patch', 'major');
  assert.equal(plan.ok, true, plan.error);
  assert.equal(commissionUpdate('event', 'headline-story'), true);
  assert.equal(commissionUpdate('event', 'combat'), true);
  assert.equal(commissionUpdate('event', 'login'), true);
  return { state, plan: plan.plan };
}

test('Features organizes 25+ options into collapsible panels with advanced prerequisites', t => {
  const { state } = gameFixture(t);
  assert.ok(LIVE_FEATURES.length >= 24);
  assert.equal(new Set(LIVE_FEATURES.map(feature => feature.id)).size, LIVE_FEATURES.length);
  assert.ok(LIVE_FEATURE_GROUPS.length >= 5);
  assert.ok(LIVE_FEATURES.every(feature => LIVE_FEATURE_GROUPS.some(group => group.id === feature.group)));
  state.ui.liveTab = 'features';
  const html = liveScreen();
  assert.equal((html.match(/data-feature-group="/g) || []).length, LIVE_FEATURE_GROUPS.length);
  assert.doesNotMatch(html,/feature-table/);
  assert.equal((html.match(/data-feature-collection="core"/g)||[]).length,LIVE_FEATURE_GROUPS.length);
  assert.match(html, /data-live-feature="team-loadouts"/);
  assert.match(html, /data-live-feature="challenge-tower"/);
  assert.match(html, /data-live-feature="character-episodes"/);
  assert.doesNotMatch(html, /Seasonal event/);
});

test('only one flagship per version, while multiple general events remain commissionable', t => {
  const { state, plan } = setupEvents(t);
  const flagship = state.updates.find(update => update.presetId === 'headline-story');
  assert.equal(flagship.eventCategory, 'flagship');
  assert.equal(flagship.commissionPlanId, plan.id);
  assert.equal(assignedFlagships(state, plan.id).length, 1);
  const before = JSON.stringify(state);
  assert.equal(commissionUpdate('event', 'world-festival'), false);
  assert.equal(state.updates.length, 3);
  assert.equal(state.cash, JSON.parse(before).cash, 'duplicate flagship cannot spend money');
  assert.match(state.ui.updateError, /one flagship/i);
  assert.equal(commissionUpdate('event', 'exploration'), true);
  assert.equal(state.updates.length, 4);
  assert.equal(LIVE_EVENT_PRESETS.some(preset => preset.category === 'seasonal'), false);
  const key = 'u:' + flagship.id;
  assert.equal(validFlagshipPackage(state, plan.id, [key]), true);
  // Even imported/tampered packages cannot contain two flagship events.
  const invalid = structuredClone(state);
  invalid.updates.push({ id: 99, type: 'event', name: 'Second flagship',
    presetId: 'world-festival', eventCategory: 'flagship', done: false });
  assert.equal(validFlagshipPackage(invalid, plan.id, [key, 'u:99']), false);
});

test('calendar drag target validation and advisor schedule are atomic and survive reloads', t => {
  const { state, plan } = setupEvents(t);
  const ids = state.updates.map(update => update.id);
  const week = Math.floor(state.d / 7) + 1;
  assert.equal(setEventWeek(state, ids[0], week + 3).ok,false,
    'a draft update with no release date must not accept event placement');
  assert.equal(proposeAdvisorEventSchedule(state,plan.id,5),null);
  state.ui.liveTab='events';
  const lockedHtml = eventCalendarScreen(state,'schedule');
  assert.match(lockedHtml,/Set the update release date in Release Planner/);
  assert.doesNotMatch(lockedHtml,/draggable=/);
  plan.targetWeek=week+2; // Model fixture: a confirmed date (normally chosen after QA)
  assert.equal(setEventWeek(state, ids[0], week - 1).ok, false);
  assert.equal(setEventWeek(state, ids[0], week + 53).ok, false);
  assert.equal(setEventWeek(state, ids[0], week + 3).ok, true);
  assert.equal(eventSchedule(state, ids[0]).start, week + 3);
  assert.equal(clearEventWeek(state,ids[0]).ok,true);
  assert.equal(eventSchedule(state, ids[0]).start,null);
  const proposal = proposeAdvisorEventSchedule(state,plan.id,5);
  assert.equal(proposal.proposal.length,3);
  assert.equal(applyAdvisorEventSchedule(state,proposal).ok,true);
  assert.equal(new Set(state.updates.map(update => update.eventStartWeek)).size,3);
  assert.equal(validateEventCalendarState(state),true);
  const tampered = structuredClone(proposal);
  tampered.proposal[1].week = -10;
  const old = state.updates.map(update => update.eventStartWeek);
  assert.equal(applyAdvisorEventSchedule(state,tampered).ok,false);
  assert.deepEqual(state.updates.map(update => update.eventStartWeek),old);
  assert.equal(load(JSON.stringify(state)),true);
  assert.deepEqual(runtime.S.updates.map(update => update.eventStartWeek),old);
  runtime.S.ui.liveTab = 'events';
  assert.doesNotMatch(liveScreen(),/ondragstart=|ondrop=|advisorArrangeLiveEvents/);
  const html=eventCalendarScreen(runtime.S,'schedule');
  assert.match(html,/data-event-calendar-week="/);
  assert.match(html,/ondragstart="startLiveEventDrag/);
  assert.match(html,/ondrop="dropLiveEvent/);
  assert.match(html,/advisorArrangeLiveEvents/);
  assert.doesNotMatch(html,/event-calendar-place|event-calendar-selection|Event to place/,
    'duplicate selector and per-week Place buttons are removed');
});

test('live update event drag, manual placement, and advisor scheduling require a release date', t => {
  const {state,plan}=setupEvents(t);
  const id=state.updates[0].id,week=Math.floor(state.d/7)+1;
  assert.equal(setEventWeek(state,id,week+3).ok,false);
  assert.equal(clearEventWeek(state,id).ok,false);
  assert.equal(proposeAdvisorEventSchedule(state,plan.id,5),null);
  const before=state.updates.map(update=>update.eventStartWeek);
  assert.equal(applyAdvisorEventSchedule(state,{planId:plan.id,proposal:[{updateId:id,week:week+3}]}).ok,false);
  assert.deepEqual(state.updates.map(update=>update.eventStartWeek),before);
  state.ui.liveTab='events';
  let html=eventCalendarScreen(state,'schedule');
  assert.match(html,/Set the update release date in Release Planner/);
  assert.doesNotMatch(html,/event-calendar-place|event-calendar-selection|Event to place/);
  assert.doesNotMatch(html,/aria-label="Schedule selected event in week/);
  assert.doesNotMatch(html,/draggable=/);
  plan.targetWeek=week+2;
  openEventSchedule();
  assert.ok(selectLiveEvent(id));
  html=eventCalendarScreen(state,'schedule');
  assert.doesNotMatch(html,/event-scheduling-lock/);
  assert.match(html,/draggable="true"/);
  assert.match(html,/aria-label="Schedule selected event in week/);
  assert.match(html,/onkeydown="if\(event.target===event.currentTarget/);
  assert.equal(setEventWeek(state,id,week+3).ok,true);
  assert.equal(clearEventWeek(state,id).ok,true);
  assert.ok(proposeAdvisorEventSchedule(state,plan.id,5));
  plan.targetWeek=null;
  assert.equal(setEventWeek(state,id,week+3).ok,false);
});

test('published, properly scheduled events affect acquisition only while active', t => {
  const { state, plan } = setupEvents(t);
  const now = Math.floor(state.d / 7) + 1, id = state.updates[0].id;
  plan.targetWeek=now+1;
  assert.equal(setEventWeek(state,id,now + 2).ok,true);
  state.updates[0].done = true;
  plan.status = 'published';
  plan.publishedWeek = now;
  assert.equal(eventAcquisitionBonus(state),0);
  state.d += 14;
  assert.ok(eventAcquisitionBonus(state) >= .04);
  state.d += 35;
  assert.equal(eventAcquisitionBonus(state),0);
  assert.equal(eventSchedule(state,id).locked,true);
  assert.equal(setEventWeek(state,id,now + 8).ok,false);
});

test('Promotions require a valid release, budget and enabled pack; advisor can suggest', t => {
  const { state } = gameFixture(t);
  const pack = state.economyPacks.packs[0];
  const noPlan = quotePromotion(state,{planId:1,presetId:'discount',packId:pack.id});
  assert.equal(noPlan.ok,false);
  const plan = createUpdatePlan(state,'Revenue week','major');
  assert.equal(plan.ok,true);
  const id = plan.plan.id, now = Math.floor(state.d / 7)+1;
  const proposal = recommendPromotion(state,id,5);
  assert.ok(proposal);
  const before = state.cash;
  const result = addPromotion(state,{planId:id,presetId:'discount',packId:pack.id,level:1,startWeek:now});
  assert.equal(result.ok,true,result.error);
  assert.ok(state.cash < before);
  assert.equal(quotePromotion(state,{planId:id,presetId:'bonus',packId:pack.id,level:1,startWeek:now}).ok,false);
  assert.equal(validatePromotionState(state),true);
  const after = state.cash;
  const active = state.livePromotions[0];
  assert.equal(removePromotion(state,active.id).ok,true);
  assert.equal(state.cash,before);
  assert.equal(removePromotion(state,active.id).ok,false);
  assert.equal(state.cash,before);
  assert.equal(state.livePromotions.length,0);
  assert.equal(after < before,true);
});

test('published promotions modify real pack prices, bonuses and stop at end week', t => {
  const { state } = gameFixture(t);
  const plan = createUpdatePlan(state,'Special offer','major').plan;
  const start = Math.floor(state.d / 7)+1;
  const pack = state.economyPacks.packs[1];
  assert.equal(addPromotion(state,{planId:plan.id,presetId:'discount',packId:pack.id,level:1,startWeek:start}).ok,true);
  assert.equal(promotionStatus(state,state.livePromotions[0]),'scheduled');
  assert.equal(promotionPackOffer(state,pack).priceCents,pack.priceCents);
  plan.status = 'published';
  plan.publishedWeek = start;
  assert.equal(promotionStatus(state,state.livePromotions[0]),'active');
  const adjusted = availablePacks(state,state.gacha.cost).find(p => p.id === pack.id);
  assert.equal(adjusted.priceCents,399,'the discount changes the purchase price of a real shop offer');
  assert.equal(adjusted.promotionActive,true);
  const starter = state.economyPacks.packs[0];
  assert.equal(promotionPackOffer(state,starter).priceCents,starter.priceCents,
    'promotions target only their chosen pack');
  state.d += 14;
  assert.equal(promotionStatus(state,state.livePromotions[0]),'ended');
  assert.equal(promotionPackOffer(state,pack).priceCents,pack.priceCents);
  assert.equal(validatePromotionState(state),true);
});

test('discounts on starter packs lower actual shopping thresholds', t => {
  const { state } = gameFixture(t);
  const plan = createUpdatePlan(state,'Starter discounts','major').plan;
  const week = Math.floor(state.d / 7) + 1, starter = state.economyPacks.packs[0];
  assert.equal(addPromotion(state,{planId:plan.id,presetId:'discount',packId:starter.id,
    level:1,startWeek:week}).ok,true);
  plan.status = 'published'; plan.publishedWeek = week;
  const offer = availablePacks(state,state.gacha.cost).find(pack => pack.id === starter.id);
  assert.equal(offer.priceCents,79,'a 20% discount on a 99-cent pack is not rounded back up to full price');
  const selected = chooseEconomyPack(state,{ budgetCents:90,shortage:160,
    pullCost:state.gacha.cost,access:state.gacha.access,profileId:'casual' });
  assert.equal(selected.id,starter.id,'players can actually buy the discounted offer');
  assert.equal(selected.priceCents,79);
});

test('community offers raise satisfaction just once and do not create artificial revenue', t => {
  const { state } = gameFixture(t);
  const plan = createUpdatePlan(state,'Thanks','major').plan;
  const week = Math.floor(state.d / 7)+1;
  const result = addPromotion(state,{planId:plan.id,presetId:'community',level:2,startWeek:week});
  assert.equal(result.ok,true,result.error);
  const before = state.sat, cash = state.cash;
  assert.deepEqual(advanceLivePromotions(state),[],'unpublished promotions do not activate');
  plan.status = 'published'; plan.publishedWeek = week;
  const activated = advanceLivePromotions(state);
  assert.equal(activated.length,1);
  assert.equal(state.sat,before + 3);
  assert.equal(state.cash,cash,'offers do not mint fake game sales');
  assert.deepEqual(advanceLivePromotions(state),[]);
  assert.equal(state.sat,before + 3);
  assert.equal(load(JSON.stringify(state)),false,'an incomplete synthetic published plan is not accepted as a real release');
});

test('cancelling an unpublished release refunds all promotions exactly once', t => {
  const { state } = gameFixture(t);
  const plan = createUpdatePlan(state,'Cancelled sale','major').plan;
  const now = Math.floor(state.d / 7) + 1, cash = state.cash;
  const pack = state.economyPacks.packs[1];
  assert.equal(addPromotion(state,{planId:plan.id,presetId:'discount',packId:pack.id,level:1,startWeek:now}).ok,true);
  assert.equal(addPromotion(state,{planId:plan.id,presetId:'community',level:1,startWeek:now}).ok,true);
  assert.equal(state.livePromotions.length,2);
  assert.ok(state.cash < cash);
  assert.equal(cancelReleasePlan(state,plan.id).ok,true);
  assert.equal(state.cash,cash);
  assert.equal(state.livePromotions.length,0);
  assert.equal(cancelReleasePlan(state,plan.id).ok,false);
  assert.equal(state.cash,cash);
});

test('Promotion tab renders offers and stored campaigns without modifying state', t => {
  const { state } = gameFixture(t);
  const plan = createUpdatePlan(state,'Special week','major').plan;
  state.ui.liveTab = 'promotions';
  const before = JSON.stringify(state);
  const html = liveScreen();
  assert.match(html,/data-live-category="promotions"/);
  assert.match(html,/data-live-shop="true"/);
  assert.match(html,/openShopDiscount\('starter'\)/);
  assert.match(html,/Promotion schedule/);
  assert.doesNotMatch(html,/Additional promotional campaigns|data-detail-key="live:campaigns"/);
  assert.doesNotMatch(html,/data-promotion-type=|createLivePromotion\(/);
  assert.doesNotMatch(html,/Bonus currency package|Special value bundle|Player appreciation rewards/);
  assert.match(html,/advisorCreatePromotion/);
  assert.deepEqual(LIVE_TABS.find(([id]) => id === 'promotions'),['promotions','Promotion']);
  assert.equal(JSON.stringify(state),before);
  assert.equal(plan.id,1);
});

test('Old bonus and goodwill campaigns remain visible and removable in the schedule without restoring the cards', t => {
  const { state } = gameFixture(t);
  const plan = createUpdatePlan(state,'Legacy campaigns','major').plan;
  const startWeek=Math.max(Math.floor(state.d/7)+1,plan.targetWeek||0);
  const pack=state.economyPacks.packs.find(item=>item.enabled);
  assert.ok(pack);
  const bonus=addPromotion(state,{planId:plan.id,presetId:'bonus',
    packId:pack.id,level:1,startWeek});
  const goodwill=addPromotion(state,{planId:plan.id,presetId:'community',
    level:1,startWeek});
  assert.equal(bonus.ok,true,bonus.error);
  assert.equal(goodwill.ok,true,goodwill.error);
  state.ui.liveTab='promotions';
  const before=JSON.stringify(state);
  const html=liveScreen();
  assert.match(html,/Promotion schedule/);
  assert.match(html,/Bonus currency package/);
  assert.match(html,/Player appreciation rewards/);
  assert.match(html,new RegExp('data-promotion-id="'+bonus.promotion.id+'"'));
  assert.match(html,new RegExp('data-promotion-id="'+goodwill.promotion.id+'"'));
  assert.match(html,/Remove and refund/);
  assert.doesNotMatch(html,/Additional promotional campaigns|data-promotion-type=|createLivePromotion\(/);
  assert.equal(JSON.stringify(state),before,'displaying saved campaigns must not alter state');
});

test('low-skill promotion advice meets commercial major scope or reports no eligible paid offer',t=>{
  const {state}=gameFixture(t);
  const major=createUpdatePlan(state,'Major release','major','major').plan;
  const before=JSON.stringify(state);
  const proposal=recommendPromotion(state,major.id,1);
  assert.ok(proposal);
  assert.equal(proposal.presetId,'discount');
  assert.equal(JSON.stringify(state),before,'advice never charges or commissions');
  state.gacha.access='Earned only';
  assert.equal(recommendPromotion(state,major.id,1),null,'a goodwill campaign does not satisfy major commercial scope');
  state.gacha.access='Earned and purchased';
  assert.equal(addPromotion(state,proposal).ok,true);
  assert.equal(recommendPromotion(state,major.id,1).presetId,'community','extra goodwill remains available after the required commercial offer');
});

test('timed offers can be scheduled in post-production without removing a required major offer',t=>{
  const {state}=gameFixture(t);
  const plan=createUpdatePlan(state,'Festival','major','minor').plan;
  plan.versionBump='major';
  plan.status='ready';
  plan.qa.status='passed';
  const pack=state.economyPacks.packs[0],week=Math.floor(state.d/7)+1;
  const offer=startWeek=>addPromotion(state,{planId:plan.id,presetId:'discount',packId:pack.id,level:1,startWeek});
  const first=offer(week);
  assert.ok(first.ok,first.error);
  const before=structuredClone(state);
  assert.equal(removePromotion(state,first.promotion.id).ok,false);
  assert.deepEqual(state,before);
  const second=offer(week+3);
  assert.ok(second.ok,second.error);
  assert.equal(removePromotion(state,first.promotion.id).ok,true);
  assert.deepEqual(state.livePromotions.map(p=>p.id),[second.promotion.id]);
});
