import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('SvelteKit owns the application shell and prerenders its only route', () => {
  assert.match(source('vite.config.js'), /sveltekit\(/);
  assert.match(source('src/routes/+layout.ts'), /prerender\s*=\s*true/);
  assert.match(source('src/routes/+page.svelte'), /<GameShell\s*\/>/);
  assert.equal(existsSync(new URL('../index.html', import.meta.url)), false,
    'the old static entry point must not bypass the SvelteKit route');
});

test('legacy browser-only bootstrap runs after Svelte hydration', () => {
  const shell = source('src/lib/components/GameShell.svelte');
  assert.match(shell, /onMount\(/);
  assert.match(shell, /bootLegacyGame\(\)/);
  for (const id of ['top','nav','hint','wrap','main','side','feed','md','advisor-chat-root'])
    assert.match(shell, new RegExp('id="' + id + '"'));
  assert.match(source('src/storage.js'), /gachaTycoon080/,
    'saved games must keep the same key across the migration');
});

test('TypeScript checks are configured without changing existing JS models', () => {
  const tsconfig = JSON.parse(source('tsconfig.json'));
  assert.equal(tsconfig.compilerOptions.allowJs, true);
  assert.equal(tsconfig.compilerOptions.checkJs, false);
  assert.equal(tsconfig.compilerOptions.strict, true);
  const pkg = JSON.parse(source('package.json'));
  assert.match(pkg.scripts.check, /svelte-check/);
  assert.ok(pkg.devDependencies.typescript);
  assert.ok(pkg.devDependencies['@sveltejs/adapter-static']);
  assert.match(source('src/lib/engine/bootstrap.ts'), /import\('\.\.\/\.\.\/main\.js'\)/);
});

test('GitHub Pages publishing uses a guarded main-only workflow', () => {
  const pages = source('.github/workflows/deploy-pages.yml');
  assert.match(pages, /branches: \[main\]/);
  assert.match(pages, /refs\/heads\/main/);
  assert.match(pages, /BASE_PATH: \/game-company-sim/);
  assert.match(pages, /actions\/deploy-pages@v4/);
  assert.match(source('svelte.config.js'), /paths: \{ base \}/);
  assert.match(source('src/routes/+layout.ts'), /trailingSlash = 'always'/);
});
