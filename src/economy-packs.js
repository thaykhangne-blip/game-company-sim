// Configurable shop offers. Saved wallet balances are never repriced retroactively.
// Quantities are gacha currency units; ticket-only games convert them into whole tickets.
const PACK_TIERS = Object.freeze([
  Object.freeze({ id: 'starter', name: 'Starter pack', priceCents: 99, units: 160 }),
  Object.freeze({ id: 'value', name: 'Value pack', priceCents: 499, units: 880 }),
  Object.freeze({ id: 'deluxe', name: 'Deluxe pack', priceCents: 1499, units: 2800 }),
  Object.freeze({ id: 'collector', name: 'Collector pack', priceCents: 4999, units: 9600 })
]);
const MAX_PACK_UNITS = 100000;
const MIN_PACK_CENTS = 99;
const MAX_PACK_CENTS = 9999;
const record = v => !!v && typeof v === 'object' && !Array.isArray(v);
const validInteger = v => Number.isSafeInteger(v);
const defaultEconomyPacks = () => ({ version: 1, packs: PACK_TIERS.map(tier =>
  ({ id: tier.id, priceCents: tier.priceCents, units: tier.units, enabled: true })) });

function validEconomyPacksState(state) {
  const config = state?.economyPacks;
  if (config == null) return true; // Previous saves predate pack configuration.
  return record(config) && config.version === 1 && Array.isArray(config.packs) &&
    config.packs.length === PACK_TIERS.length && config.packs.some(pack => pack?.enabled === true) &&
    config.packs.every((pack, index) => record(pack) && pack.id === PACK_TIERS[index].id &&
      validInteger(pack.priceCents) && pack.priceCents >= MIN_PACK_CENTS &&
      pack.priceCents <= MAX_PACK_CENTS && validInteger(pack.units) &&
      pack.units >= 1 && pack.units <= MAX_PACK_UNITS && typeof pack.enabled === 'boolean');
}
function economyPacksOf(state) {
  return state?.economyPacks == null ? defaultEconomyPacks() : state.economyPacks;
}
function migrateEconomyPacks(state) {
  if (state.economyPacks == null) state.economyPacks = defaultEconomyPacks();
  return state.economyPacks;
}
function configureEconomyPacks(state, packs) {
  if (!state?.g) return { ok: false, error: 'Create a game before configuring the shop.' };
  const candidate = { version: 1, packs };
  if (!validEconomyPacksState({ economyPacks: candidate }))
    return { ok: false, error: 'Enable at least one pack and use prices from $0.99 to $99.99 and quantities from 1 to 100,000.' };
  // Clone user input and do not change wallets, previous orders or studio cash.
  state.economyPacks = { version: 1, packs: candidate.packs.map(pack => ({
    id: pack.id, priceCents: pack.priceCents, units: pack.units, enabled: pack.enabled
  })) };
  return { ok: true, packs: state.economyPacks };
}
function packTicketCount(pack, pullCost) {
  return Number.isSafeInteger(pullCost) && pullCost > 0 ? Math.floor(pack.units / pullCost) : 0;
}
function availablePacks(state, pullCost, access = state?.gacha?.access) {
  return economyPacksOf(state).packs.map((pack, i) => ({ ...PACK_TIERS[i], ...pack,
    tickets: packTicketCount(pack, pullCost),
    purchasable: pack.enabled && (access !== 'Tickets only' || packTicketCount(pack, pullCost) >= 1)
  }));
}
// Choose an affordable offer that funds the next pull. Light spenders prefer the
// cheapest purchase, regular spenders can choose the second tier, collectors
// prefer the largest affordable tier. The buying budget is checked before funding.
function chooseEconomyPack(state, { budgetCents, shortage, pullCost, access, profileId }) {
  if (access === 'Earned only' || !validInteger(budgetCents) || budgetCents < MIN_PACK_CENTS ||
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
export { PACK_TIERS, MIN_PACK_CENTS, MAX_PACK_CENTS, MAX_PACK_UNITS, defaultEconomyPacks,
  validEconomyPacksState, economyPacksOf, migrateEconomyPacks, configureEconomyPacks,
  packTicketCount, availablePacks, chooseEconomyPack };
