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
    name: 'Story chapter', description: 'Expand the main narrative with new story, artwork, integration and testing. Repeat each update.' }
];
export { LIVE_FEATURE_GROUPS, BASE_LIVE_FEATURES };
