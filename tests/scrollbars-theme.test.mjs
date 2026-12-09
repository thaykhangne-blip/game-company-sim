import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('index.html');
const css = read('src/scrollbars.css');

test('global scrollbar theme follows the original design without restoring glassmorphism', () => {
  const cssLinks = [...html.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/g)]
    .map(match => match[1]);
  assert.ok(cssLinks.indexOf('./src/scrollbars.css') > cssLinks.indexOf('./src/workspace.css'));
  assert.ok(cssLinks.indexOf('./src/scrollbars.css') > cssLinks.indexOf('./src/loading-screen.css'));
  assert.ok(cssLinks.includes('./src/statistics-motion.css'), 'a later statistics layer does not undo the scrollbar colors');
  assert.ok(cssLinks.includes('./src/style.css'));
  assert.ok(cssLinks.includes('./src/workspace.css'));
  assert.ok(cssLinks.includes('./src/loading-screen.css'));
  assert.equal(cssLinks.some(path => path.endsWith('glass.css')), false);
});

test('scrollbars are branded on all dynamic scroll containers in both axes', () => {
  assert.match(css, /body\s*\*/);
  assert.match(css, /scrollbar-width:\s*thin/);
  assert.match(css, /scrollbar-color:/);
  assert.match(css, /::-webkit-scrollbar\s*\{/);
  assert.match(css, /::-webkit-scrollbar-thumb:hover/);
  assert.match(css, /::-webkit-scrollbar-thumb:active/);
  assert.match(css, /::-webkit-scrollbar-corner/);
  assert.match(css, /height:\s*10px/);
  assert.match(css, /forced-colors:active/);
  assert.doesNotMatch(css, /(?:^|[;{}\s])overflow\s*:/);
});
