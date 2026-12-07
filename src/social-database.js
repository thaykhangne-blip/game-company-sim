// Offline fictional player database. All identities, messages and engagement
// are local simulation content; no external social network or App Store is used.
const SOCIAL_PROFILES = [
  { handle: 'pulladdict', name: 'Miko • pulls & builds', avatar: '🎟️', color: '#9455ff' },
  { handle: 'moonlit_fox', name: 'Moonlit Fox', avatar: '🦊', color: '#f877b3' },
  { handle: 'nightowl', name: 'Night Owl', avatar: '🦉', color: '#576df2' },
  { handle: 'dailydolphin', name: 'Dolphin Diary', avatar: '🐬', color: '#258bc7' },
  { handle: 'f2p_andy', name: 'Andy F2P', avatar: '🌱', color: '#369f89' },
  { handle: 'whalewatcher', name: 'Banner Watch', avatar: '🐋', color: '#3478ab' },
  { handle: 'sakura_main', name: 'sakura mains', avatar: '🌸', color: '#d46a9d' },
  { handle: 'critic_kai', name: 'Kai Reviews', avatar: '🕹️', color: '#a57c54' },
  { handle: 'lore_keeper', name: 'Lost Pages', avatar: '📜', color: '#9d7b48' },
  { handle: 'pixelwitch', name: 'Pixel Witch', avatar: '🎨', color: '#b46ce0' },
  { handle: 'starward', name: 'Starward', avatar: '⭐', color: '#c19b44' },
  { handle: 'tea_time_gamer', name: 'tea time', avatar: '🍵', color: '#568f62' },
  { handle: 'combo_lab', name: 'Combo Lab', avatar: '⚔️', color: '#c25858' },
  { handle: 'rpg_enthusiast', name: 'RPG Journal', avatar: '🎮', color: '#7d77cc' },
  { handle: 'soft_pity', name: 'soft pity club', avatar: '✨', color: '#ce8b58' },
  { handle: 'story_mode', name: 'story mode', avatar: '📚', color: '#6f83cb' },
  { handle: 'patchnotespls', name: 'Patch Notes Please', avatar: '🛠️', color: '#6c9ba5' },
  { handle: 'build_crafter', name: 'Build Crafter', avatar: '🧪', color: '#7eaa75' },
  { handle: 'rainyquest', name: 'Rainy Quest', avatar: '☔', color: '#7191b0' },
  { handle: 'daily_login', name: 'Daily Login', avatar: '📅', color: '#9f8e5e' },
  { handle: 'worldwanderer', name: 'World Wanderer', avatar: '🗺️', color: '#b78755' },
  { handle: 'raidcoffee', name: 'Raid & Coffee', avatar: '☕', color: '#9f735f' },
  { handle: 'healerclub', name: 'Healer Club', avatar: '💚', color: '#4caa91' },
  { handle: 'theoryboard', name: 'Theoryboard', avatar: '🔍', color: '#8391bf' }
];

// Templates support {game}, {theme}, {mechanics} and {character}. Entries
// are intentionally varied so long-running saves don't repeat one phrase.
const SOCIAL_POST_DATABASE = {
  gameplay: {
    positive: [
      'Combat in {game} is starting to click. The timing feels great.',
      'The party rotations in {game} reward actually learning the mechanics.',
      'Just had a boss fight where everything finally came together. So good.',
      'The {mechanics} direction works better than I expected.'
    ],
    neutral: [
      'What is everyone running as their main team in {game}?',
      'Still testing different party comps. Any underrated picks?',
      'Does anyone have a good beginner combat guide?',
      'I want more challenge modes now that I know the basics.'
    ],
    negative: [
      'The combat flow in {game} needs another balance pass.',
      'Some encounters feel repetitive after a few sessions.',
      'Love the premise, but inputs and enemy patterns could be tighter.',
      'Can we get a proper combat quality-of-life patch?'
    ]
  },
  story: {
    positive: [
      'The {theme} setting has so much potential. Already hooked on the lore.',
      'That last story scene in {game} actually got me emotional.',
      'I keep finding little world-building details I missed before.',
      'The character writing is doing a lot of heavy lifting in the best way.'
    ],
    neutral: [
      'Can someone explain the timeline of the latest story chapter?',
      'I am taking my time with the {theme} world and its side quests.',
      'Who is everyone hoping gets more screen time next?',
      'There are some good mysteries in this setting. I have theories.'
    ],
    negative: [
      'The story has interesting ideas, but the pacing feels uneven.',
      'I wish {game} spent more time developing its supporting cast.',
      'Some dialogue scenes really need a second editing pass.',
      'The plot is moving faster than the character motivations make sense.'
    ]
  },
  art: {
    positive: [
      'The character silhouettes in {game} are genuinely memorable.',
      'Visual effects are looking ridiculously good right now.',
      'The latest character illustrations belong on my wallpaper.',
      'The {theme} art direction has a great color palette.'
    ],
    neutral: [
      'Which environment has your favorite visual design?',
      'I keep taking screenshots during exploration.',
      'The outfit details have so many little references.',
      'Would love a concept art gallery in-game.'
    ],
    negative: [
      'A few animations feel unfinished compared with the character designs.',
      'The visuals are inconsistent between gameplay and cutscenes.',
      'Please polish some of the older character effects.',
      'The art direction is cool but some textures need work.'
    ]
  },
  audio: {
    positive: [
      'I need the {game} soundtrack on repeat immediately.',
      'That new boss theme is an absolute banger.',
      'Sound design is making the combat feel much more impactful.',
      'The background music really sells the {theme} atmosphere.'
    ],
    neutral: [
      'Does anyone know the name of the music in the hub area?',
      'I would love an official soundtrack release.',
      'The ambient sound in this location is surprisingly relaxing.',
      'Anyone else leave the game open just for the music?'
    ],
    negative: [
      'A few music tracks loop much too quickly.',
      'Combat audio balance needs a little love.',
      'The voice and effect volume levels are all over the place.',
      'Please fix the repeated sound effects in longer fights.'
    ]
  },
  tech: {
    positive: [
      'Latest build of {game} runs smoothly on my device.',
      'Loading into new areas feels a lot faster now.',
      'Good to see the team putting serious time into performance.',
      'The servers have been steady all week for me.'
    ],
    neutral: [
      'What graphics settings are you all using?',
      'Anyone comparing performance across devices?',
      'Curious how well {game} runs on older hardware.',
      'I hope the next update has more accessibility settings.'
    ],
    negative: [
      'Performance is rough on older phones right now.',
      'Got another disconnect in the middle of a fight.',
      'Please prioritize stability before adding more features.',
      'Frame drops are making long sessions pretty frustrating.'
    ]
  },
  comm: {
    positive: [
      'The {game} community has been really welcoming.',
      'Love seeing the developers communicate about upcoming patches.',
      'Really appreciate quick responses from the support team.',
      'Community events have made the launch feel alive.'
    ],
    neutral: [
      'Where is everyone sharing their team builds?',
      'Is there an official community Q&A coming up?',
      'Would be fun to have more fan art showcases.',
      'Looking for more people who play {game} casually.'
    ],
    negative: [
      'Wish we had clearer updates from the team.',
      'Support responses need to arrive a bit faster.',
      'The community could use better moderation tools.',
      'Please publish a public known-issues list.'
    ]
  },
  roster: {
    positive: [
      '{character} might be my favorite unit so far.',
      'The newest character has a really satisfying combat kit.',
      'I love how different the roster members feel in a team.',
      'The latest character reveal made my whole group chat excited.'
    ],
    neutral: [
      'Has anyone finished building {character} yet?',
      'Which four-star character deserves more attention?',
      'I am saving resources for the next character announcement.',
      'The theorycrafters are going to have a busy week.'
    ],
    negative: [
      '{character} has a great look but needs a balance adjustment.',
      'Roster variety could be better in the early game.',
      'Some team roles feel underrepresented right now.',
      'I hope future characters have more distinct playstyles.'
    ]
  },
  banner: {
    positive: [
      'My last banner pulls in {game} actually went well!',
      'Saving for the next featured banner has been worth it.',
      'Really pleased with the current banner lineup.',
      'I can finally build the team I wanted.'
    ],
    neutral: [
      'How many pulls have you saved for the next banner?',
      'Are we expecting a new featured character soon?',
      'Trying to decide if I should keep saving or pull now.',
      'The banner calendar has me planning ahead.'
    ],
    negative: [
      'That pity streak was painful. Time to save again.',
      'The current banner rates are a little tough to stomach.',
      'Please give us clearer banner value comparisons.',
      'Banner fatigue is setting in. I hope the next rotation is better.'
    ]
  },
  release: {
    positive: [
      'The latest {game} update gave me a reason to log back in.',
      'Glad the team is listening. The new patch feels better.',
      'This might be the best version of {game} so far.',
      'The new content drop has brought my friends back.'
    ],
    neutral: [
      'Reading the {game} patch notes over breakfast.',
      'Which update feature is everyone most excited about?',
      'Need to make time this weekend to catch up on the patch.',
      'The new release has a lot to unpack.'
    ],
    negative: [
      'The new patch fixed some issues but introduced others.',
      'I am still waiting for the changes players requested.',
      'Update day should not come with this many new bugs.',
      'Hope the next release focuses on stability and balance.'
    ]
  }
};
const SOCIAL_REPLIES = {
  positive: [
    'Same here, this is why I keep logging in.',
    'Finally someone said it!',
    'I showed this to my friend and they agree.',
    'This is my favorite part of the game right now.',
    'The little details make a difference.',
    'Absolutely. Hope we see more of this.',
    'It has become part of my daily routine.',
    'The developers deserve credit for that.',
    'That moment was so satisfying.',
    'This has me excited for the next update.',
    'The community needs more posts like this.',
    'Could not agree more.'
  ],
  neutral: [
    'I am curious about this too.',
    'Good question. Following this thread.',
    'Depends on the team you are building.',
    'I saw a guide about this in the community.',
    'There are a few good options honestly.',
    'I would wait for the next update before deciding.',
    'Been experimenting with this all week.',
    'That is worth testing.',
    'Can someone share a screenshot of their build?',
    'I am still figuring it out.',
    'Maybe we will learn more in the patch notes.',
    'Would love to hear what others think.'
  ],
  negative: [
    'I ran into the same problem yesterday.',
    'Hopefully the next patch addresses this.',
    'I like the game, but this is fair criticism.',
    'Agreed. More polish would really help.',
    'The issue seems worse after long sessions.',
    'I sent feedback about this last week.',
    'This needs to be higher on the priority list.',
    'There is a workaround, but it is not ideal.',
    'Really hope the team sees this.',
    'Not everyone has this issue, but it still matters.',
    'I think the balance needs another look.',
    'The core game is good enough to deserve better.'
  ]
};
const REVIEW_HEADLINES = {
  1: ['Needs a major update', 'Not there yet', 'Too many frustrations', 'Hard to recommend'],
  2: ['Promising but rough', 'Still needs work', 'Some frustrating problems', 'Waiting for fixes'],
  3: ['Good with reservations', 'An interesting start', 'Mixed feelings', 'Room to improve'],
  4: ['Really enjoyable', 'A solid gacha RPG', 'Worth checking out', 'Loving the updates'],
  5: ['My new favorite', 'Incredible experience', 'Absolutely hooked', 'Great job, developers']
};

export { SOCIAL_PROFILES, SOCIAL_POST_DATABASE, SOCIAL_REPLIES, REVIEW_HEADLINES };
