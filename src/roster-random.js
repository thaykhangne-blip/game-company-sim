import { RO, STYLES, FEATURES } from './config.js';

// Keep family and given names together by naming tradition. Short names and
// complete weapon titles give each setting a voice of its own.
const CHARACTER_NAMES = [
  'Aelwen', 'Aerin', 'Aila', 'Alaric', 'Althea', 'Amaris', 'Amaya', 'Ansel',
  'Arden', 'Aster', 'Aurelia', 'Aven', 'Bellamy', 'Caelan', 'Calista', 'Cerys', 'Ciel',
  'Cindra', 'Corin', 'Daelen', 'Dalia', 'Eira', 'Elara', 'Elowen', 'Elysia',
  'Evren', 'Faelan', 'Fiora', 'Galen', 'Ilya', 'Iris', 'Isolde', 'Juno', 'Kael', 'Kaelis',
  'Kaien', 'Kallista', 'Kieran', 'Liora', 'Lucien', 'Lysandra', 'Maelis',
  'Lyra', 'Mirelle', 'Mira', 'Neris', 'Nia', 'Noelle', 'Nyra', 'Orian', 'Orla',
  'Perin', 'Ren', 'Rielle', 'Rowan', 'Sable', 'Seren', 'Soren', 'Sorrel',
  'Sylvi', 'Tala', 'Talia', 'Thane', 'Vael', 'Veya', 'Vesper', 'Yara', 'Ysolde',
  'Zephyr', 'Zahra', 'Elio', 'Lumi'
];
const CHARACTER_SURNAMES = [
  'Vale', 'Ashwind', 'Dawnmere', 'Maris', 'Rivenhart', 'Solenne', 'Wren',
  'Wintermere', 'Skye', 'Larkspur', 'Voss', 'Aurin', 'Aetherwyn', 'Arclight',
  'Ashenveil', 'Bellrose', 'Brightvale', 'Caelthorn', 'Dawnsong', 'Emberfall',
  'Everdusk', 'Fallowmere', 'Farstrider', 'Fellstar', 'Frostvale', 'Goldleaf',
  'Gloamwood', 'Halcyon', 'Hearthwind', 'Helianthe', 'Luneveil', 'Mooncrest',
  'Nightbloom', 'Oakenhart', 'Ravenshade', 'Rosewyn', 'Silverain', 'Starling',
  'Storme', 'Sunward', 'Thornfield', 'Valebrook', 'Virelai', 'Wynthorne',
  'of Everspring', 'of the Astral Court', 'of the Blue Hour', 'of the Far Shore',
  'of the Gloaming', 'of the Jade Pavilion', 'of the Last Aurora',
  'of the Moonlit Vale', 'of the Quiet Stars', 'the Starbound', 'the Dawnsworn',
  'the Unfading'
];
const JAPANESE_NAMES = [
  ['Amamiya', 'Kazehara', 'Tsukino', 'Kisaragi', 'Minase', 'Asahina', 'Arakawa',
    'Mikage', 'Hoshino', 'Kurose', 'Fujimiya', 'Tachibana', 'Shiratori', 'Kanzaki',
    'Aoyagi', 'Sakuraba', 'Yukishiro', 'Karasuma', 'Hibino', 'Naruse'],
  ['Hiyori', 'Itsuki', 'Reika', 'Shion', 'Koharu', 'Akito', 'Tsubasa', 'Ritsu',
    'Suzu', 'Natsuki', 'Mio', 'Hibiki', 'Chihaya', 'Renji', 'Kaito', 'Iori',
    'Hotaru', 'Saki', 'Touma', 'Mizuki', 'Yuuna', 'Kaede', 'Azusa', 'Souta']
];
const CHINESE_NAMES = [
  ['Shen', 'Bai', 'Luo', 'Gu', 'Jiang', 'Xie', 'Qin', 'Lin', 'Shu', 'Chu', 'Qi',
    'Su', 'Ye', 'Yun', 'Xia', 'Wen', 'Xu', 'Lan', 'Song', 'Cui'],
  ['Yuexin', 'Mingzhu', 'Zixuan', 'Xinghe', 'Lian', 'Qingyu', 'Yao', 'Yanfei',
    'Ruoxi', 'Chenxi', 'Feng', 'Yiran', 'Zhen', 'Xiaoyu', 'Xinyi', 'Jinglan',
    'Shuang', 'Haoran', 'Jian', 'Weiran', 'Ziyu', 'Mingyue', 'Tianyi', 'Rong']
];
const WEAPON_NAMES = [
  'Abyssal', 'Aetherforged', 'Amberlit', 'Ashen', 'Auroral', 'Bellsilver',
  'Blackthorn', 'Blue Hour', 'Boreal', 'Brightstar', 'Celestial', 'Cinderwake',
  'Cloudpiercer', 'Cobalt', 'Crimson', 'Dawnlit', 'Deepwater', 'Duskborne',
  'Ebon', 'Umbral', 'Emberglass', 'Everfrost', 'Fallen Star', 'Farwanderer',
  'Firesong', 'Firstlight', 'Frostbound', 'Gilded', 'Glacierheart', 'Gloaming',
  'Goldleaf', 'Hallowed', 'Hollow Moon', 'Jade', 'Kingsbane', 'Lazuline',
  'Ivory', 'Moonlit', 'Nightbloom', 'Nightglass', 'Vermilion', 'Opaline',
  'Radiant', 'Rainswept', 'Rosegold', 'Sable', 'Silversong', 'Skyforged',
  'Starlit', 'Stormcall', 'Sunward', 'Porcelain', 'Verdant', 'Voidtouched',
  'Whispering', 'Wildfire', 'Windborne', 'Winterglass', 'Quartz', 'Amber',
  'Nightfall', 'Silent', 'Silver', 'Emerald', 'Storm'
];
const WEAPON_TITLES = [
  'Oath', 'Promise', 'Echo', 'Legacy', 'Refrain', 'Vigil', 'Wish', 'Anthem',
  'Crest', 'Resolve', 'Pledge', 'Memory', 'Aegis', 'Afterglow', 'Answer',
  'Aria', 'Benediction', 'Bloom', 'Covenant', 'Daybreak', 'Dirge',
  'Dream', 'Elegy', 'Evermore', 'Fable', 'Fate', 'Veil', 'Floraison',
  'Genesis', 'Horizon', 'Inheritance', 'Lament', 'Last Light', 'Lifeline',
  'Lullaby', 'Mercy', 'Mirage', 'Compass', 'Nocturne', 'Omen', 'Requiem',
  'Reverie', 'Sanctuary', 'Solstice', 'Prism', 'Testament', 'Threnody',
  'Tide', 'Vesper', 'Waltz', 'Wayfarer'
];
const RELICS = [
  'Song', 'Vow', 'Bell', 'Elegy', 'Chime', 'Locket', 'Whisper', 'Hymn', 'Verse',
  'Crown', 'Shard', 'Echo', 'Tears', 'Wings', 'Embers', 'Heart', 'Keeper', 'Aria',
  'Fragment', 'Key', 'Lament', 'Dream', 'Prayer', 'Mirror', 'Ballad', 'Oath'
];
const LEGENDS = [
  'of Ashen Skies', 'of Evernight', 'of Falling Stars', 'of the Deep', 'of the First Flame',
  'of the Last Dawn', 'of the Moonlit Sea', 'of the Quiet Earth', 'of the Worldtree',
  'of a Lost Summer', 'of the Wandering Tide', 'of the Sleeping Sun', 'of a Distant Shore',
  'of the Nameless', 'of the First Rain', 'of the Silver Orchard', 'of the Ninth Heaven',
  'of the Crimson Court', 'of the Hollow Star', 'of the Broken Seal', 'of the Glass Sea',
  'of the White Stag', 'of the Last Pilgrim', 'of the Dawn Chorus', 'of the Azure Gate'
];
const WORLD_NAMES = {
  fantasy: {
    characters: ['Miralys', 'Aurelle', 'Nimue', 'Sylvain', 'Ianthe', 'Runa', 'Lazuli', 'Darian',
      'Celandine', 'Eirlys', 'Nahal', 'Thessa', 'Orien', 'Maëlle', 'Ivoire', 'Leander'],
    weapons: ['Where Swallows Winter', 'A Wish in Amber', 'The Sky Remembers', 'Nine Petals of Glass',
      'Before the Lilies Wake', 'A Thousand Paper Cranes', 'When the Sea Was Gold', 'One Last Waltz',
      'The Orchard Beyond Spring', 'Until the Larks Return', 'A Promise in Blue', 'Beneath Seven Moons',
      'A Map of Fallen Leaves', 'To the End of Summer', 'Rose Without a Thorn', 'The Wind Knows Your Name']
  },
  space: {
    characters: ['Vela', 'Altair', 'Io', 'Navi', 'Aphelion', 'Lumen', 'Calypso', 'Vespera',
      'Kepler', 'Quasar', 'Mirach', 'Polaris', 'Echo', 'Cygnus', 'Asteria', 'Solstice'],
    weapons: ['Letters from Orbit', 'The Stars We Left Behind', 'A Light-Year Away', 'Halcyon Drive',
      'Between Two Suns', 'After the Last Transmission', 'Gravity in Reverse', 'Blue Shift',
      'No Signal from Eden', 'Eventide Protocol', 'Somewhere Beyond Perihelion', 'First Contact',
      'A Sky Without Coordinates', 'Parallax Error', 'Red Giant in Bloom', 'Last Train to Andromeda']
  },
  urban: {
    characters: ['Velvet', 'Moxie', 'Arlo', 'Aki', 'Cassette', 'Nell', 'Mika', 'Skip',
      'Indigo', 'Kite', 'Juniper', 'Rue', 'Coda', 'Remy', 'Zinnia', 'Static'],
    weapons: ['Midnight at Platform Nine', 'Cherry Soda Riot', 'Rain on the Overpass', 'Last Call',
      'No Sleep Till Sunrise', 'A Song for the Night Shift', 'Side B of Summer', 'After Hours',
      'One Way Ticket', 'Neon in the Rain', 'Do Not Disturb', 'Lost and Found',
      'Rooftop Radio', 'A Pocketful of Thunder', 'Crosswalk Serenade', 'Out of Service']
  },
  'dark-fantasy': {
    characters: ['Morrane', 'Veyr', 'Belladonna', 'Vesperine', 'Nyxen', 'Aldric', 'Eidra', 'Nerine',
      'Lacrimosa', 'Silas', 'Rosamund', 'Corvus', 'Malva', 'Iseult', 'Caedis', 'Odile'],
    weapons: ['When the Bells Fall Silent', 'A Saint Without a Name', 'The Last Rite of Roses',
      'Hush the Hollow Choir', 'Velvet for the Gallows', 'Where No Sun Rises', 'Thorns for a Crown',
      'The Black Orchard', 'Let the Ravens Sing', 'No Rest for Kings', 'Pale Communion',
      'What the Ashes Kept', 'Curtain of Crows', 'Mercy for the Moon', 'The Wolf at Vespers', 'Dusk Has Teeth']
  }
};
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
  const theme = state?.g?.theme;
  const world = Object.hasOwn(WORLD_NAMES, theme) ? WORLD_NAMES[theme] : WORLD_NAMES.fantasy;
  const patterns = weapon
    ? [[WEAPON_NAMES, WEAPON_TITLES], [RELICS, LEGENDS], [world.weapons]]
    : [[CHARACTER_NAMES, CHARACTER_SURNAMES], JAPANESE_NAMES, CHINESE_NAMES, [world.characters]];
  let candidate = '';
  for (let attempt = 0; attempt < NAME_ATTEMPTS; attempt++) {
    // Two draws per attempt keep seeded proposals and the rest of a draft stable.
    const [first, last] = pick(patterns, random);
    const width = last?.length || 1;
    const index = Math.floor(unit(random) * (first.length * width));
    candidate = first[Math.floor(index / width)] + (last ? ' ' + last[index % width] : '');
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

function generateRosterDraft(state, type, currentDraft = {}, random = Math.random, profile = null) {
  if (!validType(type) || typeof random !== 'function') return null;
  const weapon = type[1] === 'w';
  if (!profileCategories(state, weapon)) return null;
  const previous = isRecord(currentDraft) ? currentDraft : {};
  const draft = {
    name: generateName(state, weapon, previous, random),
    style: pick(STYLES, random),
    role: profile?.role ?? generateRosterField(state, type, 'role', previous, random),
    ...(weapon ? {} : { element: profile?.element ?? generateRosterField(state, type, 'element', previous, random) }),
    weaponType: profile?.type ?? generateRosterField(state, type, 'weaponType', previous, random),
    // Regenerating a recommended concept keeps the player's paid scope.
    complexity: profile ? previous.complexity ?? 0 : Math.floor(unit(random) * 3),
    features: profile ? [...(previous.features || [])] : generateRosterField(state, type, 'features', previous, random)
  };
  draft.lore = generateLore(state, weapon, draft, random);
  return draft;
}

export { generateRosterField, generateRosterDraft };
