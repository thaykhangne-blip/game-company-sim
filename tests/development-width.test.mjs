import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/workspace.css', import.meta.url), 'utf8');

test('Development expands to the full workspace width, retaining the normal outer inset', () => {
  assert.match(css, /#main>\.development-content\s*\{[^}]*width:100%[^}]*max-width:none/s);
  assert.doesNotMatch(css, /#main>\.development-content[^\n}]*max-width:1700px/);
  assert.match(css, /#main:not\(:has\(>\.development-content\)\)>\.subnav/s);
});

test('small-screen layout still uses the existing single-column scrolling workspace', () => {
  assert.match(css, /@media\(max-width:700px\)/);
  assert.match(css, /#wrap\{padding:8px;grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css, /#main\{min-width:0;padding-right:3px;scrollbar-gutter:stable\}/);
});
