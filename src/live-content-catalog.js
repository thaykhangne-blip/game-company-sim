// Original presets inspired by familiar live-service game event formats.
const GENERAL_EVENT_PRESETS = [
  {id:'casual',name:'Casual mini-game',icon:'🎲',description:'Fast, friendly mini-games with easy rewards.',cost:12000,need:16,bonus:3,
    stages:[['Mini-game rules','des',25],['Art and rewards','art',35],['Implementation and QA','eng',40]]},
  {id:'combat',name:'Combat challenge',icon:'⚔️',description:'Boss gauntlets, timed battles and score challenges.',cost:22000,need:29,bonus:6,
    stages:[['Encounter rules','des',25],['Enemy encounters','eng',45],['Balance and QA','eng',30]]},
  {id:'exploration',name:'Exploration hunt',icon:'🗺️',description:'Discover locations, clues and hidden collectibles.',cost:19000,need:25,bonus:5,
    stages:[['Route planning','des',25],['World objects','art',35],['Integration and QA','eng',40]]},
  {id:'puzzle',name:'Puzzle trial',icon:'🧩',description:'Logic puzzles, riddles and short thinking challenges.',cost:14000,need:19,bonus:4,
    stages:[['Puzzle design','des',35],['Puzzle assets','art',25],['Integration and QA','eng',40]]},
  {id:'rhythm',name:'Rhythm festival',icon:'🎵',description:'Music timing games and performance challenges.',cost:18000,need:24,bonus:5,
    stages:[['Music challenge','des',25],['Audio and animation','art',40],['Timing and QA','eng',35]]},
  {id:'photography',name:'Photo contest',icon:'📸',description:'Themed snapshots, poses and photo objectives.',cost:11000,need:15,bonus:3,
    stages:[['Challenge rules','des',25],['Photo prompts','art',35],['Integration and QA','eng',40]]},
  {id:'login',name:'Login celebration',icon:'🎁',description:'Daily login gifts and simple milestone rewards.',cost:6000,need:9,bonus:2,
    stages:[['Reward schedule','cm',35],['Reward art','art',25],['Delivery checks','eng',40]]},
  {id:'double-drops',name:'Bonus reward campaign',icon:'💎',description:'Extra material drops and farming rewards.',cost:8000,need:11,bonus:2,
    stages:[['Reward balancing','des',40],['Campaign setup','eng',35],['Reward QA','eng',25]]},
  {id:'festival',name:'Story festival',icon:'🎭',description:'Limited-time quests, celebrations and character scenes.',cost:24000,need:31,bonus:6,
    stages:[['Festival story','des',30],['Themed artwork','art',35],['Quests and QA','eng',35]]},
  {id:'coop',name:'Co-op challenge',icon:'🤝',description:'Group missions with shared goals and prizes.',cost:27000,need:35,bonus:7,
    stages:[['Co-op design','des',25],['Shared objectives','eng',45],['Multiplayer QA','eng',30]]}
];
// A flagship is the headline production for one version, while general
// events are smaller activities that may run in the same release.
const FLAGSHIP_EVENT_PRESETS = [
  { id:'headline-story', name:'Flagship story celebration', icon:'🌠',
    description:'A cinematic multi-chapter celebration with narrative quests and rewards.',
    cost:62000, need:68, bonus:10,
    stages:[['Major event script','des',25],['Signature environments and cutscenes','art',30],
      ['Event systems and quests','eng',30],['Full event QA','eng',15]] },
  { id:'world-festival', name:'Grand world festival', icon:'🎆',
    description:'A spectacular festival hub with multiple modes and festival-wide goals.',
    cost:68000, need:74, bonus:11,
    stages:[['Festival framework','des',25],['Festival world and art','art',35],
      ['Multi-mode implementation','eng',25],['Balancing and QA','eng',15]] },
  { id:'ultimate-tournament', name:'Champion tournament', icon:'🏆',
    description:'A large competitive PvE championship spanning several challenge tiers.',
    cost:58000, need:65, bonus:9,
    stages:[['Tournament bracket','des',25],['Arena and effects','art',25],
      ['Champion encounters','eng',35],['Tournament QA','eng',15]] },
  { id:'cross-region-adventure', name:'Grand expedition', icon:'🧭',
    description:'A multi-region quest chain with exploration, puzzles and finale encounters.',
    cost:72000, need:78, bonus:11,
    stages:[['Expedition route','des',25],['New exploration assets','art',35],
      ['World event integration','eng',25],['Expedition QA','eng',15]] }
];
const LIVE_EVENT_PRESETS = [
  ...GENERAL_EVENT_PRESETS.map(preset => ({ ...preset, category:'general', durationWeeks:2 })),
  ...FLAGSHIP_EVENT_PRESETS.map(preset => ({ ...preset, category:'flagship', durationWeeks:4 }))
];
const LIVE_COSMETIC_PRESETS = [
  {id:'outfit',name:'Character outfit',icon:'👗',target:'character',
    description:'Design an outfit for a planned, in-production or released character.',cost:16000,need:23,bonus:3,
    stages:[['Outfit concept','art',30],['Costume modelling','art',45],['In-game testing','eng',25]]},
  {id:'weapon-skin',name:'Weapon appearance',icon:'🗡️',target:'weapon',
    description:'Create an appearance for a planned, in-production or released weapon.',cost:11000,need:17,bonus:2,
    stages:[['Weapon art direction','art',30],['Asset creation','art',45],['Equip and QA','eng',25]]},
  {id:'profile-card',name:'Profile card',icon:'🪪',target:null,
    description:'Collectible player profile artwork and frames.',cost:6000,need:10,bonus:1,
    stages:[['Graphic concepts','art',45],['UI integration','eng',35],['Display QA','eng',20]]},
  {id:'namecard',name:'Namecard and avatar',icon:'🖼️',target:null,
    description:'Avatars, namecards and badges for player profiles.',cost:7000,need:11,bonus:1,
    stages:[['Artwork','art',55],['Profile integration','eng',30],['Display QA','eng',15]]},
  {id:'lobby',name:'Lobby theme',icon:'🏙️',target:null,
    description:'A themed game home screen and decorative effects.',cost:14500,need:20,bonus:3,
    stages:[['Theme design','art',35],['Scene assembly','art',40],['Performance QA','eng',25]]},
  {id:'effects',name:'Visual effects pack',icon:'✨',target:null,
    description:'New menu and battle-ready visual flourishes.',cost:12500,need:17,bonus:2,
    stages:[['Effects concepts','art',30],['Visual effects','art',45],['Readability QA','eng',25]]}
];
const getEventPreset = id => LIVE_EVENT_PRESETS.find(item=>item.id===id) || null;
const getCosmeticPreset = id => LIVE_COSMETIC_PRESETS.find(item=>item.id===id) || null;
export { LIVE_EVENT_PRESETS, GENERAL_EVENT_PRESETS, FLAGSHIP_EVENT_PRESETS, LIVE_COSMETIC_PRESETS, getEventPreset, getCosmeticPreset };
