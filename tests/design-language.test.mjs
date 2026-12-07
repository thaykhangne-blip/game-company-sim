import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_DESIGNS } from '../src/design-catalog.js';
import { friendlyDesignOption, friendlyStageBrief, designCopyCoverage } from '../src/design-language.js';

const CORE_ASPECTS = ['gameplay', 'story', 'art', 'audio', 'tech', 'comm'];
const NUMERIC_FIELDS = ['cost', 'work', 'satisfaction', 'sales'];

test('all 180 core Development choices use complete plain-language copy without changing balance or IDs', () => {
  assert.deepEqual(designCopyCoverage(STAGE_DESIGNS), []);
  let count = 0;
  for (const aspect of CORE_ASPECTS) {
    for (let stage = 0; stage < 5; stage++) {
      const key = aspect + ':' + stage;
      const catalog = STAGE_DESIGNS[key];
      assert.ok(catalog, 'Missing '+key);
      assert.equal(catalog.options.length, 6);
      assert.ok(friendlyStageBrief(key, catalog.brief).length > 25);
      assert.notEqual(friendlyStageBrief(key, catalog.brief), catalog.brief,
        'The stage explanation should be about the player experience: '+key);
      for (const source of catalog.options) {
        const copy = friendlyDesignOption(key, source);
        assert.equal(copy.id, source.id);
        for (const field of NUMERIC_FIELDS) assert.equal(copy[field], source[field],
          key + ':' + source.id + ' should preserve ' + field);
        assert.ok(copy.label.length >= 5 && copy.label.length < 55,
          'Readable option label for ' + key + ':' + source.id);
        assert.ok(copy.description.length >= 28 && copy.description.length < 165,
          'Concise explanation for ' + key + ':' + source.id);
        assert.notEqual(copy.description, source.description,
          'Rewrite the real description, not merely hide it: ' + key + ':' + source.id);
        count++;
      }
    }
  }
  assert.equal(count, 180);
});

test('technology decisions explain real in-game concerns instead of internal engineering terms', () => {
  const text = Array.from({length: 5}, (_, i) => {
    const key = 'tech:' + i;
    const catalog = STAGE_DESIGNS[key];
    return [friendlyStageBrief(key, catalog.brief), ...catalog.options.flatMap(option => {
      const copy = friendlyDesignOption(key, option);
      return [copy.label, copy.description];
    })].join(' ');
  }).join(' ');
  for (const expectation of [/log in/i, /player progress/i, /banner/i, /older phones/i,
    /crashes/i, /purchases/i, /launch.day/i]) {
    assert.match(text, expectation);
  }
  assert.doesNotMatch(text, /monolithic|backend|architecture|soak tests|smoke tests|frame-budget|deterministic/);
});

test('non-core designs keep their original copy and persisted options stay stable', () => {
  const original = STAGE_DESIGNS['gacha:0'].options[0];
  assert.equal(friendlyDesignOption('gacha:0', original), original);
  assert.equal(friendlyStageBrief('gacha:0', 'Original brief'), 'Original brief');
  const before = structuredClone(STAGE_DESIGNS['tech:2'].options[3]);
  friendlyDesignOption('tech:2', before);
  assert.deepEqual(before, STAGE_DESIGNS['tech:2'].options[3]);
});
