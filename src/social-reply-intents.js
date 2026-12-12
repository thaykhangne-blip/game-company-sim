// Content-level context for simulated replies. Post types describe where a
// message came from; only the actual text determines what is being discussed.
// All pools avoid asserting details that were never announced in the post.
const REPLY_INTENT_DATABASE = {
  studioGeneral: [
    "Thanks for the update. Could the studio share more context?",
    "I would like to understand the message in more detail.",
    "It is useful to hear from the official channel.",
    "What should players take away from this announcement?",
    "I am interested, but there are not enough details to judge yet.",
    "Hopefully a follow-up will answer the remaining questions.",
    "Can the team explain what this means for players?",
    "I will wait for more confirmed information.",
    "What is the next step after this update from the studio?",
    "A more detailed explanation would help the discussion.",
    "Good to have an official message rather than guesswork.",
    "I am curious what other players think about this news."
  ],
  rerun: [
    "A rerun would help everyone who missed the original run.",
    "I would like another chance at that character or weapon too.",
    "My saved pulls are waiting for a return, not another random rotation.",
    "I hope the team makes the rerun schedule clearer.",
    "People who joined late deserve an opportunity to catch up.",
    "I skipped the last run and have been reconsidering ever since.",
    "A rerun is easier to budget for when we know the dates.",
    "There is definitely still interest in bringing this one back.",
    "I would rather know the next rerun window than guess.",
    "I hope this request gets noticed by the banner planners.",
    "I get why you want another chance to pull for it.",
    "If it does return, I want enough notice to save.",
    "Missing a limited run really does make planning difficult."
  ],
  banner: [
    "I am checking my pull savings before making any decisions.",
    "The value of this banner depends on what your account needs.",
    "I would compare the featured options before spending tickets.",
    "The banner schedule makes a big difference to my plans.",
    "Pity and guarantees are the first things I look at.",
    "I am holding my currency until I understand the lineup.",
    "Not every featured unit is worth pulling for every team.",
    "I hope the studio shares more details about the rotation.",
    "I would not spend until I know what comes next.",
    "This makes me rethink my banner budget.",
    "A clear timeline would make saving much less stressful.",
    "I want more information before deciding whether to pull.",
    "I hope the costs and rates remain transparent."
  ],
  contentDrought: [
    "The gap between updates is making it harder to stay engaged.",
    "I wish the team would give a realistic content timeline.",
    "An update roadmap would help while everyone is waiting.",
    "The wait for new activities is frustrating.",
    "Even a smaller content drop could make the schedule feel less empty.",
    "There needs to be a clearer plan for returning players.",
    "I understand why people are concerned about the content drought.",
    "I would rather get an honest timeline than another vague promise.",
    "The live-service schedule needs more consistency.",
    "I hope the team explains what is delaying new content.",
    "Logging in feels less rewarding when there is nothing new to do.",
    "A transparent plan would make the long update gap easier to accept."
  ],
  characterBalance: [
    "That character's kit deserves more testing before players commit.",
    "The role and weapon pairing sounds awkward from this description.",
    "A combat demonstration would help address the balance concerns.",
    "I get why the team composition is raising questions.",
    "Players need clear information about how the kit is meant to work.",
    "I would like an honest comparison with existing characters.",
    "Balance feedback matters, especially before players spend.",
    "A different role or weapon setup might help the character feel coherent.",
    "I hope the developers review the kit interaction people are pointing out.",
    "It is difficult to judge pull value when the role is unclear.",
    "The character concept is interesting, but the balance needs scrutiny.",
    "I would wait for more testing before recommending that kit."
  ],
  rosterDiversity: [
    "The roster could use better coverage of different combat roles.",
    "I would like to see more variety in future character releases.",
    "Missing team roles can make building a balanced party difficult.",
    "Not every new character needs to fill the same niche.",
    "It would help to show which roles are underrepresented.",
    "A more varied roster would open up new team combinations.",
    "I hope the next character addresses an actual roster gap.",
    "Support and defensive options deserve attention too.",
    "There is room to improve character variety without just adding power.",
    "The team-building options feel narrow when roles overlap.",
    "I would rather have a distinct role than another duplicate kit.",
    "Different playstyles are what make a growing roster interesting."
  ],
  competition: [
    "The other games really are competing for the same free time.",
    "A strong new version would help this game stand out.",
    "I am comparing update cadence across studios too.",
    "A rival release makes the content schedule matter more.",
    "There is only so much time to split between live-service games.",
    "The studio needs a distinctive reason for players to return.",
    "Competition can be healthy if it leads to better updates.",
    "I am interested to see how this game responds to rivals.",
    "Other launches are setting a pretty demanding pace.",
    "A rushed response to the competition could backfire.",
    "Quality is more convincing than simply matching another studio's schedule.",
    "I would rather see a memorable update than a rushed copy."
  ],
  event: [
    "I would like clearer details about the event rewards.",
    "Does anyone know how much time this event requires?",
    "I am planning my in-game schedule around the event calendar.",
    "The event objectives are what I want to hear about next.",
    "Would love more information about the activities and rewards.",
    "Hopefully there is enough time to finish everything.",
    "I am curious whether this event will be easy to catch up on.",
    "The timing matters for players who cannot log in daily.",
    "Can we get a quick explanation of the event rules?",
    "I want to know which event tasks should be prioritized.",
    "A clear event schedule would be helpful.",
    "It is nice to have a reason to talk about in-game events."
  ],
  accessibility: [
    "Accessibility options deserve a dedicated explanation in the next patch.",
    "I hope the settings work well for different ways of playing.",
    "More adjustable controls would make a real difference.",
    "Is the team collecting feedback on accessibility settings?",
    "Readable UI and text size options should not be overlooked.",
    "Controller and input customization would help a lot of players.",
    "I would love a clearer list of supported accessibility features.",
    "A settings preview would help players know what to expect.",
    "I hope these improvements are tested across devices.",
    "Audio and visual accessibility both matter here.",
    "Better subtitle options would make the game easier to follow.",
    "Accessibility should be considered before the update is finalized."
  ],
  performance: [
    "Device and graphics settings would help narrow down that performance issue.",
    "I hope the next stability patch addresses the reported problem.",
    "Can you share the hardware where the frame drops occur?",
    "It would help to collect more reliable bug reports.",
    "Performance problems are frustrating when they interrupt a session.",
    "The team should test this across different graphics settings.",
    "I would rather have a stable patch than another rushed change.",
    "Do the performance issues show up after a restart too?",
    "A clear set of device details could help reproduce the bug.",
    "The next technical update should focus on stability first.",
    "I want to know whether the reports affect every platform.",
    "If the frame rate is inconsistent, a performance mode might help.",
    "A detailed bug report would make the issue easier to investigate."
  ],
  audio: [
    "I would love to hear more about the music being discussed.",
    "The sound direction is worth talking about on its own.",
    "Does anyone know whether this track has an official release?",
    "I am curious how the audio was recorded and mixed.",
    "I hope we get a way to listen to the soundtrack outside the game.",
    "The audio mix can really change how a scene feels.",
    "I want a closer look at the game's sound design.",
    "Voice and music balance are worth testing on different setups.",
    "An audio breakdown from the developers would be fascinating.",
    "Which parts of the soundtrack are people replaying?",
    "I appreciate a discussion that focuses on the game's sound.",
    "It would be nice to see more technical notes about the music."
  ],
  art: [
    "A closer look at the visual design would be great.",
    "I would love to see more concept sketches for this.",
    "The art direction has a lot of interesting choices to discuss.",
    "I hope the team shares a side-by-side design comparison.",
    "Some behind-the-scenes notes about the artwork would be useful.",
    "The color choices are something I pay attention to.",
    "I am curious about the process behind this visual style.",
    "Could we get more views of the models and illustrations?",
    "Art feedback can be useful without criticizing the entire game.",
    "I would like an art showcase focused on this subject.",
    "A good visual update should still preserve readability.",
    "Which parts of the art direction are players enjoying most?"
  ],
  story: [
    "I want to hear more theories about this part of the story.",
    "The narrative context is worth revisiting before drawing conclusions.",
    "I would rather avoid spoilers until more people catch up.",
    "There is still a lot to discuss about the writing.",
    "A clearer story timeline would help this conversation.",
    "I hope the next chapter develops these ideas further.",
    "I am curious how this fits into the larger lore.",
    "The supporting characters deserve a closer look too.",
    "I like comparing different interpretations of the dialogue.",
    "The story discussion is more interesting when people cite scenes.",
    "I wonder whether the writers will return to this plot point.",
    "There is room for more world-building around this topic."
  ],
  characterPreview: [
    "I want to see the full character kit before deciding.",
    "The character reveal gives us something new to discuss.",
    "A combat demonstration would clarify the intended role.",
    "I am curious how this character would fit into teams.",
    "I would like more details about the abilities.",
    "There is a lot of interest in the character's design.",
    "I hope the studio explains the playstyle clearly.",
    "A proper character trial would be useful.",
    "I want to compare the kit with existing options.",
    "I will wait for the complete character breakdown.",
    "Team-building possibilities are what interest me most here.",
    "It is good to have more information before making pull plans."
  ],
  characterBuild: [
    "Which teammates are you using for that build?",
    "The rotation probably matters as much as the raw stats.",
    "Have you compared that team against other options?",
    "A budget build could be worth testing too.",
    "I want to see how much energy the setup needs.",
    "It is worth comparing the same level of investment.",
    "That character's role changes how I would build the team.",
    "The weapon choice might affect the rotation.",
    "I would try a different support in that composition.",
    "Could you share your build and combat rotation?",
    "I prefer builds that stay consistent in longer fights.",
    "Team synergy is more important than one impressive damage number."
  ],
  weapon: [
    "Which characters can make the best use of this weapon?",
    "I want to compare this weapon with accessible alternatives.",
    "A weapon demonstration would help explain the effect.",
    "I am curious how it changes a character's rotation.",
    "The weapon type matters when considering who can equip it.",
    "Do we know enough about the effect to compare builds?",
    "I would like to see the weapon tested at equal investment.",
    "It will be interesting to compare this with existing gear.",
    "I hope the team shares more details on compatibility.",
    "A standard option might still be competitive for some characters.",
    "I need a clearer explanation of what the weapon actually does.",
    "Weapon decisions usually depend on the character using them."
  ],
  devlog: [
    "Thanks for sharing a real look at the development work.",
    "Which part of this work is the team prioritizing next?",
    "I appreciate seeing how the developers make decisions.",
    "Could we get a comparison once this work is finished?",
    "Knowing what is still being tested would be useful.",
    "I would rather see specific progress than vague promises.",
    "It is helpful to understand what happens behind the scenes.",
    "How are player reports informing the development process?",
    "I hope the next devlog explains the remaining challenges.",
    "There is a lot of work involved in changes like this.",
    "It is good to see the studio talking about its process.",
    "A follow-up with results would help evaluate the work."
  ],
  footage: [
    "I would like a longer look at the footage shown here.",
    "Is there a full version of this clip available?",
    "I am interested in what the actual gameplay looks like.",
    "A side-by-side with an in-game build would be useful.",
    "The teaser footage raises some interesting questions.",
    "I hope we get a more detailed demonstration after this.",
    "I want to know which parts were captured in-game.",
    "There is a lot to unpack from this preview clip.",
    "A slower breakdown of the footage would help.",
    "I am curious how representative the footage is.",
    "More information about the scenes shown would be welcome.",
    "I will reserve judgment until we see more than this clip."
  ],
  upcoming: [
    "I am looking forward to more details before the next release.",
    "There is not enough information yet to judge the upcoming content.",
    "Hopefully we get a clearer timeline as the work progresses.",
    "I would like to know what the next announcement will cover.",
    "I am interested, but I want to see the actual scope first.",
    "More specifics would help set realistic expectations.",
    "A planned update is exciting, but I will wait for the full details.",
    "I hope the studio shares the schedule once it is finalized.",
    "I am keeping an eye out for the next official update.",
    "I would rather have confirmed details than guess about features.",
    "Curious what the team is preparing, whenever it is ready.",
    "There is room for cautious optimism until we learn more."
  ],
  released: [
    "I am interested to hear what players think of the release.",
    "Time to check the announced changes in the game.",
    "Which part of the update are people trying first?",
    "I want to compare the patch notes with the actual experience.",
    "Hopefully the rollout stays stable for everyone.",
    "There is more to judge now that the update is available.",
    "I am looking forward to player feedback on this version.",
    "I need to make some time to explore the changes.",
    "The release notes will be useful for returning players.",
    "I hope we get a quick summary of the improvements.",
    "It is good to have an actual update to discuss.",
    "Now I want to see how the new version performs."
  ]
};

function socialReplyIntent(post) {
  const text = typeof post?.t === 'string' ? post.t.toLowerCase() : '';
  const topic = post?.topic || 'comm';
  const studio = post?.sys === 1;
  const type = post?.postType || '';
  // An explicit subject outranks the broad post category (particularly for
  // custom studio posts and automatically tagged teasers).
  if ((topic === 'banner' || studio) &&
      (post?.rerunItemId || /\b(?:reruns?|re[- ]?runs?|return(?:ing)? banner|back on (?:a|the) banner|missed (?:the|last) banner)\b/i.test(text)))
    return 'rerun';
  if (/\b(?:rival(?:s)?|competit(?:ion|or|ors|ive)|other studios|similar rpgs|splitting my time)\b/i.test(text))
    return 'competition';
  if ((topic === 'release' || topic === 'comm' || studio) &&
      /\b(?:content drought|no meaningful .{0,40}update|miss .{0,30}new content|no new content|gap between|waiting forever|wait for something fresh|finished everything weeks|calendar feels empty|long time without|nothing new to do|update gap)\b/i.test(text))
    return 'contentDrought';
  if ((topic === 'roster' || type === 'character') &&
      /\b(?:kit combination|role and weapon pairing|balancing pass|power creep|kit .{0,30}does not work|gameplay changed my mind|divided over|hard to recommend pulling|kit .{0,25}needs balance)\b/i.test(text))
    return 'characterBalance';
  if (topic === 'roster' &&
      /\b(?:roster variety|roles? .{0,20}underrepresented|lack of role variety|missing team roles|not enough support|roster lacks variety)\b/i.test(text))
    return 'rosterDiversity';
  if ((topic === 'event' || topic === 'comm' || studio || topic === 'release') &&
      /\b(?:events?|festival|event rewards?|event calendar|event roadmap|daily event tasks?)\b/i.test(text))
    return 'event';
  if (/\b(?:accessibility|subtitles?|controller support|remapp(?:ing|able)|keybinds?|text size|color.?blind|screen reader)\b/i.test(text))
    return 'accessibility';
  if (/\b(?:frame drops?|fps|lag(?:ging)?|stutter(?:ing)?|crash(?:es|ing)?|disconnect(?:s|ed|ing)?|bugs?|stability|performance|slowdown|optimization|loading issues?)\b/i.test(text))
    return 'performance';
  if ((topic === 'banner' || studio) &&
      /\b(?:banners?|pity|pulls?|wishes|summon(?:ing|s)?|rate[- ]up|featured (?:hero|character|weapon)|guarantee)\b/i.test(text))
    return 'banner';
  if (studio && /\b(?:footage|trailer|cinematic|video clip|gameplay video|preview clip|screenshots?|final shot|scenes? shown)\b/i.test(text))
    return 'footage';
  if ((topic === 'audio' || studio) &&
      /\b(?:audio|music|soundtrack|voice acting|voice lines|tracks?|melody|sound effects?)\b/i.test(text))
    return 'audio';
  if ((topic === 'art' || studio) &&
      /\b(?:art direction|concept art|outfits?|textures?|visuals?|character models?|illustrations?|animations?)\b/i.test(text))
    return 'art';
  if ((topic === 'story' || studio) &&
      /\b(?:story|lore|quests?|dialogue|narrative|ending|plot|writing|story chapters?)\b/i.test(text))
    return 'story';
  if (topic === 'roster' || type === 'character') {
    if (/\b(?:weapons?|signature weapons?)\b/i.test(text) && !/\b(?:hero|character|team|build)\b/i.test(text))
      return 'weapon';
    // Spotlights and reveals are announcements, even when they ask which
    // teams a new character might belong to.
    if (/\b(?:spotlight|reveal|introducing|meet the|new heroes|new hero)\b/i.test(text))
      return 'characterPreview';
    if (/\b(?:teams?|builds?|rotation|combos?|pairing|synerg(?:y|ies)|kit testing|tested)\b/i.test(text))
      return 'characterBuild';
    if (/\b(?:characters?|heroes|hero|roster|units?|kits?|spotlight|reveal|new role)\b/i.test(text))
      return 'characterPreview';
  }
  if (studio &&
      /\b(?:devlogs?|development diar(?:y|ies)|behind the scenes|developers?|refining|working on|production process|workflow|prototyp(?:e|ing))\b/i.test(text))
    return 'devlog';
  if ((topic === 'release' || studio) &&
      /\b(?:now live|is live|went live|is here|available now|has launched|released today|launches today|version \d[\d.]* is available)\b/i.test(text))
    return 'released';
  if ((topic === 'release' || studio || type === 'teaser') &&
      /\b(?:upcoming|soon|on the horizon|coming|next|planned|preparing|countdown|stay tuned|look forward|future date|week \d+|in development|new adventures|reveal)\b/i.test(text))
    return 'upcoming';
  return null;
}

export { REPLY_INTENT_DATABASE, socialReplyIntent };
