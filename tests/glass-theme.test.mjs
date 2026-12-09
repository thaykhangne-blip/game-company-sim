import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/glass.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('Glass material loads last and retains all existing game entry resources', () => {
  const glass = html.indexOf('src/glass.css');
  const priorStyles = ['src/style.css', 'src/workspace.css', 'src/advisor-chat.css'];
  assert.ok(glass >= 0 && priorStyles.every(path => html.indexOf(path) >= 0 && html.indexOf(path) < glass),
    'glass overrides must load after the existing game styles');
  assert.ok(html.indexOf('src/loading-screen.css') > glass,
    'isolated startup-screen styles may load after glass without changing the game theme');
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
