// The studio chooses its setting and core gameplay during pre-production.
// Retain the historical genre/monetization fields for existing save files.
const GAME_THEMES = [
  { id: 'fantasy', name: 'Fantasy', description: 'Elemental magic, kingdoms and legendary heroes.' },
  { id: 'space', name: 'Space', description: 'Star systems, futuristic worlds and interstellar adventures.' },
  { id: 'urban', name: 'Urban', description: 'Modern cities, technology and supernatural mysteries.' },
  { id: 'dark-fantasy', name: 'Dark Fantasy', description: 'Haunted realms, dangerous magic and high-stakes stories.' }
];
const RPG_TYPES = [
  { id: 'action-rpg', name: 'Action RPG', description: 'Real-time combat, dodges, abilities and direct character control.' },
  { id: 'turn-based-rpg', name: 'Turn-Based RPG', description: 'Party tactics, ordered turns, abilities and strategic encounters.' },
  { id: 'adventure-rpg', name: 'Adventure RPG', description: 'Exploration, quests, party progression and story-led discovery.' }
];
const THEME_IDS = new Set(GAME_THEMES.map(option => option.id));
const RPG_TYPE_IDS = new Set(RPG_TYPES.map(option => option.id));
const LEGACY_THEMES = {
  'Fantasy RPG': 'fantasy', 'Sci-fi': 'space', Idol: 'urban',
  'School life': 'urban', Cyberpunk: 'urban', Mythology: 'dark-fantasy'
};

function gameConceptStatus(state) {
  const game = state?.g;
  const theme = THEME_IDS.has(game?.theme);
  const mechanics = RPG_TYPE_IDS.has(game?.mechanics);
  // Pre-v0.8.26 games had no concept fields; they keep their existing production gates.
  const legacy = !!game && !Object.hasOwn(game, 'theme') && !Object.hasOwn(game, 'mechanics');
  return { theme, mechanics, legacy, ready: theme && mechanics || legacy };
}
function chooseGameTheme(state, id) {
  if (!state?.g || state.ph !== 0 || !THEME_IDS.has(id)) return false;
  state.g.theme = id;
  return true;
}
function chooseGameMechanics(state, id) {
  if (!state?.g || state.ph !== 0 || !RPG_TYPE_IDS.has(id)) return false;
  state.g.mechanics = id;
  return true;
}
function validGameConcept(game) {
  return (!Object.hasOwn(game, 'theme') || game.theme == null || THEME_IDS.has(game.theme)) &&
    (!Object.hasOwn(game, 'mechanics') || game.mechanics == null || RPG_TYPE_IDS.has(game.mechanics));
}
function migrateGameConcept(state) {
  if (!state?.g || !validGameConcept(state.g)) return;
  // Old explicit genre choices are carried forward without asking an existing
  // studio to reconfigure a game that has already entered development.
  if (!Object.hasOwn(state.g, 'theme') && typeof state.g.genre === 'string')
    state.g.theme = LEGACY_THEMES[state.g.genre] || 'fantasy';
  if (!Object.hasOwn(state.g, 'mechanics') && typeof state.g.genre === 'string')
    state.g.mechanics = 'action-rpg';
}
function gameThemeLabel(game) {
  return GAME_THEMES.find(option => option.id === game?.theme)?.name || game?.genre || 'Not chosen';
}
function gameMechanicsLabel(game) {
  return RPG_TYPES.find(option => option.id === game?.mechanics)?.name || 'Not chosen';
}

export { GAME_THEMES, RPG_TYPES, gameConceptStatus, chooseGameTheme, chooseGameMechanics,
  validGameConcept, migrateGameConcept, gameThemeLabel, gameMechanicsLabel };
