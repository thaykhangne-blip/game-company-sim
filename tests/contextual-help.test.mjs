import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { helpTip } from '../src/ui-help.js';

test('contextual help escapes arbitrary descriptions and supports hover and keyboard focus', () => {
  const tooltip = helpTip('<script>alert("x")</script> & details');
  assert.match(tooltip, /class="help-tooltip"/);
  assert.match(tooltip, /tabindex="0"/);
  assert.match(tooltip, /role="note"/);
  assert.match(tooltip, /data-help="/);
  assert.match(tooltip, /aria-label="/);
  assert.doesNotMatch(tooltip, /<script>/);
  assert.match(tooltip, /&lt;script&gt;/);
  const style = readFileSync(new URL('../src/live-ops-update.css', import.meta.url), 'utf8');
  assert.match(style, /\.help-tooltip:hover::after/);
  assert.match(style, /\.help-tooltip:focus-visible::after/);
});

test('main game workspaces expose concise contextual help without duplicating full paragraphs', () => {
  const files = ['live-ui', 'banner-ui', 'economy-ui', 'staff-ui', 'training-ui',
    'market-ui', 'quality-ui', 'updates-ui', 'live-promotions-ui', 'ui', 'roster',
    'roster-production-ui', 'design-plan-ui', 'app-store-ui'];
  for (const name of files) {
    const source = readFileSync(new URL('../src/' + name + '.js', import.meta.url), 'utf8');
    assert.match(source, /helpTip\(/, name + ' should use contextual guidance');
  }
  const roster = readFileSync(new URL('../src/roster.js', import.meta.url), 'utf8');
  assert.doesNotMatch(roster, /No separate weapon creation needed/);
  const release = readFileSync(new URL('../src/release-planning-ui.js', import.meta.url), 'utf8');
  assert.doesNotMatch(release, /No second release click is needed/);
});
