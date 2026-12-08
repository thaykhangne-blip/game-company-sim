// Curated, expandable in-game feature catalog. Research-gated advanced
// features are appended by config.js and retain their original prerequisites.
const LIVE_FEATURE_GROUPS = [
  { id: 'quality', name: 'Quality of life', description: 'Convenience, accessibility and player-friendly tools.' },
  { id: 'combat', name: 'Combat and challenges', description: 'New ways to engage with the core gameplay.' },
  { id: 'world', name: 'World and story', description: 'Exploration, narrative and recurring quests.' },
  { id: 'social', name: 'Social and multiplayer', description: 'Stronger communities and cooperative play.' },
  { id: 'progression', name: 'Progression and collection', description: 'Long-term goals and character customization.' },
  { id: 'advanced', name: 'Advanced systems', description: 'Complex systems that require specialist research.' }
];
const BASE_LIVE_FEATURES = [
  { id: 'team-loadouts', group: 'quality', name: 'Team loadouts', description: 'Save teams and equipment sets for different challenges.' },
  { id: 'photo-mode', group: 'quality', name: 'Photo mode', description: 'Pose, capture and share favorite characters.' },
  { id: 'inventory-filters', group: 'quality', name: 'Inventory filters', description: 'Search, sort and favorite equipment and materials.' },
  { id: 'quest-tracking', group: 'quality', name: 'Quest tracking', description: 'Track objectives, milestones and map markers.' },
  { id: 'accessibility-options', group: 'quality', name: 'Accessibility settings', description: 'Readable UI, scalable text and remappable controls.' },
  { id: 'quick-claim', group: 'quality', name: 'Quick reward claiming', description: 'Claim recurring rewards with fewer repetitive actions.' },
  { id: 'challenge-tower', group: 'combat', name: 'Challenge tower', description: 'Climb repeatable encounters with tactical team challenges.' },
  { id: 'boss-rematches', group: 'combat', name: 'Boss rematches', description: 'Replay memorable bosses with ranked objectives.' },
  { id: 'training-arena', group: 'combat', name: 'Training arena', description: 'Practice rotations and test character builds.' },
  { id: 'combat-modifiers', group: 'combat', name: 'Combat modifiers', description: 'Optional modifiers change rewards and encounter difficulty.' },
  { id: 'exploration-journal', group: 'world', name: 'Exploration journal', description: 'Record discoveries, collectibles and region completion.' },
  { id: 'daily-commissions', group: 'world', name: 'Daily commissions', description: 'Add rotating short quests with reliable daily rewards.' },
  { id: 'character-episodes', group: 'world', name: 'Character episodes', description: 'Unlock personal character stories through playable missions.' },
  { id: 'world-puzzles', group: 'world', name: 'World puzzles', description: 'Solve interactive puzzles in existing locations.' },
  { id: 'guild-missions', group: 'social', name: 'Guild missions', description: 'Join shared community goals over several sessions.' },
  { id: 'friend-requests', group: 'social', name: 'Friend system', description: 'Connect with other players and share progress.' },
  { id: 'community-hub', group: 'social', name: 'Community hub', description: 'View announcements, club milestones and game events.' },
  { id: 'team-lobbies', group: 'social', name: 'Co-op lobbies', description: 'Find teammates for shared activities and challenges.' },
  { id: 'achievement-tracker', group: 'progression', name: 'Achievement tracker', description: 'Earn titles and rewards for long-term milestones.' },
  { id: 'collection-archive', group: 'progression', name: 'Collection archive', description: 'Browse acquired heroes, weapons and their stories.' },
  { id: 'character-favorites', group: 'progression', name: 'Favorite characters', description: 'Showcase characters on profiles and home screens.' },
  { id: 'build-recommendations', group: 'progression', name: 'Equipment recommendations', description: 'Offer suggested builds for accessible progression.' },
  // Keep the original feature IDs in their stable array positions; older
  // saves and regression fixtures index this catalog. Rendering sorts these
  // two repeatable rows to the top of their respective feature groups.
  { id: 'quality-patch', group: 'quality', updateType: 'patch', recurring: true,
    name: 'Quality patch', description: 'Fix player-reported problems through triage, repairs and verification. Repeat each update.' },
  { id: 'story-chapter', group: 'world', updateType: 'chapter', recurring: true,
    name: 'Story chapter', description: 'Expand the main narrative with new story, artwork, integration and testing. Repeat each update.' },
  // Renewable production, analogous to new artifact/relic sets, regions,
  // bosses, seasonal challenges and Echo gear across gacha live operations.
  { id:'gear-sets',group:'progression',updateType:'feature',recurring:true,
    name:'New gear sets',description:'Add collectible gear sets with stat bonuses and new farming rewards.',
    cost:22000,need:32,bonus:5,stages:[
      ['Gear effects and balance','des',30],['Icons and models','art',25],
      ['Loot integration','eng',30],['Set-bonus testing','eng',15]] },
  { id:'map-expansion',group:'world',updateType:'feature',recurring:true,
    name:'Map expansion',description:'Open new explorable areas with landmarks, enemies and collectibles.',
    cost:56000,need:74,bonus:9,stages:[
      ['Region layout and traversal','des',25],['Environment and assets','art',35],
      ['Exploration and map systems','eng',25],['World verification','eng',15]] },
  { id:'new-dungeon',group:'combat',updateType:'feature',recurring:true,
    name:'New farming dungeon',description:'Add a repeatable equipment or materials challenge and reward table.',
    cost:26000,need:38,bonus:6,stages:[
      ['Dungeon and rewards','des',30],['Arena art','art',25],
      ['Encounter implementation','eng',30],['Rewards and QA','eng',15]] },
  { id:'new-boss',group:'combat',updateType:'feature',recurring:true,
    name:'New world boss',description:'Introduce an enemy with signature mechanics and upgrade drops.',
    cost:32000,need:44,bonus:7,stages:[
      ['Boss mechanics','des',25],['Boss model and animation','art',35],
      ['Combat scripting','eng',25],['Balance and QA','eng',15]] },
  { id:'enemy-expansion',group:'world',updateType:'feature',recurring:true,
    name:'New enemy types',description:'Populate existing regions with new enemy types and combat patterns.',
    cost:21000,need:31,bonus:5,stages:[
      ['Enemy patterns','des',25],['Enemy assets','art',30],
      ['Combat behavior','eng',30],['Encounter QA','eng',15]] },
  { id:'endgame-rotation',group:'combat',updateType:'feature',recurring:true,
    name:'Endgame challenge rotation',description:'Add a new season of combat stages, modifiers and rewards.',
    cost:19000,need:30,bonus:5,stages:[
      ['Stage and modifier design','des',35],['Arena presentation','art',15],
      ['Season rules and rewards','eng',35],['Balance verification','eng',15]] },
  { id:'exploration-quests',group:'world',updateType:'feature',recurring:true,
    name:'Exploration quest pack',description:'Introduce side quests, puzzles and discovery rewards.',
    cost:24000,need:36,bonus:6,stages:[
      ['Quest and puzzle design','des',40],['Story and world assets','art',25],
      ['Quest logic','eng',25],['Quest verification','eng',10]] },
  { id:'gear-upgrade',group:'progression',updateType:'feature',recurring:true,
    name:'Gear progression expansion',description:'Add upgrade materials and equipment tuning options.',
    cost:23000,need:34,bonus:5,stages:[
      ['Progression design','des',35],['Upgrade UI art','art',20],
      ['Upgrade systems','eng',30],['Economy QA','eng',15]] }
];
export { LIVE_FEATURE_GROUPS, BASE_LIVE_FEATURES };
