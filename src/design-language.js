// Player-facing writing for Configure Design.
// These labels explain what game players actually experience. They deliberately
// do not change catalog IDs, prices, workload or satisfaction/sales modifiers.
// Keep older saved option IDs valid; the underlying catalog remains authoritative.
const CORE_DESIGN_COPY = {
  'gameplay:0': {
    brief: 'How should battles feel when players pick up your game?',
    choices: {
      'action-combat': ['Control every move', 'Players dodge, attack and chain skills themselves. Exciting, but takes extra work to create.'],
      'turn-based': ['Take turns and plan', 'Players take turns using skills and building clever teams. Easier to follow and learn.'],
      'tactical-grid': ['Move around the battlefield', 'Players position their team to win tougher fights. More planning, less fast action.'],
      'auto-battle': ['Let teams fight automatically', 'Players focus on collecting and building teams while fights mostly play themselves.'],
      'element-reactions': ['Mix elemental powers', 'Players combine fire, ice and other powers to discover stronger team attacks.'],
      'rhythm-combos': ['Time attacks to the beat', 'Players land attacks at the right moment for exciting character moves. Harder to perfect.']
    }
  },
  'gameplay:1': {
    brief: 'What should your first playable version show off?',
    choices: {
      'combat-sandbox': ['Try the basic battles', 'Make a small battle arena so you can test whether fighting feels fun.'],
      'vertical-slice': ['Build one complete mission', 'Let people play a polished mission with battles, characters and rewards.'],
      'first-hour': ['Make starting easy', 'Help first-time players learn the controls and enjoy their first wins.'],
      'character-trial': ['Let players try heroes', 'Create a test battle where each hero can show off their abilities.'],
      'device-proof': ['Test on regular devices', 'Make sure battles and controls work well on everyday phones and computers.'],
      'pitch-demo': ['Make a flashy demo', 'Show exciting moments quickly, even if the full experience still needs work.']
    }
  },
  'gameplay:2': {
    brief: 'How should players make their characters stronger?',
    choices: {
      'team-synergy': ['Reward clever teams', 'Characters become stronger when players combine their skills and roles well.'],
      'horizontal-builds': ['Offer different builds', 'Players can try new playstyles without having to replace their favorite heroes.'],
      'weapon-mastery': ['Level up weapon skills', 'Players grow stronger by mastering different weapons with their favorite heroes.'],
      'gear-grind': ['Farm better equipment', 'Players repeat battles for stronger gear. A longer grind can frustrate some players.'],
      'catch-up': ['Help returning players', 'Players who take a break can catch up without needing lots of new characters.'],
      'collection-milestones': ['Reward collecting heroes', 'Players earn special rewards for growing a bigger character collection.']
    }
  },
  'gameplay:3': {
    brief: 'What will players spend most of their time doing?',
    choices: {
      'solo-campaign': ['Play through the story', 'Focus on enjoyable solo missions and steady progress.'],
      'co-op-raids': ['Battle with friends', 'Players team up to defeat strong bosses together. More difficult to build.'],
      'async-challenges': ['Compare team scores', 'Players compete for high scores without needing to be online together.'],
      'boss-rotation': ['Fight changing bosses', 'Offer new boss challenges that reward different characters and team setups.'],
      'exploration': ['Explore a bigger world', 'Let players discover locations, secrets and rewards between battles.'],
      'ranked-ladder': ['Compete for top ranks', 'Players battle for high rankings. Competitive pressure may upset casual players.']
    }
  },
  'gameplay:4': {
    brief: 'What should the team improve before players get the game?',
    choices: {
      'difficulty-sweep': ['Make fights feel fair', 'Fix battles that are too easy, too hard or unexpectedly frustrating.'],
      'accessibility': ['Make controls easier', 'Help more players enjoy battles with clearer controls and readable action.'],
      'roster-parity': ['Keep old heroes useful', 'Make sure older and four-star characters can still win tough fights.'],
      'featured-showcase': ['Show off new heroes', 'Make new characters feel powerful, even if older ones get less attention.'],
      'new-player-lab': ['Improve the first hour', 'Watch new players get started and remove confusing moments.'],
      'endgame-lab': ['Polish tough challenges', 'Improve difficult battles for players who enjoy mastering their teams.']
    }
  },
  'story:0': {
    brief: 'What kind of world and characters should players fall in love with?',
    choices: {
      'high-fantasy': ['Classic fantasy kingdoms', 'Tell a familiar adventure with kingdoms, heroes and rival groups.'],
      'space-frontier': ['Explore distant planets', 'Follow heroes across mysterious planets, colonies and new discoveries.'],
      'urban-mystery': ['Mysteries in a modern city', 'Uncover strange secrets hidden in an everyday city.'],
      'mythic-generations': ['Legends across generations', 'Give heroes and families a shared history full of myths.'],
      'faction-war': ['Rival groups at war', 'Build a world where different groups fight for power and loyalty.'],
      'character-anthology': ['Stories for each hero', 'Give every character a shorter personal story instead of one huge plot.']
    }
  },
  'story:1': {
    brief: 'How should the main story unfold?',
    choices: {
      'linear-campaign': ['One clear main story', 'Guide every player through the same adventure in a simple order.'],
      'branching-paths': ['Different story choices', 'Let players choose paths and experience different character moments.'],
      'episodic-arcs': ['Story in short chapters', 'Tell smaller adventures that can grow with future updates.'],
      'ensemble-story': ['Give everyone a role', 'Let more characters share the spotlight instead of following only one hero.'],
      'mystery-seasons': ['A mystery with big reveals', 'Keep players curious with clues and surprises across updates.'],
      'banner-vignettes': ['Short character scenes', 'Create quick scenes introducing new heroes, with less story depth.']
    }
  },
  'story:2': {
    brief: 'What kinds of quests should fill your world?',
    choices: {
      'main-quest': ['Focus on the main adventure', 'Spend time on a strong main story instead of lots of side quests.'],
      'bond-episodes': ['Get to know the heroes', 'Let players learn about their favorite characters and their friendships.'],
      'world-sidequests': ['Discover local stories', 'Tell smaller stories about the people and places in your world.'],
      'choice-quests': ['Choose how quests end', 'Let player decisions change some quest outcomes.'],
      'faction-contracts': ['Take jobs for rival groups', 'Offer repeatable missions where players help their favorite groups.'],
      'repeatable-dialogue': ['Simple repeatable quests', 'Make more quests quickly, even if they feel similar.']
    }
  },
  'story:3': {
    brief: 'How should players experience the story?',
    choices: {
      'text-portraits': ['Dialogue with portraits', 'Show conversations with character pictures and readable text.'],
      'cinematic-scenes': ['Big story cutscenes', 'Bring dramatic moments to life with animated scenes.'],
      'interactive-dialogue': ['Let players reply', 'Give players choices during conversations so they feel involved.'],
      'voice-first': ['Let voices tell the story', 'Make character acting and voice performances the focus of story scenes.'],
      'skip-and-recap': ['Easy skips and recaps', 'Let players skip dialogue and catch up on what happened later.'],
      'ambient-story': ['Stories while exploring', 'Reveal the world through conversations players hear during adventures.']
    }
  },
  'story:4': {
    brief: 'What matters most when polishing the story?',
    choices: {
      'continuity': ['Fix story contradictions', 'Make sure characters, events and world details stay consistent.'],
      'localization': ['Improve translations', 'Make dialogue clear and natural in different languages.'],
      'pacing': ['Cut boring story parts', 'Shorten slow scenes so the adventure stays interesting.'],
      'character-consistency': ['Keep heroes in character', 'Make each hero speak and act in a familiar, believable way.'],
      'emotional-readthrough': ['Make moments more moving', 'Improve scenes that make players care about the heroes.'],
      'light-proofread': ['Fix obvious writing errors', 'Correct clear mistakes quickly without deeply rewriting the story.']
    }
  },
  'art:0': {
    brief: 'What should players see when they look at your game?',
    choices: {
      'clean-anime': ['Bright anime look', 'Use colorful anime characters that are easy to recognize.'],
      'painterly-fantasy': ['Painted fantasy look', 'Create rich, illustrated scenery and storybook-style heroes.'],
      'stylized-3d': ['Expressive 3D characters', 'Let players see their heroes move and turn in full 3D.'],
      'pixel-craft': ['Detailed pixel art', 'Give the game a charming, retro look made from tiny pixels.'],
      'fashion-editorial': ['Fashionable hero designs', 'Put stylish outfits and memorable character looks first.'],
      'minimal-flat': ['Simple colorful art', 'Use clean, simple shapes for faster development and fewer visual details.']
    }
  },
  'art:1': {
    brief: 'What should the artists design first?',
    choices: {
      'character-sheets': ['Draw every hero clearly', 'Show each character from different angles so the whole team knows their look.'],
      'silhouette-lab': ['Make heroes easy to spot', 'Give each hero a shape players can recognize instantly.'],
      'environment-boards': ['Design memorable places', 'Show what towns, dungeons and other locations should look like.'],
      'costume-variants': ['Create standout outfits', 'Explore costumes and accessories that make heroes feel special.'],
      'expression-sheets': ['Give heroes personality', 'Draw different faces and expressions for each character.'],
      'shared-moodboard': ['Agree on the art style', 'Choose shared visual references quickly to keep the team consistent.']
    }
  },
  'art:2': {
    brief: 'What should the team spend its art-making time on?',
    choices: {
      'reusable-sprites': ['Simple 2D characters', 'Make reusable 2D character art that is quicker to produce.'],
      'detailed-models': ['Detailed 3D heroes', 'Give heroes richer models that look great up close.'],
      'hybrid-assets': ['2D portraits with 3D battles', 'Use illustrated portraits for menus and 3D models during fights.'],
      'environment-detail': ['Beautiful environments', 'Spend more time making locations interesting to explore.'],
      'character-detail': ['Beautiful hero details', 'Focus on faces, outfits and weapons rather than backgrounds.'],
      'shared-kits': ['Reuse art pieces', 'Make artwork faster by sharing parts, even if some things look alike.']
    }
  },
  'art:3': {
    brief: 'How should characters and battles move on screen?',
    choices: {
      'skeletal-motion': ['Simple smooth movement', 'Give heroes reliable movement and attack animations without extra flair.'],
      'signature-ultimates': ['Spectacular ultimate attacks', 'Give featured heroes dramatic special-move animations.'],
      'combat-readability': ['Clear battle effects', 'Help players understand incoming attacks and important abilities.'],
      'personality-idles': ['Playful character animations', 'Let heroes express their personalities while standing or waiting.'],
      'hand-drawn-motion': ['Hand-drawn action moments', 'Make important attacks look unique with extra handmade animation.'],
      'shared-effects': ['Reuse battle effects', 'Finish faster by sharing visual effects between characters.']
    }
  },
  'art:4': {
    brief: 'How should the game look and load on players’ devices?',
    choices: {
      'texture-atlases': ['Keep art files tidy', 'Organize game art so most scenes load without extra work.'],
      'streaming': ['Explore without loading screens', 'Make new areas appear smoothly as players move through the world.'],
      'adaptive-detail': ['Look good on more devices', 'Adjust graphics so weaker devices can still play comfortably.'],
      'showcase-cache': ['Fast hero previews', 'Make character models appear more quickly in menus and banners.'],
      'premium-textures': ['Sharper hero close-ups', 'Make character outfits and faces look especially detailed in previews.'],
      'compact-download': ['Smaller game download', 'Reduce how much players need to download before starting.']
    }
  },
  'audio:0': {
    brief: 'What kind of music and sound should give your game its identity?',
    choices: {
      'ambient-score': ['Calm background music', 'Create gentle music players can listen to for long sessions.'],
      'orchestral': ['Epic adventure music', 'Use grand instruments to make battles and story moments feel huge.'],
      'electronic': ['Energetic electronic music', 'Use strong beats for exciting fights and character reveals.'],
      'character-themes': ['A theme for each hero', 'Give important characters memorable music of their own.'],
      'regional-palettes': ['Different music for each land', 'Make each location feel unique through its instruments and sounds.'],
      'compact-library': ['Reuse a small music set', 'Finish music faster, but players may hear the same tracks often.']
    }
  },
  'audio:1': {
    brief: 'Where should the game’s best music be heard?',
    choices: {
      'core-loops': ['Music for everyday play', 'Cover the main activities with a simple collection of tracks.'],
      'adaptive-score': ['Music that changes in battle', 'Make the soundtrack grow more intense when fights get exciting.'],
      'character-singles': ['Songs for hero reveals', 'Give featured characters memorable tracks for their introductions.'],
      'story-suite': ['Music for story moments', 'Create special tracks for emotional and dramatic scenes.'],
      'boss-anthems': ['Epic boss themes', 'Make important boss battles feel unforgettable with their own music.'],
      'library-arrangements': ['Reuse familiar music', 'Save time by making variations of a smaller set of tunes.']
    }
  },
  'audio:2': {
    brief: 'Which sounds should players notice most during gameplay?',
    choices: {
      'combat-basics': ['Clear battle sounds', 'Give attacks and hits satisfying sounds without extra effects.'],
      'weapon-signatures': ['Unique sounds for weapons', 'Make swords, bows and other weapons sound different.'],
      'world-foley': ['A world that sounds alive', 'Add footsteps, wind, weather and small sounds while exploring.'],
      'readable-cues': ['Hear danger more clearly', 'Help players recognize attacks and warnings through distinct sounds.'],
      'reward-sounds': ['Exciting rewards and pulls', 'Make opening rewards and summoning heroes feel special.'],
      'shared-effects': ['Reuse common sounds', 'Finish faster by sharing sounds between abilities and characters.']
    }
  },
  'audio:3': {
    brief: 'How should music, voices and effects work together?',
    choices: {
      'stereo-mix': ['Balanced everyday sound', 'Keep music, speech and effects comfortable to hear together.'],
      'spatial-audio': ['Hear where things happen', 'Let players hear enemies and events from different directions.'],
      'adaptive-transitions': ['Smooth music changes', 'Move naturally between peaceful exploration and intense battles.'],
      'voice-priority': ['Hear characters speak clearly', 'Keep important dialogue audible during busy battles.'],
      'player-controls': ['More sound settings', 'Let players adjust voices, music and effects to suit them.'],
      'simple-triggers': ['Basic sound reactions', 'Use simple audio changes to finish quickly, with less variety.']
    }
  },
  'audio:4': {
    brief: 'What should the final sound check focus on?',
    choices: {
      'loudness': ['Even out the volume', 'Stop some songs or effects from being much louder than others.'],
      'device-matrix': ['Sound good on any device', 'Check headphones, phone speakers and common listening setups.'],
      'accessibility-review': ['Make sound easier to use', 'Help players who need visual cues or different audio settings.'],
      'showcase-mastering': ['Polish hero reveal sounds', 'Make the music and voices in character reveals feel premium.'],
      'fatigue-testing': ['Avoid tiring sounds', 'Reduce repetitive or harsh audio during long play sessions.'],
      'essential-pass': ['Fix the loudest problems', 'Make quick sound fixes without a full listening review.']
    }
  },
  'tech:0': {
    brief: 'How reliably will players log in and connect to your game?',
    choices: {
      'single-region': ['Start with one main server', 'Keep online play simple at launch. Players far away may have slower connections.'],
      'regional-services': ['Smooth play across regions', 'Make login and online play feel faster for players in different places.'],
      'managed-backend': ['Use reliable game services', 'Use ready-made account and online services so players can get into the game sooner.'],
      'resilient-services': ['Keep the game online', 'Help players keep playing when one part of the online game has trouble.'],
      'commerce-isolation': ['Keep the summon shop running', 'Make banner pulls and purchases less likely to freeze when lots of players visit.'],
      'rapid-monolith': ['Get online quickly', 'Launch with a simpler online setup, but busy days may be less smooth.']
    }
  },
  'tech:1': {
    brief: 'Which in-game feature should feel especially reliable and easy to use?',
    choices: {
      'inventory-baseline': ['Reliable bags and upgrades', 'Make sure players can collect items and improve heroes without confusion.'],
      'account-recovery': ['Keep player progress safe', 'Help players save their progress and get their accounts back if needed.'],
      'combat-consistency': ['Battles that work fairly', 'Make sure attacks, damage and victory results behave consistently.'],
      'collection-index': ['Better character collection', 'Let players browse, compare and preview their heroes easily.'],
      'loadout-tools': ['Easy team and gear swapping', 'Let players save teams and change equipment without lots of tapping.'],
      'minimal-systems': ['Only the essential menus', 'Build the necessary game features first and leave convenience tools for later.']
    }
  },
  'tech:2': {
    brief: 'Can your game handle busy launches, updates and banner days?',
    choices: {
      'fixed-capacity': ['Plan for normal player traffic', 'Start with enough servers for a normal day and watch for crowds.'],
      'regional-capacity': ['Faster multiplayer worldwide', 'Help players in more regions connect with less waiting.'],
      'elastic-scaling': ['Handle sudden player rushes', 'Let the game handle more players when a big event or update arrives.'],
      'banner-headroom': ['Keep new banners responsive', 'Prevent long waits when many players summon heroes at once.'],
      'recovery-replicas': ['Protect progress during outages', 'Help the game recover without making players lose recent progress.'],
      'small-server-pool': ['Save money on servers', 'Spend less on servers, but risk queues when many players log in.']
    }
  },
  'tech:3': {
    brief: 'What should feel faster and smoother when players play?',
    choices: {
      'frame-budget': ['Smoother everyday battles', 'Reduce stuttering during normal fights and exploration.'],
      'low-end-mobile': ['Run well on older phones', 'Help players with weaker phones enjoy the game without heavy slowdown.'],
      'battery-data': ['Use less battery and data', 'Make longer sessions easier on phones and mobile data plans.'],
      'pc-high-refresh': ['Extra-smooth PC action', 'Make battles look and feel smoother on high-performance computers.'],
      'banner-loading': ['Faster character and banner menus', 'Reduce waiting while players open hero previews and summon screens.'],
      'quick-hotspots': ['Fix the worst slowdowns', 'Improve the biggest lag problems quickly and leave smaller ones for later.']
    }
  },
  'tech:4': {
    brief: 'What problems should you catch before the game goes live?',
    choices: {
      'crash-sweep': ['Stop common crashes', 'Fix problems that suddenly close or freeze the game.'],
      'soak-tests': ['Keep long sessions stable', 'Find problems that appear after someone plays for hours.'],
      'load-tests': ['Prepare for launch-day crowds', 'Check the game stays online when thousands of players arrive together.'],
      'transaction-tests': ['Make pulls and purchases safe', 'Ensure players receive their characters and rewards even if a connection drops.'],
      'security-review': ['Protect player accounts', 'Keep accounts and owned characters safer from unauthorized access.'],
      'smoke-tests': ['Check the basics quickly', 'Test the most important features fast, but miss some less obvious problems.']
    }
  },
  'comm:0': {
    brief: 'Who should your team listen to when planning the player experience?',
    choices: {
      'broad-survey': ['Ask a little of everyone', 'Find out what most potential players want from your game.'],
      'new-player-panel': ['Listen to new players', 'Learn what first-time players find confusing or exciting.'],
      'core-rpg-panel': ['Listen to dedicated RPG fans', 'Ask experienced players about team building and long-term goals.'],
      'collector-panel': ['Ask character collectors', 'Learn which heroes and banner rewards get collectors excited.'],
      'regional-interviews': ['Listen across different regions', 'Learn what players need in different languages and time zones.'],
      'trend-scan': ['Follow popular trends', 'See what is popular quickly, without asking many actual players.']
    }
  },
  'comm:1': {
    brief: 'Where should players meet each other and get game news?',
    choices: {
      'official-forum': ['A place for discussions', 'Give players a home for guides, feedback and longer conversations.'],
      'moderated-chat': ['Live community chat', 'Let players talk together with active help from moderators.'],
      'creator-hub': ['Guides and creator videos', 'Help players find team tips, guides and fan-made videos.'],
      'in-game-bulletin': ['News inside the game', 'Let players see announcements and help without leaving the game.'],
      'character-fan-spaces': ['Fan clubs for heroes', 'Give players spaces to celebrate and discuss their favorite characters.'],
      'broadcast-channel': ['Simple announcements', 'Share news quickly, with less room for player discussions.']
    }
  },
  'comm:2': {
    brief: 'How should your team help players who have a problem?',
    choices: {
      'ticket-queue': ['Basic help tickets', 'Give players a simple way to report problems and get an answer.'],
      'self-service': ['Easy help guides', 'Help players find answers without needing to contact support.'],
      'human-escalation': ['Extra help for difficult cases', 'Make sure complicated account problems reach someone who can solve them.'],
      'purchase-desk': ['Help with missing purchases', 'Solve problems with paid pulls, missing rewards and payments quickly.'],
      'multilingual-support': ['Support in more languages', 'Let more players explain their problems in their preferred language.'],
      'template-replies': ['Quick standard answers', 'Answer common questions faster, but with less personal attention.']
    }
  },
  'comm:3': {
    brief: 'How should you introduce your game to future players?',
    choices: {
      'gameplay-trailer': ['Show real gameplay', 'Show players what battles and exploration are actually like.'],
      'creator-previews': ['Let creators try the game', 'Give content creators something playable to show their audiences.'],
      'developer-diaries': ['Talk about game development', 'Share progress and explain what the team is making.'],
      'character-reveals': ['Reveal exciting new heroes', 'Introduce character looks, skills and personalities before launch.'],
      'launch-guides': ['Help players prepare for launch', 'Share beginner tips, key dates and what to expect.'],
      'teaser-blitz': ['Post short teasers', 'Catch attention quickly with dramatic previews and few details.']
    }
  },
  'comm:4': {
    brief: 'What should the community team prepare before launch?',
    choices: {
      'launch-faq': ['Answer common launch questions', 'Explain downloads, servers, accounts and basic gameplay clearly.'],
      'moderation-drills': ['Keep discussions friendly', 'Prepare moderators to handle arguments and harmful behavior.'],
      'support-drills': ['Respond to players faster', 'Practice handling common problems and getting help from the right team.'],
      'banner-briefing': ['Explain banner rates clearly', 'Help the team answer questions about pulls, rewards and pity.'],
      'incident-plan': ['Be ready if something goes wrong', 'Prepare useful updates for outages, bugs and unexpected problems.'],
      'announcement-check': ['Double-check announcements', 'Review the basic launch messages quickly, with less preparation for surprises.']
    }
  }
};

function friendlyStageBrief(catalogKey, fallback) {
  return CORE_DESIGN_COPY[catalogKey]?.brief || fallback;
}
function friendlyDesignOption(catalogKey, option) {
  if (!option) return option;
  const copy = CORE_DESIGN_COPY[catalogKey]?.choices?.[option.id];
  return copy ? { ...option, label: copy[0], description: copy[1] } : option;
}
function designCopyCoverage(catalog) {
  const missing = [];
  for (const [key, group] of Object.entries(catalog)) {
    if (!/^(gameplay|story|art|audio|tech|comm):[0-4]$/.test(key)) continue;
    if (!CORE_DESIGN_COPY[key]?.brief) missing.push(key + ':brief');
    for (const option of group.options || [])
      if (!CORE_DESIGN_COPY[key]?.choices?.[option.id]) missing.push(key + ':' + option.id);
    for (const id of Object.keys(CORE_DESIGN_COPY[key]?.choices || {}))
      if (!group.options.some(option => option.id === id)) missing.push(key + ':unknown:' + id);
  }
  return missing;
}

export { CORE_DESIGN_COPY, friendlyStageBrief, friendlyDesignOption, designCopyCoverage };
