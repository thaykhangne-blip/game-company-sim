// Configurable player shop offers. Edit permissions affect future purchases only.
// Version 1 (four fixed unnamed packs) is accepted from earlier saves and converted
// to version 2 without creating purchases or changing balances.
import { promotionPackOffer } from './live-promotions.js';

const PACK_TIERS = Object.freeze([
  Object.freeze({ id: 'starter', name: 'Starter pack', priceCents: 99, units: 160 }),
  Object.freeze({ id: 'value', name: 'Value pack', priceCents: 499, units: 880 }),
  Object.freeze({ id: 'deluxe', name: 'Deluxe pack', priceCents: 1499, units: 2800 }),
  Object.freeze({ id: 'collector', name: 'Collector pack', priceCents: 4999, units: 9600 })
]);
const MAX_PACKS = 16;
const MAX_PACK_UNITS = 100000;
const MIN_PACK_CENTS = 99;
const MAX_PACK_CENTS = 9999;
const MAX_PACK_NAME = 40;
const MAX_BONUS_ITEMS = Object.freeze({
  materials: 5000, skillBooks: 200, artifactCaches: 200, cosmeticVouchers: 50, tickets: 100
});
// Only Live Operations-created packs may carry item/weapon rewards. Legacy
// packs have no origin field and are treated as prelaunch packs for editing.
function validPackRewards(rewards) {
  if (!record(rewards)) return false;
  const allowed = new Set([...Object.keys(MAX_BONUS_ITEMS),'weaponId','characterId']);
  return Object.keys(rewards).every(key => allowed.has(key)) &&
    Object.entries(MAX_BONUS_ITEMS).every(([key,limit]) =>
      rewards[key] === undefined || Number.isSafeInteger(rewards[key]) &&
      rewards[key] >= 0 && rewards[key] <= limit) &&
    ['weaponId','characterId'].every(key =>
      rewards[key] == null || Number.isSafeInteger(rewards[key]) &&
      rewards[key] > 0 && rewards[key] <= 1000000000);
}
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const integer = value => Number.isSafeInteger(value);
const validId = id => typeof id === 'string' && (
  PACK_TIERS.some(tier => tier.id === id) || /^custom-[1-9][0-9]{0,8}$/.test(id));
const defaultEconomyPacks = () => ({ version: 2, nextId: 1,
  packs: PACK_TIERS.map(tier => ({ ...tier, enabled: true })) });

function validPack(pack, requireName) {
  return record(pack) && validId(pack.id) &&
    (!requireName || typeof pack.name === 'string' && pack.name.trim().length >= 1 &&
      pack.name.trim().length <= MAX_PACK_NAME && pack.name === pack.name.trim()) &&
    integer(pack.priceCents) && pack.priceCents >= MIN_PACK_CENTS && pack.priceCents <= MAX_PACK_CENTS &&
    integer(pack.units) && pack.units >= 1 && pack.units <= MAX_PACK_UNITS &&
    typeof pack.enabled === 'boolean' &&
    (pack.source === undefined || pack.source === 'live') &&
    (pack.source === 'live' ? pack.id.startsWith('custom-') && validPackRewards(pack.rewards) &&
      (pack.createdPlanId===undefined || Number.isSafeInteger(pack.createdPlanId) && pack.createdPlanId>0) :
      pack.rewards===undefined && pack.createdPlanId===undefined);
}
function validEconomyPacksState(state) {
  const config = state?.economyPacks;
  if (config == null) return true; // Legacy saves predate the shop entirely.
  if (!record(config) || !Array.isArray(config.packs)) return false;
  if (config.version === 1) {
    return config.packs.length === PACK_TIERS.length && config.packs.some(pack => pack?.enabled === true) &&
      config.packs.every((pack, index) => validPack(pack, false) && pack.id === PACK_TIERS[index].id);
  }
  if (config.version !== 2 || !integer(config.nextId) || config.nextId < 1 ||
      config.nextId > 1000000000 || config.packs.length < 1 || config.packs.length > MAX_PACKS ||
      !config.packs.some(pack => pack?.enabled === true)) return false;
  const ids = new Set(), names = new Set();
  for (const pack of config.packs) {
    if (!validPack(pack, true) || ids.has(pack.id) || names.has(pack.name.toLowerCase())) return false;
    ids.add(pack.id);
    names.add(pack.name.toLowerCase());
    if (pack.id.startsWith('custom-') && Number(pack.id.slice(7)) >= config.nextId) return false;
  }
  return true;
}
function convertLegacy(state) {
  const old = state.economyPacks;
  if (old == null) return defaultEconomyPacks();
  if (old.version === 2) return old;
  return { version: 2, nextId: 1, packs: old.packs.map((pack, i) =>
    ({ ...pack, name: PACK_TIERS[i].name })) };
}
function economyPacksOf(state) {
  return convertLegacy(state || {});
}
function migrateEconomyPacks(state) {
  if (state.economyPacks?.version !== 2) state.economyPacks = convertLegacy(state);
  return state.economyPacks;
}
function configureEconomyPacks(state, packs) {
  if (!state?.g) return { ok: false, error: 'Create a game before configuring the shop.' };
  if (state.ph === 2) return {ok:false,error:'Pack designs are locked during post-production.'};
  if (state.ph === 3) return { ok:false,
    error:'Development packs are locked after launch. Use Live Operations → Promotion to discount existing packs or create and edit live packs.' };
  if (!Array.isArray(packs) || packs.length < 1 || packs.length > MAX_PACKS)
    return { ok: false, error: 'Keep between 1 and ' + MAX_PACKS + ' packs.' };
  const old = economyPacksOf(state);
  const candidatePacks = packs.map(pack => {
    const defaultName = PACK_TIERS.find(tier => tier.id === pack?.id)?.name;
    return { id: pack?.id, name: pack?.name ?? defaultName, priceCents: pack?.priceCents,
      units: pack?.units, enabled: pack?.enabled };
  });
  const maximumCustom = candidatePacks.reduce((n, pack) =>
    typeof pack.id === 'string' && /^custom-[1-9][0-9]{0,8}$/.test(pack.id)
      ? Math.max(n, Number(pack.id.slice(7))) : n, 0);
  const candidate = { version: 2, nextId: Math.max(old.nextId, maximumCustom + 1), packs: candidatePacks };
  if (!validEconomyPacksState({ economyPacks: candidate }))
    return { ok: false, error: 'Enable at least one pack; use unique names (1–40 characters), prices $0.99–$99.99, and quantities 1–100,000.' };
  state.economyPacks = candidate;
  return { ok: true, packs: state.economyPacks };
}
function packTicketCount(pack, pullCost) {
  return integer(pullCost) && pullCost > 0 ? Math.floor(pack.units / pullCost) : 0;
}
function availablePacks(state, pullCost, access = state?.gacha?.access) {
  return economyPacksOf(state).packs.map(pack => {
    const offer = promotionPackOffer(state,pack);
    return { ...offer, tickets: packTicketCount(offer,pullCost),
      purchasable: offer.enabled && (access !== 'Tickets only' || packTicketCount(offer,pullCost) >= 1) };
  });
}
// Each wallet purchases a real offer, subject to its saved spending allowance.
// Historical orders retain their original pricing and names even if an offer is removed.
function chooseEconomyPack(state, { budgetCents, shortage, pullCost, access, profileId }) {
  if (access === 'Earned only' || !integer(budgetCents) || budgetCents < 1 ||
      !Number.isFinite(shortage) || shortage <= 0) return null;
  const viable = availablePacks(state, pullCost, access).filter(pack =>
    pack.purchasable && pack.priceCents <= budgetCents &&
    (access === 'Tickets only' ? pack.tickets >= shortage : pack.units >= shortage))
    .sort((a, b) => a.priceCents - b.priceCents || a.units - b.units);
  if (!viable.length) return null;
  const preferredIndex = profileId === 'collector' ? viable.length - 1 :
    profileId === 'regular' ? Math.min(1, viable.length - 1) : 0;
  return viable[preferredIndex];
}
export { PACK_TIERS, MAX_PACKS, MIN_PACK_CENTS, MAX_PACK_CENTS, MAX_PACK_UNITS, MAX_PACK_NAME,
  MAX_BONUS_ITEMS, validPackRewards,
  validId, validEconomyPacksState, defaultEconomyPacks, economyPacksOf, migrateEconomyPacks,
  configureEconomyPacks, packTicketCount, availablePacks, chooseEconomyPack };
