import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/workspace.css', import.meta.url), 'utf8');

test('every workspace root uses the full #main width instead of a centered cap', () => {
  assert.match(css, /#main\s*>\s*:not\(#splash\)\s*\{[^}]*width:\s*100%;[^}]*min-width:\s*0;[^}]*max-width:\s*none;[^}]*margin-inline:\s*0;/s);
  assert.doesNotMatch(css, /max-width:\s*1700px/);
  assert.doesNotMatch(css, /#main:not\(:has\(>\.development-content\)\)/);
  assert.match(css, /#wrap\{grid-template-columns:minmax\(0,1fr\)/,
    'the standard app layout still owns the workspace width');
});

test('mobile scroll containment and splash/dialog widths stay independently styled', () => {
  assert.match(css, /@media\(max-width:700px\)/);
  assert.match(css, /#wrap\{padding:8px;grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css, /#main\{min-width:0;padding-right:3px;scrollbar-gutter:stable\}/);
  assert.match(css, /:not\(#splash\)/, 'the splash must not inherit workspace sizing');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<div id="md" hidden><\/div>/, 'modal lives outside the full-width #main rule');
});
