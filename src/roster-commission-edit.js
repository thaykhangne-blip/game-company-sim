import { FEATURES, RO, STYLES } from './config.js';
import { postProduction } from './production-phase.js';
import { validPortrait, validWeaponArt } from './gacha-art.js';
import { frameworkIcon } from './roster-framework-icons.js';
import { projectCash } from './company-resources.js';
import { recordFinance } from './finance-model.js';
import { quoteRosterScope } from './roster-commission-plan.js';
import { currentRosterStage, rosterJobKey } from './roster-production.js';
import { canDevelopLive } from './research.js';
import { validSignatureWeapons } from './signature-weapons.js';
import { limitedRosterStatus, MAX_LIMITED_PAIRS } from './release-roster-policy.js';
import { validCharacterBannerTier } from './character-banner-tier.js';
import { canLinkCharacters } from './character-synergy.js';

const error = reason => ({ok:false, reason});
const isWeapon = item => item.t[1] === 'w';
const artKey = item => isWeapon(item) ? 'weaponArtId' : 'portraitId';
const tierKey = item => isWeapon(item) ? 'weaponTier' : 'bannerTier';
const tier = item => item[tierKey(item)] || 'standard';
const limited = item => tier(item) !== 'standard';
const features = item => Array.isArray(item.features) ? item.features : [];
const scopeIndices = item => FEATURES.flatMap(([name], i) => features(item).includes(name) ? [i] : []);
const paidScope = item => [item.t, item.complexity || 0, scopeIndices(item)];

export function canEditCommission(state, item) {
  return !!(state?.g && !state.over && [1,3].includes(state.ph) && !postProduction(state) &&
    item && Object.hasOwn(RO,item.t) && state.items.includes(item) &&
    (state.ph === 1 || !item.done || item.releasePending) &&
    !state.releaseContent?.[rosterJobKey(item.id)]?.publishedPlanId);
}

export function commissionDraft(item) {
  return {
    n:item.n, lore:item.lore || '', style:item.style || '', type:item.type || '',
    element:item.element || '', role:item.role || '', tier:tier(item), r:item.r,
    art:item[artKey(item)] || null, complexity:item.complexity || 0, extras:scopeIndices(item),
    signatureCharacterId:item.signatureCharacterId || null, baseCharacterId:item.baseCharacterId || null,
    synergyPartnerId:item.synergyPartnerId || null
  };
}

function setType(state, item, type) {
  if (item.type === type) return;
  item.type = type;
  if (isWeapon(item)) item.e = state.framework?.icons?.types?.[type] ?
    frameworkIcon(state.framework,'types',type) : '⚔️';
}

function pairError(state, candidate) {
  if (!validSignatureWeapons(candidate)) return 'Match the weapon type to its hero or choose another signature owner.';
  if (state.ph !== 3) return '';
  const pairs = items => new Set(items.filter(w => w.t === '5w' && w.signatureCharacterId)
    .map(w => w.signatureCharacterId + ':' + limited(w)));
  const before = pairs(state.items), after = pairs(candidate.items);
  for (const [index,hero] of candidate.items.entries()) {
    if (hero.t !== '5c') continue;
    const prior = state.items[index];
    if ((prior.t !== '5c' || before.has(prior.id + ':' + limited(prior))) &&
        !after.has(hero.id + ':' + limited(hero)))
      return hero.n + ' needs a matching 5★ signature weapon. Edit the pair from the hero’s card.';
  }
  for (const plan of state.releasePlans || []) {
    if (plan.status !== 'draft') continue;
    const after = limitedRosterStatus(candidate,plan);
    if (after.required && !after.ready && (after.characters > MAX_LIMITED_PAIRS ||
        after.weapons > MAX_LIMITED_PAIRS || limitedRosterStatus(state,plan).ready)) return after.reason;
  }
  return '';
}

// Compare both scopes at today's rates so a rename never reprices earlier work.
// Spent funds and completed work stay with the original job, including on a downgrade.
function quoteScopeChange(state, item, next) {
  const before = paidScope(item), after = paidScope(next);
  if (JSON.stringify(before) === JSON.stringify(after)) return {cost:0, work:0};
  const job = state.jobs?.[rosterJobKey(item.id)], active = currentRosterStage(job);
  if (item.done || !active) return error('Production is complete. Keep the finished rarity, detail and extras.');
  const old = quoteRosterScope(state,...before), revised = quoteRosterScope(state,...after);
  if (!old || !revised) return error('Choose a valid production scope.');
  const cost = Math.max(0,revised.cost - old.cost);
  const work = Math.max(0,revised.need - old.need);
  next.cost = (item.cost ?? old.cost) + cost;
  next.productionCost = (item.productionCost ?? item.cost ?? old.cost) + cost;
  next.need = job.need + work;
  next.appeal = revised.appeal;
  return {cost, work, active};
}

export function quoteCommissionEdit(state, item, draft) {
  if (!canEditCommission(state,item)) return error('This commission is no longer editable.');
  const weapon = isWeapon(item), f = state.framework || {};
  const n = typeof draft.n === 'string' && draft.n.trim();
  const lore = typeof draft.lore === 'string' && draft.lore.trim();
  if (!n || n.length > 40 || typeof lore !== 'string' || lore.length > 300 ||
      state.items.some(other => other !== item && other.n.trim().toLowerCase() === n.toLowerCase()))
    return error('Use a unique name up to 40 characters and notes up to 300 characters.');
  const allowed = (key, values) => draft[key] === (item[key] || '') || values?.includes(draft[key]);
  if (!allowed('type',f.types) || !allowed('style',STYLES) ||
      !allowed('role',weapon ? f.functions : f.roles) || (!weapon && !allowed('element',f.elements)) ||
      !(weapon ? ['standard','limited'].includes(draft.tier) : validCharacterBannerTier(draft.tier)))
    return error('Choose valid roster settings for this game.');
  if (draft.art !== null && draft.art !== item[artKey(item)] &&
      !(weapon ? validWeaponArt : validPortrait)(draft.art)) return error('Choose valid artwork.');
  if (![4,5].includes(draft.r) || ![0,1,2].includes(draft.complexity) || !Array.isArray(draft.extras) ||
      draft.extras.some(i => !Number.isInteger(i) || !FEATURES[i]) ||
      new Set(draft.extras).size !== draft.extras.length) return error('Choose a valid rarity, detail and extras.');

  const next = {...item, n, lore, style:draft.style, role:draft.role, r:draft.r, t:draft.r + item.t[1],
    [tierKey(item)]:draft.tier, complexity:draft.complexity,
    features:[...features(item).filter(name => !FEATURES.some(([key]) => name === key)),
      ...draft.extras.map(i => FEATURES[i][0])]};
  setType(state,next,draft.type);
  if (draft.art) next[artKey(item)] = draft.art;
  else delete next[artKey(item)];
  const edits = new Map([[item,next]]);
  if (weapon) {
    if (draft.signatureCharacterId && draft.signatureCharacterId!==item.signatureCharacterId &&
        !canDevelopLive(state,'signature'))return error('Research Signature weapons before assigning a signature.');
    if (draft.signatureCharacterId !== null) next.signatureCharacterId = draft.signatureCharacterId;
    else delete next.signatureCharacterId;
    if (next.signatureCharacterId && next.signatureCharacterId === item.signatureCharacterId && next.type !== item.type) {
      const owner = state.items.find(i => i.id === item.signatureCharacterId);
      if (owner && owner.type !== next.type) {
        if (!canEditCommission(state,owner)) return error('Keep the weapon type used by ' + owner.n + '.');
        if (state.items.some(w => w !== item && w.signatureCharacterId === owner.id))
          return error('Change the weapon type on ' + owner.n + ' to update all signatures together.');
        edits.set(owner,{...owner, type:next.type});
      }
    }
  } else {
    if (draft.element !== (item.element || '')) {
      next.element = draft.element;
      next.e = frameworkIcon(f,'elements',next.element);
    }
    if (draft.baseCharacterId !== (item.baseCharacterId || null)) {
      const base = state.items.find(i => i.id === draft.baseCharacterId && i.t.endsWith('c') && i.done && !i.releasePending);
      if (draft.baseCharacterId !== null && (state.ph !== 3 || !base)) return error('Choose a released hero for the variant.');
      next.characterOrigin = base ? 'variant' : 'original';
      if (base) { next.baseCharacterId = base.id; next.baseCharacterName = base.n; }
      else { delete next.baseCharacterId; delete next.baseCharacterName; }
    }
    if (draft.synergyPartnerId !== null) next.synergyPartnerId = draft.synergyPartnerId;
    else delete next.synergyPartnerId;
    // Keep the matching commissioned weapon in step, without touching a published weapon.
    for (const w of state.items.filter(i => i.signatureCharacterId === item.id)) {
      const linked = {...w};
      if (next.type !== item.type) setType(state,linked,next.type);
      if (w.r === item.r && item.r !== next.r) { linked.r = next.r; linked.t = next.r + 'w'; }
      if (w.r === item.r && limited(item) !== limited(next)) linked.weaponTier = limited(next) ? 'limited' : 'standard';
      if (linked.t === w.t && linked.type === w.type && tier(w) === tier(linked)) continue;
      if (!canEditCommission(state,w)) return error('Keep the pairing with the published weapon ' + w.n + '.');
      edits.set(w,linked);
    }
  }
  if (!weapon && (item.r !== next.r || item.synergyPartnerId !== next.synergyPartnerId)) {
    const partner = state.items.find(i => i.id === next.synergyPartnerId);
    if ((next.synergyPartnerId != null && !canLinkCharacters(next,partner)) ||
        state.items.some(i => i.synergyPartnerId === next.id && !canLinkCharacters(next,i)))
      return error('Synergy requires two different heroes with at least one 5★.');
  }
  if (next.t !== item.t || next.type !== item.type || limited(next) !== limited(item) ||
      next.signatureCharacterId !== item.signatureCharacterId) {
    const reason = pairError(state,{...state, items:state.items.map(i => edits.get(i) || i)});
    if (reason) return error(reason);
  }
  let cost = 0, work = 0;
  const changes = [];
  for (const [original, revised] of edits) {
    if ((original.r !== revised.r || limited(original) !== limited(revised)) &&
        [...(state.bans || []), ...(state.ui?.bannerDrafts || [])].some(b =>
          b.item === original.id || b.pool?.includes(original.id)))
      return error('Remove ' + original.n + ' from the banner lineup before changing its tier or rarity.');
    const quote = quoteScopeChange(state,original,revised);
    if (quote.reason) return quote;
    cost += quote.cost;
    work += quote.work;
    changes.push({original, revised, ...quote});
  }
  if (cost > 0 && cost > projectCash(state)) return error('Not enough available cash for this revision.');
  return {ok:true, cost, work, changes};
}

export function applyCommissionEdit(state, item, draft) {
  const quote = quoteCommissionEdit(state,item,draft);
  if (!quote.ok) return quote;
  for (const {original, revised, active, work} of quote.changes) {
    const key = rosterJobKey(original.id), held = state.releaseContent?.[key], job = state.jobs?.[key];
    for (const field of ['portraitId','weaponArtId','signatureCharacterId','baseCharacterId','baseCharacterName','synergyPartnerId'])
      if (!(field in revised)) delete original[field];
    Object.assign(original,revised);
    if (held) { held.name = original.n; if (held.job) held.job.lb = original.n; }
    if (job) job.lb = original.n;
    if (original.commissionPlanId && !(original.managerProfileVersion >= 2)) original.managerProfileVersion = 3;
    if (!isWeapon(original)) {
      // Tested stages retain the role that was signed off in the QA ledger.
      const concept = job?.stages?.[0];
      if (concept?.approved && !concept.qualityTest) concept.characterRole = original.role;
      if (original.production) original.production.characterRole = original.role;
    }
    if (work > 0) {
      active.stage.baseNeed = (active.stage.baseNeed ?? active.stage.need) + work;
      active.stage.need += work;
      job.need = original.need;
    }
  }
  if (quote.cost > 0) {
    state.cash -= quote.cost;
    recordFinance(state,-quote.cost,'expense','Roster production','Revise ' + item.n);
  }
  return quote;
}
