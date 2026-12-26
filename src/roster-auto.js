import { projectCash } from './company-resources.js';
import { launchRosterTier } from './launch-roster.js';
// One-click roster commissions used during initial game production.
// The generated member uses the same pricing, complete stage plan, financial
// ledger, quality gates and save schema as manually commissioned roster items.
import { RO, STYLES } from './config.js';
import { frameworkIcon } from './roster-framework-icons.js';
import { developmentCost } from './development-costs.js';
import { researchProductionQuote } from './research-progression.js';
import { canDevelopLive } from './research.js';
import { canCommissionForRelease } from './release-planning.js';
import { generateRosterDraft, generateRosterField } from './roster-random.js';
import { quoteRosterCommissionPlan, defaultRosterCommissionPlan } from './roster-commission-plan.js';
import { rosterJobKey } from './roster-production.js';
import { recordFinance } from './finance-model.js';
import { leastRepresented, rosterProfilePlan } from './roster-profile-balance.js';

const KINDS = ['4c', '5c', '4w', '5w'];
const profileFields = type => type[1] === 'w' ?
  [['functions', 'role'], ['types', 'type']] :
  [['roles', 'role'], ['elements', 'element'], ['types', 'type']];
function chooseAutoRosterType(state) {
  if (!state || state.ph !== 1) return null;
  const list = Array.isArray(state.items) ? state.items : [];
  const tally = key => list.filter(item => item.t === key).length;
  // Work toward the mandatory launch hero quota first, accounting for
  // commissioned but unfinished characters to prevent over-ordering.
  const four = Math.max(0, 5 - tally('4c'));
  const five = Math.max(0, 3 - tally('5c'));
  if (four || five) return four / 5 >= five / 3 && four ? '4c' : '5c';
  // A manual Standard pick can fill the rarity quota but leave a requested
  // Limited headliner missing. Fill it before suggesting optional weapons.
  if (launchRosterTier(state,'5c')==='limited') return '5c';
  if (launchRosterTier(state,'5w')==='limited') return '5w';
  // After meeting the queued hero targets, develop the least represented
  // rarity of weapon; ties favor the more accessible four-star line.
  return tally('4w') <= tally('5w') ? '4w' : '5w';
}

function quoteAutoRoster(state, type) {
  if (!state?.g || state.ph !== 1)
    return { ok: false, error: 'New roster commissions are available only during production, not post-production.' };
  if (!KINDS.includes(type))
    return { ok: false, error: 'Choose a 4★ or 5★ character or weapon.' };
  if (!canCommissionForRelease(state,'roster') || !canDevelopLive(state, type.endsWith('w') ? 'weapon' : 'character'))
    return { ok: false, error: 'Roster commissioning is currently locked.' };
  if (profileFields(type).some(([key]) => !Array.isArray(state.framework?.[key]) ||
      !state.framework[key].length))
    return { ok: false, error: 'Set up a complete combat framework before creating roster members.' };
  const kind = type.endsWith('w') ? 'weapon' : 'character';
  const base = RO[type];
  const spec = researchProductionQuote(state,kind,developmentCost(state,base[2]),base[3]);
  if (!spec) return { ok: false, error: 'Unable to quote this roster commission.' };
  const plan = quoteRosterCommissionPlan({
    id: state.iid + 1, t: type, n: 'Standard roster member', role: state.framework[kind === 'weapon' ? 'functions' : 'roles'][0], need: spec.need
  },defaultRosterCommissionPlan(kind),state);
  const total = spec.cost + (plan?.extraCost || 0);
  if (!plan || !Number.isFinite(total) || !Number.isSafeInteger(state.iid + 1) ||
      state.iid + 1 < 1 || (state.items || []).some(item => item.id === state.iid + 1))
    return { ok: false, error: 'Cannot create a valid roster production plan.' };
  if (projectCash(state) < total)
    return { ok: false, error: 'Not enough studio funds. This automatic commission costs ' + Math.round(total).toLocaleString('en-US') + '.' };
  return { ok: true, type, kind, spec, choices: defaultRosterCommissionPlan(kind), cost: total };
}

function previewAutoRoster(state, type) {
  const quote = quoteAutoRoster(state,type);
  return { ...quote, type, cost: quote.ok ? quote.cost :
    // Still show a price when the only problem is insufficient funds.
    (RO[type] ? developmentCost(state,RO[type][2]) : null) };
}

// The manager can prepare a whole batch before committing any job or cost.
// Manual auto-create uses this same path for a single member.
export function prepareAutoRoster(state, type, random, {entry, hero, preferredType} = {}) {
  if (random !== undefined && typeof random !== 'function') return { ok: false, error: 'A valid random source is required.' };
  const quoted = quoteAutoRoster(state,type);
  if (!quoted.ok) return quoted;
  const weapon = type.endsWith('w');
  const source = random ?? Math.random;
  const profile = rosterProfilePlan(state,type,{random, signatureHero:hero})?.profile;
  if (!profile) return { ok:false, error:'Complete the combat framework first.' };
  if (!weapon && entry) {
    profile.role = entry.role;
    profile.element = entry.element;
  }
  if (preferredType) profile.type = preferredType;
  if (!state.framework.types.includes(profile.type) ||
      !state.framework[weapon ? 'functions' : 'roles'].includes(profile.role) ||
      (!weapon && !state.framework.elements.includes(profile.element)) ||
      (hero && hero.type !== profile.type))
    return {ok:false,error:'Roster profile does not match the combat framework.'};
  const draft = generateRosterDraft(state,type,{},source,profile);
  if (draft && entry) {
    draft.name = entry.name;
    draft.lore = generateRosterField(state,type,'lore',draft,source);
  }
  if (!draft?.name || !STYLES.includes(draft.style))
    return { ok:false, error:'Unable to generate a unique roster member.' };
  const element = weapon ? undefined : draft.element;
  const role = draft.role, weaponType = draft.weaponType;
  if (!draft.lore || !role || !weaponType || (!weapon && !element) ||
      (state.items || []).some(item => item.n?.toLowerCase() === draft.name.toLowerCase()))
    return { ok:false, error:'A complete and unique roster profile could not be generated.' };
  const id = state.iid + 1;
  const item = {
    id, t:type, r:RO[type][1],
    e:weapon ? (state.framework?.icons?.types?.[weaponType] ? frameworkIcon(state.framework,'types',weaponType) : '⚔️') : frameworkIcon(state.framework,'elements',element),
    n:draft.name, pw:0, done:0, element, role, type:weaponType,
    style:draft.style, lore:draft.lore, appeal:0, complexity:0,
    features:[], cost:quoted.spec.cost, need:quoted.spec.need,
    ...(weapon ? {weaponTier:launchRosterTier(state,type)} :
      {characterOrigin:'original',bannerTier:launchRosterTier(state,type)}),
    ...(hero && type==='5w' ? {signatureCharacterId:hero.id} : {}),
    productionCost:quoted.cost
  };
  const planned = quoteRosterCommissionPlan(item,quoted.choices,state);
  if (!planned || quoted.cost !== quoted.spec.cost + planned.extraCost)
    return { ok:false, error:'Automatic production planning changed. No commission was created.' };
  item.need = planned.job.need;
  planned.job.qualityManaged = true;
  return { ok:true, item, job:planned.job, cost:quoted.cost, type };
}

// Synchronous commit of validated plans. All callers finish preparing the
// entire order and checking funds before applying the first line.
export function commitAutoRoster(state, {item, job, cost, type}) {
  state.items.push(item);
  state.jobs[rosterJobKey(item.id)] = job;
  state.iid = item.id;
  state.cash -= cost;
  recordFinance(state,-cost,'expense','Roster production',
    'Auto-created '+((item.bannerTier||item.weaponTier)==='limited'?'Limited ':'Standard ')+RO[type][0]+': '+item.n);
}

function autoCommissionRosterModel(state, request = 'auto', random) {
  const type = request === 'auto' ? chooseAutoRosterType(state) : request;
  const result = prepareAutoRoster(state,type,random);
  if (result.ok) commitAutoRoster(state,result);
  return result;
}

export { KINDS, chooseAutoRosterType, leastRepresented,
  quoteAutoRoster, previewAutoRoster, autoCommissionRosterModel };
