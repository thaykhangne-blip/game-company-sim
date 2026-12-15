import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const get = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
test('The loading screen is in HTML before the workspace, with a native Gacha Tycoon logo',()=>{
  const html=get('index.html');
  assert.ok(html.indexOf('id="game-loading"') < html.indexOf('id="top"'));
  assert.match(html,/game-loading-emblem/);
  assert.match(html,/GACHA/);
  assert.match(html,/TYCOON/);
  assert.match(html,/src\/loading-screen\.css/);
  assert.match(html,/src\/main\.js/);
});
test('Startup dismisses loading only after save recovery and first render',()=>{
  const main=get('src/main.js');
  const load=main.lastIndexOf('await bootAccountMode()');
  const render=main.lastIndexOf('R();hud();');
  const done=main.lastIndexOf('finishLoadingScreen();');
  assert.ok(load>=0 && render>load && done>render);
  assert.match(get('src/loading-screen.js'),/setTimeout\(remove, 650\)/);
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
