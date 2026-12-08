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
const SOCIAL_CONTEXT_DATABASE = {
  stale: [
    'Another week with no meaningful {game} update. Daily quests are not enough.',
    'I miss having new content to look forward to every login.',
    'The gap between story chapters is getting hard to defend.',
    'My friends are moving on while we wait for something fresh.',
    'I still like {game}, but the live service calendar feels empty.',
    'Is there an event roadmap? It feels like we have been waiting forever.',
    'I finished everything weeks ago. Give us a reason to return.',
    'Even a small event would help with this content drought.'
  ],
  bugs: [
    'This issue has been around for weeks. Please prioritize a fix.',
    'The bug reports keep piling up and I have not seen a proper patch.',
    'Crashing after a long boss fight is a deal-breaker.',
    'I should not have to restart just to complete my daily quests.',
    'Why are new banners arriving before stability improvements?',
    'The latest version still has the same problems I reported.',
    'Fixing these defects would do more than another login reward.',
    'I enjoy the game, but the unpatched issues are exhausting.'
  ],
  competition: [
    'The new rival game just launched another event. Where is our response?',
    'Other studios are shipping content at a much faster pace.',
    'I am splitting my time between {game} and other releases now.',
    'There is stiff competition this season. Our game needs something special.',
    'The rival announcements look tempting, though I still like the combat here.',
    'I want {game} to stand out more from all these similar RPGs.'
  ],
  backlash: [
    '{character} looks great, but the kit combination makes no sense to me.',
    'I was saving for {character}, but the announced gameplay changed my mind.',
    'The community seems really divided over {character}.',
    'That character concept needs another balancing pass before I spend.',
    'The role and weapon pairing for {character} does not work for my team.',
    'It is hard to recommend pulling {character} with this kit.'
  ]
};
const EXTRA_POSTS = {
  gameplay: {
    positive: ['The combat depth keeps surprising me.', 'I finally learned the perfect dodge timing.', 'This week I found three new fun team rotations.'],
    neutral: ['How do you build a balanced team for long fights?', 'Looking for a challenging boss to practice against.', 'I am still figuring out optimal rotations.'],
    negative: ['The latest enemies have some frustrating hitboxes.', 'Please improve combat readability.', 'The balance between defensive and damage roles feels off.']
  },
  story: {
    positive: ['That character arc was genuinely touching.', 'The dialogue improved a lot in recent chapters.', 'I cannot stop thinking about that ending.'],
    neutral: ['Are side quests connected to the main narrative?', 'I am replaying scenes to catch the hints.', 'Do we know when the next chapter arrives?'],
    negative: ['The cliffhanger has been unresolved for too long.', 'The pacing lost me in the middle chapter.', 'The supporting cast needs more meaningful scenes.']
  },
  art: {
    positive: ['The environments deserve their own artbook.', 'The lighting in the new zone looks incredible.', 'The character outfits have such thoughtful details.'],
    neutral: ['I wish the studio shared more behind-the-scenes sketches.', 'Which costume is your favorite?', 'I wonder how the combat animations were made.'],
    negative: ['The new effects are covering the entire screen.', 'Older characters need an animation update.', 'Some character models look rushed.']
  },
  audio: {
    positive: ['The orchestration is seriously impressive.', 'I keep humming the hub theme.', 'The new battle soundtrack elevated the whole encounter.'],
    neutral: ['Does anyone have a playlist of the area themes?', 'Would love a concert event.', 'Which character has the best voice lines?'],
    negative: ['Dialogue volume is still inconsistent.', 'Some sound effects are way too loud.', 'Music transitions need a little more polish.']
  },
  tech: {
    positive: ['My device runs the latest build really well.', 'The last optimization patch made a difference.', 'Loading is finally quick on my older laptop.'],
    neutral: ['Are there known issues with controller support?', 'What devices do people use for the game?', 'Is the next patch focused on stability?'],
    negative: ['This bug has been around since launch.', 'The settings menu keeps resetting for me.', 'I am tired of crashes during longer sessions.']
  },
  comm: {
    positive: ['The latest developer notes answered my biggest questions.', 'I appreciate the transparent road map.', 'Customer support actually helped this time.'],
    neutral: ['Is the developer livestream archived anywhere?', 'Any word on the next feedback survey?', 'I am curious about the next community event.'],
    negative: ['Please acknowledge the reports people have submitted.', 'Community updates have been too vague.', 'We need a clearer schedule from the studio.']
  },
  roster: {
    positive: ['The newest support unit opened up so many team builds.', 'I love the creativity behind the latest hero.', 'The new character synergy is fantastic.'],
    neutral: ['Who is everyone using as their healer?', 'Which hero pairs best with the current banner?', 'I want to see more unusual character roles.'],
    negative: ['That weapon-and-role pairing feels awkward.', 'Some of the newest kits are not worth pulling.', 'Please stop releasing characters that cannot find a team.']
  },
  banner: {
    positive: ['The current rotation has real value for my account.', 'Finally got the weapon I wanted.', 'These pity improvements are appreciated.'],
    neutral: ['Will the featured character return?', 'How are people budgeting for next month?', 'I am comparing the current and upcoming banners.'],
    negative: ['The current lineup feels like an easy skip.', 'There are not enough reasons to spend on this banner.', 'Please improve featured character value.']
  },
  release: {
    positive: ['The new version brought back my whole guild.', 'This is the kind of update that keeps a game alive.', 'The latest patch made exploration feel fresh.'],
    neutral: ['I am still working through this version.', 'Curious what the next patch notes will include.', 'What did everyone think of the latest release?'],
    negative: ['The new content disappeared too quickly.', 'This update did not address the biggest complaints.', 'I wish the next patch focused on the fundamentals.']
  }
};
for (const [topic, moods] of Object.entries(EXTRA_POSTS)) {
  for (const [mood, lines] of Object.entries(moods)) SOCIAL_POST_DATABASE[topic][mood].push(...lines);
}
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
// Lightweight, conversational titles. The same rating can still represent
// very different player experiences; headings are deterministic per review.
const REVIEW_HEADLINES = {
  1: [
    'I really tried', 'Not worth the frustration', 'Taking a break', 'Pretty disappointed',
    'I wanted to love it', 'Please fix the basics', 'Still not working for me',
    'Uninstalled for now', 'It could be so much better', 'Rough experience',
    'Not coming back yet', 'Hard to stick with', 'Needs serious work',
    'Too much going wrong', 'Had enough for now', 'Such a missed opportunity'
  ],
  2: [
    'Some good, a lot of rough', 'Maybe next patch', 'Getting a bit tired',
    'Almost, but not quite', 'Please listen to feedback', 'More frustrating than fun',
    'I see the potential', 'Could use more polish', 'Wanted a better update',
    'Still waiting for fixes', 'Not where it needs to be', 'Hoping it improves',
    'A few too many issues', 'I am on the fence', 'Needs a better balance',
    'My patience is running out'
  ],
  3: [
    'Mixed feelings honestly', 'Fun with a few caveats', 'Still deciding',
    'Good moments, bad moments', 'It has potential', 'Not bad, not amazing',
    'Could be a favourite', 'Enjoyable in small doses', 'A promising start',
    'Getting there', 'I keep coming back', 'Some things work well',
    'I want to rate it higher', 'Decent but uneven', 'A bit hit or miss',
    'Worth another look'
  ],
  4: [
    'Glad I came back', 'Having a great time', 'Solid update this time',
    'Pretty hooked lately', 'A nice surprise', 'Getting better every patch',
    'Good stuff overall', 'So close to five stars', 'Worth giving a chance',
    'Really enjoying the story', 'Been playing all week', 'Love my little team',
    'Lots to like here', 'A fun way to unwind', 'I get the hype now',
    'The devs are cooking'
  ],
  5: [
    'Okay I am obsessed', 'My new comfort game', 'Absolutely loving this',
    'One more run... sure', 'Did not expect to love it', 'I cannot stop playing',
    'This update is so good', 'The world got me hooked', 'Shout-out to the devs',
    'A new favourite', 'Been recommending this', 'My friends were right',
    'So glad I tried it', 'Honestly fantastic', 'More of this please',
    'Five stars from me'
  ]
};

export { SOCIAL_PROFILES, SOCIAL_POST_DATABASE, SOCIAL_REPLIES, REVIEW_HEADLINES, SOCIAL_CONTEXT_DATABASE };
