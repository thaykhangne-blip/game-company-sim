import test from 'node:test';
import assert from 'node:assert/strict';
import { FEATURES, RO } from '../src/config.js';
import { ROSTER_PIPELINES, ROSTER_PRIORITIES } from '../src/roster-catalog.js';
import { ROSTER_DETAIL_OPTIONS, friendlyRosterOption, friendlyRosterPriority,
  friendlyRosterFeature, rosterQuickOptions, rosterStageBrief, rosterCopyCoverage
} from '../src/roster-language.js';

test('all character and weapon stages have accessible explanations without changing balance', () => {
  assert.deepEqual(rosterCopyCoverage(ROSTER_PIPELINES, ROSTER_PRIORITIES, FEATURES), []);
  let count = 0;
  for (const [kind, stages] of Object.entries(ROSTER_PIPELINES)) {
    assert.equal(stages.length, kind === 'weapon' ? 6 : 8);
    stages.forEach((stage, index) => {
      const brief = rosterStageBrief(kind, index, stage.brief);
      assert.ok(brief.length > 30);
      assert.notEqual(brief, stage.brief);
      assert.equal(stage.options.length, 6);
      const { featured, other } = rosterQuickOptions(stage.options);
      assert.equal(featured.length, 3);
      assert.equal(other.length, 3);
      assert.equal(new Set([...featured, ...other].map(option => option.id)).size, 6);
      for (const option of stage.options) {
        const copy = friendlyRosterOption(kind, index, option);
        for (const field of ['id', 'cost', 'work']) assert.equal(copy[field], option[field]);
        assert.deepEqual(copy.quality, option.quality);
        assert.ok(copy.label.length > 5 && copy.label.length < 65);
        assert.ok(copy.description.length > 40 && copy.description.length < 180);
        assert.notEqual(copy.description, option.description);
        count++;
      }
    });
  }
  assert.equal(count, 84);
});

test('priority and feature copy preserves original IDs and costs', () => {
  for (const option of ROSTER_PRIORITIES) {
    const copy = friendlyRosterPriority(option);
    assert.equal(copy.id, option.id);
    assert.equal(copy.cost, option.cost);
    assert.equal(copy.work, option.work);
    assert.deepEqual(copy.quality, option.quality);
    assert.ok(copy.description.length > 25);
  }
  for (const feature of FEATURES) {
    const copy = friendlyRosterFeature(feature);
    assert.ok(copy.name && copy.description.length > 25);
  }
  assert.deepEqual(ROSTER_DETAIL_OPTIONS.map(item => item.value), [0, 1, 2]);
  assert.equal(RO['5w'][2] > 0, true);
});

test('non-catalog and unsupported stage copy retains original values', () => {
  const fallback = { id: 'legacy-custom', label: 'Legacy', description: 'Older save',
    cost: 40, work: 1, quality: {} };
  assert.equal(friendlyRosterOption('weapon', 9, fallback), fallback);
  assert.equal(rosterStageBrief('weapon', 9, 'Original'), 'Original');
});
