import { scopeLocked } from './production-phase.js';
import { projectCash } from './company-resources.js';
import { recordFinance } from './finance-model.js';
import { checkpointReady,isMajorSeries,majorScopeStatus } from './release-scope.js';

// Promotional offers are tied to a release and only affect real in-game pack
// purchases after that release is published. They never mint synthetic sales.
const PROMOTION_PRESETS = [
  { id: 'discount', name: 'Discount packs', icon: '🏷️',
    description: 'Reduce a pack price for a limited-time sale.',
    durationWeeks: 2, baseCost: 1900, levels: [10, 20, 30], pack: true },
  { id: 'bonus', name: 'Bonus currency package', icon: '💎',
    description: 'Include additional premium currency in an existing pack.',
    durationWeeks: 3, baseCost: 2500, levels: [15, 25, 35], pack: true },
  { id: 'combo', name: 'Special value bundle', icon: '🎁',
    description: 'Combine a moderate discount with a currency bonus.',
    durationWeeks: 2, baseCost: 3600, levels: [10, 15, 20], pack: true },
  { id: 'community', name: 'Player appreciation rewards', icon: '💝',
    description: 'A one-time goodwill reward when the campaign starts.',
    durationWeeks: 1, baseCost: 1400, levels: [1, 2, 3], pack: false }
];
const positive = value => Number.isSafeInteger(value) && value > 0;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const currentWeek = state => Math.floor((Number.isFinite(state?.d) ? Math.max(0,state.d) : 0) / 7) + 1;
const allPromotions = state => Array.isArray(state?.livePromotions) ? state.livePromotions : [];
const planOf = (state,id) => (state?.releasePlans || []).find(plan => plan.id === id) || null;
const presetOf = id => PROMOTION_PRESETS.find(preset => preset.id === id) || null;
const packsOf = state => Array.isArray(state?.economyPacks?.packs) ? state.economyPacks.packs : [];
const round = value => Math.round(value * 100) / 100;
const promoMinWeek = (state, plan) => Math.max(currentWeek(state), plan?.targetWeek || 0);
function quotePromotion(state, { planId, presetId, level = 1, packId = null, startWeek = currentWeek(state) } = {}) {
  if (state?.ph !== 3) return { ok:false, error:'Promotions become available after launch.' };
  const plan = planOf(state,planId), preset = presetOf(presetId);
  if (!plan || !['draft','qa','ready'].includes(plan.status) || plan.updateKind==='hotfix')
    return { ok:false, error:'Promotions require a feature or major update.' };
  if (!checkpointReady(plan))
    return {ok:false,error:'Approve all major-version checkpoints in Release Planner before creating promotions.'};
  if (!preset || !integer(level) || level >= preset.levels.length)
    return { ok:false, error:'Choose a valid promotion and offer level.' };
  if (!positive(startWeek) || startWeek < promoMinWeek(state,plan) ||
      startWeek > currentWeek(state) + 52)
    return { ok:false, error:'Choose a future promotion week within one game year.' };
  const pack = preset.pack ? packsOf(state).find(pack => pack.id === packId && pack.enabled) : null;
  if (preset.pack && (!pack || state?.gacha?.access === 'Earned only'))
    return { ok:false, error:'Choose an enabled shop pack. Paid purchases must be enabled.' };
  if (allPromotions(state).filter(promo => promo.planId === planId).length >= 12)
    return { ok:false, error:'Maximum 12 promotions per update.' };
  if (allPromotions(state).length >= 300)
    return { ok:false, error:'The promotion history is full.' };
  // An individual shop pack must not have two overlapping promotions. This
  // prevents accidental double discounts or repeated campaign charges.
  const overlapping = preset.pack && allPromotions(state).some(promo => {
    const otherPlan = planOf(state,promo.planId), other = presetOf(promo.presetId);
    const otherStart = Math.max(promo.startWeek,otherPlan?.publishedWeek || otherPlan?.targetWeek || 0);
    const start = Math.max(startWeek,plan.targetWeek || 0);
    return otherPlan && otherPlan.status !== 'cancelled' && other?.pack &&
      promo.packId === pack.id &&
      start < otherStart + other.durationWeeks && otherStart < start + preset.durationWeeks;
  });
  if (overlapping) return { ok:false, error:'This shop pack already has a promotion during those weeks.' };
  const cost = round(preset.baseCost * (1 + .35 * level));
  if (!Number.isFinite(state.cash) || projectCash(state) < cost)
    return { ok:false, error:'Insufficient studio funds for this promotion.' };
  return { ok:true, plan, preset, pack, level, startWeek, cost, amount:preset.levels[level] };
}
function addPromotion(state, input) {
  const quote = quotePromotion(state,input);
  if (!quote.ok) return quote;
  const { plan,preset,pack,level,startWeek,cost } = quote;
  const nextId = Math.max(integer(state.livePromotionId) ? state.livePromotionId : 0,
    ...allPromotions(state).map(item => item.id || 0),0) + 1;
  if (!positive(nextId)) return { ok:false, error:'No promotion IDs remain.' };
  state.cash -= cost;
  recordFinance(state,-cost,'expense','Live marketing','Promotional campaign: '+preset.name);
  const promotion = { id:nextId, planId:plan.id, presetId:preset.id, level,
    ...(pack ? { packId:pack.id } : {}), startWeek, durationWeeks:preset.durationWeeks,
    cost, createdDay:Math.max(0,Math.floor(state.d || 0)) };
  (state.livePromotions ||= []).push(promotion);
  state.livePromotionId = nextId;
  return { ok:true, promotion };
}
// Timed offers may still be scheduled, but removing a required offer
// would invalidate a major release while its production scope is frozen.
export function requiredPromotion(state,plan,promotion) {
  if (!scopeLocked(plan) || !isMajorSeries(plan) || !presetOf(promotion.presetId)?.pack) return false;
  const rule=majorScopeStatus(state,plan).requirements.find(row=>row.key==='promotions');
  return rule.count<=rule.minimum;
}
function removePromotion(state,id) {
  const promotion = allPromotions(state).find(promo => promo.id === id);
  const plan = planOf(state,promotion?.planId);
  if (!promotion || !plan || !['draft','qa','ready'].includes(plan.status))
    return { ok:false, error:'Only unpublished promotions can be removed.' };
  if (requiredPromotion(state,plan,promotion))
    return {ok:false,error:'This promotion is required by the tested release.'};
  const index = state.livePromotions.indexOf(promotion);
  state.livePromotions.splice(index,1);
  // Before publication, cancellation refunds the full, once-only campaign
  // budget; completed and live offers can never receive repeated refunds.
  state.cash += promotion.cost;
  recordFinance(state,promotion.cost,'income','Refunds','Cancelled unlaunched promotion');
  return { ok:true };
}
// Cancelling an unshipped version releases its campaign budget exactly once.
function cancelPlanPromotions(state, planId) {
  const selected = allPromotions(state).filter(promo => promo.planId === planId);
  if (!selected.length) return { ok:true, count:0, refund:0 };
  const refund = round(selected.reduce((sum,promo) => sum + promo.cost,0));
  state.livePromotions = allPromotions(state).filter(promo => promo.planId !== planId);
  state.cash += refund;
  if (refund > 0) recordFinance(state,refund,'income','Refunds','Cancelled version: unused promotions');
  return { ok:true, count:selected.length, refund };
}
function promotionStart(state,promotion) {
  const plan = planOf(state,promotion.planId);
  if (plan?.status !== 'published') return null;
  return Math.max(promotion.startWeek,plan.publishedWeek || 1);
}
function promotionStatus(state,promotion) {
  const plan = planOf(state,promotion.planId);
  if (!plan || plan.status === 'cancelled') return 'cancelled';
  const start = promotionStart(state,promotion), week = currentWeek(state);
  return start === null || week < start ? 'scheduled' :
    week < start + promotion.durationWeeks ? 'active' : 'ended';
}
function activePromotions(state) {
  return allPromotions(state).filter(promo => promotionStatus(state,promo) === 'active');
}
function promotionPackOffer(state,pack) {
  const active = activePromotions(state).filter(promo => promo.packId === pack.id);
  if (!active.length) return pack;
  let price = pack.priceCents, units = pack.units;
  for (const promo of active) {
    const preset = presetOf(promo.presetId), amount = preset?.levels[promo.level] || 0;
    if (promo.presetId === 'discount') price = Math.round(price * (1 - amount / 100));
    if (promo.presetId === 'bonus') units = Math.round(units * (1 + amount / 100));
    if (promo.presetId === 'combo') {
      price = Math.round(price * (1 - amount / 100));
      units = Math.round(units * (1 + amount / 100));
    }
  }
  return { ...pack, priceCents:Math.max(1,price), units:Math.min(100000,units),
    promotionActive:true, promotionIds:active.map(promo => promo.id) };
}
function advanceLivePromotions(state) {
  const activated = [];
  for (const promotion of activePromotions(state)) {
    if (!promotion.presetId || promotion.activationDay !== undefined) continue;
    promotion.activationDay = state.d;
    activated.push(promotion);
    if (promotion.presetId === 'community') {
      const amount = presetOf(promotion.presetId).levels[promotion.level];
      state.sat = Math.min(100,Math.max(0,state.sat + amount));
      state.updateBoost = Math.max(state.updateBoost || 0,amount);
    }
  }
  return activated;
}
function recommendPromotion(state,planId,skill) {
  if (!positive(skill) || skill > 5) return null;
  const plan = planOf(state,planId);
  if (!plan || !['draft','qa','ready'].includes(plan.status)) return null;
  const packs = packsOf(state).filter(pack => pack.enabled);
  const eligibleTypes = skill >= 4 ? ['bonus','combo','discount','community'] :
    skill >= 2 ? ['discount','bonus','community'] : ['community','discount'];
  // A goodwill reward is not one of the required commercial promotions.
  // Do not spend the CEO's budget on a proposal that leaves major QA blocked.
  const requiresCommercial=isMajorSeries(plan)&&majorScopeStatus(state,plan).counts.promotions===0;
  const types=requiresCommercial ? eligibleTypes.filter(type=>type!=='community') : eligibleTypes;
  const startWeek = promoMinWeek(state,plan) + (skill >= 4 ? 1 : 0);
  for (const type of types) {
    const preset = presetOf(type), candidates = preset.pack ? packs : [null];
    for (const pack of candidates) {
      const level = skill >= 4 ? 1 : 0;
      const input = { planId, presetId:type, packId:pack?.id || null,level,startWeek };
      if (quotePromotion(state,input).ok) return { ...input,
        note:skill >= 4 ? 'Value-conscious timing and stronger player goodwill.' :
          'A conservative campaign matched to the available studio budget.' };
    }
  }
  return null;
}
function validatePromotionState(state) {
  if (state?.livePromotions == null) return true;
  if (!Array.isArray(state.livePromotions) || state.livePromotions.length > 300 ||
      (state.livePromotionId != null && !integer(state.livePromotionId))) return false;
  const seen = new Set(), countByPlan = {};
  for (const promo of state.livePromotions) {
    const preset = presetOf(promo?.presetId);
    if (!record(promo) || !positive(promo.id) || seen.has(promo.id) || !positive(promo.planId) ||
        !planOf(state,promo.planId) || !preset || !integer(promo.level) ||
        promo.level >= preset.levels.length || !positive(promo.startWeek) ||
        promo.startWeek > 1000000 || promo.durationWeeks !== preset.durationWeeks ||
        !Number.isFinite(promo.cost) || promo.cost < 0 ||
        !integer(promo.createdDay) || promo.createdDay > state.d ||
        (promo.activationDay != null && (!integer(promo.activationDay) || promo.activationDay > state.d)) ||
        (preset.pack ? typeof promo.packId !== 'string' ||
          !/^(starter|value|deluxe|collector|custom-[1-9][0-9]{0,8})$/.test(promo.packId) :
          promo.packId != null))
      return false;
    seen.add(promo.id);
    countByPlan[promo.planId] = (countByPlan[promo.planId] || 0) + 1;
    if (countByPlan[promo.planId] > 12) return false;
  }
  return state.livePromotionId == null ||
    state.livePromotionId >= Math.max(0,...state.livePromotions.map(promo => promo.id));
}
function migratePromotions(state) {
  if (!Array.isArray(state.livePromotions)) state.livePromotions = [];
  state.livePromotionId = Math.max(integer(state.livePromotionId) ? state.livePromotionId : 0,
    ...state.livePromotions.map(promo => positive(promo.id) ? promo.id : 0),0);
  return state;
}
export { PROMOTION_PRESETS, currentWeek, quotePromotion, addPromotion, removePromotion,
  promotionStatus, activePromotions, promotionPackOffer, advanceLivePromotions, cancelPlanPromotions,
  recommendPromotion, validatePromotionState, migratePromotions };
