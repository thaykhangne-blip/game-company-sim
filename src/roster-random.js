import { RO, STYLES, FEATURES } from './config.js';

const CHARACTER_NAMES = ['Aster', 'Mira', 'Kael', 'Lyra', 'Soren', 'Nia', 'Elio', 'Tala', 'Veya', 'Ren', 'Iris', 'Lumi'];
const CHARACTER_SURNAMES = ['Vale', 'Ashwind', 'Dawn', 'Maris', 'Riven', 'Sol', 'Wren', 'Winter', 'Skye', 'Lark', 'Voss', 'Aurin'];
const WEAPON_NAMES = ['Dawn', 'Nightfall', 'Starlit', 'Silent', 'Crimson', 'Silver', 'Emerald', 'Radiant', 'Frostbound', 'Storm', 'Eclipse', 'Amber'];
const WEAPON_TITLES = ['Oath', 'Promise', 'Echo', 'Legacy', 'Refrain', 'Vigil', 'Wish', 'Anthem', 'Crest', 'Resolve', 'Pledge', 'Memory'];
const CHARACTER_STORIES = [
  'seek a lost mentor across forgotten cities',
  'protect a promise made before their first battle',
  'follow a map that changes under the stars',
  'carry their hometown’s hopes into every mission',
  'search for the truth behind a vanished expedition',
  'turn old rivalries into hard-earned alliances'
];
const WEAPON_STORIES = [
  'preserves a maker’s vow through every battle',
  'hides a story passed between generations',
  'echoes a triumph its first wielder never claimed',
  'recalls a workshop once thought lost',
  'bears the marks of countless journeys',
  'honors those who forged a path for its wielder'
];
const NAME_ATTEMPTS = 16;
const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const validType = type => typeof type === 'string' && Object.hasOwn(RO, type);
const keyForName = value => typeof value === 'string' ? value.trim().toLowerCase() : '';

// Injectable randomness keeps this module independent of the simulation seed.
// Clamp boundary values so an injected generator cannot index past an option list.
function unit(random) {
  const value = random();
  return Number.isFinite(value) ? Math.max(0, Math.min(1 - Number.EPSILON, value)) : 0;
}
const pick = (values, random) => values[Math.floor(unit(random) * values.length)];

function category(state, field) {
  const values = state?.framework?.[field];
  return Array.isArray(values) && values.length > 0 && values.length <= 30 &&
    values.every(value => typeof value === 'string' && value.trim() && value.length <= 40)
    ? values : null;
}

function profileCategories(state, weapon) {
  const roles = category(state, weapon ? 'functions' : 'roles');
  const types = category(state, 'types');
  const elements = weapon ? null : category(state, 'elements');
  return roles && types && (weapon || elements) ? { roles, types, elements } : null;
}

function generateName(state, weapon, draft, random) {
  const used = new Set((Array.isArray(state?.items) ? state.items : [])
    .map(item => keyForName(item?.n)).filter(Boolean));
  const current = keyForName(draft.name);
  if (current) used.add(current);
  let candidate = '';
  for (let attempt = 0; attempt < NAME_ATTEMPTS; attempt++) {
    candidate = weapon
      ? pick(WEAPON_NAMES, random) + ' ' + pick(WEAPON_TITLES, random)
      : pick(CHARACTER_NAMES, random) + ' ' + pick(CHARACTER_SURNAMES, random);
    if (!used.has(keyForName(candidate))) return candidate;
  }
  // More suffix candidates than occupied names guarantees termination, even
  // with a constant RNG or a roster that has exhausted the name combinations.
  for (let index = 2; index <= used.size + 2; index++) {
    const suffix = ' ' + index;
    const unique = candidate.slice(0, 40 - suffix.length) + suffix;
    if (!used.has(keyForName(unique))) return unique;
  }
  return null;
}

function joinActions(actions) {
  return actions.length < 2 ? actions[0] : actions.length === 2 ? actions.join(' and ') :
    actions.slice(0, -1).join(', ') + ', and ' + actions.at(-1);
}

function generateLore(state, weapon, draft, random) {
  const categories = profileCategories(state, weapon);
  if (!categories) return null;
  const name = typeof draft.name === 'string' && draft.name.trim() ? draft.name.trim().slice(0, 40) :
    weapon ? 'This weapon' : 'This character';
  const role = categories.roles.includes(draft.role) ? draft.role : null;
  const type = categories.types.includes(draft.weaponType) ? draft.weaponType : null;
  const style = STYLES.includes(draft.style) ? draft.style.toLowerCase() : null;
  let profile, story;
  if (weapon) {
    profile = type ? `${name} is a ${type}${role ? ' built for ' + role : ''}.` :
      role ? `${name} was crafted for ${role}.` : `${name} carries the mark of an unknown maker.`;
    story = `${style ? 'Its ' + style + ' design' : 'Its design'} ${pick(WEAPON_STORIES, random)}.`;
  } else {
    const element = categories.elements.includes(draft.element) ? draft.element : null;
    const actions = [];
    if (element) actions.push('channels ' + element);
    if (type) actions.push('fights with ' + type);
    if (role) actions.push('serves as ' + role);
    profile = name + ' ' + (actions.length ? joinActions(actions) : 'sets out on a new journey') + '.';
    story = `${style ? 'With a ' + style + ' presence, they' : 'They'} ${pick(CHARACTER_STORIES, random)}.`;
  }
  // Category limits keep the complete profile in the first sentence. The final
  // cap also protects callers that supplied a draft outside the form controls.
  return (profile + ' ' + story).slice(0, 300);
}

function generateRosterField(state, type, field, currentDraft = {}, random = Math.random) {
  if (!validType(type) || typeof field !== 'string' || typeof random !== 'function') return null;
  const weapon = type[1] === 'w', draft = isRecord(currentDraft) ? currentDraft : {};
  if (field === 'name') return generateName(state, weapon, draft, random);
  if (field === 'style') return pick(STYLES, random);
  if (field === 'lore') return generateLore(state, weapon, draft, random);
  if (field === 'complexity') return Math.floor(unit(random) * 3);
  if (field === 'features') return FEATURES.flatMap((_, index) => unit(random) < .5 ? [index] : []);
  const feature = /^feature:(0|[1-9]\d*)$/.exec(field);
  if (feature) return Number(feature[1]) < FEATURES.length ? unit(random) < .5 : null;
  const source = field === 'role' ? category(state, weapon ? 'functions' : 'roles') :
    field === 'weaponType' ? category(state, 'types') :
      field === 'element' && !weapon ? category(state, 'elements') : null;
  return source ? pick(source, random) : null;
}

function generateRosterDraft(state, type, currentDraft = {}, random = Math.random) {
  if (!validType(type) || typeof random !== 'function') return null;
  const weapon = type[1] === 'w';
  if (!profileCategories(state, weapon)) return null;
  const previous = isRecord(currentDraft) ? currentDraft : {};
  const draft = {
    name: generateName(state, weapon, previous, random),
    style: pick(STYLES, random),
    role: generateRosterField(state, type, 'role', previous, random),
    ...(weapon ? {} : { element: generateRosterField(state, type, 'element', previous, random) }),
    weaponType: generateRosterField(state, type, 'weaponType', previous, random),
    complexity: Math.floor(unit(random) * 3),
    features: generateRosterField(state, type, 'features', previous, random)
  };
  draft.lore = generateLore(state, weapon, draft, random);
  return draft;
}

export { generateRosterField, generateRosterDraft };
