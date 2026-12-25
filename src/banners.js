import { launchBannerOrder } from './launch-roster.js';
import { projectCash } from './company-resources.js';
import { C, ASP, RO } from './config.js';
import { recordFinance } from './finance-model.js';
import { pendingReleasePlan, releaseReadiness } from './release-planning.js';
import { rerunForecast } from './banner-reruns.js';
import { characterBannerTier } from './character-banner-tier.js';

const BANNER_TYPES = [
  { id: 'standard', name: 'Standard banner', persistent: true, multiMember: true, itemKind: 'any',
    defaultWeeks: null, minWeeks: null, maxWeeks: null,
    description: 'A persistent pool of finished characters and weapons that can run alongside other banner types.' },
  { id: 'limited', name: 'Limited banner', persistent: false, multiMember: true, itemKind: 'character',
    defaultWeeks: 3, minWeeks: 1, maxWeeks: 12,
    description: 'Feature one Limited or Special 5-star and three 4-star characters.' },
  { id: 'weapon', name: 'Weapon banner', persistent: false, multiMember: false, itemKind: 'weapon',
    defaultWeeks: 3, minWeeks: 1, maxWeeks: 12,
    description: 'Feature a Limited 5-star weapon. A second new or rerun weapon banner is optional per update.' },
  { id: 'beginner', name: 'Beginner banner', persistent: false, multiMember: true, itemKind: 'any',
    defaultWeeks: 3, minWeeks: 1, maxWeeks: 12,
    description: 'Choose a pool of finished characters and weapons for a timed beginner banner.' }
];

const EPSILON = 1e-8;
const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const positiveInteger = value => Number.isSafeInteger(value) && value > 0;
const bannersOf = state => Array.isArray(state?.bans) ? state.bans : [];
const itemsOf = state => Array.isArray(state?.items) ? state.items : [];
const currentWeek = state => Math.floor(Math.max(0, Number.isFinite(state?.d) ? state.d : 0) / 7) + 1;
const typeOf = kind => typeof kind === 'string' ? BANNER_TYPES.find(type => type.id === kind) : undefined;
const validRate = rate => Number.isFinite(rate) && rate > 0 && rate <= 100;
const isFinished = item => isRecord(item) && (item.done === 1 || item.done === true) &&
  typeof item.t === 'string' && Object.hasOwn(RO, item.t);
const matchesKind = (item, type) => type.itemKind === 'any' ||
  (item.t[1] === 'w' ? 'weapon' : 'character') === type.itemKind;

function poolIds(banner) {
  return Array.isArray(banner?.pool) ? banner.pool : positiveInteger(banner?.item) ? [banner.item] : [];
}

// The first member is the headline 5-star. The three remaining members are
// featured 4-stars. Old one-character banners are still supported in saves,
// but every new limited banner must use the complete four-member lineup.
function limitedLineupValid(state,pool,{legacy=false}={}){
  if(!Array.isArray(pool)||(!legacy && pool.length!==4)||(legacy && ![1,4].includes(pool.length)))return false;
  const items=pool.map(id=>itemsOf(state).find(item=>item?.id===id));
  if(items.some(item=>!isFinished(item)||item.t[1]!=='c'))return false;
  if(items[0].r!==5 || !legacy && characterBannerTier(items[0])==='standard')return false;
  return pool.length===1 && legacy || items.slice(1).every(item=>item.r===4);
}
function kindOf(state, banner) {
  if (typeOf(banner?.kind)) return banner.kind;
  if (!isRecord(banner) || (banner.kind !== undefined && banner.kind !== null)) return null;
  const item = itemsOf(state).find(item => item?.id === (banner.item ?? poolIds(banner)[0]));
  return item?.t?.[1] === 'w' ? 'weapon' : 'limited';
}

function liveJob(key, job) {
  const validKey = /^[ur]:[1-9]\d*$/.test(key) ||
    (key.startsWith('i:') && ASP.some(([aspect]) => aspect === key.slice(2)));
  return validKey && isRecord(job) && Number.isFinite(job.need) && job.need > 0 &&
    Number.isFinite(job.prog) && job.prog >= 0 && job.prog < job.need - EPSILON;
}

function bannerPlanningStatus(state) {
  if (state?.ph === 2) {
    if (!positiveInteger(state.lw)) return { editable: false, minWeek: null,
      reason: 'Choose a launch week in Launch-a-Game → Release Planner before planning banners.' };
    return { editable: true, minWeek: state.lw, reason: '' };
  }
  if (state?.ph === 3) {
    const plan = pendingReleasePlan(state);
    if (!plan) return { editable: false, minWeek: currentWeek(state),
      reason: 'Create an update in CEO Office before planning release banners.' };
    if (!releaseReadiness(state, plan).qaPassed) return { editable: false, minWeek: currentWeek(state),
      reason: 'Pass Release QA before planning banners for this update.' };
    if (plan.bannerRequired !== true && plan.bannerChoice !== true)
      return { editable: false, minWeek: currentWeek(state),
        reason: 'Enable banners in this legacy release plan before scheduling.' };
    return { editable: true, minWeek: Math.max(currentWeek(state), plan.targetWeek || 0), reason: '' };
  }
  return { editable: false, minWeek: null, reason: 'Banner planning opens during post-production.' };
}

function bannerState(state, banner) {
  const type = typeOf(kindOf(state, banner));
  if (!type || !positiveInteger(banner?.s) || (!type.persistent && !positiveInteger(banner.w)) ||
      ![2, 3].includes(state?.ph)) return 'invalid';
  // A banner staged for an unpublished release has not started, even when its
  // chosen week is the current week. This must cover planningPlanId before
  // release linking, not only releasePlanId after linking.
  if ([banner.releasePlanId, banner.planningPlanId].some(id => positiveInteger(id) &&
      !state.releasePlans?.some(plan => plan.id === id && plan.status === 'published'))) return 'scheduled';
  // A delayed launch has not started any banner yet. Launch scheduling shifts
  // these dates together before the game enters its live phase.
  if (state.ph === 2 || currentWeek(state) < banner.s) return 'scheduled';
  return type.persistent || currentWeek(state) < banner.s + banner.w ? 'active' : 'ended';
}

function bannerPool(state, banner) {
  const type = typeOf(kindOf(state, banner));
  if (!type) return [];
  const seen = new Set();
  return poolIds(banner).flatMap(id => {
    if (!positiveInteger(id) || seen.has(id)) return [];
    seen.add(id);
    const item = itemsOf(state).find(item => item?.id === id);
    return isFinished(item) && matchesKind(item, type) ? [item] : [];
  });
}

// A launch banner must be a genuine scheduled Standard pool, available from
// the initial launch week. A future-week Standard, a Limited banner, or a
// damaged/unfinished pool cannot satisfy the launch gate.
function launchStandardBannerStatus(state) {
  const launchWeek = positiveInteger(state?.lw) ? state.lw : null;
  const matching = !launchWeek ? [] : bannersOf(state).filter(banner => {
    if (kindOf(state, banner) !== 'standard' || banner.s !== launchWeek ||
        banner.w !== null || !validRate(banner.rate) ||
        bannerState(state, banner) !== 'scheduled') return false;
    const expected = poolIds(banner), pool = availableBannerPool(state, banner);
    return expected.length > 0 && new Set(expected).size === expected.length &&
      pool.length === expected.length;
  });
  const order=launchBannerOrder(state);
  const scheduled=kind=>launchWeek?bannersOf(state).filter(banner=>
    kindOf(state,banner)===kind && banner.s>=launchWeek && bannerState(state,banner)==='scheduled' &&
    availableBannerPool(state,banner).length===poolIds(banner).length).length:0;
  const limited=order?.limited||0, weapon=order?.weapon||0;
  const characters=limited?Math.min(limited,scheduled('limited')):0;
  const weapons=weapon?Math.min(weapon,scheduled('weapon')):0;
  const remaining=(matching.length?0:1)+limited-characters+weapon-weapons;
  return { ready:remaining===0, count:matching.length, required:1, launchWeek, remaining,
    limited,weapon,characters,weapons };
}
function launchStandardBannerNeedsAttention(state) {
  return !!state?.g && state.ph === 2 && !launchStandardBannerStatus(state).ready;
}
function launchStandardBannerSummary(status) {
  return 'Standard banner ' + Math.min(status.count, status.required) + '/' + status.required +
    (status.launchWeek ? ' · Launch week ' + status.launchWeek : ' · Set launch week first') +
    (status.limited?' · Limited characters '+status.characters+'/'+status.limited:'')+
    (status.weapon?' · Limited weapons '+status.weapons+'/'+status.weapon:'')+
    (!status.limited && !status.weapon?' · Limited optional':'');
}

function activeBanners(state) {
  return bannersOf(state).filter(banner => bannerState(state, banner) === 'active' && availableBannerPool(state, banner).length > 0);
}

function availableBannerPool(state, banner) {
  return bannerPool(state, banner).filter(item => item.releasePending !== true);
}

function intervalEnd(state, banner) {
  return typeOf(kindOf(state, banner))?.persistent ? Infinity : banner.s + banner.w;
}

// Two concurrent Limited character and two concurrent Weapon banners can use
// separate calendar lanes, including an outgoing version's active banner.
// A version still links no more than two of each kind. Cross-version banners
// must feature different headliners, never a third simultaneous banner.
function limitedBannerOwner(banner) {
  return banner?.releasePlanId || banner?.planningPlanId || null;
}
// One new featured 5-star (character or weapon) per version. Unscheduled
// drafts reserve the same slot as scheduled banners, regardless of start week.
// An existing banner or the draft being edited may retain its own selection.
function featuredReservedInVersion(state, kind, itemId, { bannerId = null, draftId = null } = {}) {
  if (!['limited','weapon'].includes(kind) || !positiveInteger(itemId)) return false;
  const planId = state?.ph === 2 ? 0 :
    state?.ph === 3 ? pendingReleasePlan(state)?.id : null;
  if (planId == null) return false;
  return bannersOf(state).some(banner => banner?.id !== bannerId &&
    kindOf(state,banner) === kind && limitedBannerOwner(banner) === (planId || null) &&
    poolIds(banner)[0] === itemId) ||
    (state.ui?.bannerDrafts || []).some(draft => draft?.id !== draftId &&
      draft?.planId === planId && draft.kind === kind && draft.pool?.[0] === itemId);
}
function bannerScheduleConflicts(state, candidate, existingId, proposed = bannersOf(state)) {
  const kind = kindOf(state, candidate);
  const type = typeOf(kind);
  if (!type || !positiveInteger(candidate.s)) return true;
  const end = intervalEnd(state, candidate);
  const overlaps = proposed.filter(banner => isRecord(banner) &&
    banner.id !== existingId && kindOf(state, banner) === kind &&
    positiveInteger(banner.s) && (type.persistent || positiveInteger(banner.w)) &&
    candidate.s < intervalEnd(state, banner) && banner.s < end);
  if (!overlaps.length) return false;
  if (!['limited', 'weapon'].includes(kind) || ![2,3].includes(state?.ph)) return true;
  if (overlaps.some(banner => poolIds(banner)[0] === poolIds(candidate)[0] ||
      // Old scheduled banners predate slot storage and use the first lane.
      (candidate.slot===0||candidate.slot===1) &&
      candidate.slot===(banner.slot===0||banner.slot===1 ? banner.slot : 0))) return true;
  // Check actual concurrent weeks, not simply the count of partially
  // overlapping intervals; sequential overlaps may still be valid.
  for (let week = candidate.s; week < end; week++) {
    if (overlaps.filter(banner => banner.s <= week &&
      week < intervalEnd(state, banner)).length >= 2) return true;
  }
  return false;
}

function highestBannerId(state) {
  return bannersOf(state).reduce((highest, banner) =>
    positiveInteger(banner?.id) ? Math.max(highest, banner.id) : highest,
  Number.isSafeInteger(state?.bid) && state.bid >= 0 ? state.bid : 0);
}

const saveError = error => ({ ok: false, error, cost: 0 });

function saveBanner(state, input, editId, excludeDraftId = null) {
  const planning = bannerPlanningStatus(state);
  if (!planning.editable) return saveError(planning.reason);
  if (!isRecord(input)) return saveError('Choose valid banner settings.');
  if (editId !== undefined && !positiveInteger(editId)) return saveError('Choose an existing banner to edit.');
  const existing = editId === undefined ? null : bannersOf(state).find(banner => banner?.id === editId);
  if (editId !== undefined && !existing) return saveError('This banner no longer exists.');
  const status = existing ? bannerState(state, existing) : null;
  const activeStandard = status === 'active' && kindOf(state, existing) === 'standard';
  if (existing && status !== 'scheduled' && !activeStandard) {
    return saveError('Active and ended finite banners are locked. Plan a new banner for a later week.');
  }
  const kind = input.kind === undefined && existing ? kindOf(state, existing) : input.kind;
  const type = typeOf(kind);
  if (!type) return saveError('Choose a supported banner type.');
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 60) return saveError('Enter a banner name of up to 60 characters.');
  const pool = input.pool === undefined && positiveInteger(input.item) ? [input.item] : input.pool;
  if (!Array.isArray(pool) || !pool.length || pool.some(id => !positiveInteger(id)) || new Set(pool).size !== pool.length) {
    return saveError('Choose at least one finished roster member without duplicate selections.');
  }
  if (kind==='weapon' && !existing && (pool.length!==1 || !itemsOf(state).some(item=>
    item.id===pool[0] && isFinished(item) && item.t[1]==='w' &&
    item.r===5 && item.weaponTier==='limited')))
    return saveError('Feature one finished Limited 5-star weapon. Standard and 4-star weapons cannot headline a Weapon banner.');
  if (kind==='limited' && !limitedLineupValid(state,pool,{legacy:!!existing && pool.length===1 && poolIds(existing).length===1}))
    return saveError('Choose one Limited or Special 5-star character and exactly three distinct 4-star characters. Standard 5-stars cannot headline a limited banner.');
  if (!type.multiMember && pool.length !== 1) {
    return saveError('This banner features exactly one finished ' + type.itemKind + '.');
  }
  if (input.item !== undefined && (!positiveInteger(input.item) || input.item !== pool[0])) {
    return saveError('The featured item must match the first selected pool member.');
  }
  if (pool.some(id => {
    const item = itemsOf(state).find(item => item?.id === id);
    return !isFinished(item) || !matchesKind(item, type);
  })) return saveError('Every selected member must be finished and match this banner type.');
  if (featuredReservedInVersion(state, kind, pool[0],
    { bannerId: existing?.id, draftId: excludeDraftId }))
    return saveError('This featured 5-star is already assigned to another banner in this version. Choose a different character or weapon.');
  const start = activeStandard && input.s === undefined ? existing.s : input.s;
  if (!positiveInteger(start)) return saveError('Choose a whole-number starting week.');
  if (!activeStandard && start < planning.minWeek) {
    return saveError('The banner must start on or after week ' + planning.minWeek + '.');
  }
  if (type.persistent ? input.w !== undefined && input.w !== null :
    !Number.isSafeInteger(input.w) || input.w < type.minWeeks || input.w > type.maxWeeks) {
    return saveError(type.persistent ? 'Standard banners are persistent and do not have a duration.' :
      'Choose a duration from 1 to 12 whole weeks.');
  }
  if (activeStandard && (kind !== 'standard' || start !== existing.s ||
      (input.w !== undefined && input.w !== null))) {
    return saveError('An active standard banner can change its name and pool; its starting week stays fixed.');
  }
  const rate = activeStandard ? existing.rate : state.gacha?.rate;
  if (!validRate(rate)) return saveError('Configure a valid gacha rate before planning a banner.');
  const proposal = { kind, item: pool[0], s: start, w: type.persistent ? null : input.w };
  const rerun = state.ph === 3 ? rerunForecast(state, proposal, existing?.id) : null;
  if (input.rerun === true && !rerun)
    return saveError('Choose a previously featured character or weapon and start after its last banner ends.');
  // Classify every repeated featured item automatically: omitting the rerun
  // option cannot avoid the real sales and satisfaction consequences.
  const twoLaneKind = kind === 'limited' || kind === 'weapon';
  const slot = twoLaneKind ? (input.slot===0||input.slot===1 ? input.slot : existing?.slot) : undefined;
  if (twoLaneKind && input.slot!==undefined && input.slot!==0 && input.slot!==1)
    return saveError('Select the first or second banner row.');
  const candidate = { kind, name, pool: pool.slice(), ...proposal, rate,
    ...(slot===0||slot===1?{slot}:{}),
    ...(['limited', 'weapon'].includes(kind) && state.ph === 3 ?
      { rerun: !!rerun, ...(rerun ? { rerunOf: rerun.previous.id } : {}) } : {}) };
  const planningPlan = state.ph === 3 ? pendingReleasePlan(state) : null;
  // Do not transfer ownership of an existing banner from an earlier release
  // merely because a new release is currently being planned.
  if (planningPlan && (!existing || limitedBannerOwner(existing) === planningPlan.id))
    candidate.planningPlanId = planningPlan.id;
  if (twoLaneKind &&
      bannersOf(state).filter(banner => banner.id !== existing?.id &&
        kindOf(state, banner) === kind &&
        limitedBannerOwner(banner) === (planningPlan?.id||null)).length >= 2) {
    return saveError('Each update supports at most two ' +
      (kind === 'weapon' ? 'Weapon' : 'Limited character') + ' banners. The second is optional.');
  }
  // The current-update calendar may have hidden an outgoing version's banner.
  // Automatically use the second lane if the chosen row is occupied instead
  // of rejecting the first Weapon banner of this new version.
  if (twoLaneKind) {
    const preferred=candidate.slot===1?1:0;
    if (!bannerScheduleConflicts(state,{...candidate,slot:preferred},existing?.id))
      candidate.slot=preferred;
    else if (!bannerScheduleConflicts(state,{...candidate,slot:1-preferred},existing?.id))
      candidate.slot=1-preferred;
  }
  if (bannerScheduleConflicts(state, candidate, existing?.id)) {
    return saveError(twoLaneKind ?
      'No free ' + (kind==='weapon'?'Weapon':'Limited character') +
      ' banner row for these weeks. Another banner may be running from an earlier update; ' +
      'only two can overlap, with different featured items. Try another week.' :
      'This overlaps another ' + type.name.toLowerCase() + '. Different banner types may run together.');
  }
  const cost = existing ? 0 : C.bannerCost;
  if (!Number.isFinite(state.cash) || (cost > 0 && projectCash(state) < cost)) return saveError('The studio cannot afford this banner.');
  if (existing) {
    Object.assign(existing, candidate);
    if (!rerun) { delete existing.rerunOf; if (!['limited', 'weapon'].includes(kind)) delete existing.rerun; }
    return { ok: true, banner: existing, cost: 0 };
  }
  const id = highestBannerId(state) + 1;
  if (!positiveInteger(id)) return saveError('A new banner identifier could not be allocated.');
  const banner = { id, ...candidate, setupCost: cost };
  state.bans ??= [];
  if (!Array.isArray(state.bans)) return saveError('The banner schedule is invalid.');
  state.cash -= cost;
  recordFinance(state,-cost,'expense','Banner planning','Set up new gacha banner');
  state.bid = id;
  state.bans.push(banner);
  return { ok: true, banner, cost };
}

// Removing a calendar placement unschedules it: preserve the authored pool in
// the draft shelf, unlink the release and refund the placement cost. Discarding
// that restored draft remains a separate action in Banner Studio.
function removeBanner(state, id) {
  const planning = bannerPlanningStatus(state);
  const error = message => ({ ok: false, error: message, refund: 0 });
  if (!planning.editable) return error(planning.reason);
  if (!positiveInteger(id)) return error('Choose an existing banner to remove.');
  const banner = bannersOf(state).find(entry => entry?.id === id);
  if (!banner) return error('This banner no longer exists.');
  if (bannerState(state, banner) !== 'scheduled') return error('Only an unstarted banner can be unscheduled.');
  const plan = state.ph === 3 ? pendingReleasePlan(state) : null;
  if (state.ph === 3 && !(plan &&
      (banner.releasePlanId === plan.id || banner.planningPlanId === plan.id ||
        plan.bannerIds?.includes(id)))) {
    return error('Only banners for the current planned update can be unscheduled.');
  }
  if (!Number.isFinite(state.cash)) return error('The studio balance is invalid.');
  const kind = kindOf(state, banner), type = typeOf(kind), pool = poolIds(banner);
  if (!type || typeof banner.name !== 'string' || !banner.name.trim() ||
      banner.name.length > 60 || !pool.length || pool.length > 100 ||
      pool.some(value => !positiveInteger(value)) ||
      (type.persistent ? banner.w !== null : !positiveInteger(banner.w) || banner.w > 12)) {
    return error('This banner has invalid settings and cannot be returned to the unscheduled queue.');
  }
  const drafts = Array.isArray(state.ui?.bannerDrafts) ? state.ui.bannerDrafts : [];
  const nextDraftId = Math.max(Number.isSafeInteger(state.ui?.bannerDraftSequence) ?
    state.ui.bannerDraftSequence : 0,
    ...drafts.map(draft => positiveInteger(draft.id) ? draft.id : 0)) + 1;
  if (!positiveInteger(nextDraftId)) return error('No unscheduled banner identifiers remain.');
  const draft = { id: nextDraftId, planId: state.ph === 2 ? 0 : plan.id,
    kind, name: banner.name, pool: pool.slice(), w: banner.w, rerun: banner.rerun === true };

  // Keep the release planner's IDs and offsets in sync with the calendar.
  // Otherwise a removed banner becomes a dangling requirement on save.
  if (plan?.bannerIds?.includes(id)) {
    plan.bannerIds = plan.bannerIds.filter(bannerId => bannerId !== id);
    if (plan.bannerOffsets) delete plan.bannerOffsets[id];
  }
  // Preserve monotonic scheduled-banner IDs so a stale click cannot refer to
  // an unrelated new banner and trigger a second refund.
  state.bid = highestBannerId(state);
  state.bans = state.bans.filter(entry => entry !== banner);
  state.ui ||= {};
  state.ui.bannerDraftSequence = nextDraftId;
  state.ui.bannerDrafts = [...drafts, draft];
  state.cash += C.bannerCost;
  recordFinance(state, C.bannerCost, 'refund', 'Refunds', 'Unscheduled banner placement');
  return { ok: true, banner, draft, refund: C.bannerCost };
}

function migrateBannerState(state) {
  if (!Array.isArray(state.bans)) state.bans = [];
  state.bans = state.bans.filter(isRecord);
  let highest = highestBannerId(state);
  const ids = new Set();
  for (const banner of state.bans) {
    if (!positiveInteger(banner.id) || ids.has(banner.id)) banner.id = ++highest;
    ids.add(banner.id);
    const kind = kindOf(state, banner);
    if (!kind) continue;
    banner.kind = kind;
    banner.pool = [...new Set(poolIds(banner).filter(positiveInteger))];
    if (!banner.pool.includes(banner.item)) banner.item = banner.pool[0];
    const featured = itemsOf(state).find(item => item?.id === banner.item);
    if (typeof banner.name !== 'string' || !banner.name.trim()) {
      banner.name = (featured?.n ? featured.n + ' · ' : '') + typeOf(kind).name;
      banner.name = banner.name.slice(0, 60);
    }
    if (kind === 'standard') banner.w = null;
    if (!validRate(banner.rate)) banner.rate = validRate(state.gacha?.rate) ? state.gacha.rate : .8;
  }
  state.bid = Math.max(highest, highestBannerId(state));
  return state;
}

function rescheduleLaunchBanners(state, oldWeek, newWeek) {
  if (state?.ph !== 2 || !positiveInteger(oldWeek) || !positiveInteger(newWeek) || oldWeek === newWeek) return 0;
  const delta = newWeek - oldWeek;
  let changed = 0;
  for (const banner of bannersOf(state)) {
    if (!isRecord(banner) || !positiveInteger(banner.s)) continue;
    banner.s = Math.max(newWeek, banner.s + delta);
    changed++;
  }
  return changed;
}

export { BANNER_TYPES, kindOf as bannerKind, limitedLineupValid, featuredReservedInVersion, bannerPlanningStatus, bannerState, bannerPool, availableBannerPool, activeBanners,
  launchStandardBannerStatus, launchStandardBannerNeedsAttention, launchStandardBannerSummary,
  saveBanner, removeBanner, migrateBannerState, rescheduleLaunchBanners,
  bannerScheduleConflicts };
