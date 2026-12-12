// Offline, video-specific fictional Watch reactions. Unlike the old shared
// ten-line CHAT list, these pools only discuss material present in the video.
// No player RNG, browser state, external services or save mutation.
const AUTHORS = [
  '@asterfan','@moonpulls','@devwatch','@launchday','@fable',
  '@starforge','@dayone','@lunar','@pixelpilot','@patchnotes',
  '@casualquest','@theorycrafter','@framecheck','@loretrail',
  '@dailyviewer','@buildnotes','@artjournal'
];
const STREAM = [
  'Here for the official breakdown of {update}.',
  'I hope this livestream gives us a clearer picture of {update}.',
  'What would everyone like the developers to explain about {update}?',
  'It helps to hear the team discuss the update directly.',
  'I want to understand what is planned before the release.',
  'A proper recap of this livestream would be useful.',
  'I am paying attention to the rollout plans for this update.',
  'The Q&A portion could clear up some questions.',
  'Good to have one place to discuss the upcoming version.',
  'I would like to see the full list of changes after the show.',
  'It is nice to get an official update instead of guesses.',
  'The team should share notes after the developer program.'
];
const HIGHLIGHT = [
  'I want a closer look at {highlight}.',
  'Hopefully they explain how {highlight} fits into the update.',
  'The segment about {highlight} is the part I came for.',
  'Do we have a detailed breakdown of {highlight} yet?',
  'Would love to know more about {highlight}.',
  'I have questions about the plans for {highlight}.',
  'It is useful to see {highlight} included in the program.',
  'I want to compare the final version of {highlight} with this preview.',
  'Looking forward to learning what {highlight} adds to the game.',
  'Could the developers spend more time discussing {highlight}?',
  'I will be watching for follow-up details about {highlight}.',
  'This gives players a chance to ask about {highlight}.'
];
const OTHER = [
  'There are other additions like {other} to learn about too.',
  'I would like a longer explanation of {other}.',
  'I hope the release notes cover {other} in detail.',
  'There is still more to discuss about {other}.',
  'Would be useful to see what changed with {other}.',
  'Please do a follow-up on {other} when it is ready.',
  'The mention of {other} raised some questions for me.',
  'I want to see how {other} fits with the rest of the update.',
  'A short demonstration of {other} would be helpful.',
  'I am curious what players will think of {other}.'
];
const CHARACTER = [
  'I want to see a full ability breakdown for {featured}.',
  'Which team would you try with {featured}?',
  'The {featured} showcase has me thinking about team builds.',
  'Does anyone have an early build plan for {featured}?',
  'I would love more detail on the intended combat role.',
  'I want to compare {featured} with my current roster.',
  'The gameplay demonstration is what I wanted from this showcase.',
  'I am curious about how the character plays in longer fights.',
  'A trial stage would help me understand {featured}.',
  'I would like to see the full rotation for {featured}.',
  'Which support would work best alongside {featured}?',
  'There is still plenty to learn about this character kit.',
  'I am waiting for more testing before deciding on a build.',
  'Character showcases are more useful when they explain the mechanics.',
  'I want to know how accessible the character is to build.'
];
const WEAPON = [
  'Which characters can equip {featured} effectively?',
  'I would like to compare {featured} against existing weapons.',
  'The {featured} showcase makes me curious about its effect.',
  'Does this weapon fit multiple character builds?',
  'I want to know how the weapon affects rotations.',
  'A comparison with standard gear would be useful.',
  'I am interested in the actual weapon mechanics.',
  'Could the studio demonstrate this weapon on different characters?',
  'I want to see how {featured} performs at equal investment.',
  'The weapon type matters as much as the special effect.',
  'I am curious how this fits into an established equipment setup.',
  'I hope they explain which playstyles benefit from this weapon.',
  'A detailed weapon test would help with comparisons.',
  'Would love a guide to using this equipment effectively.',
  'I want more information before deciding if I would use it.'
];
const SHOWCASE_FALLBACK = [
  'I am interested in seeing more of the featured item.',
  'A detailed breakdown would help players understand the showcase.',
  'I would like to know how this fits into the existing roster.',
  'Looking forward to seeing more demonstrations.',
  'There are some interesting choices to discuss in this showcase.',
  'Could the team explain how the featured equipment or character is used?',
  'This video raises some good build questions.',
  'I hope we get a follow-up gameplay example.',
  'I want to compare it against the options I already own.',
  'It is useful to have a dedicated gameplay showcase.'
];
const trimName = value => typeof value === 'string' && value.trim() ?
  value.trim().slice(0,90) : '';
function pickText(pool, video, index, substitutions) {
  const offset = ((video.id || 0) * 7 + (video.day || 0)) % pool.length;
  return pool[(offset + index) % pool.length].replace(/\{([a-z]+)\}/g, (_, key) =>
    substitutions[key] || 'this content');
}
function watchVideoComments(state, video, count, names = {}) {
  const item = (state.items || []).find(entry => entry?.id === video.featuredId);
  const featured = trimName(item?.n);
  const contentName = key => {
    const name = trimName(names[key]);
    return name && name !== key && !/^[a-z]:\d+$/i.test(name) ? name : '';
  };
  const highlights = (video.highlights || []).map(contentName).filter(Boolean);
  const others = (video.others || []).map(contentName).filter(Boolean);
  const plan = (state.releasePlans || []).find(entry => entry?.id === video.planId);
  // The title of a historical release plan may no longer be available.
  const update = trimName(video.updateName) || trimName(plan?.name) ||
    trimName(video.title) || 'the next update';
  const substitutions = { featured, update };
  return Array.from({ length: count }, (_, i) => {
    let pool, replacements = substitutions;
    if (video.type === 'livestream') {
      if (i < 3 || (!highlights.length && !others.length)) {
        pool = STREAM;
      } else if (highlights.length && (i % 4 !== 0 || !others.length)) {
        pool = HIGHLIGHT;
        replacements = {...substitutions, highlight:highlights[(i-3) % highlights.length]};
      } else if (others.length) {
        pool = OTHER;
        replacements = {...substitutions, other:others[(i-3) % others.length]};
      } else {
        pool = STREAM;
      }
    } else {
      pool = !featured ? SHOWCASE_FALLBACK :
        item.t?.endsWith('w') ? WEAPON : CHARACTER;
    }
    return {
      author: AUTHORS[((video.id || 0) * 3 + i * 7) % AUTHORS.length],
      text: pickText(pool, video, i, replacements),
      likes: Math.round((count-i)*(((video.id || 0)%4)+3))
    };
  });
}
export { watchVideoComments };
