import { launchBannerOrder } from './launch-roster.js';
import { projectCash } from './company-resources.js';
/* Unscheduled banner commissions live outside state.bans until placed on the
 * calendar. This preserves the legacy save validator, launch requirement,
 * overlap rules, and actual banner revenue simulation. */
import { RO, C } from './config.js';
import { BANNER_TYPES, bannerPlanningStatus, saveBanner, limitedLineupValid, featuredReservedInVersion } from './banners.js';
import { pendingReleasePlan, setReleaseBannerLinked } from './release-planning.js';

const positive = value => Number.isSafeInteger(value) && value > 0;
const planScope = state => state?.ph === 2 ? 0 : pendingReleasePlan(state)?.id ?? null;
const kindOf = kind => BANNER_TYPES.find(type => type.id === kind);
const allDrafts = state => Array.isArray(state?.ui?.bannerDrafts) ? state.ui.bannerDrafts : [];
const draftError = error => ({ok:false,error});

export function bannerDrafts(state) {
  const scope = planScope(state);
  return scope == null ? [] : allDrafts(state).filter(draft => draft?.planId === scope &&
    positive(draft.id) && kindOf(draft.kind) && typeof draft.name === 'string' &&
    draft.name.length > 0 && draft.name.length <= 60 && Array.isArray(draft.pool) &&
    draft.pool.length > 0 && draft.pool.length <= 100 && draft.pool.every(positive) &&
    (kindOf(draft.kind).persistent ? draft.w === null : positive(draft.w) && draft.w <= 12));
}

function validatedDraft(state, input, editDraftId = null) {
  const planning = bannerPlanningStatus(state);
  // An approved launch can have undated manager drafts immediately after QA.
  // Placing any of them still goes through the normal calendar gates.
  const afterQA=state.ph===2 && state.qa && launchBannerOrder(state) && positive(input?.managerId);
  if (!planning.editable && !afterQA) return draftError(planning.reason);
  if (!input || typeof input !== 'object') return draftError('Choose banner settings.');
  const type = kindOf(input.kind), name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!type || !name || name.length > 60) return draftError('Enter a banner type and name of up to 60 characters.');
  const pool = input.pool;
  if (!Array.isArray(pool) || !pool.length || pool.length > 100 ||
      pool.some(id => !positive(id)) || new Set(pool).size !== pool.length ||
      (!type.multiMember && pool.length !== 1)) return draftError('Choose an eligible roster pool without duplicates.');
  if (featuredReservedInVersion(state, type.id, pool[0], { draftId: editDraftId }))
    return draftError('This featured 5-star is already assigned to another banner in this version. Choose a different character or weapon.');
  if(type.id==='weapon' && (pool.length!==1 || !(state.items||[]).some(item=>
    item.id===pool[0] && item.done && item.t==='5w' && item.weaponTier==='limited')))
    return draftError('A Weapon banner requires one finished Limited 5-star weapon.');
  if(type.id==='limited'&&!limitedLineupValid(state,pool))
    return draftError('A limited banner needs one Limited/Special 5-star and exactly three distinct 4-star characters.');
  if (pool.some(id => {
    const item = (state.items || []).find(item => item.id === id);
    return !item || !item.done || !Object.hasOwn(RO,item.t) ||
      (type.itemKind !== 'any' && item.t[1] !== (type.itemKind === 'weapon' ? 'w' : 'c'));
  })) return draftError('All banner members must be completed and match the banner type.');
  if (!type.persistent && (!positive(input.w) || input.w < type.minWeeks || input.w > type.maxWeeks))
    return draftError('Choose a duration from 1 to 12 weeks.');
  if (!(Number.isFinite(state.gacha?.rate) && state.gacha.rate > 0 && state.gacha.rate <= 100))
    return draftError('Configure a valid gacha rate first.');
  return {ok:true,fields:{kind:type.id,name,pool:pool.slice(),
    w:type.persistent ? null : input.w,rerun:input.rerun === true}};
}

export function createBannerDraft(state, input) {
  const checked = validatedDraft(state,input);
  if (!checked.ok) return checked;
  if (projectCash(state) < C.bannerCost) return draftError('The studio cannot afford this banner.');
  if (bannerDrafts(state).length >= 24) return draftError('Schedule or remove an existing banner before creating more.');
  state.ui ||= {};
  const nextId = Math.max(0, positive(state.ui.bannerDraftSequence) ? state.ui.bannerDraftSequence : 0,
    ...allDrafts(state).map(draft => positive(draft.id) ? draft.id : 0)) + 1;
  const draft = {id:nextId,planId:planScope(state),...checked.fields};
  state.ui.bannerDraftSequence = nextId;
  if (!Array.isArray(state.ui.bannerDrafts)) state.ui.bannerDrafts = [];
  state.ui.bannerDrafts.push(draft);
  return {ok:true,draft,cost:0};
}

export function updateBannerDraft(state, id, input) {
  const existing = bannerDrafts(state).find(draft => draft.id === id);
  if (!existing) return draftError('This unscheduled banner is no longer available.');
  const checked = validatedDraft(state,input,id);
  if (!checked.ok) return checked;
  Object.assign(existing,checked.fields);
  return {ok:true,draft:existing,cost:0};
}

export function removeBannerDraft(state, id) {
  const planning = bannerPlanningStatus(state);
  if (!planning.editable) return draftError(planning.reason);
  const draft = bannerDrafts(state).find(draft => draft.id === id);
  if (!draft) return draftError('This draft is no longer available.');
  state.ui.bannerDrafts = allDrafts(state).filter(entry => entry !== draft);
  return {ok:true,draft};
}

export function scheduleBannerDraft(state, id, week, slot=0) {
  const planning = bannerPlanningStatus(state);
  if (!planning.editable) return draftError(planning.reason);
  const draft = bannerDrafts(state).find(entry => entry.id === id);
  if (!draft) return draftError('Choose a banner from the unscheduled list.');
  if (!positive(week) || week < planning.minWeek)
    return draftError('Choose a week on or after week ' + planning.minWeek + '.');
  const input = {kind:draft.kind,name:draft.name,pool:draft.pool,
    w:draft.w,s:week,rerun:draft.rerun,
    ...(['limited','weapon'].includes(draft.kind)?{slot}: {})};
  // Validate the entire placement + release association on a disposable copy.
  // The original draft, funds and calendar must remain untouched on a failed
  // release-link check (e.g. a headliner excluded from the update package).
  const pending = state.ph === 3 ? pendingReleasePlan(state) : null;
  if (pending) {
    const preview = structuredClone(state);
    const staged = saveBanner(preview,input,undefined,draft.id);
    if (!staged.ok) return staged;
    const linked = setReleaseBannerLinked(preview,pending.id,staged.banner.id,true);
    if (!linked.ok) return draftError(linked.error);
  }
  const result = saveBanner(state,input,undefined,draft.id);
  if (!result.ok) return result;
  if (pending) {
    const linked = setReleaseBannerLinked(state,pending.id,result.banner.id,true);
    // All validation was checked before charging and consuming the draft.
    // Fail closed if a future model change makes the real commit diverge.
    if (!linked.ok) return draftError(linked.error);
  }
  state.ui.bannerDrafts = allDrafts(state).filter(entry => entry !== draft);
  return { ...result, draft };
}
