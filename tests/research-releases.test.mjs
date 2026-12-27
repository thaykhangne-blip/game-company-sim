import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RESEARCH, migrateResearchState, researchStatus, unlockResearch,
  canDevelopLive
} from '../src/research.js';
import {
  RELEASE_REWARDS, migrateReleaseState, recordRelease, initialLaunchRelease,
  recordPlayerReview, currentGameVersion
} from '../src/releases.js';

function live(overrides = {}) {
  return { ph: 3, d: 28, lw: 5, g: { n: 'Test game' }, mau: 2500, sat: 80,
    q: { gameplay: 4, story: 3, art: 3, audio: 2, tech: 3, comm: 2 }, items: [],
    research: { points: 0, earned: 0, unlocked: {} }, releases: [], reviews: [],
    releaseVersion: 1, ...overrides };
}

test('launch production is preserved and all core live categories open at release', () => {
  const state = live();
  for (const ph of [1, 2]) {
    state.ph = ph;
    for (const kind of ['character', 'weapon', 'roster']) assert.equal(canDevelopLive(state, kind), true);
    assert.equal(canDevelopLive(state, 'event'), false);
    assert.equal(researchStatus(state, 'events').available, false);
  }
  state.ph = 3;
  assert.equal(canDevelopLive(state, 'patch'), true);
  assert.equal(canDevelopLive(state, 'improvement'), false);
  for (const kind of ['character','weapon','roster','signature','event','chapter','feature','cosmetic','endgame'])
    assert.ok(canDevelopLive(state,kind));
  assert.equal(canDevelopLive(state,'unknown'),false);
  const snapshot = JSON.stringify(state);
  researchStatus(state, 'feature-lab');
  assert.equal(JSON.stringify(state), snapshot, 'drawing research status does not modify the save');
});

test('research spends once, validates prerequisites and never overdrafts', () => {
  const state = live({ research: { points: 60, earned: 60, unlocked: {} } });
  assert.deepEqual(researchStatus(state,'learn-uhd').missing,['learn-qhd','learn-fps90','learn-hdr','learn-fsr']);
  assert.equal(unlockResearch(state,'learn-uhd').ok,false);
  for(const id of ['learn-qhd','learn-fps90','learn-hdr','learn-fsr']) {
    assert.ok(unlockResearch(state,id).ok);
    assert.equal(unlockResearch(state,id).ok,false);
  }
  assert.deepEqual(researchStatus(state,'learn-uhd').missing,[]);
  assert.equal(unlockResearch(state,'learn-uhd').ok,false);
  assert.equal(unlockResearch(state,'events').ok,false);
  assert.equal(state.research.points,6);
  assert.equal(state.research.earned, 60);
  for (const kind of ['event', 'feature', 'character', 'weapon']) assert.equal(canDevelopLive(state, kind), true);
  assert.equal(canDevelopLive(state, 'chapter'), true);
});

test('a new launch awards 40 points once with its first release and review', () => {
  const state = live({ items: [{ id: 1, done: 1 }, { id: 2, done: 0 }] });
  const release = initialLaunchRelease(state);
  assert.equal(release.version, '1.0.0');
  assert.equal(release.researchPoints, 40);
  assert.match(release.notes.join(' '), /1 roster members available at launch/);
  assert.equal(state.research.points, 40);
  assert.equal(state.reviews.length, 3);
  assert.equal(state.reviews[0].version, '1.0.0');
  assert.equal(initialLaunchRelease(state), null);
  migrateReleaseState(state);
  assert.equal(state.research.points, 40);
  assert.equal(state.research.earned, 40);
  assert.equal(state.releases.length, 1);
});

test('post-launch work earns its own reward and advances recorded versions only once', () => {
  const state = live();
  initialLaunchRelease(state);
  const patch = recordRelease(state, { key: 'update:1', type: 'patch', name: 'Stability' });
  assert.equal(patch.version, '1.0.1');
  assert.equal(recordRelease(state, { key: 'update:1', type: 'patch' }), null);
  assert.equal(recordRelease(state, { key: 'update:2', type: 'event', name: 'Festival' }).version, '1.1.0');
  assert.equal(recordRelease(state, { key: 'update:3', type: 'chapter' }).version, '1.2.0');
  assert.equal(recordRelease(state, { key: 'update:4', type: 'feature' }).version, '1.3.0');
  assert.equal(recordRelease(state, { key: 'roster:1', type: 'character', name: 'Aster', itemId: 1 }).version, '1.4.0');
  assert.equal(recordRelease(state, { key: 'roster:2', type: 'weapon', name: 'Sunblade', itemId: 2 }).version, '1.5.0');
  assert.equal(recordRelease(state, { key: 'improvement:1', type: 'improvement' }).version, '1.5.1');
  assert.equal(state.research.points, Object.entries(RELEASE_REWARDS).filter(([type]) => type !== 'cosmetic').reduce((sum, [, reward]) => sum + reward, 0));
  assert.equal(state.research.earned, state.research.points);
  assert.equal(state.releases.length, 8);
  assert.equal(state.reviews.length, 24);
  assert.equal(currentGameVersion(state), '1.5.1');
  state.items = [];
  state.g.n = 'Renamed game';
  assert.equal(state.releases.find(release => release.key === 'roster:1').name, 'Aster');
  assert.equal(state.releases[0].name, 'Test game');
});

test('release and spending idempotence survive serialization and reload', () => {
  const state = live();
  initialLaunchRelease(state);
  unlockResearch(state, 'learn-hdr');
  recordRelease(state, { key: 'update:1', type: 'event' });
  const restored = JSON.parse(JSON.stringify(state));
  migrateReleaseState(restored);
  const snapshot = JSON.stringify(restored);
  assert.equal(recordRelease(restored, { key: 'update:1', type: 'event' }), null);
  assert.equal(unlockResearch(restored, 'learn-hdr').ok, false);
  assert.equal(initialLaunchRelease(restored), null);
  assert.equal(JSON.stringify(restored), snapshot);
  assert.equal(restored.research.points,52);
});

test('reviews retain version/day snapshots and allow only one weekly review per version', () => {
  const state = live();
  initialLaunchRelease(state);
  const first = recordPlayerReview(state);
  assert.equal(first.version, '1.0.0');
  assert.equal(first.week, 5);
  assert.equal(first.rating, 4);
  assert.equal(recordPlayerReview(state), null);
  state.sat = 0;
  assert.equal(first.rating, 4);
  state.d += 7;
  assert.equal(recordPlayerReview(state).rating, 1);
  recordRelease(state, { key: 'update:1', type: 'patch' });
  assert.equal(recordPlayerReview(state).version, '1.0.1');
  assert.equal(recordPlayerReview(state), null);
  const restored = JSON.parse(JSON.stringify(state));
  assert.equal(recordPlayerReview(restored), null);
  assert.equal(recordPlayerReview(restored, { key: 'invalid', rating: 6 }), null);
});

test('review deduplication survives the bounded display history', () => {
  const state = live();
  for (let i = 0; i < 201; i++) recordPlayerReview(state, { key: 'review:' + i, day: i });
  assert.equal(state.reviews.length, 200);
  assert.equal(state.reviews.some(review => review.key === 'review:0'), false);
  assert.equal(recordPlayerReview(state, { key: 'review:0' }), null);
  assert.equal(state.reviewId, 201);
});

test('legacy live saves receive one starter allowance and historical updates without replay rewards', () => {
  const state = live({ d: 70, lw: 3, releaseVersion: undefined,
    research: undefined, releases: undefined, reviews: undefined,
    updates: [
      { id: 2, type: 'event', name: 'Past festival', done: true, completed: 8 },
      { id: 1, type: 'patch', name: 'Old fixes', done: true, completed: 5 },
      { id: 3, type: 'chapter', name: 'In progress', done: false }
    ],
    jobs: { 'u:3': { progress: 12 } }, customField: { preserved: true } });
  migrateReleaseState(state);
  assert.equal(state.research.points, 40);
  assert.equal(state.research.earned, 40);
  assert.equal(state.research.legacyStarterGranted, true);
  assert.deepEqual(state.research.unlocked, {});
  assert.deepEqual(state.releases.map(release => release.key), ['launch', 'update:1', 'update:2']);
  assert.deepEqual(state.releases.map(release => release.version), ['1.0.0', '1.0.1', '1.1.0']);
  assert.ok(state.releases.every(release => release.legacy && release.researchPoints === 0));
  assert.equal(state.reviews.length, 0);
  assert.deepEqual(state.jobs, { 'u:3': { progress: 12 } });
  assert.deepEqual(state.customField, { preserved: true });
  unlockResearch(state, 'learn-hdr');
  const restored = JSON.parse(JSON.stringify(state));
  migrateReleaseState(restored);
  migrateReleaseState(restored);
  assert.equal(restored.research.points,34);
  assert.equal(restored.releases.length, 3);
  assert.equal(recordRelease(restored, { key: 'update:2', type: 'event' }), null);
  assert.equal(recordRelease(restored, { key: 'update:3', type: 'chapter' }).researchPoints, 25);
  assert.equal(restored.research.points,59);
});

test('prelaunch migration does not grant points or record a release prematurely', () => {
  const state = { ph: 2, d: 10, items: [] };
  migrateReleaseState(state);
  assert.equal(state.research.points, 0);
  assert.equal(state.releases.length, 0);
  assert.equal(initialLaunchRelease(state), null);
  assert.equal(recordPlayerReview(state), null);
  state.ph = 3;
  initialLaunchRelease(state);
  assert.equal(state.research.points, 40);
  assert.equal(state.releases[0].legacy, undefined);
});

test('malformed optional counters and containers normalize without losing unrelated fields', () => {
  const state = live({
    research: { points: Infinity, earned: -5, unlocked: [], note: 'keep' },
    releases: {}, reviews: {}, releaseId: -12, reviewId: NaN, reviewKeys: [],
    customField: 17
  });
  migrateReleaseState(state);
  assert.equal(state.releaseId, 0);
  assert.equal(state.reviewId, 0);
  assert.equal(state.research.points, 0);
  assert.equal(state.research.earned, 0);
  assert.equal(state.research.note, 'keep');
  assert.equal(state.customField, 17);
  assert.equal(initialLaunchRelease(state).id, 1);
  assert.deepEqual(state.reviews.map(review => review.id), [3, 2, 1],
    'new releases generate three distinct saved player reviews');
  const other = live({ research: { points:25,earned:10,unlocked:{'learn-hdr':'true',extra:true} } });
  migrateResearchState(other);
  assert.equal(other.research.earned, 25);
  assert.equal(other.research.unlocked['learn-hdr'],false);
  assert.equal(other.research.unlocked.extra, true);
  assert.ok(RESEARCH.length && RESEARCH.every(t=>t.track && t.id.startsWith('learn-')));
});

test('signature pairing is built in and legacy ownership migrates without another charge', () => {
  const state=live({research:{points:20,earned:35,upgradesCompleted:2,
    unlocked:{'roster-expansion':true,'signature-weapons':true}}});
  for (const ph of [0,1,2,3]) assert.equal(canDevelopLive({...state,ph},'signature'),true);
  assert.equal(RESEARCH.some(t=>t.id==='signature-weapons'),false);
  assert.equal(unlockResearch(state,'signature-weapons').ok,false);
  migrateResearchState(state);
  const after=structuredClone(state.research);
  assert.deepEqual(after,{points:20,earned:35,upgradesCompleted:2,unlocked:{'roster-expansion':true}});
  migrateResearchState(state);
  assert.deepEqual(state.research,after);
  assert.equal(canDevelopLive(state,'cosmetic'),true);
  assert.equal(canDevelopLive(state,'signature'),true);
});
