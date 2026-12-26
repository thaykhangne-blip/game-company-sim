import { initResources } from './company-resources.js';
import { validPortfolio, visitOther } from './portfolio-state.js';
import { validTechnology } from './game-technology.js';
import { validLaunchFeatures, migrateLaunchCategories } from './launch-features.js';
import { runtime } from './state.js';
import { compressJson, decodeJson } from './save-codec.js';
import { hasIndexedDB, readSnapshots, seedSnapshots, commitSnapshot } from './indexeddb-save-store.js';
import { queueCloudSnapshot, markCloudValidationFailure,
  markCompletedSimulationChange, reserveCloudAutosaveAfterSimulation } from './cloud-save.js';
import { ASP, ROLE, RO, MON, MK, UPDATE_TYPES } from './config.js';
import { migrateStages } from './development.js';
import { migrateFeatureProduction } from './feature-production.js';
import { migrateDesignState } from './design.js';
import { migrateRosterState } from './roster-production.js';
import { validFrameworkIcons, migrateFrameworkIcons } from './roster-framework-icons.js';
import { validFrameworkEntries } from './roster-framework-entries.js';
import { validSignatureWeapons } from './signature-weapons.js';
import { validCharacterBannerTier } from './character-banner-tier.js';
import { migrateReleaseState } from './releases.js';
import { normalizeSettings } from './settings.js';
import { normalizeNavigation, selectTab } from './navigation.js';
import { BANNER_TYPES, migrateBannerState, activeBanners } from './banners.js';
import { validReleasePlanningState, migrateReleasePlanning, reconcileReleasePlanning } from './release-planning.js';
import { migratePlayerEconomy, validatePlayerEconomyState } from './player-economy.js';
import { migrateEconomyPacks, validEconomyPacksState } from './economy-packs.js';
import { migrateGachaPulls, validateGachaPullsState } from './gacha-pulls.js';
import { validResearchProductionSnapshot } from './research-progression.js';
import { migrateQuality, validateQualityState } from './quality.js';
import { migrateMarketingState, validateMarketingState } from './marketing.js';
import { validMarketingActivities, migrateMarketingActivities } from './marketing-activities.js';
import { migrateStaffState, validStaffState } from './studio-staff.js';
import { validOrganizationState, migrateOrganizationState } from './organization-model.js';
import { validEmployeeWellbeing, migrateEmployeeWellbeing } from './employee-wellbeing.js';
import { validWorkforce, migrateWorkforce } from './workforce-teams.js';
import { validManagementLegacy, migrateManagementLegacy } from './management-legacy.js';
import { validExecutivePlanningState, migrateExecutivePlanning } from './executive-planning.js';
import { migrateManagerRosterNames, migrateManagerRosterProfiles } from './manager-release-commission.js';
import { validDepartmentAutomationState, migrateDepartmentAutomation, resumeLaunchStages } from './department-automation.js';
import { validGameConcept, migrateGameConcept } from './game-concept.js';
import { validStudioIdentity } from './studio-identity.js';
import { validAdvisorChat } from './advisor-chat.js';
import { validCEOEvents, migrateCEOEvents } from './ceo-events.js';
import { validSocialState, migrateSocialState } from './social-model.js';
import { validSocialPublicity, migrateSocialPublicity } from './social-publicity.js';
import { validFinanceState, migrateFinance, restoreGameSales } from './finance-model.js';
import { validSalesReportsState, migrateSalesReports } from './sales-reports.js';
import { validMarketState, migrateMarket } from './market-model.js';
import { validLiveHealth, migrateLiveHealth } from './live-pressure.js';
import { validateEventCalendarState } from './live-event-calendar.js';
import { validatePromotionState, migratePromotions } from './live-promotions.js';
import { validEndgameState, migrateEndgame } from './live-endgame.js';
import { validLiveAnalyticsState, migrateLiveAnalytics } from './live-analytics.js';
import { validWatchState } from './watch-model.js';

// Keep the existing storage key: version upgrades must never rename player saves.
const SAVE_KEY = 'gachaTycoon080';
const BACKUP_KEY = 'gachaTycoon080:previous';
const RECOVERY_KEY = 'gachaTycoon080:unreadable';
// Keep technical failures in memory, never inside an untrusted save payload.
function saveFailure(kind, operation, error, { preserve = false } = {}) {
  const previous = runtime.saveProtection;
  const name = typeof error?.name === 'string' ? error.name : 'Error';
  const message = typeof error?.message === 'string' ? error.message :
    typeof error === 'string' ? error : 'An unknown save operation failure occurred.';
  const stack = typeof error?.stack === 'string' ? error.stack.slice(0, 8000) : '';
  const code = typeof error?.code === 'number' || typeof error?.code === 'string' ?
    String(error.code) : '';
  const detail = { operation, name, message: message.slice(0, 1500), code, stack,
    storageMode: runtime.storageMode || 'localStorage',
    day: Number.isSafeInteger(runtime.S?.d) ? runtime.S.d : null,
    phase: Number.isSafeInteger(runtime.S?.ph) ? runtime.S.ph : null };
  runtime.saveProtection = { kind: preserve && previous?.kind ? previous.kind : kind,
    detail };
  return runtime.saveProtection;
}
// Do not confuse blocked browser storage with an empty origin. A read error
// must stop startup/autosave rather than allowing an empty game to overwrite
// the inaccessible original when storage access returns.
function readStored(key) {
  try {
    const raw = localStorage.getItem(key);
    try { return { text: decodeJson(raw), raw, failed: false }; }
    catch {
      // An invalid compressed payload is an unreadable save, NOT denied
      // browser storage. Preserve its exact bytes for manual recovery.
      return { text: raw, raw, failed: false };
    }
  } catch (error) { return { text: null, raw: null, failed: true, error }; }
}
function readSaved(key) {
  if(runtime.storageMode==='practice')return null;
  if (runtime.storageMode === 'indexeddb') {
    const slot = key === SAVE_KEY ? 'current' : key === BACKUP_KEY ? 'previous' : 'unreadable';
    return runtime.indexedDBSnapshots?.[slot] ?? null;
  }
  return readStored(key).text;
}
// Rendering Settings only needs slot availability. Decode a save on demand.
function hasStoredSnapshot(kind='current') {
  const slot=kind==='backup'?'previous':kind;
  if(runtime.storageMode==='indexeddb')return !!runtime.indexedDBSnapshots?.[slot];
  if(runtime.storageMode==='cloud' || runtime.storageMode==='practice')return false;
  try { return !!localStorage.getItem(slot==='previous'?BACKUP_KEY:slot==='unreadable'?RECOVERY_KEY:SAVE_KEY); }
  catch { return false; }
}
function hasStoredBackup() { return hasStoredSnapshot('backup'); }
function storedSaveText(kind = 'current') {
  const raw = readSaved(kind === 'backup' ? BACKUP_KEY :
    kind === 'unreadable' ? RECOVERY_KEY : SAVE_KEY);
  try { return decodeJson(raw); } catch { return raw; }
}
function recoveryStatus() {
  return runtime.saveProtection?.kind || null;
}

const validOrigin = item => item.characterOrigin == null ||
  item.characterOrigin === 'original' || item.characterOrigin === 'variant' &&
    Number.isSafeInteger(item.baseCharacterId) && item.baseCharacterId > 0 &&
    typeof item.baseCharacterName === 'string' && item.baseCharacterName.length > 0 &&
    item.baseCharacterName.length <= 40;
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const nonnegative = value => finite(value) && value >= 0;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const flag = value => value === true || value === false || value === 0 || value === 1;
const optional = (value, validate) => value == null || validate(value);
const hasRole = role => typeof role === 'string' && Object.hasOwn(ROLE, role);

function validStages(stages) {
  return Array.isArray(stages) && stages.length > 0 && stages.every(stage => record(stage) &&
    typeof stage.name === 'string' && hasRole(stage.role) && finite(stage.need) && stage.need > 0 &&
    optional(stage.baseNeed, value => finite(value) && value > 0));
}

function validProduction(production) {
  return optional(production, value => record(value) && (value.stages == null ||
    (validStages(value.stages) && finite(value.need) && value.need > 0)));
}

function validJob(job, key) {
  if (!record(job) || !nonnegative(job.need) || !nonnegative(job.prog)) return false;
  if (job.launchQuality!==undefined && (!key.startsWith('a:') || !nonnegative(job.launchQuality) || job.launchQuality>5)) return false;
  if (!optional(job.releaseManaged, flag) || !optional(job.releaseReady, flag) ||
      !optional(job.researchSnapshot, validResearchProductionSnapshot)) return false;
  // An empty shared queue was valid before characters had individual pipelines.
  if (job.need === 0) return key === 'roster' && job.prog === 0 && job.stages == null &&
    Array.isArray(job.roles) && job.roles.every(hasRole);
  if (job.stages != null) return validStages(job.stages);
  // Earlier versions used role-based jobs, including the shared roster queue.
  return Array.isArray(job.roles) && job.roles.every(hasRole);
}

function validBanner(banner) {
  if (!record(banner) || !integer(banner.id) || banner.id < 1 || !integer(banner.item) || banner.item < 1 ||
      !integer(banner.s) || banner.s < 1 || !finite(banner.rate) || banner.rate <= 0 || banner.rate > 100) return false;
  if (banner.kind != null && !BANNER_TYPES.some(type => type.id === banner.kind)) return false;
  if (!optional(banner.releasePlanId, value => integer(value) && value > 0)) return false;
  if (!optional(banner.rerun, value => typeof value === 'boolean') ||
      !optional(banner.rerunOf, value => integer(value) && value > 0) ||
      (banner.rerun === true && !['limited', 'weapon'].includes(banner.kind))) return false;
  if (banner.kind === 'standard' ? banner.w !== null : !integer(banner.w) || banner.w < 1) return false;
  if (!optional(banner.name, value => typeof value === 'string') || !optional(banner.pool, pool =>
      Array.isArray(pool) && pool.length > 0 && pool.every(id => integer(id) && id > 0) && new Set(pool).size === pool.length)) return false;
  return ['startedDay', 'hype', 'dailyRevenue', 'setupCost'].every(key => optional(banner[key], nonnegative));
}

function validCoreState(state) {
  return validPortfolio(state,validGameState);
}
function validGameState(state) {
  if (!record(state) || !Number.isInteger(state.ph) || state.ph < 0 || state.ph > 3 ||
      !finite(state.cash) || !Number.isSafeInteger(state.rs) || !integer(state.d) ||
      !nonnegative(state.mau) || !finite(state.sat) || state.sat < 0 || state.sat > 100) return false;
  if (state.research?.upgradesCompleted !== undefined &&
      (!integer(state.research.upgradesCompleted) || state.research.upgradesCompleted > 1000)) return false;
  if (!['st', 'inv', 'jobs', 'q', 'cmp'].every(key => record(state[key])) ||
      !['items', 'bans', 'hist', 'posts'].every(key => Array.isArray(state[key]))) return false;
  if (!Object.keys(ROLE).every(role => integer(state.st[role])) ||
      !validLaunchFeatures(state) || !Object.entries(state.inv).every(([key,value]) =>
        integer(value) && (value <= 3 || Array.isArray(state.launchFeatures) &&
          ASP.some(([area])=>area===key) && value<=state.launchFeatures.length)) ||
      !Object.values(state.q).every(value => nonnegative(value) && value <= 5) ||
      !Object.values(state.cmp).every(nonnegative) || !Object.entries(state.jobs).every(([key, job]) => validJob(job, key))) return false;
  if (!optional(state.studio, validStudioIdentity)) return false;
  if (state.g == null ? state.ph !== 0 : !record(state.g) || typeof state.g.n !== 'string' ||
      !integer(state.g.mon) || state.g.mon >= MON.length || !validGameConcept(state.g) ||
      !['logo', 'genre', 'col'].every(key => optional(state.g[key], value => typeof value === 'string'))) return false;
  if (!state.items.every(item => record(item) && integer(item.id) && item.id > 0 &&
      Object.hasOwn(RO, item.t || '') && typeof item.n === 'string' && item.r === RO[item.t][1] &&
      optional(item.done, flag) && optional(item.releasePending, flag) && validProduction(item.production) &&
      optional(item.researchSnapshot, validResearchProductionSnapshot) && validOrigin(item) &&
      optional(item.synergyPartnerId, id => integer(id) && id>0 && id!==item.id && ['4c','5c'].includes(item.t)) &&
      optional(item.bannerTier, value => item.t?.[1] === 'c' && validCharacterBannerTier(value)) &&
      optional(item.weaponTier, value => item.t?.[1] === 'w' &&
        ['standard','limited'].includes(value)))) return false;
  if (!validSignatureWeapons(state) || !state.bans.every(validBanner) ||
      !state.hist.every(record) || !validSocialState(state) || !validSocialPublicity(state) ||
      !validFinanceState(state) || !validSalesReportsState(state) || !validMarketState(state) || !validLiveHealth(state)) return false;
  if (!['act', 'iid', 'bid', 'lw', 'updateId', 'improvementId'].every(key => optional(state[key], integer)) ||
      !optional(state.lastProcessedWeek, value => integer(value) && value <= Math.floor(state.d / 7) + 1) ||
      !['hype', 'drev', 'wr', 'lr', 'lc', 'updateBoost'].every(key => optional(state[key], nonnegative)) ||
      !optional(state.mk, value => integer(value) && value < MK.length) ||
      !optional(state.qa, flag) || !optional(state.over, flag)) return false;
  if (!optional(state.framework, framework => record(framework) && validFrameworkIcons(framework) && validFrameworkEntries(framework) &&
      ['elements', 'roles', 'types', 'functions'].every(key => optional(framework[key], value =>
        Array.isArray(value) && value.every(entry => typeof entry === 'string'))))) return false;
  if (!optional(state.gacha, gacha => record(gacha) &&
      ['currency', 'access'].every(key => optional(gacha[key], value => typeof value === 'string')) &&
      ['cost', 'rate'].every(key => optional(gacha[key], value => finite(value) && value > 0)) &&
      ['mid', 'pity', 'featured'].every(key => optional(gacha[key], nonnegative)) && optional(gacha.carry, flag) &&
      optional(gacha.featuredGuarantee, flag))) return false;
  if (!optional(state.updates, updates => Array.isArray(updates) && updates.every(update =>
      record(update) && integer(update.id) && update.id > 0 && Object.hasOwn(UPDATE_TYPES, update.type || '') &&
      typeof update.name === 'string' && optional(update.bonus, nonnegative) &&
      (update.technology===undefined || (update.type==='feature' &&
        validTechnology(update.technology,[update.featureId]))) &&
      optional(update.done, flag) && validProduction(update.production) &&
      optional(update.researchSnapshot, validResearchProductionSnapshot) &&
      // Patch and chapter commissions now remember their originating release.
      // Legacy entries without this optional field remain loadable.
      optional(update.commissionPlanId, value => integer(value) && value > 0) &&
      optional(update.presetId, value => typeof value === 'string' && value.length <= 40) &&
      (update.type !== 'cosmetic' || typeof update.presetId === 'string') &&
      optional(update.cosmeticTargetId, value => integer(value) && value > 0) &&
      optional(update.cosmeticTargetName, value => typeof value === 'string' && value.length <= 40)))) return false;
  return validReleasePlanningState(state) && validatePlayerEconomyState(state) && validEconomyPacksState(state) && validateGachaPullsState(state) &&
    validateQualityState(state) && validateMarketingState(state) && validMarketingActivities(state) && validateEventCalendarState(state) && validatePromotionState(state) && validStaffState(state) && validOrganizationState(state) && validWorkforce(state) && validManagementLegacy(state) && validEmployeeWellbeing(state) && validDepartmentAutomationState(state) &&
    validExecutivePlanningState(state) &&
    validAdvisorChat(state) && validCEOEvents(state) && validEndgameState(state) &&
    validLiveAnalyticsState(state) && validWatchState(state);
}

function normalizeLegacyFields(state) {
  // These counters predate the workspace, but some early backups omitted zeroes.
  for (const key of ['act', 'iid', 'bid', 'lw', 'hype', 'drev', 'wr', 'lr', 'lc', 'qa', 'over']) state[key] ??= 0;
  state.mk ??= null;
  if (state.gacha) {
    const defaults = { currency: 'Crystals', access: 'Earned and purchased', cost: 160,
      rate: .8, mid: 5.1, pity: 90, featured: 50, carry: true, featuredGuarantee: false };
    for (const [key, value] of Object.entries(defaults)) state.gacha[key] ??= value;
  }
  for (const update of state.updates || []) update.bonus ??= UPDATE_TYPES[update.type].bonus;
}

// Browser writes are queued in order. The UI's existing synchronous render
// loop can request an autosave without blocking, while manual Save/Import/Reset
// await the IndexedDB transaction before reporting success.
// Diagnose validation failures by subsystem instead of blaming the browser.
// This is read-only: no migration, mutation or removal of stored snapshots.
function describeInvalidGameState(state) {
  const checks = [
    ['Release Planning', validReleasePlanningState],
    ['Marketing Campaigns', validMarketingActivities],
    ['Social Hype', validSocialPublicity],
    ['Finance', validFinanceState],
    ['Staff', validStaffState],
    ['Organization', validOrganizationState],
    ['Employee Wellbeing', validEmployeeWellbeing],
    ['Functional Teams', validWorkforce],
    ['Management Legacy', validManagementLegacy],
    ['Department Automation', validDepartmentAutomationState],
    ['Executive Planning', validExecutivePlanningState],
    ['Sales Reports', validSalesReportsState],
    ['Live Health', validLiveHealth],
    ['Live Analytics', validLiveAnalyticsState],
    ['Watch Videos', validWatchState],
    ['Quality', validateQualityState],
    ['Marketing', validateMarketingState],
    ['Events', validateEventCalendarState],
    ['Promotions', validatePromotionState],
    ['CEO Events', validCEOEvents],
    ['Social', validSocialState],
    ['Social Publicity', validSocialPublicity],
    ['Market', validMarketState],
    ['Player Economy', validatePlayerEconomyState],
    ['Economy Packs', validEconomyPacksState],
    ['Gacha Pulls', validateGachaPullsState],
    ['Endgame', validEndgameState],
    ['Advisor Chat', validAdvisorChat]
  ];
  for (const [name, validate] of checks) {
    try { if (!validate(state)) return name + ' data failed validation.'; }
    catch (error) { return name + ' validation threw ' +
      (error?.name || 'Error') + ': ' + (error?.message || String(error)); }
  }
  return 'Core game-state structure failed validation (game identity, jobs, roster or counters).';
}
function storedValidationError(text) {
  try {
    const state=JSON.parse(decodeJson(text));
    return validCoreState(state) ? null : describeInvalidGameState(state);
  } catch (error) { return 'Save decoding or validation threw ' +
    (error?.name || 'Error') + ': ' + (error?.message || String(error)); }
}
function validStoredText(text) { return storedValidationError(text) === null; }
function pauseForInvalidAutosave(error) {
  runtime.saveValidationError = error;
  // Do not let the simulation advance weeks of unsaved progress.
  runtime.speed = 0;
  if (runtime.timer != null) clearInterval(runtime.timer);
  runtime.timer = null;
}
function queueIndexedDBSave(options = {}, reset = false) {
  if (!runtime.S || (runtime.S.settings?.autoSave === false && options.force !== true && !reset) ||
      (runtime.saveProtection && !options.replace && !reset)) return null;
  let json;
  try {
    json = JSON.stringify(runtime.S);
    const invalid = storedValidationError(json);
    if (invalid) throw new Error(invalid);
    runtime.saveValidationError = null;
  } catch (error) {
    // The browser has not failed and no stored data was found unreadable.
    // Keep the last good snapshot and retry on the next valid update instead
    // of entering the destructive-looking Save recovery flow.
    pauseForInvalidAutosave({ operation:'Validate pending IndexedDB autosave',
      name:error?.name || 'Error', message:error?.message || String(error),
      stack:typeof error?.stack === 'string' ? error.stack.slice(0,8000) : '' });
    return null;
  }
  options.onSnapshot?.(json);
  if (!reset && !options.replace && runtime.lastQueuedSave === json &&
      runtime.indexedDBSaveQueue) return runtime.indexedDBSaveQueue;
  runtime.lastQueuedSave = json;
  const task = (runtime.indexedDBSaveQueue || Promise.resolve(true)).then(async () => {
    if (runtime.saveProtection && !options.replace && !reset) return false;
    const result = await commitSnapshot(json, {
      replace: options.replace === true, reset, validatePrevious: validStoredText
    });
    const cache = runtime.indexedDBSnapshots ||= { current: null, previous: null, unreadable: null };
    if (reset) cache.previous = null;
    else if (result.previous != null && result.previous !== json) {
      if (options.replace) cache.unreadable = result.previous;
      else cache.previous = result.previous;
    }
    cache.current = json;
    if (reset) {
      // A confirmed reset must not resurrect the old localStorage save if
      // the browser later clears IndexedDB independently.
      try {
        localStorage.removeItem(SAVE_KEY);
        localStorage.removeItem(BACKUP_KEY);
      } catch {}
    }
    runtime.mem = null;
    runtime.saveProtection = null;
    return true;
  }).catch(error => {
    runtime.mem = json;
    saveFailure(error?.message === 'Previous save is unreadable' ? 'unreadable' :
      'storage', 'Commit IndexedDB snapshot', error, { preserve: true });
    if(!options.replace && !reset && runtime.saveProtection.kind==='storage')runtime.saveProtection.retryable=true;
    runtime.lastQueuedSave = null;
    return false;
  });
  runtime.indexedDBSaveQueue = task;
  return task;
}
// Cloud-mode writes use a separate queue and *never* commit to the guest
// IndexedDB or legacy localStorage keys. The same validator protects both.
function cloudWrite(options = {}) {
  if (!runtime.S || (runtime.S.settings?.autoSave===false && options.force!==true) ||
      (runtime.saveProtection && !options.replace)) return null;
  // R(), HUD and other UI renders call save() even without mutations.
  // In cloud mode these calls must never serialize or schedule an upload.
  if(options.force!==true && options.replace!==true) return Promise.resolve(true);
  let json;
  try {
    json=JSON.stringify(runtime.S);
    const problem=storedValidationError(json);
    if(problem)throw new Error(problem);
    runtime.saveValidationError=null;
  } catch(error) {
    const reason=error?.message||String(error);
    pauseForInvalidAutosave({operation:'Validate pending cloud save',
      name:error?.name||'Error',message:reason,stack:''});
    markCloudValidationFailure(reason);
    return null;
  }
  options.onSnapshot?.(json);
  return queueCloudSnapshot(json,{force:true,replace:!!options.replace});
}
// Only the tail of a completed simulation tick calls this function.
function autosaveAfterSimulation() {
  if(runtime.storageMode!=='cloud' || runtime.S?.settings?.autoSave===false)return null;
  markCompletedSimulationChange();
  if(!reserveCloudAutosaveAfterSimulation())return null;
  return cloudWrite({force:true});
}
function savePersisted(options = {}) {
  if (runtime.storageMode === 'cloud')
    return cloudWrite(options) || Promise.resolve(false);
  if (runtime.storageMode === 'account-choice' || runtime.storageMode === 'practice') return Promise.resolve(false);
  if (runtime.storageMode !== 'indexeddb') return save(options);
  const queued = queueIndexedDBSave(options);
  return queued || Promise.resolve(false);
}

function save(options = {}) {
  if (runtime.storageMode === 'cloud') return !!cloudWrite(options);
  if (runtime.storageMode === 'account-choice' || runtime.storageMode === 'practice') return false;
  if (runtime.storageMode === 'indexeddb') return !!queueIndexedDBSave(options);
  if (!runtime.S || (runtime.S.settings?.autoSave === false && options?.force !== true)) return false;
  // A failed startup import is not a new-game decision. R() and pagehide may
  // call save immediately, so they must never replace an unreadable old save.
  if (runtime.saveProtection && options?.replace !== true) return false;
  let json;
  try {
    json = JSON.stringify(runtime.S);
    if (typeof json !== 'string') throw new TypeError('Game state did not serialize to a JSON string.');
    const invalid = storedValidationError(json);
    if (invalid) {
      pauseForInvalidAutosave({ operation:'Validate pending localStorage autosave',
        name:'SaveValidationError', message:invalid, stack:'' });
      return false;
    }
    runtime.saveValidationError = null;
    options?.onSnapshot?.(json);
    const packed = compressJson(json);
    const previous = localStorage.getItem(SAVE_KEY);
    if (previous !== null && previous !== packed) {
      if (runtime.saveProtection || options?.replace === true) {
        // Replacing a save on purpose (backup restore or import) must archive
        // the previous primary before doing anything destructive. Never
        // discard the last playable primary on an archive/quota failure.
        localStorage.setItem(RECOVERY_KEY, previous);
      } else {
        // Do not rotate a corrupted primary over the last good backup, or
        // silently "repair" the primary using unrelated in-memory data.
        let valid = false;
        try { valid = validCoreState(JSON.parse(decodeJson(previous))); } catch {}
        if (!valid) {
          saveFailure('unreadable', 'Validate previous localStorage save',
            new Error('Existing primary save failed structural validation.'));
          runtime.mem = json;
          return false;
        }
        // A backup failure may allow a normal save to proceed, but never
        // changes an existing good backup. Primary failure also leaves the
        // previous primary and backup intact.
        try { localStorage.setItem(BACKUP_KEY, previous); } catch {}
      }
    }
    localStorage.setItem(SAVE_KEY, packed);
    if (localStorage.getItem(SAVE_KEY) !== packed) throw new Error('Primary save verification failed.');
  } catch (error) {
    // Failed explicit import/restore must remain read-only. A subsequent UI
    // render or pagehide may call save() without replace; allowing that write
    // would silently overwrite the original we could not archive.
    saveFailure('storage', 'Write or verify localStorage save', error, { preserve: true });
    if(!options?.replace)runtime.saveProtection.retryable=true;
    runtime.mem = json || null;
    return false;
  }
  runtime.mem = null;
  runtime.saveProtection = null;
  return true;
}
// Explicitly confirmed new-game resets are not recovery attempts. Retaining
// the unreadable primary and last backup can exhaust localStorage quota and
// keep the protection flag active even after the player has reset the game.
// Do not use this for startup, autosave, or an implicit new-game creation.
function saveResetGame() {
  if (runtime.storageMode === 'cloud')
    return cloudWrite({force:true,replace:true}) || Promise.resolve(false);
  if (runtime.storageMode === 'account-choice' || runtime.storageMode === 'practice') return Promise.resolve(false);
  if (runtime.storageMode === 'indexeddb')
    return queueIndexedDBSave({ force: true, replace: true }, true) || Promise.resolve(false);
  if (!runtime.S) return false;
  const primary = readStored(SAVE_KEY), backup = readStored(BACKUP_KEY);
  // Never proceed with a destructive reset when storage could not be read.
  if (primary.failed || backup.failed) {
    saveFailure('storage', 'Read storage before reset',
      primary.error || backup.error || new Error('Browser storage could not be read.'), { preserve: true });
    return false;
  }
  const oldPrimary = primary.raw, oldBackup = backup.raw;
  const oldProtection = runtime.saveProtection;
  let json;
  try {
    json = compressJson(JSON.stringify(runtime.S));
    // The old data has been explicitly discarded in the reset confirmation.
    // Clearing first avoids a quota failure when a large old save must be
    // duplicated into both the archive and the new primary save.
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(BACKUP_KEY);
    localStorage.setItem(SAVE_KEY, json);
    if (localStorage.getItem(SAVE_KEY) !== json) throw new Error('Save verification failed.');
  } catch (error) {
    // The reset must never falsely claim success. Restore prior bytes when
    // possible, and keep autosave blocked so no subsequent render overwrites
    // the failed recovery.
    try {
      if (oldPrimary != null) localStorage.setItem(SAVE_KEY, oldPrimary);
      if (oldBackup != null) localStorage.setItem(BACKUP_KEY, oldBackup);
    } catch {}
    saveFailure('storage', 'Write or verify reset save', error, { preserve: true });
    if (oldProtection?.kind && oldProtection.kind !== 'storage')
      runtime.saveProtection.kind = oldProtection.kind;
    return false;
  }
  runtime.mem = null;
  runtime.saveProtection = null;
  return true;
}
// Use this entry point only at startup: unlike load(), it distinguishes a
// missing save from an existing one that can no longer be read. A fallback
// autosave is loaded read-only until the user explicitly accepts restoration.
function startupLoad() {
  if(runtime.storageMode==='practice')return false;
  if (hasIndexedDB()) return startupLoadIndexedDB();
  runtime.storageMode = 'localStorage';
  return startupLoadLegacy();
}
async function startupLoadIndexedDB() {
  runtime.saveProtection = null;
  runtime.storageMode = 'opening';
  try {
    let snapshots = await readSnapshots();
    if (snapshots.current == null && snapshots.previous == null) {
      const primary = readStored(SAVE_KEY), backup = readStored(BACKUP_KEY),
        archive = readStored(RECOVERY_KEY);
      if (primary.failed || backup.failed || archive.failed)
        throw new Error('Legacy save storage cannot be read');
      if (primary.raw != null || backup.raw != null || archive.raw != null) {
        await seedSnapshots({ current: primary.raw, previous: backup.raw,
          unreadable: archive.raw });
        // Read the actual transaction result; concurrent tabs may already
        // have seeded newer data.
        snapshots = await readSnapshots();
      }
    }
    runtime.indexedDBSnapshots = snapshots;
    runtime.indexedDBSaveQueue = Promise.resolve(true);
    runtime.lastQueuedSave = null;
    runtime.storageMode = 'indexeddb';
    if (snapshots.current != null && load(snapshots.current)) return true;
    if (snapshots.previous != null && load(snapshots.previous)) {
      saveFailure('backup', 'Recover IndexedDB backup',
        new Error('Primary save could not be validated; loaded previous snapshot.'));
      return true;
    }
    if (snapshots.current != null || snapshots.previous != null)
      saveFailure('unreadable', 'Validate IndexedDB startup snapshots',
        runtime.lastLoadError || new Error('Primary and previous saves failed validation.'));
    return false;
  } catch (error) {
    // A failed IndexedDB open/migration must not initialize an empty game
    // over a previously saved studio. Keep the existing local data intact.
    runtime.storageMode = 'indexeddb';
    saveFailure('storage', 'Open or migrate IndexedDB save', error);
    return false;
  }
}
function startupLoadLegacy() {
  runtime.saveProtection = null;
  const primary = readStored(SAVE_KEY), backup = readStored(BACKUP_KEY);
  if (primary.failed || backup.failed) {
    saveFailure('storage', 'Read startup localStorage save',
      primary.error || backup.error || new Error('Browser storage read failed.'));
    return false;
  }
  // On an existing origin, disk wins over any temporary unsaved memory.
  // An unreadable primary is NEVER rescued implicitly by a pending mem save.
  if (primary.text !== null && load(primary.text)) return true;
  if (backup.text !== null && load(backup.text)) {
    saveFailure('backup', 'Recover localStorage backup',
      new Error('Primary save failed validation; previous autosave loaded.'));
    return true;
  }
  if (primary.text !== null || backup.text !== null) {
    saveFailure('unreadable', 'Validate startup save',
      runtime.lastLoadError || new Error('Primary and backup saves failed validation.'));
    return false;
  }
  if (runtime.mem && load(runtime.mem)) return true;
  return false;
}
function loadSavedBackup() {
  const backup = readSaved(BACKUP_KEY);
  return !!backup && load(backup);
}

// Validate and migrate a file in isolation before replacing the current game.
function parseGameSave(text, target = {tab:runtime.tab}) {
  const state = JSON.parse(decodeJson(text));
  if (!validCoreState(state)) throw new Error('Save failed structural validation before migration.');
  migrateGame(state,target);
  visitOther(state,other=>migrateGame(other,{tab:other.ui?.tab || 'ceo'}));
  initResources(state);
  restoreGameSales(state);
  if (!validCoreState(state)) throw new Error('Migrated save failed validation.');
  return state;
}
function migrateGame(state,target) {
  // Guides used to run in real saves. Retain the studio and all paid work,
  // but never restore an accelerated practice clock in a real session.
  delete state.firstGameGuide;
  normalizeLegacyFields(state);
  migrateLaunchCategories(state);
  migrateFrameworkIcons(state);
  migrateGameConcept(state);
  migrateSocialState(state);
  migrateSocialPublicity(state);
  migrateFinance(state);
  migrateSalesReports(state);
  migrateMarket(state);
  migrateLiveHealth(state);
  migrateStages(state);
  migrateDesignState(state);
  migrateFeatureProduction(state);
  migrateRosterState(state);
  migrateBannerState(state);
  state.activeBannerIds = activeBanners(state).map(banner => banner.id);
  normalizeSettings(state);
  migrateReleaseState(state);
  migrateLiveAnalytics(state);
  migrateReleasePlanning(state);
  migratePromotions(state);
  migrateEndgame(state);
  reconcileReleasePlanning(state);
  migratePlayerEconomy(state);
  migrateEconomyPacks(state);
  migrateGachaPulls(state);
  migrateQuality(state);
  migrateMarketingState(state);
  migrateMarketingActivities(state);
  migrateStaffState(state);
  migrateOrganizationState(state);
  migrateEmployeeWellbeing(state);
  migrateWorkforce(state);
  migrateManagementLegacy(state);
  migrateExecutivePlanning(state);
  migrateManagerRosterNames(state);
  migrateManagerRosterProfiles(state);
  migrateDepartmentAutomation(state);
  migrateCEOEvents(state);
  if (state.ph >= 2 && !state.gacha) {
    state.gacha = { currency: 'Crystals', access: 'Earned and purchased', cost: 160,
      rate: .8, mid: 5.1, pity: 90, featured: 50, carry: true, featuredGuarantee: false };
  }
  normalizeNavigation(state, target);
}

function load(json) {
  const previous = runtime.S;
  const previousTab = runtime.tab;
  try {
    runtime.lastLoadError = null;
    if (json !== undefined && typeof json !== 'string') return false;
    const text = json !== undefined ? json : runtime.mem || readSaved(SAVE_KEY);
    if (!text) return false;
    runtime.S = parseGameSave(text, runtime);
    resumeLaunchStages(runtime.S);
    runtime.saveValidationError = null;
    return true;
  } catch (error) {
    runtime.lastLoadError = error;
    runtime.S = previous;
    runtime.tab = previousTab;
    return false;
  }
}

// Keep the old entry point for saves/bookmarks while the controls live in Settings.
function dataModal(){selectTab('settings')}

export { save, savePersisted, autosaveAfterSimulation, saveResetGame, load, startupLoad, loadSavedBackup, storedSaveText,
  hasStoredSnapshot, hasStoredBackup, parseGameSave, recoveryStatus, dataModal, describeInvalidGameState };
