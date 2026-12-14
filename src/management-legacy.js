// Explicit management choices become evidence for future department recommendations.
// Do not infer CEO preferences from forced deadline extensions or fabricated history.
const MAX_LEGACY_ENTRIES = 120;
const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const dayOf = state => Number.isSafeInteger(state?.d) && state.d >= 0 ? state.d : 0;
const validDetail = value => typeof value === 'string' && value.length <= 100 ||
  typeof value === 'number' && Number.isFinite(value) || typeof value === 'boolean' ||
  Array.isArray(value) && value.length <= 30 && value.every(item => typeof item === 'string' && item.length <= 100);
function initialManagementLegacy() { return { version: 1, nextId: 1, entries: [] }; }
function validManagementLegacy(state) {
  if (state?.managementLegacy === undefined) return true;
  const log = state.managementLegacy;
  if (!isObject(log) || log.version !== 1 || !positive(log.nextId) ||
      !Array.isArray(log.entries) || log.entries.length > MAX_LEGACY_ENTRIES) return false;
  const known = new Set();
  for (const entry of log.entries) {
    if (!isObject(entry) || !positive(entry.id) || entry.id >= log.nextId ||
        known.has(entry.id) || !Number.isSafeInteger(entry.day) || entry.day < 0 ||
        entry.day > dayOf(state) || entry.actor !== 'ceo' ||
        typeof entry.kind !== 'string' || !/^[a-z-]{3,40}$/.test(entry.kind) ||
        typeof entry.summary !== 'string' || entry.summary.length > 200 ||
        (entry.planId !== null && entry.planId !== undefined && !positive(entry.planId)) ||
        !isObject(entry.details) || Object.keys(entry.details).length > 16 ||
        !Object.entries(entry.details).every(([key, value]) =>
          key.length <= 40 && validDetail(value))) return false;
    known.add(entry.id);
  }
  return true;
}
function migrateManagementLegacy(state) {
  if (isObject(state) && state.managementLegacy === undefined)
    state.managementLegacy = initialManagementLegacy();
  return state;
}
function recordManagementDecision(state, { kind, summary, planId = null, details = {} }) {
  migrateManagementLegacy(state);
  if (!validManagementLegacy(state) || !/^[a-z-]{3,40}$/.test(kind || '') ||
      typeof summary !== 'string' || summary.length > 200 ||
      !isObject(details) || Object.keys(details).length > 16 ||
      !Object.entries(details).every(([key, value]) => key.length <= 40 && validDetail(value)))
    return null;
  const log = state.managementLegacy;
  if (!Number.isSafeInteger(log.nextId + 1)) return null;
  const entry = { id: log.nextId++, day: dayOf(state), kind, actor: 'ceo',
    planId, summary, details: JSON.parse(JSON.stringify(details)) };
  log.entries.push(entry);
  if (log.entries.length > MAX_LEGACY_ENTRIES)
    log.entries.splice(0, log.entries.length - MAX_LEGACY_ENTRIES);
  return entry;
}
function managementHistory(state, limit = 8) {
  return (state?.managementLegacy?.entries || []).slice(-Math.max(0, Math.min(40, limit))).reverse();
}
export { MAX_LEGACY_ENTRIES, initialManagementLegacy, validManagementLegacy,
  migrateManagementLegacy, recordManagementDecision, managementHistory };
