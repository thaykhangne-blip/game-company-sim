import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/glass.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('Glass material loads last and retains all existing game entry resources', () => {
  const last = html.lastIndexOf('rel="stylesheet"');
  assert.equal(html.indexOf('src/glass.css', last) >= 0, true,
    'glass overrides must load after other CSS');
  assert.match(html, /src\/main\.js/);
  assert.match(html, /id="main"/);
  assert.match(html, /id="md"/);
});

test('Glass materials cover shared workspace, navigation, controls and dialogs', () => {
  for (const selector of ['#top','#nav','.c','.subnav','.grouped-subnav',
    '.readiness-circle-tile','.finance-stat','.live-metric','.bt','#md>div',
    '.advisor-chat-fab']) {
    assert.ok(css.includes(selector), 'missing ' + selector);
  }
  assert.match(css, /backdrop-filter\s*:/);
  assert.match(css, /prefers-reduced-transparency:reduce/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /#nav\[hidden\]\s*\{display:none\}/);
  assert.match(css, /@media \(max-width:700px\)/);
});
