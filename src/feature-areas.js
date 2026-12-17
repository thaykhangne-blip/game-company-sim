// Launch and updates use the same categories and permanent feature identities.
// A few historical live IDs differ from their equivalent launch choices.
const ASP=[['gameplay','Gameplay','🎮','des'],['story','Story','📖','des'],['art','Art and animation','🎨','art'],['audio','Audio and music','🎵','art'],['tech','Game technology','🖥','eng'],['comm','Community and support','💬','cm']];
const CATALOG = {
  gameplay: [
    ['tutorial', 'Combat tutorial', 'Teach basic attacks, dodges and team skills.'],
    ['loadouts', 'Team presets', 'Save team lineups and equipment for different encounters.', 'team-loadouts'],
    ['bosses', 'Boss encounters', 'Give each region a boss with its own attack patterns.']
  ],
  story: [
    ['journal', 'Quest journal', 'Keep quests, objectives and rewards in one place.'],
    ['prologue', 'Opening chapter', 'Tell the story of the party’s first meeting.'],
    // The research unlock "Bond stories" is a deeper system with its own ID.
    ['bond-stories', 'Character stories', 'Give each hero a short personal story.', 'character-stories']
  ],
  art: [
    ['portraits', 'Character portraits', 'Illustrate the cast for menus and dialogue.'],
    ['battle-effects', 'Battle effects', 'Give spells and attacks distinct visual effects.'],
    ['ultimates', 'Ultimate animations', 'Animate each hero’s signature move.']
  ],
  audio: [
    ['sound-effects', 'Game audio', 'Add interface sounds and choose your sound mix.'],
    ['battle-music', 'Battle soundtrack', 'Write an original score for combat.']
  ],
  tech: [
    ['graphics', 'Graphics settings', 'Let players tune resolution, shadows and effects.'],
    ['cloud-sync', 'Cross-device saves', 'Carry progress between devices.'],
    ['offline', 'Offline play', 'Allow solo play without a connection.']
  ],
  comm: [
    ['notices', 'Notice board', 'Post news and maintenance schedules in the game.'],
    ['help', 'In-game help center', 'Answer common questions without leaving the game.'],
    ['friends', 'Friends list', 'Find friends and keep track of their progress.', 'friend-requests'],
    ['voices', 'Voices and localization', 'Record English character lines and add text or voice languages.']
  ]
};
const foundations = Object.entries(CATALOG).flatMap(([group,rows])=>
  rows.map(([launchId,name,description,id=launchId])=>({id,launchId,group,name,description})));
export { ASP, CATALOG, foundations };
