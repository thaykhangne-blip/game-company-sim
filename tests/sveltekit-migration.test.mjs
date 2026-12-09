import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('SvelteKit owns the application shell and prerenders its only route', () => {
  assert.match(source('vite.config.js'), /sveltekit\(/);
  assert.match(source('src/routes/+layout.js'), /prerender\s*=\s*true/);
  assert.match(source('src/routes/+page.svelte'), /<GameShell\s*\/>/);
  assert.equal(existsSync(new URL('../index.html', import.meta.url)), false,
    'the old static entry point must not bypass the SvelteKit route');
});

test('legacy browser-only bootstrap runs after Svelte hydration', () => {
  const shell = source('src/lib/components/GameShell.svelte');
  assert.match(shell, /onMount\(/);
  assert.match(shell, /import\('\.\.\/\.\.\/main\.js'\)/);
  for (const id of ['top','nav','hint','wrap','main','side','feed','md','advisor-chat-root'])
    assert.match(shell, new RegExp('id="' + id + '"'));
  assert.match(source('src/storage.js'), /gachaTycoon080/,
    'saved games must keep the same key across the migration');
});
