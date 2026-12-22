import { scopeLocked, scopeLockMessage } from './production-phase.js';
// Live Operations pack creation and editing. Original Development shop packs
// are deliberately immutable after launch; only separate timed Promotions
// can alter their offered prices. Purchase receipts stay historical.
import { economyPacksOf, validEconomyPacksState, MAX_PACKS, MAX_PACK_NAME,
  MIN_PACK_CENTS, MAX_PACK_CENTS, MAX_PACK_UNITS, MAX_BONUS_ITEMS } from './economy-packs.js';

const validCount = (value, maximum) =>
  Number.isSafeInteger(value) && value >= 0 && value <= maximum;
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const inventoryLimit = 1e12;
const SHOP_ITEM_NAMES = Object.freeze({
  materials:'Upgrade materials', skillBooks:'Skill books',
  artifactCaches:'Artifact caches', cosmeticVouchers:'Outfit vouchers',
  tickets:'Bonus pull tickets'
});

function availablePackRoster(state, kind) {
  return (Array.isArray(state?.items) ? state.items : []).filter(item =>
    Number.isSafeInteger(item?.id) && item.id > 0 &&
    (item.done === 1 || item.done === true) && item.releasePending !== true &&
    (kind === 'weapon' ? ['4w','5w'].includes(item.t) : ['4c','5c'].includes(item.t)));
}
function packRewardSummary(pack, state) {
  const rewards = pack?.rewards;
  if (!record(rewards)) return [];
  const parts = Object.entries(SHOP_ITEM_NAMES).filter(([key]) => rewards[key] > 0)
    .map(([key,label]) => rewards[key].toLocaleString('en-US')+' '+label.toLowerCase());
  for (const [key,kind] of [['weaponId','weapon'],['characterId','character']]) {
    if (!rewards[key]) continue;
    const item = (state?.items || []).find(item => item.id === rewards[key]);
    parts.push((item?.n || 'Archived '+kind+' #'+rewards[key]) +
      (kind === 'weapon' ? ' · weapon' : ' · character'));
  }
  return parts;
}
function normalizeRewards(state, value) {
  const input = record(value) ? value : {};
  const rewards = {};
  for (const [field,limit] of Object.entries(MAX_BONUS_ITEMS)) {
    const number = input[field] == null || input[field] === '' ? 0 : Number(input[field]);
    if (!validCount(number,limit)) return { ok:false,
      error:SHOP_ITEM_NAMES[field]+' must be a whole number from 0 to '+limit+'.' };
    rewards[field] = number;
  }
  for (const [field,kind] of [['weaponId','weapon'],['characterId','character']]) {
    if (input[field] == null || input[field] === '' || input[field] === 0) continue;
    const id = Number(input[field]);
    if (!Number.isSafeInteger(id) || !availablePackRoster(state,kind).some(item => item.id === id))
      return { ok:false,error:'Only released, developed '+kind+' roster members can be added to a shop pack.' };
    rewards[field]=id;
  }
  return { ok:true,rewards };
}
function quoteLiveShopPack(state, input = {}, id = null) {
  if (state?.ph !== 3 || !state.g)
    return { ok:false,error:'Create and edit live packs after the game launches.' };
  const activePlan=(state.releasePlans||[]).find(plan=>['draft','qa','ready'].includes(plan.status));
  if (scopeLocked(activePlan)) return {ok:false,error:scopeLockMessage};
  if(!id&&activePlan?.planningRequired===true&&!activePlan.majorCheckpointPlan?.confirmed)
    return {ok:false,error:'Approve major-version checkpoints in Release Planner before creating a release shop pack.'};
  const shop = economyPacksOf(state), existing = id ?
    shop.packs.find(pack => pack.id === id) : null;
  if (id && !existing) return { ok:false,error:'This pack does not exist.' };
  if (existing && existing.source !== 'live')
    return { ok:false,error:'Development packs are locked after launch. You can only discount them.' };
  if (!existing && shop.packs.length >= MAX_PACKS)
    return { ok:false,error:'The shop has reached its limit of '+MAX_PACKS+' packs.' };
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > MAX_PACK_NAME)
    return { ok:false,error:'Choose a pack name between 1 and '+MAX_PACK_NAME+' characters.' };
  if (shop.packs.some(pack => pack.id !== id && pack.name.toLowerCase() === name.toLowerCase()))
    return { ok:false,error:'Give each pack a unique name.' };
  const priceCents = input.priceCents, units = input.units;
  if (!Number.isSafeInteger(priceCents) || priceCents < MIN_PACK_CENTS ||
      priceCents > MAX_PACK_CENTS || !Number.isSafeInteger(units) ||
      units < 1 || units > MAX_PACK_UNITS || typeof input.enabled !== 'boolean')
    return { ok:false,error:'Prices must be $0.99–$99.99 and currency quantities 1–100,000.' };
  const rewardQuote = normalizeRewards(state,input.rewards);
  if (!rewardQuote.ok) return rewardQuote;
  const nextId = !existing ? shop.nextId : null;
  if (!existing && (!Number.isSafeInteger(nextId) || nextId < 1 || nextId > 999999999))
    return { ok:false,error:'No more shop pack IDs are available.' };

  const pack = { id:existing?.id || 'custom-'+nextId, name, priceCents, units,
    enabled:input.enabled, source:'live', rewards:rewardQuote.rewards,
    ...(existing?.createdPlanId ? {createdPlanId:existing.createdPlanId} :
      activePlan?.updateKind==='major' ? {createdPlanId:activePlan.id} : {}) };
  const candidate = { version:2, nextId:existing ? shop.nextId : nextId+1,
    packs: existing ? shop.packs.map(other => other.id === id ? pack : other) :
      [...shop.packs,pack] };
  if (!validEconomyPacksState({economyPacks:candidate}))
    return { ok:false,error:'This pack would create an invalid or unavailable shop configuration.' };
  return { ok:true,pack,shop:candidate,editing:!!existing };
}
function saveLiveShopPack(state,input,id=null) {
  const quote=quoteLiveShopPack(state,input,id);
  if (!quote.ok) return quote;
  // No studio funds are generated or spent merely by editing a storefront.
  // Only genuine future simulated customer purchases produce revenue.
  state.economyPacks=quote.shop;
  return { ok:true,pack:quote.pack,editing:quote.editing };
}
function validShopInventory(value) {
  if (!record(value)) return false;
  const fields = [...Object.keys(MAX_BONUS_ITEMS)];
  if (!fields.every(key => validCount(value[key] ?? 0, inventoryLimit))) return false;
  for (const key of ['weapons','characters']) {
    const values=value[key] ?? {};
    if (!record(values) || Object.keys(values).length > 512 ||
        !Object.entries(values).every(([id,count]) =>
          /^[1-9]\d{0,8}$/.test(id) && validCount(count,inventoryLimit))) return false;
  }
  return Object.keys(value).every(key => fields.includes(key) ||
    key==='weapons'|| key==='characters');
}
// Called *only* when a wallet makes an actual purchase, never during previews,
// migration, pack creation or daily report generation.
function grantShopPackRewards(wallet,pack) {
  if (!record(pack?.rewards)) return 0;
  const rewards=pack.rewards;
  const inventory = wallet.shopInventory ||= { weapons:{},characters:{} };
  for (const field of Object.keys(MAX_BONUS_ITEMS)) {
    const amount = rewards[field] || 0;
    inventory[field] = Math.min(inventoryLimit,(inventory[field] || 0)+amount);
  }
  for (const [key,inventoryKey] of [['weaponId','weapons'],['characterId','characters']]) {
    const id=rewards[key];
    if (!id) continue;
    inventory[inventoryKey] ||= {};
    inventory[inventoryKey][id]=Math.min(inventoryLimit,(inventory[inventoryKey][id] || 0)+1);
  }
  const extraTickets=rewards.tickets || 0;
  wallet.paidTickets=Math.min(inventoryLimit,(wallet.paidTickets || 0)+extraTickets);
  return extraTickets;
}

export { SHOP_ITEM_NAMES, availablePackRoster, packRewardSummary,
  quoteLiveShopPack, saveLiveShopPack, validShopInventory, grantShopPackRewards };
