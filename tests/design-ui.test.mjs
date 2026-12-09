import test from 'node:test';
import assert from 'node:assert/strict';
import { runtime, init } from '../src/state.js';
import { ASP, UPDATE_TYPES } from '../src/config.js';
import { stagedJob } from '../src/development.js';
import { stageCatalog, quoteDesign } from '../src/design.js';
import { configureStage, refreshDesignQuote, designImpactCard, quickDesignOptions } from '../src/design-ui.js';
import { mc, stageView, V } from '../src/ui.js';

function interfaceFixture(t) {
  const originals = ['document', 'matchMedia'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const previousRuntime = { tab: runtime.tab, modalOpen: runtime.modalOpen, MB: runtime.MB };
  const elements = new Map(['#md', '#main', '#top', '#nav', '#side', '#wrap', '#feed', '#hint', '#stage-quote', '#stage-error']
    .map(key => [key, { innerHTML: '', textContent: '', hidden: true, style: {} }]));
  elements.set('#stage-config', { dataset: { jobKey: 'a:gameplay', stageIndex: '0' } });
  elements.set('#md .modal-actions button', { disabled: false });
  const selection = { approach: '', priority: 'balanced' };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    querySelector(selector) {
      if (selector === 'input[name="stage-approach"]:checked') return { value: selection.approach };
      if (selector === 'input[name="stage-priority"]:checked') return { value: selection.priority };
      return elements.get(selector) ?? null;
    },
    querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} } }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    Object.assign(runtime, previousRuntime);
  });
  init();
  runtime.tab = 'dev';
  runtime.S.ph = 1;
  runtime.S.g = { n: 'UI Test', logo: '⭐', col: '#7c5cff', mon: 1 };
  runtime.S.inv = Object.fromEntries(ASP.map(([key]) => [key, 1]));
  const job = runtime.S.jobs['a:gameplay'] = stagedJob('gameplay', 20, 'Gameplay');
  selection.approach = stageCatalog('a:gameplay', job, 0).options.find(option => option.cost === 0).id;
  return { elements, selection, job };
}

test('configuration presents six approaches and four priorities with no custom text field', t => {
  const { elements } = interfaceFixture(t);
  configureStage('a:gameplay', 0);
  const html = elements.get('#md').innerHTML;
  assert.equal((html.match(/name="stage-approach"/g) || []).length, 6);
  assert.equal((html.match(/name="stage-priority"/g) || []).length, 4);
  assert.doesNotMatch(html, /stage-custom|Custom approach|type="text"/);
  assert.match(html, /design-dialog/);
  assert.match(elements.get('#stage-quote').innerHTML, /Stage workload/);
  assert.match(elements.get('#stage-quote').innerHTML, /Satisfaction/);
  assert.match(elements.get('#stage-quote').innerHTML, /Banner sales/);
  assert.equal(elements.get('#md').hidden, false);
});

test('six core aspects use three quick picks while preserving all original options', t => {
  const { elements } = interfaceFixture(t);
  for (const aspect of ['gameplay', 'story', 'art', 'audio', 'tech', 'comm']) {
    const job = runtime.S.jobs['a:' + aspect] = stagedJob(aspect, 20, aspect);
    for (let i = 0; i < 5; i++) {
      const catalog = stageCatalog('a:' + aspect, job, i);
      const { featured, other } = quickDesignOptions(catalog.options);
      assert.equal(featured.length, 3, aspect + ' stage ' + i + ' has three quick picks');
      assert.equal(other.length, 3);
      assert.equal(new Set([...featured, ...other].map(option => option.id)).size, 6);
    }
    configureStage('a:' + aspect, 0);
    const html = elements.get('#md').innerHTML;
    assert.equal((html.match(/name="stage-approach"/g) || []).length, 6);
    assert.equal((html.match(/name="stage-priority"/g) || []).length, 4);
    assert.match(html, /Simple start/);
    assert.match(html, /Player-friendly/);
    assert.match(html, /Collection-focused/);
    assert.match(html, /See 3 more approaches/);
    assert.match(html, /Finish faster/);
    assert.match(html, /Player first/);
  }
});

test('a previously approved alternative stays visible when reconfiguring', t => {
  const { elements, selection, job } = interfaceFixture(t);
  const catalog = stageCatalog('a:gameplay', job, 0);
  const picks = quickDesignOptions(catalog.options);
  const alternative = picks.other[1];
  job.stages[0].approved = true;
  job.stages[0].design = { catalogKey: 'gameplay:0', optionId: alternative.id, priorityId: 'balanced' };
  selection.approach = alternative.id;
  configureStage('a:gameplay', 0);
  const html = elements.get('#md').innerHTML;
  assert.match(html, /<details class="design-more-choices" open>/);
  assert.match(html, new RegExp('value="' + alternative.id + '" checked'));
  assert.match(html, /Change design:/);
});

test('Technology uses player-facing game features, with advanced numbers out of the way', t => {
  const { elements, selection } = interfaceFixture(t);
  const job = runtime.S.jobs['a:tech'] = stagedJob('tech', 20, 'Game technology');
  elements.get('#stage-config').dataset.jobKey = 'a:tech';
  selection.approach = stageCatalog('a:tech', job, 0).options[0].id;
  configureStage('a:tech', 0);
  const html = elements.get('#md').innerHTML;
  assert.match(html, /How reliably will players log in and connect to your game/);
  assert.match(html, /Start with one main server/);
  assert.match(html, /Players far away may have slower connections/);
  assert.match(html, /Keep the summon shop running/);
  assert.doesNotMatch(html, /Focused single-region stack|Resilient service boundaries|Rapid monolithic build/);
  const quote = elements.get('#stage-quote').innerHTML;
  assert.match(quote, /Your choice/);
  assert.match(quote, /Start with one main server/);
  assert.match(quote, /Cost to approve/);
  assert.match(quote, /Estimated time/);
  assert.match(quote, /<details class="design-technical-details">/);
  assert.match(quote, /See detailed effects and workload/);
  assert.match(quote, /Stage workload/);
  assert.match(quote, /Banner sales/);
});

test('player-facing copy is visible in every Development aspect without hiding tradeoffs', t => {
  const { elements, selection } = interfaceFixture(t);
  for (const aspect of ['gameplay', 'story', 'art', 'audio', 'tech', 'comm']) {
    const job = runtime.S.jobs['a:' + aspect] = stagedJob(aspect, 20, aspect);
    selection.approach = stageCatalog('a:' + aspect, job, 0).options[0].id;
    elements.get('#stage-config').dataset.jobKey = 'a:' + aspect;
    configureStage('a:' + aspect, 0);
    const html = elements.get('#md').innerHTML;
    assert.match(html, /More interest in pulls|Less interest in pulls|No change to pull interest/);
    assert.match(html, /Happier players|Less happy players|No change to player mood/);
    assert.match(html, /No extra cost|Less work|More work/);
    assert.match(html, /class="design-description"/);
    assert.equal((html.match(/name="stage-approach"/g) || []).length, 6);
  }
});

test('the configuration action applies the current preview and closes its modal', t => {
  const { elements, selection, job } = interfaceFixture(t);
  configureStage('a:gameplay', 0);
  selection.priority = 'collector-focus';
  refreshDesignQuote();
  const quote = quoteDesign(runtime.S, 'a:gameplay', 0, selection.approach, selection.priority);
  const before = runtime.S.cash;
  mc(0);
  assert.equal(runtime.S.cash, before - quote.cost);
  assert.equal(job.stages[0].need, quote.need);
  assert.equal(job.stages[0].design.priorityId, selection.priority);
  assert.equal(elements.get('#md').hidden, true);
});

test('unaffordable configuration stays open with an explanation and no charge', t => {
  const { elements, selection, job } = interfaceFixture(t);
  configureStage('a:gameplay', 0);
  runtime.S.cash = 0;
  selection.priority = 'collector-focus';
  refreshDesignQuote();
  assert.equal(elements.get('#md .modal-actions button').disabled, true);
  mc(0);
  assert.equal(runtime.S.cash, 0);
  assert.equal(job.stages[0].approved, undefined);
  assert.equal(elements.get('#md').hidden, false);
  assert.match(elements.get('#stage-error').textContent, /cannot afford/);
  assert.match(elements.get('#stage-quote').innerHTML, /more to approve/);
});

test('live update and QA configuration buttons address their real jobs', () => {
  init();
  const event = { need: 24, prog: 0, lb: 'Seasonal event', designGroup: 'update:event',
    stages: UPDATE_TYPES.event.stages.map(([name, role, weight]) => ({ name, role, need: 24 * weight / 100 })) };
  event.prog = event.stages[0].need + event.stages[1].need;
  const html = stageView(event, 'update:7');
  assert.match(html, /configureStage\('u:7',2\)/);
  assert.doesNotMatch(html, /configureStage\('update:7'/);
  const qa = { need: 30, prog: 0, stages: [{ name: 'QA and polish', role: 'eng', need: 30 }] };
  assert.match(stageView(qa, 'qa'), /configureStage\('qa',0\)/);
});

test('overlapping update plans are clearly provisional in the impact card', () => {
  init();
  runtime.S.ph = 3;
  for (const id of [1, 2]) {
    const job = runtime.S.jobs['u:' + id] = { need: 24, prog: 0, lb: 'Seasonal event', designGroup: 'update:event',
      stages: UPDATE_TYPES.event.stages.map(([name, role, weight]) => ({ name, role, need: 24 * weight / 100 })) };
    const option = stageCatalog('u:' + id, job, 0).options[id - 1];
    job.stages[0].approved = true;
    job.stages[0].design = { catalogKey: 'update:event:0', optionId: option.id, priorityId: 'balanced' };
  }
  const html = designImpactCard();
  assert.match(html, /Projected impact/);
  assert.match(html, /Updates of the same type overlap/);
  assert.match(html, /last update to finish determines/);
  assert.doesNotMatch(html, /After queued work finishes/);
});

test('banner studio omits redundant rate overview without changing the configured rate', () => {
  init();
  runtime.S.g = { n: 'Banner test', logo: '⭐', col: '#7c5cff', mon: 1 };
  runtime.S.ph = 2;
  runtime.S.lw = 3;
  runtime.S.gacha = { rate: 1.2, access: 'Earned and purchased' };
  runtime.S.items = [{ id: 1, n: 'Test hero', e: '✦', t: '5c', r: 5, done: 1 }];
  const html = V.ban();
  assert.doesNotMatch(html, /5★ rate<\/span><b>1.2%<\/b>/);
  assert.equal(runtime.S.gacha.rate, 1.2);
  assert.doesNotMatch(html, /id="br"/);
  assert.doesNotMatch(html, /help-tooltip/, 'the configured rate needs no extra help icon');
});
