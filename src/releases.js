import { ASP, NM } from './config.js';
import { migrateResearchState } from './research.js';
import { recordLiveRelease, livePressure } from './live-pressure.js';
import { automaticSocialPost } from './social-model.js';

const RELEASE_REWARDS = { launch: 40, patch: 10, event: 18, chapter: 25, feature: 30,
  character: 12, weapon: 8, improvement: 10, cosmetic: 12 };
const RELEASE_NAMES = { launch: 'Initial release', patch: 'Quality patch', event: 'Seasonal event',
  chapter: 'Story chapter', feature: 'Feature update', character: 'New character', weapon: 'New weapon',
  improvement: 'Game improvement', cosmetic: 'Cosmetics' };
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const number = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const dayOf = state => Math.max(0, Math.floor(number(state?.d)));
const validVersion = version => typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version) &&
  version.split('.').every(part => Number.isSafeInteger(Number(part)));
const highestId = (items, current) => items.reduce((highest, item) =>
  Math.max(highest, Math.floor(number(item?.id))), Math.max(0, Math.floor(number(current))));
const hasKey = (items, key) => Array.isArray(items) && items.some(item => item?.key === key);
const rememberReview = (state, key) => Object.defineProperty(state.reviewKeys, key,
  { value: true, configurable: true, enumerable: true, writable: true });

function ensureReleaseState(state) {
  migrateResearchState(state);
  if (!Array.isArray(state.releases)) state.releases = [];
  if (!Array.isArray(state.reviews)) state.reviews = [];
  if (!record(state.reviewKeys)) state.reviewKeys = {};
  state.releaseId = highestId(state.releases, state.releaseId);
  state.reviewId = highestId(state.reviews, state.reviewId);
  for (const review of state.reviews) if (record(review) && typeof review.key === 'string') rememberReview(state, review.key);
}

function currentGameVersion(state) {
  const releases = Array.isArray(state?.releases) ? state.releases : [];
  for (let index = releases.length - 1; index >= 0; index--) {
    if (validVersion(releases[index]?.version)) return releases[index].version;
  }
  return state?.ph === 3 ? '1.0.0' : 'Not released';
}

function nextVersion(state, type) {
  if (type === 'launch') return '1.0.0';
  const current = currentGameVersion(state);
  const [major, minor, patch] = (validVersion(current) ? current : '1.0.0').split('.').map(Number);
  if (type === 'major') return `${major + 1}.0.0`;
  return type === 'patch' || type === 'improvement' ? `${major}.${minor}.${patch + 1}` : `${major}.${minor + 1}.0`;
}

const REVIEW_VARIANTS = {
  positive: [
    'I keep logging into {game} because {strength} feels great.',
    '{strength} was a pleasant surprise in this update.',
    'My friends have been talking about how good {strength} is.',
    'The studio has made real progress with {strength}.',
    'A genuinely fun experience. {strength} keeps me playing.',
    'The current version feels polished in all the right places.'
  ],
  mixed: [
    'Good ideas here, but {weakness} still needs attention.',
    'I enjoy the game in short sessions. The next update needs more {weakness}.',
    'There is potential, though {weakness} remains a sticking point.',
    'Some great moments alongside frustrating issues with {weakness}.',
    'I will keep checking back, but I am waiting for improvements to {weakness}.',
    'Promising overall; better {weakness} would make a big difference.'
  ],
  negative: [
    'I cannot recommend this version until {weakness} gets fixed.',
    'The rough edges in {weakness} have become impossible to ignore.',
    'I wanted to enjoy {game}, but {weakness} is holding it back.',
    'Repeated problems with {weakness} make this difficult to stick with.',
    'Please put more development time into {weakness}.',
    'The game has potential but desperately needs better {weakness}.'
  ],
  stale: [
    'There has not been enough fresh content to keep me interested.',
    'My friends quit because the update schedule feels empty.',
    'Logging in feels like a chore without new events or story.',
    'I finished the latest content weeks ago. Still waiting.',
    'The live-service cadence is far too slow for me.',
    'A new banner is not the same as a meaningful content update.'
  ],
  bugs: [
    'The unpatched bugs are getting harder to overlook.',
    'I have reported several defects and nothing has changed.',
    'Crashes and performance issues are undermining a good game.',
    'Please fix the known problems before selling new content.',
    'The same technical problems keep showing up each week.',
    'I can forgive a launch bug, but not weeks of neglect.'
  ],
  backlash: [
    'The featured character has a strange kit combination. I am skipping.',
    'I was excited for this hero until I saw their role and weapon.',
    'The character is stylish, but the gameplay combination misses the mark.',
    'The new hero is hard to justify for the current team meta.',
    'I wish the latest character had a more coherent playstyle.',
    'It feels like this hero was designed without considering synergy.'
  ],
  competition: [
    'Other games are offering more compelling reasons to return.',
    'The rival studio just released a much more exciting event.',
    'I like this game, but competition is making it harder to stay.',
    'The latest alternatives feel fresher right now.',
    'It is hard to spend here when rival games have better content cadence.',
    'The studio needs to respond to what competitors are shipping.'
  ]
};
function reviewText(state, rating, salt = '') {
  const ranked = ASP.map(([key, label]) => ({ label: label.toLowerCase(), quality: number(state.q?.[key]) }))
    .sort((a, b) => a.quality - b.quality);
  const weakest = ranked[0]?.label || 'the overall experience';
  const strongest = ranked.at(-1)?.label || 'the overall experience';
  const pressure = livePressure(state);
  let group = rating >= 4 ? 'positive' : rating === 3 ? 'mixed' : 'negative';
  if (rating <= 3) {
    const sources = [
      ...(pressure.overdueDays > 0 ? ['stale'] : []),
      ...(pressure.bugsReported > 0 ? ['bugs'] : []),
      ...(pressure.controversies.length > 0 ? ['backlash'] : []),
      ...(pressure.rivalPressure > 2 ? ['competition'] : [])
    ];
    if (sources.length) group = sources[hashReview(salt + ':cause') % sources.length];
  }
  const templates = REVIEW_VARIANTS[group];
  const used = new Set((state.reviews || []).slice(0, 18).map(review => review.text));
  const offset = hashReview(String(state.d) + ':' + salt + ':' + rating) % templates.length;
  const lines = Array.from({ length: templates.length }, (_, index) =>
    templates[(index + offset) % templates.length]
      .replaceAll('{game}', state.g?.n || 'the game').replaceAll('{strength}', strongest)
      .replaceAll('{weakness}', weakest));
  return lines.find(line => !used.has(line)) || lines[0];
}
function hashReview(text) {
  let h = 2166136261;
  for (const char of String(text)) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return h >>> 0;
}

function recordPlayerReview(state, options = {}) {
  if (state?.ph !== 3) return null;
  const version = validVersion(options.version) ? options.version : currentGameVersion(state);
  const day = Math.max(0, Math.floor(number(options.day, dayOf(state))));
  const week = Math.floor(day / 7) + 1;
  const key = text(options.key, 180) || `weekly:${version}:${week}`;
  if (options.rating !== undefined && (!Number.isFinite(options.rating) || options.rating < 1 || options.rating > 5)) return null;
  if (state.reviewKeys?.[key] === true || hasKey(state.reviews, key)) return null;
  ensureReleaseState(state);
  const rating = options.rating === undefined ? clamp(Math.round(1 + clamp(number(state.sat, 60), 0, 100) / 25), 1, 5) : Math.round(options.rating);
  const id = ++state.reviewId;
  const review = { id, key, author: text(options.author, 40) || NM[(id - 1) % NM.length], rating,
    text: text(options.text, 600) || reviewText(state, rating, key), version, day, week };
  rememberReview(state, key);
  state.reviews.unshift(review);
  state.reviews = state.reviews.slice(0, 200);
  return review;
}

// Every publication creates a small, varied set of player reactions. Save the
// observations only once per release; the App Store derives its current and
// lifetime ratings from these records without generating anything at render time.
function recordReleaseReviews(state, release) {
  const mood = clamp(number(state.sat, 60), 0, 100);
  const middle = clamp(Math.round(1 + mood / 25), 1, 5);
  const reviewPenalty=Number.isSafeInteger(release.reviewPenalty)?
    clamp(Math.ceil(release.reviewPenalty/8),0,2):0;
  const scores = [clamp(middle-reviewPenalty,1,5),
    clamp(middle + (release.id % 2 ? 1 : -1)-reviewPenalty,1,5),
    clamp(middle + (release.id % 3 === 0 ? -1 : 0)-reviewPenalty,1,5)];
  const notes = scores.map((rating, index) =>
    reviewText(state, rating, release.key + ':' + index));
  return scores.map((rating, index) => recordPlayerReview(state, {
    key: 'release:' + release.key + ':' + index,
    version: release.version, day: release.day, rating,
    text: notes[index]
  })).filter(Boolean);
}

function recordRelease(state, options = {}) {
  const key = text(options.key, 160), type = options.type;
  if (state?.ph !== 3 || !key || !Object.hasOwn(RELEASE_REWARDS, type || '') ||
      hasKey(state.releases, key)) return null;
  ensureReleaseState(state);
  const day = Math.max(0, Math.floor(number(options.day, dayOf(state))));
  const legacy = options.legacy === true;
  const bundled = Number.isSafeInteger(options.planId) && options.planId > 0 &&
    Array.isArray(options.contentKeys) &&
    options.contentKeys.every(key => typeof key === 'string') &&
    Number.isSafeInteger(options.researchPoints) && options.researchPoints >= 0;
  const researchPoints = legacy ? 0 : bundled ? options.researchPoints : RELEASE_REWARDS[type];
  const notes = (Array.isArray(options.notes) ? options.notes : [options.notes]).map(note => text(note, 300)).filter(Boolean).slice(0, 12);
  const increment = bundled && ['hotfix', 'major'].includes(options.updateKind) ?
    options.updateKind === 'hotfix' ? 'patch' : options.versionBump === 'major' ? 'major' : 'event' : type;
  const release = { id: ++state.releaseId, key, version: nextVersion(state, increment), type,
    ...(bundled&&Array.isArray(options.fixedIssueIds)?{fixedIssueIds:[...options.fixedIssueIds]}:{}),
    ...(bundled&&Number.isSafeInteger(options.majorFeatureCount)?
      {majorFeatureCount:options.majorFeatureCount}:{}),
    ...(bundled&&Number.isSafeInteger(options.reviewPenalty)?
      {reviewPenalty:options.reviewPenalty}:{}),
    ...(bundled && ['hotfix', 'major'].includes(options.updateKind) ? { updateKind: options.updateKind } : {}),
    ...(bundled && options.updateKind === 'major' ? { versionBump: options.versionBump === 'major' ? 'major' : 'minor' } : {}),
    name: text(options.name, 100) || RELEASE_NAMES[type], notes, day, week: Math.floor(day / 7) + 1,
    researchPoints, satisfaction: clamp(number(state.sat, 60), 0, 100), players: Math.max(0, Math.floor(number(state.mau))),
    ...(Number.isInteger(options.itemId) && options.itemId > 0 ? { itemId: options.itemId } : {}),
    ...(bundled ? { planId: options.planId, contentKeys: [...options.contentKeys] } : {}),
    ...(legacy ? { legacy: true } : {}) };
  state.releases.push(release);
  state.research.points += researchPoints;
  state.research.earned += researchPoints;
  state.releaseVersion = 1;
  if (!legacy) {
    recordLiveRelease(state, release);
    recordReleaseReviews(state, release);
    // Publish the announcement as part of the release transaction so manual
    // launches are announced immediately, not only on a later daily tick.
    const copy = release.type === 'launch' ?
      (state.g?.n || 'Our game') + ' is now live! The adventure officially begins today.' :
      'Version ' + release.version + ' is live! ' + release.name +
      ' is here — jump in and discover what is new.';
    automaticSocialPost(state, 'release', 'release:' + release.id, copy, 'release');
  }
  return release;
}

function initialLaunchRelease(state) {
  return recordRelease(state, { key: 'launch', type: 'launch', name: state.g?.n || 'Initial release',
    notes: ['Initial game launch.', `${(Array.isArray(state.items) ? state.items : []).filter(item => item?.done).length} roster members available at launch.`] });
}

function migrateReleaseState(state) {
  const legacy = state.releaseVersion !== 1;
  ensureReleaseState(state);
  if (legacy && state.ph === 3) {
    const launchDay = number(state.lw) > 0 ? Math.min(dayOf(state), (Math.floor(state.lw) - 1) * 7) : dayOf(state);
    recordRelease(state, { key: 'launch', type: 'launch', name: state.g?.n || 'Initial release', day: launchDay, legacy: true,
      notes: ['Imported release from an earlier save. Historical releases do not replay research rewards.'] });
    const completed = (Array.isArray(state.updates) ? state.updates : []).filter(update => update?.done)
      .slice().sort((a, b) => number(a.completed) - number(b.completed) || number(a.id) - number(b.id));
    for (const update of completed) {
      if (!Object.hasOwn(RELEASE_REWARDS, update.type || '') || !Number.isInteger(update.id)) continue;
      const day = clamp((Math.max(1, Math.floor(number(update.completed, 1))) - 1) * 7, launchDay, dayOf(state));
      recordRelease(state, { key: 'update:' + update.id, type: update.type, name: update.name, day, legacy: true,
        notes: ['Imported completed update; no retrospective research reward.'] });
    }
    // A single starter allowance makes research usable for games that were live
    // before this system existed, without replaying rewards for their old updates.
    if (state.research.legacyStarterGranted !== true) {
      state.research.points += RELEASE_REWARDS.launch;
      state.research.earned += RELEASE_REWARDS.launch;
      state.research.legacyStarterGranted = true;
    }
  }
  state.releaseVersion = 1;
  return state;
}

export { RELEASE_REWARDS, migrateReleaseState, recordRelease, initialLaunchRelease,
  recordPlayerReview, currentGameVersion, nextVersion };
