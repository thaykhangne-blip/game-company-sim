import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { init, runtime } from '../src/state.js';
import { beginProd, launchGame, launchRosterReady } from '../src/development.js';
import { launchRosterStatus, launchRosterSummary } from '../src/launch-roster.js';
import { GAME_THEMES, RPG_TYPES, gameConceptStatus, chooseGameTheme, chooseGameMechanics } from '../src/game-concept.js';
import { developmentScreen, setup } from '../src/ui.js';
import { load } from '../src/storage.js';
import { ASP } from '../src/config.js';

const characters = (five = 3, four = 5) => [
  ...Array.from({ length: five }, (_, index) => ({
    id: index + 1, t: '5c', r: 5, n: 'Five Star ' + index, done: 1, pw: 70
  })),
  ...Array.from({ length: four }, (_, index) => ({
    id: five + index + 1, t: '4c', r: 4, n: 'Four Star ' + index, done: 1, pw: 70
  }))
];

test('launch requires at least three finished five-star and five finished four-star characters', t => {
  const { state } = gameFixture(t, 2);
  state.items = characters(2, 5);
  assert.deepEqual([launchRosterStatus(state).remainingFiveStar, launchRosterStatus(state).remainingFourStar], [1, 0]);
  assert.equal(launchRosterReady(), false);
  state.items.push({ id: 8, t: '5w', r: 5, n: 'Five-star weapon', done: 1 });
  state.items.push({ id: 9, t: '4w', r: 4, n: 'Four-star weapon', done: 1 });
  assert.equal(launchRosterReady(), false, 'completed weapons cannot substitute for characters');
  state.items.push({ id: 10, t: '5c', r: 5, n: 'Unfinished hero', done: 0 });
  assert.equal(launchRosterReady(), false, 'unfinished characters do not count');
  state.items.at(-1).done = 1;
  assert.equal(launchRosterReady(), true);
  assert.match(launchRosterSummary(launchRosterStatus(state)), /5★ characters 3\/3 · 4★ characters 5\/5/);
  state.items.at(-1).releasePending = true;
  assert.equal(launchRosterReady(), false, 'unpublished characters cannot fill the launch roster');
});

test('game launch cannot skip character rarity minimum even after QA and marketing', t => {
  const { state } = gameFixture(t, 2);
  state.qa = 1; state.mk = 0; state.lw = 1;
  state.items = characters(3, 4);
  const initial = structuredClone(state);
  assert.equal(launchGame(), false);
  assert.equal(state.ph, 2);
  assert.deepEqual(state, initial);
  state.items.push({ id: 8, t: '4c', r: 4, n: 'Last four star', done: 1, pw: 70 });
  assert.equal(launchGame(), false, 'character minimum alone cannot bypass mandatory Standard banner');
  state.bans = [{ id: 1, kind: 'standard', name: 'Opening Standard pool',
    pool: [1, 2], item: 1, s: state.lw, w: null, rate: .8 }];
  assert.equal(launchGame(), true);
  assert.equal(state.ph, 3);
});

test('fresh games require a pre-production theme and RPG mechanics before production', t => {
  const { state, fields } = gameFixture(t, 0);
  state.g = { n: 'Studio', logo: '⭐', col: '#7c5cff', theme: null, mechanics: null, mon: 1 };
  assert.equal(gameConceptStatus(state).ready, false);
  beginProd();
  assert.equal(state.ph, 0);
  assert.deepEqual(GAME_THEMES.map(option => option.id), ['fantasy', 'space', 'urban', 'dark-fantasy']);
  assert.deepEqual(RPG_TYPES.map(option => option.id), ['action-rpg', 'turn-based-rpg', 'adventure-rpg']);
  state.ui.devTab = 'overview';
  const overview = developmentScreen();
  assert.match(overview, /World theme/);
  assert.match(overview, /Choose a world theme in CEO Brief/);
  assert.match(overview, /Choose an RPG type in CEO Brief/);
  assert.match(overview, /data-readiness-tab="story"[^>]*onclick="selectDevelopmentTab\('brief'\)"/);
  assert.match(overview, /data-readiness-tab="gameplay"[^>]*onclick="selectDevelopmentTab\('brief'\)"/);
  assert.doesNotMatch(overview, /onclick="setGameTheme\(/);
  state.ui.devTab = 'story';
  const story = developmentScreen();
  assert.match(story, /Game concept/);
  assert.match(story, /onclick="setGameTheme\('space'\)"/);
  assert.match(story, /Dark Fantasy/);
  assert.match(story, /Core RPG mechanics/);
  assert.equal((story.match(/data-investment="/g)||[]).length,6);
  assert.equal((story.match(/onclick="setGameTheme/g)||[]).length,4);
  assert.equal((story.match(/onclick="setGameMechanics/g)||[]).length,3);
  assert.equal((story.match(/onclick="setLaunchInvestment/g)||[]).length,24);
  assert.match(overview, /onclick="openLaunchExecutiveReview\(\)" disabled/);
  state.ui.devTab = 'gameplay';
  assert.match(developmentScreen(), /Set up core mechanics|Core RPG mechanics/);
  assert.match(developmentScreen(), /Turn-Based RPG/);
  assert.equal(chooseGameTheme(state, 'space'), true);
  assert.equal(chooseGameMechanics(state, 'turn-based-rpg'), true);
  assert.equal(gameConceptStatus(state).ready, true);
  beginProd();
  assert.equal(state.ph, 1);
  assert.equal(chooseGameTheme(state, 'urban'), false);
  assert.equal(chooseGameMechanics(state, 'action-rpg'), false);
  assert.equal(state.g.theme, 'space');
  assert.equal(state.g.mechanics, 'turn-based-rpg');
});

test('new game creator separately collects studio leadership and game identity, not genre or monetization', t => {
  const { state, fields } = gameFixture(t, 0);
  state.g = null;
  setup();
  const dialog = fields.get('#md').innerHTML;
  assert.match(dialog, /Create your studio & game/);
  assert.match(dialog, /Company name/);
  assert.match(dialog, /CEO name/);
  assert.match(dialog, /Game title/);
  assert.doesNotMatch(dialog, /<select id="gg"|Genre <select|Monetization model/);
});

test('legacy saves infer a theme and default mechanic without invalidating previous progression', t => {
  const { state } = gameFixture(t, 2);
  state.g = { n: 'Old space RPG', genre: 'Sci-fi', mon: 1, logo: '⭐', col: '#7c5cff' };
  assert.equal(load(JSON.stringify(state)), true);
  assert.equal(runtime.S.g.theme, 'space');
  assert.equal(runtime.S.g.mechanics, 'action-rpg');
  assert.equal(gameConceptStatus(runtime.S).ready, true);
  const snapshot = structuredClone(runtime.S);
  const invalid = structuredClone(snapshot);
  invalid.g.mechanics = 'invalid';
  assert.equal(load(JSON.stringify(invalid)), false);
  assert.deepEqual(runtime.S, snapshot);
});
