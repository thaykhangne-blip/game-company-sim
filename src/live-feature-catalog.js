import { aspectFeatures } from './aspect-features.js';
import { ASP, foundations, originalCatalog } from './feature-areas.js';
const originalIds = new Set(Object.values(originalCatalog).flat().map(([id])=>id));

const LIVE_FEATURE_GROUPS = ASP.map(([id,name,icon])=>({id,name,icon}));
const BASE_LIVE_FEATURES = [
  { id: 'team-loadouts' },
  { id: 'photo-mode', group: 'art', name: 'Photo mode', description: 'Pose, capture and share favorite characters.' },
  { id: 'inventory-filters', group: 'tech', name: 'Inventory filters', description: 'Search, sort and favorite equipment and materials.' },
  { id: 'quest-tracking', group: 'story', buildsOn: 'journal', name: 'Quest tracking', description: 'Track objectives, milestones and map markers.' },
  { id: 'accessibility-options', group: 'tech', name: 'Accessibility settings', description: 'Readable UI, scalable text and remappable controls.' },
  { id: 'quick-claim', group: 'tech', name: 'Quick reward claiming', description: 'Claim recurring rewards with fewer repetitive actions.' },
  { id: 'challenge-tower', group: 'gameplay', name: 'Challenge tower', description: 'Climb repeatable encounters with tactical team challenges.' },
  { id: 'boss-rematches', group: 'gameplay', buildsOn: 'bosses', name: 'Boss rematches', description: 'Replay memorable bosses with ranked objectives.' },
  { id: 'training-arena', group: 'gameplay', buildsOn: 'tutorial', name: 'Training arena', description: 'Practice rotations and test character builds.' },
  { id: 'combat-modifiers', group: 'gameplay', buildsOn: 'training-arena', name: 'Combat modifiers', description: 'Optional modifiers change rewards and encounter difficulty.' },
  { id: 'exploration-journal', group: 'story', buildsOn: 'journal', name: 'Exploration journal', description: 'Record discoveries, collectibles and region completion.' },
  { id: 'daily-commissions', group: 'story', name: 'Daily commissions', description: 'Add rotating short quests with reliable daily rewards.' },
  { id: 'character-episodes', group: 'story', buildsOn: 'character-stories', name: 'Character episodes', description: 'Unlock personal character stories through playable missions.' },
  { id: 'world-puzzles', group: 'story', name: 'World puzzles', description: 'Solve interactive puzzles in existing locations.' },
  { id: 'guild-missions', group: 'comm', buildsOn: 'team-lobbies', name: 'Guild missions', description: 'Join shared community goals over several sessions.' },
  { id: 'friend-requests' },
  { id: 'community-hub', group: 'comm', buildsOn: 'notices', name: 'Community hub', description: 'View announcements, club milestones and game events.' },
  { id: 'team-lobbies', group: 'comm', buildsOn: 'friend-requests', name: 'Co-op lobbies', description: 'Find teammates for shared activities and challenges.' },
  { id: 'achievement-tracker', group: 'tech', name: 'Achievement tracker', description: 'Earn titles and rewards for long-term milestones.' },
  { id: 'collection-archive', group: 'art', name: 'Collection archive', description: 'Browse acquired heroes, weapons and their stories.' },
  { id: 'character-favorites', group: 'art', name: 'Favorite characters', description: 'Showcase characters on profiles and home screens.' },
  { id: 'build-recommendations', group: 'gameplay', buildsOn: 'team-loadouts', name: 'Equipment recommendations', description: 'Offer suggested builds for accessible progression.' },
  // Keep the original feature IDs in their stable array positions; older
  // saves and regression fixtures index this catalog.
  { id: 'quality-patch', group: 'tech', updateType: 'patch', recurring: true,
    name: 'Quality patch', description: 'Fix player-reported problems through triage, repairs and verification. Repeat each update.' },
  { id: 'story-chapter', group: 'story', updateType: 'chapter', recurring: true,
    name: 'Story chapter', description: 'Expand the main narrative with new story, artwork, integration and testing. Repeat each update.' },
  // Renewable production, analogous to new artifact/relic sets, regions,
  // bosses, seasonal challenges and Echo gear across gacha live operations.
  { id: 'gear-sets', group: 'gameplay', updateType:'feature',recurring:true,
    name:'New gear sets',description:'Add collectible gear sets with stat bonuses and new farming rewards.',
    cost:22000,need:32,bonus:5,stages:[
      ['Gear effects and balance','des',30],['Icons and models','art',25],
      ['Loot integration','eng',30],['Set-bonus testing','eng',15]] },
  { id: 'map-expansion', group: 'story', updateType:'feature',recurring:true,
    name:'Map expansion',description:'Open new explorable areas with landmarks, enemies and collectibles.',
    cost:56000,need:74,bonus:9,stages:[
      ['Region layout and traversal','des',25],['Environment and assets','art',35],
      ['Exploration and map systems','eng',25],['World verification','eng',15]] },
  { id: 'new-dungeon', group: 'gameplay', updateType:'feature',recurring:true,
    name:'New farming dungeon',description:'Add a repeatable equipment or materials challenge and reward table.',
    cost:26000,need:38,bonus:6,stages:[
      ['Dungeon and rewards','des',30],['Arena art','art',25],
      ['Encounter implementation','eng',30],['Rewards and QA','eng',15]] },
  { id: 'new-boss', group: 'gameplay', updateType:'feature',recurring:true,
    name:'New world boss',description:'Introduce an enemy with signature mechanics and upgrade drops.',
    cost:32000,need:44,bonus:7,stages:[
      ['Boss mechanics','des',25],['Boss model and animation','art',35],
      ['Combat scripting','eng',25],['Balance and QA','eng',15]] },
  { id: 'enemy-expansion', group: 'story', updateType:'feature',recurring:true,
    name:'New enemy types',description:'Populate existing regions with new enemy types and combat patterns.',
    cost:21000,need:31,bonus:5,stages:[
      ['Enemy patterns','des',25],['Enemy assets','art',30],
      ['Combat behavior','eng',30],['Encounter QA','eng',15]] },
  { id: 'endgame-rotation', group: 'gameplay', updateType:'feature',recurring:true, research:'endgame-operations',
    name:'Endgame challenge rotation',description:'Add a new season of combat stages, modifiers and rewards.',
    cost:19000,need:30,bonus:5,stages:[
      ['Stage and modifier design','des',35],['Arena presentation','art',15],
      ['Season rules and rewards','eng',35],['Balance verification','eng',15]] },
  { id: 'exploration-quests', group: 'story', updateType:'feature',recurring:true,
    name:'Exploration quest pack',description:'Introduce side quests, puzzles and discovery rewards.',
    cost:24000,need:36,bonus:6,stages:[
      ['Quest and puzzle design','des',40],['Story and world assets','art',25],
      ['Quest logic','eng',25],['Quest verification','eng',10]] },
  { id: 'gear-upgrade', group: 'gameplay', updateType:'feature',recurring:true,
    name:'Gear progression expansion',description:'Add upgrade materials and equipment tuning options.',
    cost:23000,need:34,bonus:5,stages:[
      ['Progression design','des',35],['Upgrade UI art','art',20],
      ['Upgrade systems','eng',30],['Economy QA','eng',15]] }
];

// New branches have a concrete shipped prerequisite. A second release can
// build on the first upgrade, even if the original feature arrived after launch.
const extensions = [
  ['gear-presets','team-loadouts','Equipment presets','Switch a whole party’s equipment along with the lineup.',22000,28],
  ['boss-rush','boss-rematches','Boss rush','Chain rematches into a timed run with a single team.',39000,48],
  ['story-replay','prologue','Story replay','Revisit completed chapters from a scene timeline.',18000,26],
  ['scene-choices','story-replay','Alternate scenes','Unlock new scenes by replaying key decisions.',36000,46],
  ['animated-portraits','portraits','Animated portraits','Bring dialogue to life with facial expressions and idle motion.',26000,34],
  ['elemental-effects','battle-effects','Elemental reactions','Show a unique effect when two elements combine.',30000,38],
  ['cinematic-finishers','ultimates','Cinematic finishers','Give finishing moves custom camera work and transitions.',35000,44],
  ['duo-finishers','cinematic-finishers','Duo finishers','Animate a combined attack for pairs of heroes.',42000,52],
  ['sound-themes','sound-effects','Menu sound themes','Let players choose a sound set for menus and rewards.',16000,22],
  ['adaptive-music','battle-music','Adaptive battle music','Change the arrangement as the fight intensifies.',28000,36],
  ['boss-themes','adaptive-music','Boss themes','Score each boss phase with its own musical cues.',34000,42],
  ['party-banter','voices','Party banter','Record team conversations in the game’s supported voice languages.',24000,32],
  ['graphics-presets','graphics','Device presets','Choose settings automatically for each device.',21000,28],
  ['frame-pacing','graphics-presets','Adaptive resolution','Adjust resolution mid-battle to keep frame rates steady.',33000,42],
  ['save-recovery','cloud-sync','Save recovery','Let players restore a recent checkpoint on another device.',26000,35],
  ['offline-progress','offline','Offline expeditions','Send parties on timed missions while players are away.',32000,40],
  ['support-tickets','help','Support tickets','Let players file reports and follow replies in the help center.',18000,26],
  ['ticket-alerts','support-tickets','Support notifications','Notify players when a report receives a reply or a fix.',17000,22],
  ['friend-assists','friend-requests','Friend assists','Borrow a friend’s lead hero for a battle.',24000,32]
];

function buildLiveCatalog(advanced,baseTier) {
  const basics=new Map(foundations.map(item=>[item.id,{...item,cost:baseTier[1],need:baseTier[2],bonus:3}]));
  const original=BASE_LIVE_FEATURES.map(item=>basics.get(item.id) || item);
  for(const item of original)basics.delete(item.id);
  const researchGroups={'bond-stories':'story','branching-quests':'story',
    'cooperative-raids':'comm','endless-expeditions':'gameplay'};
  // Append to the prior catalog only after all original upgrades.
  const base=[...basics.values()];
  const rows=[...original,
    ...advanced.filter(item=>researchGroups[item.id]).map(item=>({...item,group:researchGroups[item.id]})),
    ...base.filter(item=>originalIds.has(item.launchId))];
  const groups=new Map(rows.map(item=>[item.id,item.group]));
  function addUpgrades(upgrades) {
    for (const [id,buildsOn,name,description,cost,need] of upgrades) {
      const group=groups.get(buildsOn);
      groups.set(id,group);
      rows.push({id,group,buildsOn,name,description,cost,need});
    }
  }
  addUpgrades(extensions);
  for(const item of base){
    if(originalIds.has(item.launchId))continue;
    rows.push(item);
    groups.set(item.id,item.group);
  }
  addUpgrades([
    ['counter-chain','dodge-counter','Chain counters','Time successive counters to stagger an enemy and break its guard.',31000,40],
    ['treasure-trails','field-notes','Treasure trails','Combine clues from field notes to find hidden relics.',25000,34],
    ['pose-studio','outfit-preview','Pose studio','Preview outfits in a home scene with adjustable poses and lighting.',28000,36],
    ['regional-ambience','ambient-sound','Day and night ambience','Blend evening sounds into each region as the sun sets.',20000,28],
    ['hero-fanfares','victory-cues','Hero fanfares','Give the hero who lands the final hit a distinctive victory theme.',22000,30],
    ['asset-streaming','resource-picker','Background downloads','Load the next region while players finish the current chapter.',30000,40]
  ]);
  rows.push(...advanced.filter(item=>!researchGroups[item.id]));
  // Append new systems after all original rows, including saved aspect IDs.
  const oldLength=rows.length;
  addUpgrades([
    ['battle-log','tutorial','Battle log','Inspect each turn, status change and damage source.',19000,22],
    ['quest-hints','journal','Quest hints','Offer optional clues at each stage of a quest.',20000,24],
    ['linked-phases','boss-rush','Linked boss phases','Carry party choices into the next boss fight.',45000,55],
    ['scene-outcomes','scene-choices','Scene consequences','Let earlier decisions change later scenes.',44000,54]
  ]);
  rows.splice(oldLength,0,...aspectFeatures);
  const production={
    art:[['Visual direction','art',20],['Motion and assets','art',35],['In-game integration','eng',30],['Visual review','art',15]],
    audio:[['Sound direction','art',20],['Recording and mixing','art',35],['Audio integration','eng',30],['Playback tests','eng',15]],
    tech:[['Requirements','des',15],['Technical prototype','eng',25],['Implementation','eng',40],['Compatibility checks','eng',20]],
    comm:[['Community needs','cm',20],['Player experience','des',25],['Service integration','eng',35],['Support checks','cm',20]]
  };
  // Append after existing IDs to preserve indexed language and research saves.
  return rows.map(item=>{
    // Localized banter follows the voice cast, but still needs recording and mixing.
    const stages=production[item.id==='party-banter'?'audio':item.group];
    return (item.launchId || item.buildsOn || item.aspectTrack) && stages ? {...item,stages} : item;
  });
}
export { LIVE_FEATURE_GROUPS, buildLiveCatalog };
