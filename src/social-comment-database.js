// Curated fictional comments for simulated Social threads. Kept separate from
// authored posts so each studio post category and community topic has its own
// voice. Selection is deterministic and never calls gameplay RNG or a service.
// general lines work at any satisfaction level; mood lines react to sentiment.
const STUDIO_COMMENT_DATABASE = {
  teaser: {
    general: [
      'Wait, the atmosphere in this teaser is gorgeous.',
      'That final shot has to be hiding a clue, right?',
      'The art direction is doing a lot of heavy lifting here.',
      'I watched it twice and spotted something new the second time.',
      'Are we getting more footage of the world soon?',
      'Please tell me the music in this clip is from the soundtrack.',
      'The {theme} setting looks like it could be really interesting.',
      'The silhouettes alone are enough to start a theory thread.',
      'Anyone else freeze-framing the background?',
      'This is going straight into the group chat.',
      'I am already making a wishlist for exploration areas.',
      'Curious whether the actual game will match this vibe.'
    ],
    positive: [
      'Okay, this officially put {game} on my radar.',
      'The teaser sold me on the mood without spoiling everything.',
      'That is how you build anticipation. Give us more when it is ready.',
      'I love when a reveal lets the visuals speak for themselves.',
      'Not going to lie, I am hyped for the full reveal.',
      'The world design has me planning my future main already.',
      'It has been a while since a first look grabbed me this quickly.',
      'This looks like exactly the kind of adventure I wanted.'
    ],
    neutral: [
      'Looks promising. Do we have any actual gameplay footage yet?',
      'Is this an in-engine look or a cinematic trailer?',
      'I need a platform list before I can get too excited.',
      'Interesting world, but I want to see the controls.',
      'Wonder what the core loop will look like.',
      'Any word on whether there will be a closed beta?',
      'I will reserve judgment until we see a real play session.',
      'The teaser raises more questions than it answers.'
    ],
    negative: [
      'Pretty trailer, but I have been burned by cinematic-only reveals.',
      'The visuals are nice. I still want proof the gameplay works.',
      'Please do not build hype if the launch window is still uncertain.',
      'I hope the final build is as polished as this edit.',
      'A dramatic reveal means little if the performance is rough.',
      'Can we see something playable instead of another mystery shot?',
      'I would rather have honest footage than a perfect teaser.',
      'The last reveal promised a lot. I am staying cautious.'
    ]
  },
  devlog: {
    general: [
      'This is the behind-the-scenes detail I wanted to see.',
      'How did you decide which part of the system to tackle first?',
      'I appreciate seeing the tradeoffs instead of just a finished screenshot.',
      'Could the team share a before-and-after comparison next time?',
      'The little implementation details are surprisingly interesting.',
      'Is the team collecting player feedback while working on this?',
      'I love hearing why a design decision was made.',
      'More development diaries, please. They make the work feel tangible.',
      'Does this mean the {mechanics} system is changing?',
      'A short video of the new workflow would be useful.',
      'Thanks for explaining what is actually happening in production.',
      'How far along is this feature, roughly?'
    ],
    positive: [
      'This level of transparency makes me more confident in the team.',
      'Nice to see the studio prioritizing the play experience.',
      'Small improvements like these add up.',
      'I can tell thought went into that decision.',
      'The developers clearly care about the details.',
      'I would rather have a thoughtful devlog than vague marketing.',
      'Good call on refining the foundations first.',
      'This is the kind of progress update I look forward to.'
    ],
    neutral: [
      'Is this change coming in the next build or later?',
      'Will this affect existing saves or builds?',
      'What was the hardest part to test?',
      'Could we get some numbers or examples of the difference?',
      'How does this interact with the other combat systems?',
      'Does this include accessibility improvements?',
      'Would like to know which parts are still being prototyped.',
      'What feedback would be most useful for the team right now?'
    ],
    negative: [
      'Good explanation, but the performance issues are still here.',
      'I hope this work does not push stability fixes to the side.',
      'We have heard about improvements before. Show us the results.',
      'Can we get a clearer patch timeline alongside these diaries?',
      'Please prioritize the problems players keep reporting.',
      'A detailed devlog is helpful, but we need changes in game too.',
      'I worry this adds complexity without fixing the basics.',
      'The team should address the known bugs before adding more systems.'
    ]
  },
  character: {
    general: [
      'What role is this character supposed to fill?',
      'The outfit details are so good in that reveal.',
      'I need a full kit breakdown before deciding on pulls.',
      'Does the signature weapon change their rotation much?',
      'The animations are going to make or break this one for me.',
      'Does anyone know what teams might work with this kit?',
      'That character silhouette is instantly recognizable.',
      'I wonder how this design fits into the story.',
      'Now I need to see the combat demo.',
      'The color palette is very tempting.',
      'Are they meant to be a support or an on-field carry?',
      'I am curious about the voice lines and personality.'
    ],
    positive: [
      'My savings just disappeared in my imagination.',
      'That reveal was enough to make me start farming resources.',
      'The design and animations both look incredible.',
      'I was going to skip, and then I saw the character art.',
      'This might be my next main.',
      'The character concept has so much personality.',
      'Finally, someone who fits the team I have been building.',
      'Okay, I need this character on my account.'
    ],
    neutral: [
      'Is this character Standard, Limited or Special?',
      'Will there be a trial stage before the banner ends?',
      'Waiting for actual damage and support testing.',
      'Would a free weapon option work with this kit?',
      'How much investment does this character need?',
      'I am saving until we know the full ability multipliers.',
      'Any idea whether this unit works without duplicates?',
      'I need to compare them against my current roster.'
    ],
    negative: [
      'Cool design, but I am worried about power creep.',
      'Another expensive unit when older characters need attention?',
      'The kit looks awkward for the role they are advertising.',
      'I wish the reveal showed more real gameplay.',
      'Not convinced this is worth my saved pulls.',
      'I would rather see better balance than another must-pull unit.',
      'The weapon dependency is making me nervous.',
      'That is a lot of hype for a kit we have not tested.'
    ]
  },
  announcement: {
    general: [
      'Does anyone have the full patch notes?',
      'What time does the update go live in game time?',
      'Is there a maintenance window we should plan around?',
      'I hope the release includes some quality-of-life changes.',
      'What should returning players check out first?',
      'Are there any event rewards tied to this announcement?',
      'Will old progress carry over normally?',
      'I want to see the complete feature list.',
      'Does the update bring new banners too?',
      'Is there a developer Q&A planned for this release?',
      'The release calendar is getting busy.',
      'Has anyone put together a quick summary?'
    ],
    positive: [
      'Finally, some news worth logging back in for.',
      'Looks like the team has been cooking.',
      'This is exactly the kind of update I hoped for.',
      'Time to bring the old squad back together.',
      'I am clearing my schedule for release day.',
      'Love seeing the game keep moving forward.',
      'This announcement has the whole guild excited.',
      'Big win for everyone who has been waiting for new content.'
    ],
    neutral: [
      'Is this a small patch or a major content update?',
      'Will the changes be available on every platform?',
      'Are the new features permanent or time-limited?',
      'I am waiting for a full breakdown before judging.',
      'Does this include the fixes mentioned last month?',
      'Any idea how much new story is included?',
      'Will we get a preview stream before the patch?',
      'Can someone clarify the release schedule?'
    ],
    negative: [
      'Another announcement, but what about the unresolved bugs?',
      'I hope this launch is more stable than the last one.',
      'The update sounds nice, but the rewards need work.',
      'Please do not rush it just to meet a date.',
      'This does not address the biggest community complaints.',
      'I need a reason to return beyond another limited event.',
      'Patch notes first, hype later.',
      'I am wary of new content while existing systems still struggle.'
    ]
  }
};

// Community conversations keep their own subject vocabulary, regardless of
// whether the original post was a question, praise or criticism.
const TOPIC_COMMENT_DATABASE = {
  gameplay: [
    'Try a shorter rotation before using your big cooldowns.',
    'The timing window feels different once you account for enemy recovery.',
    'I tested a defensive setup and the fight became much more manageable.',
    'The combat is fine, but the tutorial barely explains the rhythm.',
    'I run a support to smooth out the awkward combo gaps.',
    'Perfect dodges matter more than raw damage in that boss fight.',
    'Which skill order are you using?',
    'I had better results after changing my opening rotation.',
    'The enemy tells are easier to read with fewer effects on screen.',
    'A practice arena would make testing these combos so much easier.',
    'I would love to see a side-by-side of those team setups.',
    'That encounter punishes rushing more than it punishes low damage.'
  ],
  story: [
    'The little detail in the previous chapter changes how I read that scene.',
    'I think that line is foreshadowing, not a confirmed reveal.',
    'No spoilers, but rewatch the earlier dialogue for a clue.',
    'The next chapter should spend more time on the supporting cast.',
    'That side quest explains more of the lore than I expected.',
    'I am not ready for the theories about that ending.',
    'The timeline makes sense if you read the optional notes.',
    'There is a recurring symbol in three different locations.',
    'I wish more of the world history came through exploration.',
    'That character arc deserves a longer epilogue.',
    'I am saving this thread until I finish the story.',
    'The dialogue has a lot more subtext on a second playthrough.'
  ],
  art: [
    'The lighting is my favorite part; the environments have real personality.',
    'I would love an option to inspect the character models up close.',
    'The effects look great until several abilities overlap.',
    'The older outfits could use a small polish pass.',
    'The materials on the weapons look fantastic in close-up.',
    'That composition would make a perfect loading-screen illustration.',
    'The palette is so different between the two regions.',
    'I keep taking screenshots of the skyboxes.',
    'That animation transition is a really nice touch.',
    'Some of the effects could use a visibility toggle.',
    'I hope there is an artbook someday.',
    'The little costume motifs tie into the lore nicely.'
  ],
  audio: [
    'The ambient tracks are better with headphones.',
    'I wish there was a separate battle music volume slider.',
    'The boss track really changes the mood of that encounter.',
    'I am still hoping for an official soundtrack playlist.',
    'The quieter area themes are the ones I replay most.',
    'The voice direction fits this scene so well.',
    'Some sound effects drown out the dialogue on my setup.',
    'That melody reappearing in the finale was a great choice.',
    'Can we get a music player in the game?',
    'The transition into the battle theme is seamless.',
    'I liked the previous arrangement more, but this one is growing on me.',
    'The background ambience deserves more appreciation.'
  ],
  tech: [
    'Could you share your device and graphics settings? That might narrow it down.',
    'I have seen this on older hardware, but not every session.',
    'A stable frame rate would help more than extra visual effects.',
    'I would rather have a small reliable patch than another rushed feature.',
    'That performance issue started for me after the last patch.',
    'Try lowering effects quality and see if the frame drops persist.',
    'The bug reports need clear reproduction steps.',
    'Which graphics settings are triggering the slowdown?',
    'I hope the next patch improves startup stability.',
    'I have not seen those crashes on my device, but the reports seem credible.',
    'A performance mode would be a welcome option.',
    'The reliability fixes matter more than a tiny visual upgrade.'
  ],
  comm: [
    'A clear schedule from the studio would help everyone plan.',
    'The community guides have been more useful than I expected.',
    'A short Q&A could settle half the questions in this thread.',
    'I would love a fan art spotlight or a build showcase.',
    'The discussion has been surprisingly constructive.',
    'Would a player survey help the team prioritize?',
    'I miss the old community livestream format.',
    'The moderators should pin the useful guides.',
    'This deserves its own feedback thread.',
    'An official recap would save a lot of confusion.',
    'People are making some great suggestions here.',
    'I hope the team keeps an eye on this conversation.'
  ],
  roster: [
    'Team synergy matters more than raw rarity in that setup.',
    'I would pair that character with a support who can cover downtime.',
    'Has anyone tested the signature weapon against a standard option?',
    'The kit looks great, but I would wait for more actual build testing.',
    'A healer can make that rotation a lot more comfortable.',
    'I would like to know the energy requirements before pulling.',
    'A different support changes the whole team composition.',
    'The character is fun, but the weapon options are limited.',
    'I tried a budget build and it worked surprisingly well.',
    'Are you comparing equal investment levels?',
    'Their role makes more sense once you see the full rotation.',
    'The strongest team is not always the most enjoyable one.'
  ],
  banner: [
    'Check the pity counter before comparing the options.',
    'I would save unless the featured character fills a role you need.',
    'The current rotation is better for new accounts than established teams.',
    'Weapon pulls and character pulls have different tradeoffs.',
    'I have enough saved for one guarantee, not two.',
    'I am waiting to see the next rerun schedule.',
    'The banner value depends a lot on your existing roster.',
    'Do not forget the cost of building the unit after pulling.',
    'The rate-up looks tempting, but my priorities are elsewhere.',
    'Are we counting free tickets in that pull budget?',
    'A permanent banner is a different calculation from a limited one.',
    'I wish the pity rules were explained more clearly in-game.'
  ],
  event: [
    'Could someone explain the event objectives?',
    'I want to know how much time the event takes to finish.',
    'Are the event rewards worth prioritizing?',
    'A clear event calendar would help a lot.',
    'I hope the studio explains the event schedule.',
    'Which event activity should players start with?',
    'A few more details about the event rules would be useful.',
    'It is easier to plan when the event dates are known.',
    'I would like to know how the event rewards are earned.',
    'A recap of the event tasks would help returning players.',
    'I hope the event has options for casual players.',
    'Does anyone have a guide to this event?',
  ],
  release: [
    'The patch notes helped, but I want to see how the changes feel in play.',
    'I would prioritize stability before the next big content drop.',
    'Nice to see people comparing real experiences instead of guessing.',
    'I hope the team collects this feedback for the next version.',
    'The quality-of-life changes are more noticeable than the headline feature.',
    'Which part of the release made the biggest difference for you?',
    'I still need a few days to judge the new balance.',
    'The rollout went more smoothly than I expected.',
    'The release notes missed a small but useful change.',
    'I would like a hotfix before the next major patch.',
    'This is a good opportunity for a new player guide.',
    'I am comparing this version with the previous one.'
  ]
};

// A smaller shared pool adds tonal variation without replacing topic accuracy.
const MOOD_COMMENT_DATABASE = {
  positive: [
    'I am glad other people are enjoying this too.',
    'That is the kind of detail that keeps me playing.',
    'My friends had the same reaction.',
    'The little wins really add up.',
    'Love seeing the community excited about something.',
    'This makes me want to log in again.',
    'You can tell a lot of care went into it.',
    'I had a similar experience and it made my day.'
  ],
  neutral: [
    'I am curious what everyone else thinks.',
    'Has anyone compared both options?',
    'I need more time before deciding.',
    'That is worth testing for yourself.',
    'Would be interested in seeing more examples.',
    'I am following for the discussion.',
    'There are good arguments on both sides.',
    'This probably depends on how you play.'
  ],
  negative: [
    'That is a fair concern, even if not everyone agrees.',
    'I hope the team follows up on this feedback.',
    'I noticed something similar in my own sessions.',
    'It would help to get a clear response.',
    'A little more polish would go a long way.',
    'I still enjoy the game, but this needs attention.',
    'There is room to improve without throwing everything out.',
    'The priority should be fixing the player experience.'
  ]
};

export { STUDIO_COMMENT_DATABASE, TOPIC_COMMENT_DATABASE, MOOD_COMMENT_DATABASE };
