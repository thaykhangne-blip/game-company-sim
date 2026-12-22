import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const get = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
test('The dormant loading overlay is in HTML before the workspace',()=>{
  const html=get('index.html');
  assert.ok(html.indexOf('id="game-loading"') < html.indexOf('id="top"'));
  assert.match(html,/id="game-loading"[^>]+hidden>/);
  assert.match(html,/id="top-loading" hidden aria-hidden="true"/);
  assert.match(html,/src\/top-loading\.css/);
  assert.match(get('src/top-loading.css'),/position:fixed;inset:0 0 auto/);
  assert.match(get('src/loading-screen.css'),/\.game-loading\[hidden\]\{display:none!important\}/);
  assert.match(html,/game-loading-emblem/);
  assert.match(html,/GACHA/);
  assert.match(html,/TYCOON/);
  assert.match(html,/src\/loading-screen\.css/);
  assert.match(html,/src\/main\.js/);
});
test('Loading starts only after account choice or on an already selected session',()=>{
  const main=get('src/main.js');
  const account=get('src/account-ui.js');
  const restore=main.lastIndexOf('await bootAccountMode()');
  const render=main.lastIndexOf('R();hud();');
  const done=main.lastIndexOf('if(resumingAccount)finishLoadingScreen();');
  assert.ok(restore>=0 && render>restore && done>render);
  assert.match(main,/if\(resumingAccount\)showLoadingScreen\('Restoring your studio/);
  assert.match(account,/showLoadingScreen\('Opening your guest studio/);
  assert.match(account,/showLoadingScreen\('Opening your saved company/);
  assert.match(account,/showLoadingScreen\('Preparing your studio/);
  assert.match(get('src/loading-screen.js'),/setTimeout\(hide, 650\)/);
  assert.match(get('src/loading-screen.css'),/prefers-reduced-motion:reduce/);
});

test('Splash controls tolerate minimal document mocks used by engine regression tests', async () => {
  const { finishLoadingScreen, failLoadingScreen } = await import('../src/loading-screen.js');
  const originalDocument = globalThis.document;
  try {
    globalThis.document = {};
    assert.doesNotThrow(() => finishLoadingScreen());
    assert.doesNotThrow(() => failLoadingScreen());
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});
