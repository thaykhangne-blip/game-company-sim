import { developmentCost } from '../src/development-costs.js';
import { planBeforeCommission, savePlannedRelease, legacyFeatureDraft } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP, LIVE_FEATURES, UPDATE_TYPES } from '../src/config.js';
import { runtime, init, wk } from '../src/state.js';
import { currentStage, launchGame, improve as rawImprove, stagedJob } from '../src/development.js';
import { stageCatalog, stageDesignKey, approveDesign } from '../src/design.js';
import { commission as rawCommission } from '../src/roster.js';
import { rosterCatalog, approveRosterStage } from '../src/roster-production.js';
import { commissionUpdate as rawCommissionUpdate, work, social } from '../src/simulation.js';
import { canDevelopLive, unlockResearch, researchStatus } from '../src/research.js';
import { initialLaunchRelease, recordPlayerReview } from '../src/releases.js';
import { researchTopic } from '../src/training-ui.js';
import { load } from '../src/storage.js';
import { publishReadyContent } from './helpers/release-workflow.mjs';

function prepare(state,kind) {
  if(kind!=='patch' && !(state.releasePlans||[]).some(p=>p.status==='draft'))
    return legacyFeatureDraft(state,'Legacy live production');
  return planBeforeCommission(state,kind);
}
const commissionUpdate = (...args) => { if (canDevelopLive(runtime.S, args[0])) prepare(runtime.S, args[0]); return rawCommissionUpdate(...args); };
const commission = (...args) => { if (canDevelopLive(runtime.S, args[0]?.[1] === 'w' ? 'weapon' : 'character')) prepare(runtime.S, 'roster'); return rawCommission(...args); };
const improve = (...args) => { prepare(runtime.S, 'improvement'); return rawImprove(...args); };
function fixture(t, phase = 3) {
  const originals = Object.fromEntries(['document', 'matchMedia', 'localStorage'].map(key =>
    [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const before = { tab: runtime.tab, modalOpen: runtime.modalOpen, MB: runtime.MB,
    speed: runtime.speed, timer: runtime.timer, mem: runtime.mem };
  const fields = new Map(['#side', '#wrap', '#nav', '#feed', '#main', '#top', '#hint', '#md']
    .map(key => [key, { innerHTML: '', hidden: false, style: {} }]));
  for (const [key, value] of Object.entries({ '#rn': 'Launch hero', '#rc': '0', '#rr': 'Damage',
    '#rt': 'Sword', '#rs': 'Heroic', '#rl': 'A playable hero.', '#re': 'Flame' })) fields.set(key, { value });
  fields.set('#roster-commission-error', { textContent: '' });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    hidden: false, querySelector: selector => fields.get(selector) ?? null, querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} }, setAttribute() {} }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  const saved = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, value) => saved.set(key, value), getItem: key => saved.get(key) ?? null
  } });
  init();
  const state = runtime.S;
  Object.assign(state, { ph: phase, cash: 500000, rs: 1234,
    g: { n: 'Live pipeline', logo: '⭐', col: '#7c5cff', mon: 1 },
    st: { des: 5, art: 5, eng: 5, cm: 5 },
    inv: Object.fromEntries(ASP.map(([key]) => [key, 1])),
    q: Object.fromEntries(ASP.map(([key]) => [key, 3])),
    framework: { elements: ['Flame'], roles: ['Damage'], types: ['Sword'], functions: ['Damage'] },
    gacha: { access: 'Earned and purchased', rate: .8 },
    ui: { tab: 'dev', devTab: 'overview', socialTab: 'media' }
  });
  runtime.tab = 'dev';
  runtime.modalOpen = false;
  runtime.speed = 0;
  t.after(() => {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    Object.assign(runtime, before);
  });
  return { state, fields };
}

function approveCurrent(state, key) {
  const job = state.jobs[key], active = currentStage(job);
  assert.ok(active, key + ' needs an unfinished stage');
  if (active.stage.approved) return;
  const roster = key.startsWith('r:');
  const catalog = roster ? rosterCatalog(job, active.index) : stageCatalog(key, job, active.index);
  assert.ok(catalog, key + ':' + active.index + ' needs a predefined catalog');
  const option = catalog.options.find(option => option.cost === 0);
  assert.ok(option, 'a free baseline should be available');
  const result = roster
    ? approveRosterStage(state, job.itemId, active.index, option.id, 'balanced')
    : approveDesign(state, key, active.index, option.id, 'balanced');
  assert.equal(result.ok, true, result.error);
}

function finish(state, key) {
  for (let step = 0; state.jobs[key] && !state.jobs[key].releaseReady && step < 100; step++) {
    approveCurrent(state, key);
    state.d += 7;
    work();
  }
  publishReadyContent(state, key);
  assert.equal(state.jobs[key], undefined, key + ' should finish through its approved stages');
}

function ledger(state) {
  return { points: state.research.points, earned: state.research.earned,
    releases: structuredClone(state.releases), reviews: structuredClone(state.reviews) };
}

test('launch, Training unlocks, event production and a new hero form a persistent release loop', t => {
  const { state, fields } = fixture(t, 1);
  commission('4c');
  finish(state, 'r:1');
  assert.equal(state.items[0].done, 1);
  assert.equal(state.research.points, 0, 'launch roster work earns no premature live reward');
  assert.equal(state.releases.length, 0);
  for (let index = 0; index < 7; index++) state.items.push({
    id: index + 2, t: index < 3 ? '5c' : '4c', r: index < 3 ? 5 : 4,
    n: 'Additional launch character ' + index, done: 1, pw: 70
  });
  state.iid = 8;
  Object.assign(state, { ph: 2, qa: 1, mk: 0, lw: wk() });
  state.bans = [{ id: 1, kind: 'standard', name: 'Opening Standard pool',
    item: 1, pool: [1], s: state.lw, w: null, rate: .8 }];
  launchGame();
  assert.equal(state.ph, 3);
  assert.equal(state.research.points, 40);
  assert.equal(state.releases[0].version, '1.0.0');
  assert.equal(state.reviews.length, 3);
  runtime.modalOpen = false;
  assert.equal(researchTopic('events'), true);
  assert.equal(researchTopic('roster-expansion'), false, 'the second research price has increased');
  const extra = researchStatus(state,'roster-expansion').cost - state.research.points;
  assert.ok(extra>0);
  state.research.points+=extra; state.research.earned+=extra;
  assert.equal(researchTopic('roster-expansion'), true);
  assert.equal(state.research.points, 0);

  commissionUpdate('event');
  const event = state.updates.at(-1), eventKey = 'u:' + event.id;
  assert.equal(state.research.points, 0, 'commissioning is not a release');
  work();
  assert.equal(state.jobs[eventKey].prog, 0, 'new updates still need stage configuration');
  finish(state, eventKey);
  assert.equal(event.done, true);
  assert.equal(state.research.points, 18);
  fields.get('#rn').value = 'Aurora';
  assert.equal(commission('4c'),true,fields.get('#roster-commission-error').textContent);
  const hero = state.items.at(-1);
  assert.equal(hero.n, 'Aurora');
  assert.equal(state.research.points, 18);
  finish(state, 'r:' + hero.id);
  assert.equal(hero.done, 1);
  assert.equal(hero.production.stages.length, 8);
  assert.equal(state.research.points, 30);
  assert.equal(state.research.earned, 70+extra);
  assert.deepEqual(state.releases.map(release => release.key), ['launch', 'plan:1', 'plan:2']);
  assert.deepEqual(state.releases.map(release => release.version), ['1.0.0', '1.1.0', '1.2.0']);
  const completed = ledger(state);
  work();
  assert.deepEqual(ledger(state), completed);
  assert.equal(load(JSON.stringify(state)), true);
  work();
  assert.deepEqual(ledger(runtime.S), completed, 'reload and repeated work cannot repay a release');
});

test('research-locked commissions cannot charge cash, create work or allocate ids', t => {
  const { state } = fixture(t);
  initialLaunchRelease(state);
  const before = { cash: state.cash, items: structuredClone(state.items), jobs: structuredClone(state.jobs),
    updates: structuredClone(state.updates), iid: state.iid, updateId: state.updateId, points: state.research.points };
  for (const type of ['event', 'chapter', 'feature']) commissionUpdate(type, LIVE_FEATURES[0].id);
  commission('4c');
  commission('4w');
  assert.deepEqual({ cash: state.cash, items: state.items, jobs: state.jobs,
    updates: state.updates, iid: state.iid, updateId: state.updateId, points: state.research.points }, before);
  assert.equal(canDevelopLive(state, 'patch'), true);
  commissionUpdate('patch');
  assert.equal(state.cash, before.cash - developmentCost(state, UPDATE_TYPES.patch.cost));
  const patch = state.updates.at(-1);
  finish(state, 'u:' + patch.id);
  assert.equal(state.research.points, 50);
  assert.equal(state.releases.at(-1).type, 'patch');
  assert.equal(state.releases.at(-1).version, '1.0.1');
});

test('a feature uses four configured stages, locks completed work and cannot be commissioned twice', t => {
  const { state } = fixture(t);
  initialLaunchRelease(state);
  state.research.points = state.research.earned = 55;
  assert.equal(unlockResearch(state, 'events').ok, true);
  const extra=researchStatus(state,'feature-lab').cost-state.research.points;
  assert.ok(extra>0);
  state.research.points+=extra;state.research.earned+=extra;
  assert.equal(unlockResearch(state, 'feature-lab').ok, true);
  const feature = LIVE_FEATURES[0];
  let cash = state.cash;
  commissionUpdate('feature', 'not-a-feature');
  assert.equal(state.cash, cash);
  assert.equal(Object.keys(state.jobs).length, 0);
  commissionUpdate('feature', feature.id);
  const update = state.updates.at(-1), key = 'u:' + update.id, job = state.jobs[key];
  assert.equal(update.featureId, feature.id);
  assert.equal(job.stages.length, 4);
  for (let index = 0; index < job.stages.length; index++) {
    assert.equal(stageDesignKey(key, job, index), 'update:feature:' + index);
    assert.equal(stageCatalog(key, job, index).options.length, 6);
  }
  cash = state.cash;
  commissionUpdate('feature', feature.id);
  assert.equal(state.cash, cash);
  assert.equal(state.updates.length, 1);
  work();
  assert.equal(job.prog, 0);
  const futureOption = stageCatalog(key, job, 1).options[0];
  assert.equal(approveDesign(state, key, 1, futureOption.id, 'balanced').ok, false);
  approveCurrent(state, key);
  const oldOption = job.stages[0].design.optionId;
  for (let attempt = 0; currentStage(job)?.index === 0 && attempt < 5; attempt++) work();
  assert.equal(currentStage(job).index, 1);
  assert.equal(job.stages[0].qualityTest.status, 'passed');
  const progress = job.prog;
  cash = state.cash;
  assert.equal(approveDesign(state, key, 0, oldOption, 'player-care').ok, false);
  assert.equal(state.cash, cash);
  assert.equal(job.prog, progress);
  work();
  assert.equal(job.prog, progress, 'the next stage also waits for its own configuration');
  finish(state, key);
  assert.equal(update.done, true);
  assert.equal(state.research.points, 30);
  assert.equal(state.releases.at(-1).type, 'feature');
  assert.equal(approveDesign(state, key, 0, oldOption, 'balanced').ok, false);
  cash = state.cash;
  commissionUpdate('feature', feature.id);
  assert.equal(state.cash, cash);
  assert.equal(state.updates.length, 1);
  const completed = ledger(state);
  assert.equal(load(JSON.stringify(state)), true);
  commissionUpdate('feature', feature.id);
  work();
  assert.equal(runtime.S.cash, cash);
  assert.deepEqual(ledger(runtime.S), completed);
  commissionUpdate('feature', LIVE_FEATURES[1].id);
  assert.equal(runtime.S.updates.length, 2, 'a different predefined feature remains available');
});

test('old live saves can finish active event and hero work without buying new research', t => {
  const { state } = fixture(t, 1);
  commission('4c');
  approveCurrent(state, 'r:1');
  work();
  state.ph = 3;
  state.d = 70;
  state.lw = 2;
  state.updates = [
    { id: 1, type: 'patch', name: 'Old patch', bonus: 3, done: true, completed: 5 },
    { id: 2, type: 'event', name: 'Existing event', bonus: 5, done: false }
  ];
  state.updateId = 2;
  state.jobs['u:2'] = { need: 24, prog: 1, lb: 'Existing event', designGroup: 'update:event', roles: [],
    stages: UPDATE_TYPES.event.stages.map(([name, role, weight], index) =>
      ({ name, role, need: 24 * weight / 100, baseNeed: 24 * weight / 100, approved: index === 0 })) };
  for (const field of ['research', 'releases', 'reviews', 'releaseVersion', 'releaseId', 'reviewId', 'reviewKeys']) delete state[field];
  assert.equal(load(JSON.stringify(state)), true);
  const restored = runtime.S;
  assert.equal(restored.research.points, 40);
  assert.equal(restored.releases.length, 2);
  assert.ok(restored.releases.every(release => release.legacy && release.researchPoints === 0));
  assert.equal(canDevelopLive(restored, 'event'), false);
  assert.equal(canDevelopLive(restored, 'character'), false);
  const cash = restored.cash;
  commissionUpdate('event');
  assert.equal(restored.cash, cash);
  finish(restored, 'u:2');
  finish(restored, 'r:1');
  assert.equal(restored.research.points, 70, 'only the newly finished jobs award rewards');
  assert.equal(restored.items[0].done, 1);
  assert.equal(restored.updates[1].done, true);
  assert.deepEqual(restored.releases.map(release => release.researchPoints), [0, 0, 18, 12]);
  assert.equal(load(JSON.stringify(restored)), true);
  work();
  assert.equal(runtime.S.research.points, 70);
});

test('each completed improvement earns points once, including migrated active work', t => {
  const { state } = fixture(t);
  state.q.gameplay = 1;
  state.jobs['i:gameplay'] = stagedJob('gameplay', 30, 'Gameplay', 1);
  state.jobs['i:gameplay'].stages[0].approved = true;
  for (const field of ['research', 'releases', 'reviews', 'releaseVersion', 'releaseId', 'reviewId', 'reviewKeys']) delete state[field];
  assert.equal(load(JSON.stringify(state)), true);
  const restored = runtime.S;
  assert.equal(restored.research.points, 40);
  finish(restored, 'i:gameplay');
  assert.equal(restored.q.gameplay, 2);
  assert.equal(restored.research.points, 50);
  const firstKey = restored.releases.at(-1).key;
  assert.match(firstKey, /^improvement:gameplay:/);
  improve('gameplay');
  finish(restored, 'i:gameplay');
  assert.equal(restored.q.gameplay, 3);
  assert.equal(restored.research.points, 60);
  assert.notEqual(restored.releases.at(-1).key, firstKey);
  const completed = ledger(restored);
  work();
  assert.equal(load(JSON.stringify(restored)), true);
  work();
  assert.deepEqual(ledger(runtime.S), completed);
});

test('the social simulation adds one saved weekly review for each version and week', t => {
  const { state } = fixture(t);
  initialLaunchRelease(state);
  social();
  const count = state.reviews.length;
  assert.equal(count, 4, 'three release reviews and one weekly review are separate observations');
  social();
  assert.equal(state.reviews.length, count);
  state.d += 7;
  social();
  assert.equal(state.reviews.length, count + 1);
  const before = ledger(state);
  assert.equal(load(JSON.stringify(state)), true);
  social();
  assert.deepEqual(ledger(runtime.S), before);
});

test('generated player reviews are varied, personal and deterministic without gameplay RNG',t=>{
  const {state}=fixture(t,3);
  const rngBefore=state.rs;
  const thoughts=[];
  for (let index=0;index<36;index++) {
    const review=recordPlayerReview(state,{key:'personality:'+index,rating:4,day:state.d,version:'1.0.0'});
    assert.ok(review,'each new player reaction is saved once');
    thoughts.push(review.text);
    assert.ok(review.text.length>28&&review.text.length<=600);
    assert.ok(!/\\{(?:strength|weakness|game)\\}/.test(review.text));
  }
  assert.equal(new Set(thoughts).size,36,'reactions have distinct wording across a long session');
  assert.ok(new Set(state.reviews.map(review=>review.author)).size>=30,
    'different fictional players, not the same handful of usernames');
  assert.equal(state.rs,rngBefore,'writing reviews never consumes the simulation random source');
  assert.equal(recordPlayerReview(state,{key:'personality:4',rating:4}),null,
    'duplicate reviews cannot be injected by replaying the same event');
  const exact=structuredClone(state.reviews);
  assert.equal(load(JSON.stringify(state)),true);
  assert.deepEqual(runtime.S.reviews,exact,'wording is preserved by save/load, not regenerated by the UI');
});

test('review wording reacts to low scores without recycling one generic complaint',t=>{
  const {state}=fixture(t,3);
  state.q={...state.q,gameplay:1,story:4,art:3,audio:4,tech:2,comm:3};
  const negatives=Array.from({length:14},(_,index)=>recordPlayerReview(state,{
    key:'negative:'+index,rating:1
  }).text);
  assert.equal(new Set(negatives).size,14);
  assert.ok(negatives.some(text=>/patience|frustrat|enjoy|rough|wore me down|time|quit|uninstalled|fix/.test(text.toLowerCase())),
    'low-rated reviews should read like actual player feedback');
});
