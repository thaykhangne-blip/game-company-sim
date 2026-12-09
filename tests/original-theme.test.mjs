import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = file => new URL('../' + file, import.meta.url);
const html = readFileSync(root('index.html'), 'utf8');
const original = readFileSync(root('src/style.css'), 'utf8');

test('Original theme is active without glassmorphism overrides', () => {
  assert.equal(existsSync(root('src/glass.css')), false);
  assert.doesNotMatch(html, /src\/glass\.css/);
  assert.match(original, /--heading-gold:#ffda81/);
  assert.match(original, /--bg:#15132b/);
  assert.match(html, /src\/style\.css/);
  assert.match(html, /src\/workspace\.css/);
});

test('The animated loading screen and game entry point remain intact', () => {
  assert.match(html, /src\/loading-screen\.css/);
  assert.match(html, /id="game-loading"/);
  assert.match(html, /id="main"/);
  assert.match(html, /src\/main\.js/);
});
