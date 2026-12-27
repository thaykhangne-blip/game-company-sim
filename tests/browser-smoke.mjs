import { createStudio, openFirstPitch } from './helpers/studio-start.mjs';
// Dependency-free Chrome DevTools Protocol smoke test. Requires a system
// Chromium/Chrome and Node >= 22 (native WebSocket). Run: npm run test:browser
// This tests the actual HTML/CSS/JS application, not a mocked DOM.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep, extname } from 'node:path';
import { spawn } from 'node:child_process';

const root = process.cwd();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const browserBinary = process.env.CHROME_BIN || ['/usr/bin/google-chrome', '/usr/bin/chromium',
  '/usr/bin/chromium-browser', '/opt/google/chrome/chrome'].find(existsSync);
if (!browserBinary) throw new Error('Chrome/Chromium is required for the browser smoke test. Set CHROME_BIN.');

const http = createServer((request, response) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
  catch { response.writeHead(400).end(); return; }
  const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + sep)) { response.writeHead(403).end(); return; }
  const stream = createReadStream(file);
  stream.on('error', () => { if (!response.headersSent) response.writeHead(404).end(); });
  response.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream');
  stream.pipe(response);
});
await new Promise(resolve => http.listen(0, '127.0.0.1', resolve));
const port = http.address().port;
const profile = await mkdtemp(join(tmpdir(), 'gacha-browser-'));
const chrome = spawn(browserBinary, [
  '--headless=new', '--no-sandbox', '--no-first-run', '--no-default-browser-check',
  '--disable-dev-shm-usage', '--disable-background-networking', '--disable-gpu',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
], { stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: '' } });
let stderr = '';
chrome.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-4000); });
let socket;

async function waitFor(check, label, timeout = 45000) {
  const end = Date.now() + timeout;
  let lastError;
  while (Date.now() < end) {
    if (chrome.exitCode !== null) throw new Error('Chrome exited unexpectedly: ' + stderr);
    try {
      const result = await check();
      if (result) return result;
    } catch (error) { lastError = error; }
    await delay(80);
  }
  throw new Error('Timed out waiting for ' + label + (lastError ? ': ' + lastError.message : '') + '\n' + stderr);
}
try {
  const devtools = await waitFor(async () => {
    const text = await readFile(join(profile, 'DevToolsActivePort'), 'utf8');
    const [debugPort, path] = text.trim().split('\n');
    return debugPort && path && 'ws://127.0.0.1:' + debugPort + path;
  }, 'Chrome debugging endpoint');
  socket = new WebSocket(devtools);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let sequence = 0;
  const pending = new Map(), exceptions = [];
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(message.params?.exceptionDetails?.exception?.description ||
        message.params?.exceptionDetails?.text || 'Unhandled browser exception');
    }
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject, timer } = pending.get(message.id);
    clearTimeout(timer); pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('CDP timeout: ' + method)); }, 10000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const target = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
  await send('Target.activateTarget', { targetId: target.targetId });
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);
  const evaluate = async expression => {
    const reply = await send('Runtime.evaluate',
      { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
    return reply.result?.value;
  };
  const key = async value => {
    const keyCode = value === 'Enter' ? 13 : 9;
    const fields = { key: value, code: value, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode };
    await send('Input.dispatchKeyEvent', {
      type: 'rawKeyDown', ...fields, ...(value === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {})
    }, sessionId);
    if (value === 'Enter') await send('Input.dispatchKeyEvent', {
      type: 'char', ...fields, text: '\r', unmodifiedText: '\r'
    }, sessionId);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...fields }, sessionId);
  };
  const origin = 'http://127.0.0.1:' + port + '/';
  await send('Page.navigate', { url: origin }, sessionId);
  await waitFor(() => evaluate('document.readyState === "complete" && !!document.querySelector("#account-root .account-gateway-screen")'),
    'account entry screen');
  const entry=await evaluate('({options:[...document.querySelectorAll("#account-root .account-entry-actions button")].map(b=>b.textContent.trim()),' +
    'topHidden:getComputedStyle(document.querySelector("#top")).display===' + "'none'" + ',' +
    'navHidden:getComputedStyle(document.querySelector("#nav")).display===' + "'none'" + ',' +
    'backgroundVisible:!!document.querySelector("#splash .big")})');
  assert.deepEqual(entry.options,['Create account','Log in','Play as guest']);
  assert.equal(entry.topHidden,true,'the entry screen has no empty header bar');
  assert.equal(entry.navHidden,true,'the game navigation is hidden before access is chosen');
  assert.equal(entry.backgroundVisible,false,'studio creation waits for an account choice');
  await evaluate('window.accountView("register")');
  assert.equal(await evaluate('!!document.querySelector("#account-root input[name=name]")'),true,
    'Create account opens the registration form');
  await evaluate('window.accountView("login")');
  assert.equal(await evaluate('!!document.querySelector("#account-root input[name=email]")'),true,
    'Log in opens the sign-in form');
  for (const [width,height] of [[1280,720],[375,667]]) {
    await send('Emulation.setDeviceMetricsOverride',
      {width,height,deviceScaleFactor:1,mobile:width<760},sessionId);
    const credit = await evaluate(`(() => {
      const footer = document.querySelector('#account-root .creator-credit');
      const rect = footer.getBoundingClientRect();
      return {text:footer.innerText, fits:rect.height>0 && rect.top>=0 && rect.bottom<=innerHeight
        && rect.left>=0 && rect.right<=innerWidth};
    })()`);
    assert.deepEqual(credit,{text:'(c) Khang',fits:true},'Login credit fits at '+width+'px');
  }
  await send('Emulation.clearDeviceMetricsOverride',{},sessionId);
  await evaluate('window.accountView("guest-warning")');
  assert.match(await evaluate('document.querySelector("#account-root [role=alert]")?.textContent'),
    /Guest saves stay in this browser/i);
  await evaluate('window.accountContinueGuest()');
  await waitFor(() => evaluate('!document.body.classList.contains("account-gateway") && !!document.querySelector("#splash .big")'),
    'confirmed local guest access');
  await send('Page.bringToFront', {}, sessionId);
  const splash = await evaluate('({ navHidden: document.querySelector("#nav").hidden,' +
    ' navCount: document.querySelectorAll("#nav button").length,' +
    ' title: document.querySelector("#splash h1")?.textContent })');
  assert.equal(splash.navHidden, true, 'workspace tabs must be hidden on the title screen');
  assert.equal(splash.navCount, 0, 'no Development/Live/Finance tabs exist before a game starts');
  assert.match(splash.title, /Gacha Tycoon/);

  // Confirm the main game can be created using real keyboard activation.
  await evaluate('window.__keyboardTrace = []; const start = document.querySelector("#splash .big");' +
    'start.addEventListener("keydown", event => window.__keyboardTrace.push("key:" + event.key));' +
    'start.addEventListener("click", () => window.__keyboardTrace.push("click")); start.focus()');
  assert.equal(await evaluate('document.activeElement.classList.contains("big")'), true);
  await key('Enter');
  try {
    await waitFor(() => evaluate('!!document.querySelector("#studio-name")'), 'studio dialog', 2500);
  } catch (error) {
    throw new Error(error.message + '; keyboard trace: ' +
      JSON.stringify(await evaluate('window.__keyboardTrace')));
  }
  await createStudio(evaluate,key);
  await openFirstPitch(evaluate,key);
  await evaluate('document.querySelector("#md .modal-actions button").focus()');
  await key('Enter');
  await waitFor(() => evaluate('!!document.querySelector("#pitch-results:not([hidden])")'), 'meeting results');
  assert.equal(await evaluate('window.runtime.S.g'),null,'review happens before creation');
  await evaluate('document.querySelector("#md .modal-actions button").focus()');
  await key('Enter');
  await waitFor(() => evaluate('document.querySelector("#nav").hidden === false && ' +
    'document.querySelectorAll("#nav button").length >= 7'), 'created game navigation');
  assert.deepEqual(await evaluate('window.runtime.S.studio'),
    { name: 'Nova & Aster Studios', ceo: 'Jordan Vale' });
  assert.equal(await evaluate('window.runtime.S.g.n'), 'Browser Smoke RPG');
  assert.equal(await evaluate('document.querySelector("#top .brand")?.textContent.includes("Nova & Aster Studios")'), true);
  assert.equal(await evaluate('document.querySelector("#top .brand")?.textContent.includes("CEO Jordan Vale")'), true);
  assert.equal(await evaluate('document.querySelector("#nav [aria-current=page]")?.textContent.includes("Launch-a-Game")'),
    true, 'new games open Launch-a-Game in the Development department');

  // End-to-end browser save journey: Settings export, rejected import, explicit
  // valid import, archival access, backup recovery, and full page reload.
  await evaluate('window.selectTab("settings")');
  assert.equal(await evaluate('document.querySelector("#main .creator-credit")?.innerText'),'(c) Khang');
  assert.equal(await evaluate('document.querySelector(".settings-data input[type=file]").accept'),'.txt');
  assert.equal(await evaluate('document.querySelector(".settings-data textarea")'),null);
  const saveAudit = await evaluate(`(async () => {
    const { readSnapshots } = await import('./src/indexeddb-save-store.js');
    const current = window.runtime.S.cash;
    const oldClick = HTMLAnchorElement.prototype.click;
    let exported;
    try {
      HTMLAnchorElement.prototype.click = function(){
        if(this.download.endsWith('.txt'))exported=fetch(this.href).then(response=>response.text());
      };
      document.querySelector('.settings-data .bt.on').click();
      exported=await exported;
    } finally { HTMLAnchorElement.prototype.click=oldClick; }
    const rejected=await window.importSave(new File(['{"ph":3,"g":'],'broken.txt'));
    const untouched = window.runtime.S.cash === current;
    window.runtime.S.cash += 4250;
    const saved = await window.manualSave();
    const previousPrimary = (await readSnapshots()).current;
    const imported = await window.importSave(new File([exported],'backup.txt'));
    const snapshots = await readSnapshots();
    const archive = snapshots.unreadable;
    return { current, exportCash:JSON.parse(exported).cash,
      rejected,untouched,saved,imported,restoredCash:window.runtime.S.cash,
      primary:JSON.parse(snapshots.current).cash,
      archiveCash:JSON.parse(archive).cash,previousPrimary:JSON.parse(previousPrimary).cash,
      originalVisible:document.querySelector('#main').textContent.includes('Download archived original') };
  })()`);
  assert.deepEqual(saveAudit, {
    current: saveAudit.current,exportCash:saveAudit.current,
    rejected:false,untouched:true,saved:true,imported:true,
    restoredCash:saveAudit.current,primary:saveAudit.current,
    archiveCash:saveAudit.current+4250,previousPrimary:saveAudit.current+4250,
    originalVisible:true
  }, 'Settings import is validated and the overwritten save is archived');
  const archiveExport = await evaluate(`(() => {
    const archived=JSON.parse(window.exportStoredSave('unreadable'));
    return {cash:archived.cash,notice:document.querySelector('#settings-status').textContent};
  })()`);
  assert.equal(archiveExport.cash,saveAudit.current+4250);
  assert.match(archiveExport.notice,/Recovery download started/);

  // Both a valid primary and the previous autosave survive a complete
  // browser reload. This exercises the same boot path real players use.
  await send('Page.reload', { ignoreCache:true }, sessionId);
  await waitFor(() => evaluate('window.runtime?.S?.g?.n === "Browser Smoke RPG"'),
    'reloading explicitly imported save');
  assert.equal(await evaluate('window.runtime.S.cash'),saveAudit.current);
  assert.equal(await evaluate('window.runtime.saveProtection'),null);

  const recoverAudit = await evaluate(`(async () => {
    const { readSnapshots,commitSnapshot } = await import('./src/indexeddb-save-store.js');
    const valid=(await readSnapshots()).current;
    const broken='{"ph":3,"g":';
    await commitSnapshot(broken,{validatePrevious:()=>true});
    return {validCash:JSON.parse(valid).cash,broken};
  })()`);
  await send('Page.reload', { ignoreCache:true }, sessionId);
  await waitFor(() => evaluate('window.runtime?.saveProtection?.kind === "backup"'),
    'corrupt primary loads last healthy backup in read-only mode');
  const recoveryBefore = await evaluate(`(async () => ({
    kind:window.runtime.saveProtection?.kind,
    cash:window.runtime.S.cash,
    canSave:await window.manualSave(),
    original:(await (await import('./src/indexeddb-save-store.js')).readSnapshots()).current
  }))()`);
  assert.deepEqual(recoveryBefore,{
    kind:'backup',cash:recoverAudit.validCash,
    canSave:false,original:recoverAudit.broken
  },'recovery mode never overwrites unreadable original');
  await evaluate('window.selectTab("settings")');
  assert.ok(await evaluate('document.querySelector("#main").textContent.includes("Use recovered progress")'),
    'recovery actions are visible after a real page reload');
  const accepted = await evaluate('window.acceptRecoveredSave()');
  assert.equal(accepted,true,'explicit backup restoration resumes saving');
  assert.equal(await evaluate('window.runtime.saveProtection'),null);
  assert.equal(await evaluate('(async()=> (await (await import("./src/indexeddb-save-store.js")).readSnapshots()).unreadable)()'),
    recoverAudit.broken,'damaged bytes are retained as an exportable archive');
  await send('Page.reload', { ignoreCache:true }, sessionId);
  await waitFor(() => evaluate('window.runtime?.S?.g?.n === "Browser Smoke RPG"'),
    'restored primary reload');
  assert.equal(await evaluate('window.runtime.saveProtection'),null);
  assert.equal(await evaluate('window.runtime.S.cash'),saveAudit.current);
  // Keep this known-valid, actually reloaded snapshot for the later reset/
  // reimport journey. Other smoke cases deliberately inject mock release
  // records that are not complete player save data.
  const stableBrowserBackup = await evaluate('(async()=> (await (await import("./src/indexeddb-save-store.js")).readSnapshots()).current)()');
  await evaluate('window.selectTab("dev")');

  // All seven workspaces must align near the viewport edges at large sizes,
  // not center headers and sub-navigation in a narrower 1700px column.
  await send('Emulation.setDeviceMetricsOverride',
    { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false }, sessionId);
  const headings = await evaluate('({ h2: getComputedStyle(document.querySelector("#main h2")).color,' +
    ' h3: getComputedStyle(document.querySelector("#main h3")).color,' +
    ' colorToken: getComputedStyle(document.documentElement).getPropertyValue("--heading-gold").trim(),' +
    ' resources: document.querySelector("#top .brand")?.textContent.includes("CEO Jordan Vale") })');
  assert.equal(headings.colorToken, '#f5f5f7');
  assert.equal(headings.h3, 'rgb(139, 199, 255)', 'CEO Brief section headings use the deliberate dark navigation accent');
  assert.equal(headings.h2, 'rgb(245, 245, 247)', 'main dark workspace heading retains neutral system text');
  assert.equal(headings.resources, true, 'The saved CEO identity survives recovery and reload');
  await mkdir('artifacts/browser-smoke', { recursive: true });
  const studioScreenshot = await send('Page.captureScreenshot',
    { format: 'png', captureBeyondViewport: false }, sessionId);
  await writeFile('artifacts/browser-smoke/desktop-studio-apple-dark-headings.png',
    Buffer.from(studioScreenshot.data, 'base64'));
  const wideWorkspaces = await evaluate(`(() => {
    const tabs = ['dev', 'live', 'finance', 'market', 'social', 'training', 'settings'];
    const layouts = tabs.map(tab => {
      window.selectTab(tab);
      const main = document.querySelector('#main');
      const roots = [...main.children].filter(element => {
        const rect = element.getBoundingClientRect();
        return getComputedStyle(element).display !== 'none' && rect.height > 0;
      });
      return { tab, available: main.clientWidth, roots: roots.map(element => ({
        tag: element.tagName, width: element.getBoundingClientRect().width
      })) };
    });
    window.selectTab('dev');
    return layouts;
  })()`);
  for (const layout of wideWorkspaces) {
    assert.ok(layout.roots.length >= 2, layout.tab + ' renders a header and content');
    for (const root of layout.roots) {
      assert.ok(root.width >= layout.available * .96,
        layout.tab + ' ' + root.tag + ' must fill the workspace: ' + JSON.stringify(layout));
      assert.ok(root.width <= layout.available + 2,
        layout.tab + ' ' + root.tag + ' cannot overflow its main content viewport');
    }
  }
  // Every screen with secondary navigation shares the same scrollable #main.
  // Test actual sticky geometry after scrolling well beyond the page header.
  const stickyProbeExpression = `(() => {
    const screens = ['dev','live','finance','market','social','training'];
    const result = screens.map(screen => {
      window.selectTab(screen);
      const main = document.querySelector('#main');
      // Ignore the temporary 10px view-entry animation offset so geometry
      // measures the settled sticky header, not a mid-transition frame.
      main?.classList.remove('motion-view-enter');
      const nav = main?.querySelector(':scope > nav.subnav');
      if (!nav) return { screen, missing: true };
      const height = document.createElement('div');
      height.style.height = '1700px';
      height.setAttribute('aria-hidden','true');
      main.append(height);
      main.scrollTop = 480;
      const mainRect = main.getBoundingClientRect();
      const navRect = nav.getBoundingClientRect();
      const headerBottom = main.querySelector(':scope > header')?.getBoundingClientRect().bottom;
      const computed = getComputedStyle(nav);
      const item = { screen, scrollTop:main.scrollTop, position:computed.position,
        navTop:navRect.top, mainTop:mainRect.top + parseFloat(getComputedStyle(main).paddingTop), navBottom:navRect.bottom,
        mainBottom:mainRect.bottom, headerBottom, background:computed.backgroundColor,
        clipped:navRect.right > mainRect.right + 2,
        horizontalOverflow:document.documentElement.scrollWidth > innerWidth + 2 };
      height.remove();
      main.scrollTop = 0;
      return item;
    });
    window.selectTab('dev');
    return result;
  })()`;
  const checkStickyNavigation = (items, viewport) => {
    assert.equal(items.length, 6, viewport + ' includes all six subtab workspaces');
    for (const item of items) {
      assert.equal(item.missing, undefined, viewport + ' ' + item.screen + ' renders subtabs');
      assert.equal(item.position, 'sticky', viewport + ' ' + item.screen + ' uses sticky positioning');
      assert.ok(item.scrollTop >= 300, viewport + ' ' + item.screen + ' genuinely scrolls its own panel');
      assert.ok(Math.abs(item.navTop - item.mainTop) <= 3,
        viewport + ' ' + item.screen + ' subtabs remain pinned to the top: ' + JSON.stringify(item));
      assert.ok(item.navBottom <= item.mainBottom + 2,
        viewport + ' ' + item.screen + ' subtabs remain inside the panel');
      assert.ok(item.headerBottom < item.navTop,
        viewport + ' ' + item.screen + ' header has scrolled away');
      assert.equal(item.clipped, false, viewport + ' ' + item.screen + ' avoids clipping');
      assert.equal(item.horizontalOverflow, false, viewport + ' ' + item.screen + ' avoids page overflow');
    }
  };
  const checkGroupedNavigation = async viewport => {
    await mkdir('artifacts/browser-smoke', { recursive: true });
    for (const screen of ['dev', 'live']) {
      await evaluate('window.selectTab(' + JSON.stringify(screen) + ');' +
        'document.querySelector("#main").classList.remove("motion-view-enter")');
      const probe = `(() => {
        const nav = document.querySelector('#main > nav.grouped-subnav');
        const groups = [...(nav?.querySelectorAll('.subnav-dropdown') || [])];
        const summary = groups[0]?.querySelector('summary');
        const icon = summary?.querySelector('.subnav-chevron');
        if (!icon) return { missing: true };
        const box = icon.getBoundingClientRect(), label = summary.getBoundingClientRect();
        const menu = groups[0].querySelector('.subnav-dropdown-menu').getBoundingClientRect();
        return { count: groups.length, open: groups[0].open,
          centerX: box.x + box.width / 2, centerY: box.y + box.height / 2,
          labelCenterY: label.y + label.height / 2,
          menuLeft: menu.left, menuRight: menu.right, viewport: innerWidth };
      })()`;
      const closed = await evaluate(probe);
      assert.equal(closed.missing, undefined, viewport + ' ' + screen + ' renders category menus');
      assert.ok(closed.count >= 2, 'related subtabs are grouped into menus');
      assert.equal(closed.open, false, 'category menus start collapsed');
      await evaluate('document.querySelector(".subnav-dropdown > summary").focus()');
      await key('Enter');
      await delay(250);
      const opened = await evaluate(probe);
      assert.equal(opened.open, true, 'category menus open with the keyboard');
      assert.ok(Math.abs(opened.centerX - closed.centerX) < .5 &&
        Math.abs(opened.centerY - closed.centerY) < .5,
        'opening a category keeps its chevron in place');
      assert.ok(Math.abs(opened.centerY - opened.labelCenterY) < .5,
        'the chevron stays vertically centered beside its label');
      assert.ok(opened.menuLeft >= 0 && opened.menuRight <= opened.viewport + 2,
        viewport + ' ' + screen + ' dropdown fits inside the viewport');
      const screenshot = await send('Page.captureScreenshot',
        { format: 'png', captureBeyondViewport: false }, sessionId);
      await writeFile('artifacts/browser-smoke/' + viewport + '-' + screen + '-navigation.png',
        Buffer.from(screenshot.data, 'base64'));
      await key('Enter');
      assert.equal((await evaluate(probe)).open, false, 'category menus close with the keyboard');
    }
    await evaluate('window.selectTab("dev")');
  };
  const stickyDesktop = await evaluate(stickyProbeExpression);
  checkStickyNavigation(stickyDesktop, 'desktop');
  await checkGroupedNavigation('desktop');

  await evaluate('window.selectTab("live")');
  await mkdir('artifacts/browser-smoke', { recursive: true });
  const desktopWorkspace = await send('Page.captureScreenshot',
    { format: 'png', captureBeyondViewport: false }, sessionId);
  await writeFile('artifacts/browser-smoke/desktop-live-full-width.png',
    Buffer.from(desktopWorkspace.data, 'base64'));
  await evaluate('window.selectTab("dev")');

  // Final QA and testing reports live in a separate Development subtab. The
  // postproduction circle must navigate there and retain pending design markers.
  const qaSubtab = await evaluate(`(() => {
    const state = window.runtime.S;
    const prev = { phase: state.ph, qa: state.qa, job: state.jobs.qa };
    state.ph = 2;
    state.qa = 0;
    state.jobs.qa = { need: 30, prog: 10, qualityManaged: true, lb: 'QA and polish',
      stages: [{ name: 'QA and polish', role: 'eng', need: 30,
        baseNeed: 30, approved: false }] };
    window.selectDevelopmentTab('overview');
    const main = document.querySelector('#main');
    const circle = main?.querySelector('[data-readiness-tab="qa"]');
    const overviewClean = !main?.querySelector('[data-qa-section="launch-qa"]') &&
      !main?.querySelector('[data-detail-key="qa:quality"]') &&
      !main?.textContent.includes('Production testing and quality reports');
    const circleTarget = circle?.getAttribute('onclick');
    circle?.click();
    const qa = document.querySelector('#development-qa');
    const qaTab = [...document.querySelectorAll('.development-subnav button')].find(
      button => button.getAttribute('onclick') === "selectDevelopmentTab('qa')");
    const result = {
      overviewClean, circleTarget, active: state.ui.devTab,
      qaTitle: !!qa?.textContent.includes('QA & polish'),
      detail: !!qa?.querySelector('[data-detail-key="qa:launch"]'),
      reports: !!qa?.querySelector('[data-detail-key="qa:quality"]'),
      configure: !!qa?.querySelector('button[onclick="configureStage(\\'qa\\',0)"]'),
      pending: qaTab?.querySelector('.pending-design-mark')?.textContent,
      selected: qaTab?.getAttribute('aria-current'),
      width: qa?.getBoundingClientRect().width,
      available: document.querySelector('#main')?.clientWidth
    };
    state.ph = prev.phase;
    state.qa = prev.qa;
    if (prev.job === undefined) delete state.jobs.qa;
    else state.jobs.qa = prev.job;
    window.selectDevelopmentTab('overview');
    return result;
  })()`);
  assert.equal(qaSubtab.overviewClean, true);
  assert.equal(qaSubtab.circleTarget, "selectDevelopmentTab('qa')");
  assert.equal(qaSubtab.active, 'qa');
  assert.equal(qaSubtab.qaTitle, true);
  assert.equal(qaSubtab.detail, true);
  assert.equal(qaSubtab.reports, true);
  assert.equal(qaSubtab.configure, true, 'existing stage designer works from QA tab');
  assert.equal(qaSubtab.pending, '!');
  assert.equal(qaSubtab.selected, 'page');
  assert.ok(qaSubtab.width >= qaSubtab.available * .96);

  // The required launch Standard banner is signposted in both navigation and
  // the Production Readiness ring, then clears after a real banner-editor save.
  const standardGate = await evaluate(`(() => {
    const original = window.runtime.S;
    const state = structuredClone(original);
    window.runtime.S = state;
    state.ph = 2;
    state.lw = Math.floor(state.d / 7) + 2;
    state.bans = [];
    state.items = [{ id: 501, t: '5c', r: 5, n: 'Browser launch hero', done: 1, pw: 75 }];
    state.gacha = { currency:'Crystals', access:'Earned and purchased',
      cost:160, rate:.8, mid:5, pity:90, featured:50, carry:true };
    window.selectDevelopmentTab('overview');
    const firstCircle = document.querySelector('[data-readiness-tab="banners"]');
    const firstTab = [...document.querySelectorAll('.development-subnav button')]
      .find(button => button.getAttribute('onclick') === "selectDevelopmentTab('banners')");
    const before = { required: firstCircle?.classList.contains('has-pending'),
      redCircle: firstCircle?.querySelector('.readiness-circle-alert')?.textContent,
      redSubtab: firstTab?.querySelector('.pending-design-mark')?.textContent,
      count: firstCircle?.textContent.includes('Standard banner 0/1') };
    window.selectDevelopmentTab('banners');
    const button = document.querySelector('#banner-studio [onclick="openBannerCreate()"]');
    const opened = !!button && !button.disabled && (button.click(), !!document.querySelector('#banner-editor'));
    const pool = document.querySelector('#banner-pool-501');
    const illustrated = !!pool?.closest('label')?.querySelector('.item-art.art-hero.art-r5');
    if (pool) pool.checked = true;
    const save = document.querySelector('#md .modal-actions button');
    save?.click();
    const drafted = state.ui?.bannerDrafts?.some(b => b.kind === 'standard' && b.pool.includes(501));
    document.querySelector('#banner-studio [onclick="openBannerSchedule()"]').click();
    const requirementPanel = document.querySelector('#md .launch-standard-banner-check');
    const place = () => document.querySelector('#md [data-banner-drop-kind="standard"][data-banner-drop-week="'+state.lw+'"]').click();
    if (drafted) place();
    const unschedule = document.querySelector('#md .banner-timeline-card-action.is-remove');
    if (!unschedule) throw Error('Expected Unschedule inside Schedule');
    unschedule.click();
    if (state.bans.length || !document.querySelector('#md #banner-queue [data-banner-draft-id]'))
      throw Error('Unscheduling must return the draft to the open queue');
    place();
    document.querySelector('#md .modal-actions button').click();
    const saved = state.bans.some(b => b.kind === 'standard' && b.s === state.lw && b.pool.includes(501));
    window.selectDevelopmentTab('overview');
    const secondCircle = document.querySelector('[data-readiness-tab="banners"]');
    const secondTab = [...document.querySelectorAll('.development-subnav button')]
      .find(node => node.getAttribute('onclick') === "selectDevelopmentTab('banners')");
    const after = { ready: secondCircle?.getAttribute('data-completion'),
      noCircleWarning: !secondCircle?.querySelector('.readiness-circle-alert'),
      noSubtabWarning: !secondTab?.querySelector('.pending-design-mark') };
    const message = document.querySelector('#banner-editor-error')?.textContent;
    window.runtime.S = original;
    window.selectDevelopmentTab('overview');
    return { before, opened, illustrated, requiredPanel: !!requirementPanel, saved, after, message };
  })()`);
  assert.deepEqual(standardGate.before,
    { required:true, redCircle:'!', redSubtab:'!', count:true });
  assert.equal(standardGate.requiredPanel, true);
  assert.equal(standardGate.opened, true, JSON.stringify(standardGate));
  assert.equal(standardGate.illustrated, true, JSON.stringify(standardGate));
  assert.equal(standardGate.saved, true, JSON.stringify(standardGate));
  assert.deepEqual(standardGate.after, { ready:'100', noCircleWarning:true, noSubtabWarning:true });

  // The prelaunch Roster view puts Create roster beneath Combat framework and
  // aligns the composition and roster list in parallel on desktop.
  const desktopRoster = await evaluate(`(() => {
    const state = window.runtime.S;
    const phase = state.ph, framework = state.framework;
    state.ph = 1;
    state.framework = { elements: ['Fire','Ice'], roles: ['Damage','Support'],
      types: ['Sword','Bow'], functions: ['Damage','Healing'] };
    window.selectDevelopmentTab('roster');
    const main = document.querySelector('#development-roster');
    const columns = main?.querySelector('.development-roster-columns');
    const composition = columns?.querySelector('.roster-composition-card')?.getBoundingClientRect();
    const roster = columns?.querySelector('.development-roster-list')?.getBoundingClientRect();
    const order = ['Combat framework','Create roster','Roster composition','Roster'].map(name =>
      [...main?.querySelectorAll('h3') || []].find(node => node.textContent.trim() === name));
    const result = { exists: !!columns, x: composition?.x, y: composition?.y,
      rightX: roster?.x, rightY: roster?.y, leftRight: composition?.right,
      rightWidth: roster?.width, order: order.map(node => !!node),
      createAfterFramework: order[0] && order[1] &&
        !!(order[0].compareDocumentPosition(order[1]) & Node.DOCUMENT_POSITION_FOLLOWING),
      detailHidden: !columns.querySelector('.roster-composition-details').open,
      rarityGroups: main.querySelectorAll('[data-roster-rarity]').length,
      typeCards: main.querySelectorAll('[data-roster-choice]').length,
      autoButtons: main.querySelectorAll('.roster-auto-button').length,
      autoFill: !!main.querySelector('.roster-auto-next'),
      fourStarBorder: getComputedStyle(main.querySelector('[data-roster-rarity="4"]')).borderColor,
      fiveStarBorder: getComputedStyle(main.querySelector('[data-roster-rarity="5"]')).borderColor,
      missingName: !!main.querySelector('[data-missing-category="Ice"]') };
    state.ph = phase; state.framework = framework;
    window.selectDevelopmentTab('overview');
    return result;
  })()`);
  assert.equal(desktopRoster.exists, true);
  assert.deepEqual(desktopRoster.order, [true, true, true, true]);
  assert.equal(desktopRoster.createAfterFramework, true);
  assert.ok(desktopRoster.rightX >= desktopRoster.leftRight - 2,
    'Roster list appears to the right of composition on a wide screen');
  assert.ok(Math.abs(desktopRoster.y - desktopRoster.rightY) <= 2,
    'parallel roster panels are top-aligned');
  assert.equal(desktopRoster.detailHidden, true);

  // Development Events reuses the exact Live event calendar, preset formats
  // and production cards. Exercise real pre-launch commissioning and placement.
  const developmentEvents = await evaluate(`(() => {
    const old = structuredClone(window.runtime.S);
    const state = window.runtime.S;
    try {
      state.ph = 1;
      state.cash = Math.max(state.cash, 150000);
      window.selectDevelopmentTab('events');
      const view = document.querySelector('#development-events');
      const calendar = !!view.querySelector('.event-calendar-grid') &&
        !view.querySelector('[data-event-category], [draggable=true], .event-backlog-row, [onclick*=advisorArrange]');
      view.querySelector('[onclick="openEventCreate()"]').click();
      const categories = [...document.querySelectorAll('#md [data-event-category]')].map(node => node.dataset.eventCategory);
      const before = state.updates?.length || 0;
      document.querySelector('#md [onclick*="login"]').click();
      const created = state.updates.length === before + 1;
      const eventId = created ? state.updates.at(-1).id : null;
      const project = !!document.querySelector('#md [data-live-project-detail="' + eventId + '"]');
      window.mc(0);
      const week = Math.floor(state.d / 7) + 2;
      const blockedInProduction = created && !window.placeLiveEvent(week);
      state.ph = 2;
      const blockedWithoutDate = created && !window.placeLiveEvent(week);
      window.selectDevelopmentTab('overview');
      const board=document.querySelector('[data-launch-release-planner]');
      const picker=board.querySelector('.readiness-circle-scroll + .dashboard-launch-date');
      const field=picker.querySelector('#launch-week');
      field.value=week;
      picker.querySelector('button').click();
      if(state.lw!==week || document.querySelectorAll('#launch-week').length!==1 ||
        board.innerText.includes('Launch preparation'))throw Error('Release week must be set below the readiness rings');
      window.selectDevelopmentTab('events');
      document.querySelector('#event-studio [onclick="openEventSchedule()"]').click();
      const advisor = !!document.querySelector('#md [onclick="advisorArrangeLiveEvents()"]');
      document.querySelector('#md .event-backlog-row .event-calendar-item').click();
      document.querySelector('#md [data-event-calendar-week="'+week+'"]').click();
      const placed = state.updates.at(-1).eventStartWeek===week;
      window.mc(0);
      const scheduled = created ? state.updates.at(-1).eventStartWeek : null;
      return { categories, calendar, advisor, created, project, placed, scheduled, week,
        blockedInProduction,blockedWithoutDate,
        launchScoped: created && state.updates.at(-1).launchEvent === true };
    } finally {
      window.runtime.S = old;
      window.selectDevelopmentTab('overview');
    }
  })()`);
  assert.deepEqual(developmentEvents.categories, ['flagship','general']);
  assert.equal(developmentEvents.calendar, true, 'pre-launch Events shows only a read-only calendar and history');
  assert.equal(developmentEvents.advisor, true, 'Development Events retains advisor scheduling');
  assert.equal(developmentEvents.created, true, 'an event can be commissioned before the game launches');
  assert.equal(developmentEvents.project, true, 'the event has visible production stages');
  assert.equal(developmentEvents.blockedInProduction,true, 'production does not allow launch event dates');
  assert.equal(developmentEvents.blockedWithoutDate,true, 'post-production needs a chosen launch date');
  assert.equal(developmentEvents.placed, true, 'manual calendar placement works before launch');
  assert.equal(developmentEvents.scheduled, developmentEvents.week);
  assert.equal(developmentEvents.launchScoped, true, 'pre-launch events are assigned to the original launch');
  assert.equal(desktopRoster.rarityGroups, 2);
  assert.equal(desktopRoster.typeCards, 4);
  assert.equal(desktopRoster.autoButtons, 4, 'all rarity cards have an instant Standard option pre-launch');
  assert.equal(desktopRoster.autoFill, true, 'one-click next-gap action appears above the choices');
  assert.notEqual(desktopRoster.fourStarBorder, desktopRoster.fiveStarBorder,
    'four- and five-star groups use visually different rarity colors');
  assert.equal(desktopRoster.missingName, true, 'missing composition categories are named directly');

  // Shop editor: the browser Add/Remove button handlers must exist, and new
  // cards must not recreate the modal or discard edits in the existing cards.
  const packDialog = await evaluate(`(() => {
    window.selectDevelopmentTab('economy');
    window.openEconomyPacks();
    const dialog = document.querySelector('#md > .economy-pack-dialog');
    const starter = document.querySelector('#pack-starter-name');
    if (!dialog || !starter) return { missing: true };
    starter.value = 'Special Starter';
    starter.dispatchEvent(new Event('input', { bubbles: true }));
    const countBefore = document.querySelectorAll('.economy-pack-editor').length;
    document.querySelector('#economy-pack-add').click();
    const created = document.querySelector('#pack-custom-1-name');
    return {
      countBefore,
      countAfter: document.querySelectorAll('.economy-pack-editor').length,
      sameDialog: dialog === document.querySelector('#md > .economy-pack-dialog'),
      oldFieldPreserved: starter === document.querySelector('#pack-starter-name'),
      oldValue: starter.value,
      newFocused: created === document.activeElement,
      created: !!created,
      preview: document.querySelector('#economy-pack-preview')?.textContent,
      gridWidth: document.querySelector('.economy-pack-editor-grid')?.getBoundingClientRect().width,
      modalWidth: dialog.getBoundingClientRect().width
    };
  })()`);
  assert.equal(packDialog.countBefore, 4);
  assert.equal(packDialog.countAfter, 5);
  assert.equal(packDialog.sameDialog, true, 'Add Pack must not recreate the open dialog');
  assert.equal(packDialog.oldFieldPreserved, true, 'existing unsaved inputs retain their nodes');
  assert.equal(packDialog.oldValue, 'Special Starter');
  assert.equal(packDialog.created, true, 'Add Pack creates an editable new card');
  assert.equal(packDialog.newFocused, true, 'new pack name automatically receives focus');
  assert.match(packDialog.preview, /Special Starter/);
  assert.ok(packDialog.gridWidth <= packDialog.modalWidth + 2, 'pack grid stays inside the dialog');
  const packSaved = await evaluate(`(() => {
    document.querySelector('#pack-custom-1-name').value = 'Festival Bundle';
    document.querySelector('#pack-custom-1-name').dispatchEvent(
      new Event('input', { bubbles: true }));
    document.querySelector('#md .modal-actions button').click();
    const saved = window.runtime.S.economyPacks.packs;
    return { length: saved.length, names: saved.map(pack => pack.name),
      cash: window.runtime.S.cash, hidden: document.querySelector('#md').hidden };
  })()`);
  assert.equal(packSaved.length, 5);
  assert.ok(packSaved.names.includes('Special Starter'));
  assert.ok(packSaved.names.includes('Festival Bundle'));
  assert.equal(packSaved.hidden, true, 'Save packs closes its editor');
  const packRemoved = await evaluate(`(() => {
    window.openEconomyPacks();
    const dialog = document.querySelector('#md > .economy-pack-dialog');
    document.querySelector('[data-pack-id="custom-1"] .economy-pack-remove').click();
    const beforeSave = { count: document.querySelectorAll('.economy-pack-editor').length,
      sameDialog: dialog === document.querySelector('#md > .economy-pack-dialog') };
    document.querySelector('#md .modal-actions button').click();
    return { ...beforeSave, saved: window.runtime.S.economyPacks.packs.length };
  })()`);
  assert.deepEqual(packRemoved, { count: 4, sameDialog: true, saved: 4 });
  await evaluate('window.selectDevelopmentTab("overview")');

  // Focus a workspace button and activate it via Enter, not a synthetic click.
  await evaluate('(() => { const departmentMenu = document.querySelector("[data-department-nav]");' +
    ' departmentMenu.open = true; const financeGroup = [...departmentMenu.querySelectorAll(".department-nav-group")].find(group => group.textContent.includes("Finance"));' +
    ' financeGroup.focus(); })()');
  await key('Enter');
  await waitFor(() => evaluate('document.querySelector("#nav [aria-current=page]")?.textContent.includes("Finance")'),
    'keyboard navigation to Finance');
  assert.equal(await evaluate('!!document.querySelector("[data-department-workspace=finance]")'), true);
  await evaluate('window.selectFinanceTab("live")');
  await waitFor(() => evaluate('!!document.querySelector("#finance-live-report .finance-revenue-svg")'),
    'Finance Live Report line chart');
  assert.equal(await evaluate('!!document.querySelector("#finance-banner-sales")'), false,
    'banner analytics stays separate from the revenue trend');
  assert.equal(await evaluate('document.querySelectorAll(".finance-period-controls button").length'), 3);
  await evaluate('Array.from(document.querySelectorAll(".finance-period-controls button")).find(button => button.textContent.trim() === "Month").click()');
  assert.equal(await evaluate('window.runtime.S.ui.financeRevenueView'), 'month');
  await evaluate('window.setFinanceRevenueView("year")');
  const yearChart = await evaluate('({ selected: document.querySelector(".finance-period-controls .on")?.textContent,' +
    ' chart: document.querySelector(".finance-revenue-svg")?.getAttribute("aria-label").startsWith("Revenue by year"),' +
    ' report: !!document.querySelector("#finance-banner-sales"),' +
    ' labels: document.querySelectorAll(".finance-chart-x-label").length })');
  assert.equal(yearChart.selected, 'Year');
  assert.equal(yearChart.chart, true);
  assert.equal(yearChart.report, false);
  assert.equal(yearChart.labels,0,'a new pre-launch studio has no completed days to plot');
  await evaluate('window.selectFinanceTab("analytics")');
  const analyticsDesktop = await evaluate(`(() => {
    const root=document.querySelector('#finance-analytics');
    return {tab:window.runtime.S.ui.financeTab, sections:[...root.querySelectorAll('[id^=analytics-],#finance-banner-sales')].map(e=>e.id),
      empty:root.textContent.includes('Release an update to start tracking its performance'),
      financeButtons:document.querySelectorAll('.finance-screen').length,
      tableOverflows:[...root.querySelectorAll('.finance-table-scroll')].every(x=>x.scrollWidth>=x.clientWidth)};
  })()`);
  assert.equal(analyticsDesktop.tab,'analytics');
  assert.deepEqual(analyticsDesktop.sections,['analytics-versions','analytics-funnel',
    'finance-banner-sales','analytics-drivers']);
  assert.equal(analyticsDesktop.empty,true,'prelaunch analytics must not fabricate historical player data');
  assert.equal(analyticsDesktop.financeButtons,1);
  assert.equal(analyticsDesktop.tableOverflows,true);
  await evaluate('window.selectFinanceTab("overview")');

  // Phone-sized viewport: no horizontal page overflow; navigation stays usable.
  await send('Emulation.setDeviceMetricsOverride',
    { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
  const phone = await evaluate('({ width: window.innerWidth, scroll: document.documentElement.scrollWidth,' +
    ' bodyOverflow: getComputedStyle(document.body).overflowY,' +
    ' tabs: document.querySelectorAll("[data-department-nav] .department-nav-group").length })');
  assert.equal(phone.width, 390);
  assert.ok(phone.scroll <= phone.width + 2,
    'mobile layout must not overflow the page horizontally: ' + JSON.stringify(phone));
  assert.equal(phone.bodyOverflow, 'hidden', 'main panels scroll instead of the page');
  assert.equal(phone.tabs, 8);
  await evaluate('window.selectTab("finance"); window.selectFinanceTab("analytics")');
  const analyticsPhone = await evaluate(`(() => {
    const root=document.querySelector('#finance-analytics'),funnel=root.querySelector('.analytics-funnel-grid') || root;
    return {bodyWidth:document.documentElement.scrollWidth,viewport:innerWidth,
      columns:getComputedStyle(funnel).gridTemplateColumns.split(' ').length,
      noPageOverflow:document.documentElement.scrollWidth<=innerWidth+2,
      sections:root.querySelectorAll('.finance-analytics-section,#finance-banner-sales').length};
  })()`);
  assert.equal(analyticsPhone.noPageOverflow,true,
    'Finance Analytics stays within the mobile page without horizontal page overflow');
  assert.equal(analyticsPhone.sections,4);
  assert.equal(analyticsPhone.columns,1,'the player funnel stacks on mobile');
  await evaluate('window.selectTab("dev")');
  assert.equal(await evaluate('!!Array.from(document.querySelectorAll("#nav button")).find(button => button.textContent.includes("Live"))'), true);
  const stickyMobile = await evaluate(stickyProbeExpression);
  checkStickyNavigation(stickyMobile, 'mobile');
  await checkGroupedNavigation('mobile');

  const mobileRoster = await evaluate(`(() => {
    const original = window.runtime.S;
    const state = window.runtime.S = structuredClone(original);
    state.ph = 1;
    state.items = [];
    state.cash = 2500000;
    state.framework = { elements: ['Fire','Ice'], roles: ['Damage','Support'],
      types: ['Sword','Bow'], functions: ['Damage'] };
    window.selectDevelopmentTab('roster');
    const panels = document.querySelectorAll('.development-roster-columns > .c');
    const board = panels[0];
    const action = key => board.querySelector('[data-composition-action="'+key+'"]').click();
    action('filter:gap');
    action('entry:character-elements:1');
    const left = board.getBoundingClientRect(), right = panels[1].getBoundingClientRect();
    const result = { count: panels.length, width: window.innerWidth,
      leftX: left.x, rightX: right.x, bottom: left.bottom, nextTop: right.top,
      pageOverflow: document.documentElement.scrollWidth > window.innerWidth + 2,
      fits:board.scrollWidth <= board.clientWidth + 1,
      focused:document.activeElement.dataset.compositionAction,
      suggestion:board.querySelector('.composition-insight')?.textContent };
    const before=JSON.stringify([state.cash,state.items,state.jobs,state.iid]);
    action('draft:4c');
    result.element=document.querySelector('#md #re')?.value;
    result.role=document.querySelector('#md #rr')?.value;
    result.weapon=document.querySelector('#md #rt')?.value;
    document.querySelector('#md .modal-actions button:last-child').click();
    result.unchanged=before===JSON.stringify([state.cash,state.items,state.jobs,state.iid]);
    action('close');
    result.focusRestored=document.activeElement.dataset.compositionAction;
    action('kind:weapon');
    action('user');
    result.heroFirst=board.querySelector('.composition-selection')?.textContent;
    window.runtime.S = original;
    window.selectDevelopmentTab('overview');
    return result;
  })()`);
  assert.equal(mobileRoster.count, 2);
  assert.ok(Math.abs(mobileRoster.leftX - mobileRoster.rightX) <= 2,
    'compact roster panels stack on the same left edge');
  assert.ok(mobileRoster.nextTop >= mobileRoster.bottom,
    'the roster list stacks beneath composition on phones');
  assert.equal(mobileRoster.pageOverflow, false);
  assert.equal(mobileRoster.fits,true);
  assert.equal(mobileRoster.focused,'entry:character-elements:1');
  assert.equal(mobileRoster.focusRestored,mobileRoster.focused);
  assert.match(mobileRoster.suggestion,/Ice/);
  assert.equal(mobileRoster.element,'Ice');
  assert.equal(mobileRoster.role,'Damage');
  assert.equal(mobileRoster.weapon,'Sword');
  assert.equal(mobileRoster.unchanged,true,'canceling a suggested commission never spends cash or adds work');
  assert.match(mobileRoster.heroFirst,/Hero weapons · Sword/);

  // HR Staff is a real table; it scrolls horizontally within its panel on phones.
  const staffHire = await evaluate('(() => { window.selectTrainingTab("recruitment");' +
    'window.refreshRecruitment();' +
    'const hire = [...document.querySelectorAll("button")].find(button =>' +
    'button.getAttribute("onclick")?.startsWith("recruitStaff(") && !button.disabled);' +
    'if (!hire) return false; hire.click(); window.selectTrainingTab("staff"); return true; })()');
  assert.equal(staffHire, true, 'can recruit an employee before testing HR Staff');
  const staffTable = await evaluate('(() => { const scroll = document.querySelector(".staff-table-scroll:has(.staff-employee-row)");' +
    'const table = scroll?.querySelector("table");' +
    'return { exists: !!table, headers: table?.querySelectorAll("thead th").length,' +
    'rows: table?.querySelectorAll("tr.staff-employee-row").length,' +
    'details: table?.querySelectorAll("tr.staff-training-row").length,' +
    'scrollWidth: scroll?.scrollWidth, clientWidth: scroll?.clientWidth,' +
    'pageWidth: document.documentElement.scrollWidth, viewport: innerWidth,' +
    'oldCards: document.querySelectorAll(".staff-employees-section article.workspace-panel").length }; })()');
  assert.equal(staffTable.exists, true);
  assert.equal(staffTable.headers, 9);
  assert.ok(staffTable.rows >= 1);
  assert.equal(staffTable.rows, staffTable.details);
  assert.equal(staffTable.oldCards, 0);
  assert.ok(staffTable.scrollWidth > staffTable.clientWidth, 'staff columns scroll inside their panel');
  assert.ok(staffTable.pageWidth <= staffTable.viewport + 2, 'the HR table cannot overflow the page');
  const staffPersistence = await evaluate('(() => { const el = document.querySelector(".staff-table-scroll:has(.staff-employee-row)");' +
    'el.scrollLeft = 215; document.querySelector(".staff-training-details").open = true;' +
    'const previous = el.scrollLeft; window.R(); const updated = document.querySelector(".staff-table-scroll:has(.staff-employee-row)");' +
    'return { previous, scroll: updated.scrollLeft,' +
    ' detailsOpen: document.querySelector(".staff-training-details")?.open }; })()');
  assert.ok(staffPersistence.previous > 0);
  assert.equal(staffPersistence.scroll, staffPersistence.previous, 'table horizontal scroll survives redraw');
  assert.equal(staffPersistence.detailsOpen, true, 'training row stays open after redraw');
  await mkdir('artifacts/browser-smoke', { recursive: true });
  const staffScreenshot = await send('Page.captureScreenshot',
    { format: 'png', captureBeyondViewport: false }, sessionId);
  await writeFile('artifacts/browser-smoke/mobile-staff-table.png',
    Buffer.from(staffScreenshot.data, 'base64'));

  // Studio Advisor is a persistent Teams-style floating conversation, not
  // another editor modal. Recruit a real advisor and click the existing CTA.
  const advisorRecruited = await evaluate('(() => { window.selectTrainingTab("recruitment");' +
    'const hire = [...document.querySelectorAll("button[aria-label]")].find(button =>' +
      'button.getAttribute("aria-label")?.includes(" as Game advisor") && !button.disabled);' +
    'if (!hire) return false; hire.click(); window.selectDevelopmentTab("brief");' +
    'return window.runtime.S.staff.employees.some(employee => employee.role === "advisor"); })()');
  assert.equal(advisorRecruited, true, 'recruit a Game advisor from a valid candidate');
  const advisorLimit = await evaluate(`(() => {
    window.selectTrainingTab('recruitment');
    const state = window.runtime.S;
    const available = state.staff.candidates.filter(candidate => candidate.role === 'advisor');
    const buttons = [...document.querySelectorAll('button[aria-label]')].filter(button =>
      button.getAttribute('aria-label')?.includes(' as Game advisor'));
    const cash = state.cash, count = state.staff.employees.filter(employee =>
      employee.role === 'advisor').length;
    const forced = available.length ? window.recruitStaff(available[0].id) : null;
    const result = {
      candidates: available.length, allDisabled: buttons.every(button => button.disabled),
      forcedRejected: forced === false, countBefore: count,
      countAfter: state.staff.employees.filter(employee => employee.role === 'advisor').length,
      cashUnchanged: state.cash === cash
    };
    window.selectDevelopmentTab('brief');
    return result;
  })()`);
  assert.equal(advisorLimit.candidates, 2);
  assert.equal(advisorLimit.allDisabled, true,
    'a second Game advisor cannot be recruited through the UI');
  assert.equal(advisorLimit.forcedRejected, true,
    'a forced recruitment action is also rejected by the game model');
  assert.equal(advisorLimit.countBefore, 1);
  assert.equal(advisorLimit.countAfter, 1);
  assert.equal(advisorLimit.cashUnchanged, true);
  const advisorOpened = await evaluate('(() => { const button = [...document.querySelectorAll("button")].find(el =>' +
    'el.getAttribute("onclick")?.includes("askStudioAdvisor(\'theme\'"));' +
    'if (!button) return false; button.click(); return true; })()');
  assert.equal(advisorOpened, true, 'Game concept has a working Ask advisor control');
  const initialConversation = await evaluate('({ count: window.runtime.S.advisorChat.messages.length,' +
    ' advisor: !!document.querySelector("#advisor-chat-panel .advisor-chat-message.is-advisor"),' +
    ' player: !!document.querySelector("#advisor-chat-panel .advisor-chat-message.is-player"),' +
    ' date: document.querySelector("#advisor-chat-panel .advisor-chat-date")?.textContent,' +
    ' launchButton: !!document.querySelector("#advisor-chat-fab"),' +
    ' chatWidth: document.querySelector("#advisor-chat-panel")?.getBoundingClientRect().width })');
  assert.equal(initialConversation.count, 2);
  assert.equal(initialConversation.advisor, true);
  assert.equal(initialConversation.player, true);
  assert.match(initialConversation.date, /Year 1 · Week 1/);
  assert.equal(initialConversation.launchButton, true);
  assert.ok(initialConversation.chatWidth <= 390, 'floating chat stays inside mobile viewport');
  await evaluate('document.querySelector("#advisor-chat-input").value = "What are the market trends?";' +
    'document.querySelector(".advisor-chat-send").click()');
  const followup = await evaluate('({ count: window.runtime.S.advisorChat.messages.length,' +
    ' title: window.runtime.S.advisorChat.messages.at(-1)?.title,' +
    ' typed: document.querySelector("#advisor-chat-input")?.value,' +
    ' apply: document.querySelectorAll(".advisor-chat-apply").length })');
  assert.equal(followup.count, 4);
  assert.match(followup.title, /Market outlook/);
  assert.equal(followup.typed, '', 'sending a message clears the composer');
  assert.equal(followup.apply, 0, 'a follow-up cannot apply an older editor recommendation');
  await evaluate('window.closeAdvisorChat(); window.selectTab("finance"); window.openAdvisorChat()');
  const resumed = await evaluate('({ count:document.querySelectorAll(".advisor-chat-message").length,' +
    ' date:document.querySelector(".advisor-chat-date")?.textContent,' +
    ' visible:document.querySelector("#advisor-chat-panel")?.getBoundingClientRect().height > 0,' +
    ' overflow:document.documentElement.scrollWidth > innerWidth + 2 })');
  assert.equal(resumed.count, 4, 'full advisor history is accessible from Finance');
  assert.match(resumed.date, /Year 1 · Week 1/);
  assert.equal(resumed.visible, true);
  assert.equal(resumed.overflow, false);
  const chatScreenshot = await send('Page.captureScreenshot',
    { format: 'png', captureBeyondViewport: false }, sessionId);
  await writeFile('artifacts/browser-smoke/mobile-advisor-teams-chat.png',
    Buffer.from(chatScreenshot.data, 'base64'));
  await evaluate('window.closeAdvisorChat()');

  await evaluate('Array.from(document.querySelectorAll("#nav button")).find(button => button.textContent.includes("Settings")).click()');
  await waitFor(() => evaluate('!!document.querySelector("#setting-reducedMotion")'), 'Settings on mobile');
  await send('Emulation.setEmulatedMedia',
    { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
  await evaluate('window.R()');
  assert.equal(await evaluate('document.documentElement.getAttribute("data-reduced-motion")'), 'true');
  assert.equal(await evaluate('getComputedStyle(document.querySelector("#nav button")).transitionDuration'),
    '0s', 'reduced-motion preference disables transitions');

  await mkdir('artifacts/browser-smoke', { recursive: true });
  const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, sessionId);
  await writeFile('artifacts/browser-smoke/mobile-settings.png', Buffer.from(screenshot.data, 'base64'));

  // New version workflow: Overview -> name + type -> Release Planner rings.
  await evaluate('(() => { const s = window.runtime.S; s.ph = 3; s.ui.tab = "live";' +
    'window.selectCEOTab("overview"); return true; })()');
  await waitFor(() => evaluate('!!document.querySelector(".live-overview-calendar")'),
    'Live Overview on mobile');
  const overviewCalendar = await evaluate('({combined:!!document.querySelector(".live-overview-calendar"),' +
    ' weeks:document.querySelectorAll(".live-overview-calendar [data-live-calendar-week]").length,' +
    ' eventTabs:!!document.querySelector(".live-overview-calendar [data-live-lane=events]"),' +
    ' bannerTabs:!!document.querySelector(".live-overview-calendar [data-live-lane=banners]"),' +
    ' duplicateCalendars:!!document.querySelector(".live-overview-calendar .banner-calendar, .live-overview-calendar .event-calendar-grid") })');
  assert.deepEqual(overviewCalendar, { combined:true, weeks:8, eventTabs:true,
    bannerTabs:true, duplicateCalendars:false }, 'Overview shows one combined live-service calendar');
  await evaluate('window.selectLiveTab("bugfix")');
  assert.equal(await evaluate('!!document.querySelector("[data-live-bug-fixing]")'), true,
    'dedicated Bug Fixing triage screen is accessible');
  await evaluate('window.selectCEOTab("overview")');
  await evaluate('document.querySelector("[onclick=\\"openNewLiveUpdate()\\"]").click()');
  await waitFor(() => evaluate('!!document.querySelector("#new-live-update-name")'),
    'new update naming and version series dialog');
  assert.equal(await evaluate('document.querySelector("[name=new-live-update-kind]").value'), "major");
  assert.equal(await evaluate('document.querySelector("[name=new-live-version-bump]:checked").value'), 'minor');
  assert.equal(await evaluate('document.querySelector("#new-live-version-choice").hidden'), false);
  assert.equal(await evaluate('document.querySelectorAll("[name=new-live-version-bump]").length'), 2);
  await evaluate('document.querySelector("[value=major][name=new-live-version-bump]").click()');
  assert.equal(await evaluate('document.querySelector("[name=new-live-version-bump]:checked").parentElement.querySelector("strong").textContent'), 'v2.0.0');
  await evaluate('document.querySelector("#new-live-update-name").value = "Starfall event"; window.mc(0)');
  assert.equal(await evaluate('document.querySelector("#pitch-results").textContent.includes("v2.0.0")'),true);
  await evaluate('window.mc(0)');
  await waitFor(() => evaluate('!!document.querySelector("#live-brief")'), 'CEO brief for new version');
  await evaluate('window.selectLiveTab("releases")');
  await waitFor(() => evaluate('!!document.querySelector("#live-releases") && ' +
    'document.querySelectorAll("[data-live-readiness]").length === 10'),
    'Release Planner with ten readiness rings');
  const summaryRemoved = await evaluate('({ removed: !document.querySelector("#live-releases .release-planner > .c") &&' +
    '!document.querySelector("#live-releases .release-planner .workspace-stats") &&' +
    '!document.querySelector("#live-releases .release-planner .workspace-header h2"),' +
    ' readiness: !!document.querySelector("#live-releases .live-release-readiness"),' +
    ' planCards: document.querySelectorAll("#live-releases .release-plan-grid .release-plan-card").length })');
  assert.equal(summaryRemoved.removed, true, 'the large Release Planner summary box is absent');
  assert.equal(summaryRemoved.readiness, true, 'the ten-circle readiness board is preserved');
  assert.ok(summaryRemoved.planCards > 0, 'actual release plan cards remain available');
  const readinessUi = await evaluate('({ tabs: [...document.querySelectorAll(".subnav button")].map(button => button.firstChild?.textContent.trim()),' +
    ' releaseWarning: [...document.querySelectorAll(".subnav button")].find(button => button.firstChild?.textContent.trim() === "CEO Brief")?.querySelector(".pending-design-mark")?.textContent,' +
    ' phases: [...document.querySelectorAll(".release-ring-group")].map(group => group.getAttribute("aria-label")),' +
    ' currentPhase: document.querySelector(".release-ring-group[aria-current]")?.getAttribute("aria-label"),' +
    ' rings: [...document.querySelectorAll("[data-live-readiness]")].map(node => node.dataset.liveReadiness),' +
    ' version: document.querySelector(".live-release-readiness h3")?.textContent,' +
    ' planName: window.runtime.S.releasePlans[0]?.name,' +
    ' kind: window.runtime.S.releasePlans[0]?.updateKind,' +
    ' versionBump: window.runtime.S.releasePlans[0]?.versionBump,' +
    ' pageWidth: document.documentElement.scrollWidth, windowWidth: innerWidth })');
  assert.deepEqual(readinessUi.tabs, ['CEO Brief','Release Planner','Features','Bug Fixing',
    'End-game','Roster','Cosmetics','Events','Banners','Promotion','Marketing']);
  assert.equal(readinessUi.tabs.includes('Release QA'), false, 'Release QA now lives inside Release Planner');
  assert.deepEqual(readinessUi.phases,['Pre-production','Production','Post-production']);
  assert.equal(readinessUi.currentPhase,'Pre-production');
  assert.deepEqual(readinessUi.rings, ['features','roster','cosmetics','endgame','events','promotions','bugfix','qa','banners','marketing']);
  assert.equal(readinessUi.releaseWarning, '!',
    'newly drafted release requires a CEO review and shows a red subtab warning');
  assert.match(readinessUi.version, /v2.0.0/);
  assert.equal(readinessUi.versionBump, 'major', 'selected major-version jump is saved in the release plan');
  assert.equal(readinessUi.planName, 'Starfall event');
  assert.equal(readinessUi.kind, 'major');
  assert.ok(readinessUi.pageWidth <= readinessUi.windowWidth + 2,
    'release readiness scroll stays within mobile viewport');

  // Regression: the ten production readiness cards must share one row at
  // desktop widths, instead of wrapping the Release QA ring underneath.
  await send('Emulation.setDeviceMetricsOverride',
    { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false }, sessionId);
  const desktopReadiness = await evaluate(`(() => {
    const grid = document.querySelector('#live-releases .live-release-readiness .readiness-circle-grid');
    const cards = [...grid.querySelectorAll('.readiness-circle-tile')];
    const bounds = cards.map(card => card.getBoundingClientRect());
    const gridBounds = grid.getBoundingClientRect();
    return {
      cards: cards.length,
      columns: getComputedStyle(grid).gridTemplateColumns.trim().split(/\\s+/).length,
      rows: new Set(bounds.map(rect => Math.round(rect.top))).size,
      inside: bounds.every(rect => rect.left >= gridBounds.left - 2 &&
        rect.right <= gridBounds.right + 2),
      overflow: document.documentElement.scrollWidth > innerWidth + 2
    };
  })()`);
  assert.equal(desktopReadiness.cards, 10, 'all ten readiness cards are present');
  assert.equal(desktopReadiness.columns, 10, 'desktop grid has ten equal-width columns');
  assert.equal(desktopReadiness.rows, 1, 'all ten readiness cards share a row');
  assert.equal(desktopReadiness.inside, true, 'all cards fit within their grid container');
  assert.equal(desktopReadiness.overflow, false, 'ten columns do not widen the page');
  const readinessScreenshot = await send('Page.captureScreenshot',
    { format: 'png', captureBeyondViewport: false }, sessionId);
  await writeFile('artifacts/browser-smoke/desktop-release-readiness.png',
    Buffer.from(readinessScreenshot.data, 'base64'));

  // Small screens remain responsive and keep the same ten clickable cards.
  await send('Emulation.setDeviceMetricsOverride',
    { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
  const mobileReadiness = await evaluate(`(() => {
    const grid = document.querySelector('#live-releases .live-release-readiness .readiness-circle-grid');
    const tiles=[...grid.querySelectorAll('.readiness-circle-tile')];
    return { phases:[...grid.querySelectorAll('.release-ring-group')].map(group=>group.getAttribute('aria-label')),
      inside:tiles.every(tile=>tile.getBoundingClientRect().left>=-1 && tile.getBoundingClientRect().right<=innerWidth+1),
      cards:tiles.length,
      overflow: document.documentElement.scrollWidth > innerWidth + 2 };
  })()`);
  assert.deepEqual(mobileReadiness.phases,['Pre-production','Production','Post-production']);
  assert.equal(mobileReadiness.inside,true,'all rings fit the phone without sideways scrolling');
  assert.equal(mobileReadiness.cards, 10);
  assert.equal(mobileReadiness.overflow, false);
  // New games use CEO approval. Confirmed legacy checkpoint plans remain supported.
  await evaluate('window.selectLiveTab("brief")');
  const approval = await evaluate(`(() => {
    const submit=document.querySelector('[onclick^="approveCEOReport"]');
    const buttonEnabled=!!submit&&!submit.disabled;
    if (buttonEnabled) submit.click();
    const plan=window.runtime.S.releasePlans[0];
    return {buttonEnabled,status:plan.executive.status,legacy:!!plan.majorCheckpointPlan};
  })()`);
  assert.deepEqual(approval,{buttonEnabled:true,status:'approved',legacy:false});
  await evaluate('window.selectLiveTab("releases")');
  await evaluate('document.querySelector("[data-live-readiness=events]").click()');
  assert.equal(await evaluate('!!document.querySelector("#live-events")'), true);
  assert.equal(await evaluate('!!document.querySelector(".banner-calendar")'), false,
    'event commissions are separate from banner planning');
  // Exercise the new Live Operations workflow in a real Chromium DOM:
  // grouped feature choices, draggable event scheduling, and a paid promotion.
  const overhaul = await evaluate(`(() => {
    const previous = structuredClone(window.runtime.S), state = window.runtime.S;
    try {
      state.cash = Math.max(state.cash, 1000000);
      window.selectLiveTab('features');
      const featureGroups = document.querySelectorAll('[data-feature-group]').length;
      const featureTables = document.querySelectorAll('.live-feature-catalog .feature-table').length;
      const recurringRows = [...document.querySelectorAll('[data-recurring-feature]')]
        .map(node => node.dataset.recurringFeature);
      const obsoleteFeatureDrawer = !!document.querySelector('#live-features [data-detail-key="live:new-updates"]');
      window.selectLiveTab('events');
      const calendar = !!document.querySelector('.event-calendar-grid');
      const commissioned = window.commissionUpdate('event', 'combat');
      const blockedBeforeDate = commissioned && !window.placeLiveEvent(Math.floor(state.d/7) + 1);
      const draft = (state.releasePlans || []).find(plan => ['draft','qa','ready'].includes(plan.status));
      if (draft) draft.targetWeek = Math.floor(state.d/7) + 1;
      window.selectLiveTab('events');
      window.openEventSchedule();
      const item = document.querySelector('#md .event-backlog-row .event-calendar-item');
      const target = document.querySelector('#md .event-calendar-week');
      let moved = false, eventStartWeek = null;
      if (commissioned && item && target) {
        const dt = new DataTransfer();
        item.dispatchEvent(new DragEvent('dragstart', { bubbles:true, dataTransfer:dt }));
        target.dispatchEvent(new DragEvent('dragover', { bubbles:true, dataTransfer:dt }));
        target.dispatchEvent(new DragEvent('drop', { bubbles:true, dataTransfer:dt }));
        eventStartWeek = state.updates.at(-1).eventStartWeek;
        moved = eventStartWeek === Number(target.dataset.eventCalendarWeek);
      }
      window.mc(0);
      window.selectLiveTab('promotions');
      const offers = document.querySelectorAll('[data-shop-pack]').length;
      const opening = state.cash;
      if (window.openShopDiscount('starter')) window.mc(0);
      const created = state.cash < opening;
      const promotions = state.livePromotions?.length || 0;
      return { featureGroups, featureTables, recurringRows, obsoleteFeatureDrawer,
        calendar, commissioned, blockedBeforeDate, moved, eventStartWeek, offers, created, promotions };
    } finally {
      window.runtime.S = previous;
      window.selectLiveTab('events');
    }
  })()`);
  assert.ok(overhaul.featureGroups >= 5, 'Features displays organized groups');
  assert.equal(overhaul.featureTables, 0, 'all choices are in panels without a duplicate table');
  assert.ok(overhaul.recurringRows.includes('patch') && overhaul.recurringRows.includes('chapter'),
    'legacy recurring patch and chapter are still available');
  assert.equal(overhaul.recurringRows.filter(type=>type==='feature').length,8,
    'eight new recurring gacha content packages are shown');
  assert.equal(overhaul.obsoleteFeatureDrawer,false,
    'the old Feature commission-content box has been removed');
  assert.equal(overhaul.calendar, true, 'Events displays a weekly calendar');
  assert.equal(overhaul.commissioned, true, 'general event can be commissioned');
  assert.equal(overhaul.blockedBeforeDate,true,
    'event cannot be placed while update release date has not been selected');
  assert.equal(overhaul.moved, true, 'drag/drop schedules the event in the target week');
  assert.ok(overhaul.offers >= 4, 'Promotion shows the shop catalog');
  assert.equal(overhaul.created, true, 'offer can be added to a planned version');
  assert.equal(overhaul.promotions, 1, 'promotion is stored exactly once');

  // Exercise the storefront and Live-only editor using real Chromium inputs.
  const shopFlow = await evaluate(`(() => {
    const old = structuredClone(window.runtime.S), state=window.runtime.S;
    try {
      state.ph=3;
      state.items.push({id:991,t:'4w',r:4,n:'Chrono Blade',done:1,releasePending:false});
      state.iid=Math.max(state.iid||0,991);
      window.selectLiveTab('promotions');
      const front=document.querySelector('[data-live-shop="true"]');
      const base=front?.querySelector('[data-shop-pack="starter"]');
      const originalLocked=!!base?.querySelector('.promotion-shop-lock');
      const originalNoEdit=!base?.querySelector('[onclick*="openLiveShopPackEditor"]');
      const originalDiscount=!!base?.querySelector('[onclick*="openShopDiscount"]');
      const cannotEditOriginal=!window.openLiveShopPackEditor('starter');
      const opened=window.openLiveShopPackEditor();
      const name=document.querySelector('#live-shop-pack-name');
      const price=document.querySelector('#live-shop-pack-price');
      const weapon=document.querySelector('#live-shop-reward-weaponId');
      if (name && price && weapon) {
        name.value='Browser bundle';
        price.value='5.99';
        weapon.value='991';
        document.querySelector('#live-shop-reward-materials').value='25';
      }
      const created=opened && window.saveLiveShopPackEditor();
      window.mclose();
      const pack=state.economyPacks.packs.find(pack=>pack.name==='Browser bundle');
      const editable=pack && window.openLiveShopPackEditor(pack.id);
      if (editable) {
        document.querySelector('#live-shop-pack-price').value='6.99';
      }
      const saved=editable && window.saveLiveShopPackEditor();
      window.mclose();
      window.selectLiveTab('promotions');
      const updated=state.economyPacks.packs.find(item=>item.id===pack?.id);
      const card=document.querySelector('[data-shop-pack="'+pack?.id+'"]');
      return { front:!!front, originalLocked, originalNoEdit, originalDiscount,
        cannotEditOriginal, opened, created:!!created, editable:!!editable,
        saved:!!saved, newCard:!!card, reward:updated?.rewards.weaponId,
        material:updated?.rewards.materials, newPrice:updated?.priceCents,
        cardPrice:card?.querySelector('.promotion-shop-price strong')?.textContent.trim(),
        origin:card?.dataset.packOrigin };
    } finally {
      window.runtime.S=old;
      window.mclose();
      window.selectLiveTab('events');
    }
  })()`);
  assert.equal(shopFlow.front,true,'shopfront replaces the old list-only Promotions UI');
  assert.equal(shopFlow.originalLocked,true,'Development pack is visibly locked');
  assert.equal(shopFlow.originalNoEdit,true,'Development pack has no Edit button');
  assert.equal(shopFlow.originalDiscount,true,'Development pack still offers timed discounts');
  assert.equal(shopFlow.cannotEditOriginal,true,'browser editing action enforces model lock');
  assert.equal(shopFlow.opened,true);
  assert.equal(shopFlow.created,true,'pack can be created from a real modal');
  assert.equal(shopFlow.editable,true);
  assert.equal(shopFlow.saved,true,'Live-created pack can be edited');
  assert.equal(shopFlow.newCard,true);
  assert.equal(shopFlow.origin,'live');
  assert.equal(shopFlow.reward,991,'released weapon is saved in the pack');
  assert.equal(shopFlow.material,25,'upgrade items are saved in the pack');
  assert.equal(shopFlow.newPrice,699);
  assert.equal(shopFlow.cardPrice,'$6.99');

  const liveRosterCircles = await evaluate(`(() => {
    const old = structuredClone(window.runtime.S),state = window.runtime.S;
    try {
      state.ph = 3;
      state.framework = {
        roles: ['Damage','Support','Healer'],
        elements: ['Flame','Tide','Gale'],
        types: ['Sword','Bow','Spear'], functions: ['Damage','Energy']
      };
      state.items = [
        {id:10,t:'4c',r:4,n:'Nova',e:'✦',done:1,role:'Damage',element:'Flame',type:'Sword'},
        {id:11,t:'5c',r:5,n:'Tidekeeper',e:'✦',done:1,role:'Healer',element:'Tide',type:'Bow'},
        {id:12,t:'4w',r:4,n:'Vanguard',e:'⚔',done:1,role:'Damage',type:'Sword'},
        {id:13,t:'5w',r:5,n:'Future',e:'⚔',done:1,releasePending:true,role:'Energy',type:'Bow'}
      ];
      state.iid = 13;
      window.selectLiveTab('roster');
      const panel=document.querySelector('#live-roster [data-live-roster-composition="current"]');
      const item=panel?.querySelector('[data-live-roster-category="character-elements"][data-live-roster-value="Gale"]');
      const released=panel?.querySelector('[data-live-roster-rarity="4c"] .live-roster-count-circle');
      const click = key => panel.querySelector('[data-composition-action="'+key+'"]').click();
      const result = {
        panel:!!panel,
        rarity:panel.querySelectorAll('[data-live-roster-rarity]').length,
        groups:panel.querySelectorAll('[data-live-roster-dimension]').length,
        rings:panel.querySelectorAll('.live-roster-count-circle').length,
        missing:item.querySelector('.live-roster-count-circle').dataset.liveRosterCount,
        released:released.dataset.liveRosterCount,
        ringShape:getComputedStyle(released).borderRadius,
        forecast:panel.querySelector('.composition-forecast').textContent,
        fits:panel.scrollWidth <= panel.clientWidth+1
      };
      click('rarity:4c');
      result.nova=!!panel.querySelector('.composition-members [onclick="rosterDetails(10)"] .art-hero');
      click('filter:gap');
      result.gaps=[...panel.querySelectorAll('[data-live-roster-value]')].map(el=>el.dataset.liveRosterValue);
      click('kind:weapon');
      result.rarity+=panel.querySelectorAll('[data-live-roster-rarity]').length;
      result.groups+=panel.querySelectorAll('[data-live-roster-dimension]').length;
      result.queued=panel.querySelector('[data-live-roster-rarity="5w"] .live-roster-count-queued').textContent;
      click('filter:upcoming');
      result.upcoming=[...panel.querySelectorAll('[data-live-roster-value]')].map(el=>el.dataset.liveRosterValue);
      click('entry:weapon-functions:1');
      result.held=panel.querySelector('.composition-members')?.textContent;
      const game=state.g;
      state.g={...game,n:'Second title'};
      window.R({persist:false});
      const selected=()=>document.querySelector('#live-roster .roster-composition-stats [aria-pressed="true"]').dataset.compositionAction;
      result.separate=selected();
      state.g=game;
      window.R({persist:false});
      result.restored=selected();
      result.stillHeld=document.querySelector('#live-roster .composition-members')?.textContent;
      return result;
    } finally {
      window.runtime.S = old;
      window.selectLiveTab('events');
    }
  })()`);
  assert.equal(liveRosterCircles.panel,true);
  assert.equal(liveRosterCircles.rarity,4);
  assert.equal(liveRosterCircles.groups,5);
  assert.ok(liveRosterCircles.rings >= 10,'released-count circles appear for each category');
  assert.equal(liveRosterCircles.missing,'0','missing element appears as a zero-count circle');
  assert.equal(liveRosterCircles.released,'1');
  assert.equal(liveRosterCircles.queued,'+1 upcoming','unpublished weapon counted separately');
  assert.equal(liveRosterCircles.ringShape,'50%','category counts render as circles');
  assert.match(liveRosterCircles.forecast,/with upcoming/);
  assert.equal(liveRosterCircles.fits,true);
  assert.equal(liveRosterCircles.nova,true);
  assert.deepEqual(liveRosterCircles.gaps,['Support','Gale','Spear']);
  assert.deepEqual(liveRosterCircles.upcoming,['Energy','Bow']);
  assert.match(liveRosterCircles.held,/Future.*Awaiting release/);
  assert.equal(liveRosterCircles.separate,'kind:character');
  assert.equal(liveRosterCircles.restored,'kind:weapon');
  assert.equal(liveRosterCircles.stillHeld,liveRosterCircles.held);

  // Use the actual collection controls and modal at both common viewport widths.
  for (const width of [1440,390]) {
    await send('Emulation.setDeviceMetricsOverride',
      {width,height:width===390?844:900,deviceScaleFactor:1,mobile:width===390},sessionId);
    const gallery=await evaluate(`(() => {
      const old=window.runtime.S,state=window.runtime.S=structuredClone(old);
      try {
        state.ph=3;
        state.settings.appearance=innerWidth<600?'light':'dark';
        const hero={id:1,t:'5c',r:5,n:'Étoile',done:1,role:'Damage',element:'Fire',type:'Sword',bannerTier:'limited',pw:95};
        state.items=[hero,
          {id:2,t:'5w',r:5,n:'Emberfall',done:1,type:'Sword',role:'Power',signatureCharacterId:1},
          {id:3,t:'4w',r:4,n:'Held',done:1,type:'Bow',releasePending:true},
          ...Array.from({length:42},(_,i)=>({id:4+i,t:'4c',r:4,n:'Warden '+i,done:1,role:'Support',element:'Water',type:'Bow'}))];
        state.iid=45;
        window.selectLiveTab('roster');
        const root=()=>document.querySelector('#released-roster');
        const key=k=>document.querySelector('[data-gallery-key="'+k+'"]');
        const choose=(k,value)=>{
          const input=key(k);
          input.value=value;
          input.dispatchEvent(new Event(k==='query'?'input':'change',{bubbles:true}));
        };
        key('jump').click();
        const result={firstPage:root().querySelectorAll('.collection-card').length,
          fits:root().scrollWidth<=root().clientWidth+1};
        key('more').click();
        result.fullPage=root().querySelectorAll('.collection-card').length;
        key('filters').click();
        choose('element','Fire');
        choose('signature','paired');
        choose('group','role');
        key('rarity:5').click();
        key('query').focus();
        choose('query','etoile ember');
        key('query').setSelectionRange(3,3);
        window.R({persist:false});
        result.search=key('query').value;
        result.caret=document.activeElement===key('query') && key('query').selectionStart===3;
        result.found=root().querySelectorAll('.collection-card').length;
        result.group=root().querySelector('.collection-group h4')?.textContent;
        const art=key('member:1').querySelector('.collection-art > .art-hero');
        result.art=art.offsetWidth>80 && getComputedStyle(art,'::before').backgroundImage.includes('heroes.webp');
        result.filtersFit=root().scrollWidth<=root().clientWidth+1;
        key('member:1').click();
        const dialog=()=>document.querySelector('#md .collection-dialog');
        result.hero=dialog().querySelector('[data-profile-id="1"] .profile-art .art-hero')!==null;
        result.profileFits=dialog().scrollWidth<=dialog().clientWidth+1;
        dialog().querySelector('[data-profile-link="2"]').click();
        result.weapon=dialog().querySelector('[data-profile-id="2"] .profile-art .art-weapon')!==null;
        dialog().querySelector('[data-profile-link="1"]').click();
        dialog().querySelector('.profile-close').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
        result.returned=document.querySelector('#md').hidden && document.activeElement===key('member:1');
        key('kind:weapons').click();
        result.weapons=[...root().querySelectorAll('.collection-card')].map(card=>card.dataset.galleryKey);
        choose('query','No matches here');
        result.empty=!!key('clear');
        key('clear').click();
        key('kind:characters').click();
        result.retained=key('query').value;
        const game=state.g;
        state.g={...game,n:'Other title'};
        window.R({persist:false});
        result.otherTitle=key('query').value;
        state.g=game;
        window.R({persist:false});
        result.originalTitle=key('query').value;
        key('reset').click();
        result.reset=key('query').value==='' && key('rarity:').getAttribute('aria-pressed')==='true';
        return result;
      } finally {
        if (window.runtime.modalOpen) window.mclose();
        window.runtime.S=old;
        window.selectLiveTab('events');
      }
    })()`);
    assert.deepEqual(gallery,{firstPage:36,fullPage:43,fits:true,search:'etoile ember',caret:true,found:1,
      group:'Damage 1',art:true,filtersFit:true,hero:true,profileFits:true,weapon:true,returned:true,
      weapons:['member:2'],empty:true,retained:'etoile ember',otherTitle:'',originalTitle:'etoile ember',reset:true},
      'released collection at '+width+'px · '+JSON.stringify(gallery));
  }

  await evaluate('window.selectLiveTab("banners")');
  assert.equal(await evaluate('!!document.querySelector("#live-banners")'), true);
  assert.equal(await evaluate('!!document.querySelector(".banner-calendar")'), true,
    'the standalone Banners tab retains the weekly calendar');
  await evaluate('window.selectLiveTab("releases")');
  const projectScreenshot = await send('Page.captureScreenshot',
    { format: 'png', captureBeyondViewport: false }, sessionId);
  await writeFile('artifacts/browser-smoke/mobile-release-readiness.png',
    Buffer.from(projectScreenshot.data, 'base64'));

  // Check animation behavior in a real browser. A re-render must not replay the intro.
  await send('Emulation.setEmulatedMedia',
    { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }, sessionId);
  const motionIntro = await evaluate('(() => { window.setSpeed(0); const s = window.runtime.S; ' +
    's.settings.reducedMotion = false; s.hist = [{ mau: 1000, rev: 500 },' +
    '{ mau: 2000, rev: 800 }, { mau: 3000, rev: 1200 }];' +
    'window.selectCEOTab("performance"); return {' +
    ' entered: document.querySelector("#main").classList.contains("motion-view-enter"),' +
    ' bars: [...document.querySelectorAll("[data-motion-chart]")].length,' +
    ' firstKey: document.querySelector("[data-motion-axis=width]")?.dataset.motionChart }; })()');
  assert.equal(motionIntro.entered, true, 'changing pages triggers the gentle entrance');
  const balanceOverview = await evaluate(`(() => {
    const text=document.querySelector('[data-live-operations-health="true"]')?.textContent||'';
    const pulse=document.querySelector('[data-simulation-pulse="true"]');
    return {value:text.includes('Shop value'),fatigue:text.includes('Promotion fatigue'),
      fee:text.includes('Distribution fees'),span:text.includes('in the last 24 weeks'),
      pulse:!!pulse,players:pulse?.textContent?.includes('Player movement'),
      cash:pulse?.textContent?.includes('Cash reserve'),
      hype:pulse?.textContent?.includes('Public hype'),
      action:!!pulse?.querySelector('.live-alert button'),
      pageWidth:document.documentElement.scrollWidth,viewport:innerWidth};
  })()`);
  assert.equal(balanceOverview.value,true,'the shop-value signal appears in Live Overview');
  assert.equal(balanceOverview.fatigue,true,'repeat-discount fatigue is visible');
  assert.equal(balanceOverview.fee,true,'distribution fees are not hidden from players');
  assert.equal(balanceOverview.span,true,'release fatigue names its recent scoring window');
  assert.equal(balanceOverview.pulse,true,'the studio check-in appears in Live Overview');
  assert.equal(balanceOverview.players,true,'player movement appears in the studio check-in');
  assert.equal(balanceOverview.cash,true,'the studio check-in explains cash reserves');
  assert.equal(balanceOverview.hype,true,'public hype is visible beside financial risk');
  assert.equal(balanceOverview.action,true,'at least one next-action button is usable');
  assert.ok(balanceOverview.pageWidth<=balanceOverview.viewport+2,
    'extra sustainability metrics do not create horizontal mobile overflow');
  assert.ok(motionIntro.bars >= 5, 'performance gauges expose motion data');
  assert.match(motionIntro.firstKey, /live:overview:/);
  await waitFor(() => evaluate('document.querySelector("[data-motion-axis=width]")?.style.width.endsWith("%")'),
    'live chart values animate to their real heights');
  const settledWidth = await evaluate('document.querySelector("[data-motion-axis=width]").style.width');
  const rerenderMotion = await evaluate('(() => { window.R(); return {' +
    ' entered: document.querySelector("#main").classList.contains("motion-view-enter"),' +
    ' height: document.querySelector("[data-motion-axis=width]")?.style.width,' +
    ' uniqueKeys: new Set([...document.querySelectorAll("[data-motion-axis=width]")].map(el => el.dataset.motionChart)).size }; })()');
  assert.equal(rerenderMotion.uniqueKeys, motionIntro.bars, 'performance gauges need separate stable animation IDs');
  assert.equal(rerenderMotion.entered, false, 'regular simulation redraws do not replay page entrances');
  assert.equal(rerenderMotion.height, settledWidth, 'an unchanged chart does not restart at zero');
  const reducedChart = await evaluate('(() => { window.runtime.S.settings.reducedMotion = true;' +
    'window.selectLiveTab("releases");window.selectCEOTab("performance"); return {' +
    ' entered: document.querySelector("#main").classList.contains("motion-view-enter"),' +
    ' chartTransition: getComputedStyle(document.querySelector("[data-motion-chart]")).transitionDuration,' +
    ' rootFlag: document.documentElement.getAttribute("data-reduced-motion") }; })()');
  assert.equal(reducedChart.entered, false);
  assert.equal(reducedChart.chartTransition, '0s', 'the in-game Reduce motion setting disables chart tweens');
  assert.equal(reducedChart.rootFlag, 'true');
  await evaluate('window.runtime.S.settings.reducedMotion = false; window.selectMarketTab("ranking")');
  assert.equal(await evaluate('!!document.querySelector(`[data-motion-chart^="market:rank:"]`)'),
    true, 'market leaderboard bars expose motion data');
  await evaluate('window.selectMarketTab("trends")');
  assert.equal(await evaluate('!!document.querySelector(`[data-motion-chart="market:audience-fit"]`)'),
    true, 'audience fit chart exposes motion data');
  const marketPressure = await evaluate('(() => { const s = window.runtime.S;' +
    's.market.shareHistory = [{day:0,share:2,player:10000,rivalTotal:490000},' +
    '{day:1,share:3,player:15000,rivalTotal:485000}];' +
    'window.selectMarketTab("ranking"); const font = getComputedStyle(document.body).fontFamily;' +
    'return {share:!!document.querySelector(".market-share-panel"),' +
    'chart:!!document.querySelector(".market-share-line"),font,' +
    'fredoka:font.includes("Fredoka")}; })()');
  assert.equal(marketPressure.share, true, 'Market Ranking shows simulated audience share');
  assert.equal(marketPressure.chart, true, 'saved daily history produces a share trend line');
  assert.equal(marketPressure.fredoka, false, 'the former rounded Fredoka font is no longer used');
  assert.match(marketPressure.font, /Inter|SF Pro|apple-system|Segoe UI/);
  await evaluate('window.selectMarketTab("banners")');
  const rivalCalendar = await evaluate('({heading:document.querySelector(".market-rival-banners h3")?.textContent,' +
    'rows:document.querySelectorAll(".market-rival-banner").length,' +
    'selected:document.querySelector(".subnav .on")?.textContent,' +
    'scroll:document.documentElement.scrollWidth, viewport:innerWidth})');
  assert.equal(rivalCalendar.heading, 'Competing banner schedules');
  assert.equal(rivalCalendar.selected, 'Rival banners');
  assert.ok(rivalCalendar.rows > 0, 'the simulated rival banner schedule contains campaigns');
  assert.ok(rivalCalendar.scroll <= rivalCalendar.viewport + 2,
    'rival calendar stays inside the mobile page');
  await evaluate('window.selectMarketTab("trends")');
  assert.equal(await evaluate('!!document.querySelector(".market-competition-panel")'),
    true, 'Market trends expose real competitive pressure and response guidance');

  // Real browser layout check for the new horizontally scrollable schedule.
  // The data is deliberately synthetic and does not alter game production rules.
  await evaluate('(() => { const s = window.runtime.S; s.ph = 3; s.d = 70;' +
    's.items = [{id:1,t:"5c",r:5,n:"Celestial Hero",e:"✦",done:1,bannerTier:"special"},' +
    '{id:2,t:"5w",r:5,n:"Moon Sword",e:"⚔️",done:1}];' +
    's.bans = [{id:5,kind:"limited",name:"Past festival",pool:[1],item:1,s:1,w:2,rate:.8},' +
    '{id:6,kind:"standard",name:"Permanent pool",pool:[1],item:1,s:1,w:null,rate:.8},' +
    '{id:7,kind:"limited",name:"Current hero",pool:[1],item:1,s:17,w:5,rate:.8},' +
    '{id:8,kind:"weapon",name:"Future blade",pool:[2],item:2,s:24,w:3,rate:.8}];' +
    's.bid = 8;' +
    's.releasePlans = [{id:99,status:"ready",name:"Next version",notes:"",contentKeys:["u:1"],' +
    'bannerIds:[],bannerOffsets:{},qa:{status:"passed",need:8,signature:"u:1"},targetWeek:17,createdDay:70,bannerChoice:true}];' +
    's.releasePlanId=99;s.bans.find(b=>b.id===7).planningPlanId=99;' +
    's.bans.find(b=>b.id===8).planningPlanId=99;' +
    's.ui.tab = "live"; s.ui.liveTab = "banners"; window.runtime.tab = "live"; window.R(); return true; })()');
  await waitFor(() => evaluate('document.querySelectorAll(".banner-timeline-lane").length > 0'),
    'weekly banner timeline on mobile');
  assert.equal(await evaluate('!!document.querySelector(".banner-timeline-block .character-banner-tier.is-special")'),
    true, 'banner cards visibly identify Special characters in a real browser');
  await evaluate('window.selectFinanceTab("analytics")');
  const financeFeaturedNames = await evaluate('({' +
    'limited: document.querySelector(\'[data-finance-banner-id="7"] strong\')?.textContent,' +
    'weapon: document.querySelector(\'[data-finance-banner-id="8"] strong\')?.textContent,' +
    'standard: document.querySelector(\'[data-finance-banner-id="6"] strong\')?.textContent' +
    '})');
  assert.deepEqual(financeFeaturedNames, {
    limited: 'Current hero · Celestial Hero',
    weapon: 'Future blade · Moon Sword',
    standard: 'Permanent pool'
  }, 'Finance report includes featured characters/weapons but keeps Standard banner labels');
  await evaluate('window.selectLiveTab("banners")');
  const compactPlanner = await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('#banner-studio button')];
    const calendar = document.querySelector('#main .banner-calendar');
    const result = {
      actions: buttons.map(b => b.querySelector('span')?.textContent),
      readOnly: !document.querySelector('#main :is(.banner-new-planner,.banner-draft-shelf,.banner-timeline-card-action,.banner-timeline-drop,.design-impact,.banner-demand-panel)'),
      history: calendar.nextElementSibling.matches('.banner-history')
    };
    buttons[2].click();
    result.reruns = !!document.querySelector('#md:not([hidden]) .banner-rerun-actions');
    document.querySelector('#md .modal-actions button').click();
    return result;
  })()`);
  assert.deepEqual(compactPlanner, {actions:['Create','Schedule','Rerun'],readOnly:true,history:true,reruns:true});
  const bannerLayout = await evaluate('({ width: window.innerWidth,' +
    ' pageWidth: document.documentElement.scrollWidth,' +
    ' scrollerWidth: document.querySelector(".banner-timeline-scroll").clientWidth,' +
    ' timelineWidth: document.querySelector(".banner-timeline-scroll").scrollWidth,' +
    ' weeks: document.querySelectorAll(".banner-timeline-week").length,' +
    ' lanes: document.querySelectorAll(".banner-timeline-lane").length,' +
    ' hasCurrent: [...document.querySelectorAll("[data-banner-timeline-id]")].some(node => node.dataset.bannerTimelineId === "7"),' +
    ' hasPastOnTimeline: [...document.querySelectorAll("[data-banner-timeline-id]")].some(node => node.dataset.bannerTimelineId === "5"),' +
    ' hasPastInHistory: [...document.querySelectorAll("[data-banner-history-id]")].some(node => node.dataset.bannerHistoryId === "5") })');
  assert.equal(bannerLayout.weeks, 6);
  assert.equal(bannerLayout.lanes, 6);
  assert.equal(bannerLayout.hasCurrent, true);
  assert.equal(bannerLayout.hasPastOnTimeline, false);
  assert.equal(bannerLayout.hasPastInHistory, true, 'earlier versions remain available in the game history');
  assert.ok(bannerLayout.timelineWidth > bannerLayout.scrollerWidth,
    'weekly columns should scroll inside the mobile banner calendar');
  assert.ok(bannerLayout.pageWidth <= bannerLayout.width + 2,
    'the full page must not overflow horizontally when week columns scroll internally');
  const inlineControls = await evaluate('(() => { const card = [...document.querySelectorAll("[data-banner-timeline-id]")].find(node => node.dataset.bannerTimelineId === "7");' +
    'return { found: !!card, edit: !!card?.querySelector(".banner-timeline-card-action"),' +
    'remove: !!card?.querySelector(".banner-timeline-card-action.is-remove"), details: !!document.querySelector("#banner-current-details") }; })()');
  assert.equal(inlineControls.found, true);
  assert.equal(inlineControls.edit, false);
  assert.equal(inlineControls.remove, false);
  assert.equal(inlineControls.details, false, 'duplicate upcoming details panel is removed');
  await evaluate('document.querySelector(".banner-history > summary").click()');
  assert.equal(await evaluate('document.querySelector(".banner-history").open'), true,
    'finished banners are accessible in expandable history');
  assert.equal(await evaluate('window.moveBannerCalendar(1)'), true);
  assert.equal(await evaluate('document.querySelector(".banner-timeline-controls b").textContent'), 'Weeks 18–23');
  assert.equal(await evaluate('window.jumpToNextBanner()'), true);
  assert.equal(await evaluate('document.querySelector(".banner-timeline-controls b").textContent'), 'Weeks 24–29');
  assert.equal(await evaluate('window.resetBannerCalendar()'), true);
  await evaluate('document.querySelector(".banner-calendar").scrollIntoView({block:"start",behavior:"instant"})');
  const bannerShot = await send('Page.captureScreenshot',
    { format: 'png', captureBeyondViewport: false }, sessionId);
  await writeFile('artifacts/browser-smoke/mobile-banner-calendar.png', Buffer.from(bannerShot.data, 'base64'));

  // Two parallel placements, including one narrow week. Keep test data out of the real save.
  for (const width of [1440, 390]) {
    await send('Emulation.setDeviceMetricsOverride',
      { width, height: width === 390 ? 844 : 900, deviceScaleFactor: 1, mobile: width === 390 }, sessionId);
    const poster = await evaluate(`(async () => {
      const old = window.runtime.S, state = window.runtime.S = structuredClone(old);
      try {
        state.settings.appearance = innerWidth < 600 ? 'light' : 'dark';
        state.items.push(...['Ember', 'Sol & Luna', 'Tide'].map((n, i) => ({ id:i+3, t:'4c', r:4, n, done:1 })),
          { id:6, t:'5c', r:5, n:'Nova', done:1, bannerTier:'special' });
        // Use a completed QA job so this fixture genuinely has permission to schedule.
        const {completeReleaseContent,startReleaseQA,completeReleaseQA} = await import('./src/release-planning.js');
        const {finishReleaseQATest} = await import('./src/quality.js');
        const [plan] = state.releasePlans;
        plan.status = 'draft';
        plan.qa = {status:'idle', need:10};
        state.releaseContent = {};
        state.updates = [{id:1,type:'patch',name:'Test patch',bonus:3,done:false}];
        state.jobs = {'u:1':{need:10,prog:10,roles:['eng'],lb:'Test patch',designGroup:'update:patch',releaseManaged:true}};
        if (!completeReleaseContent(state,'u:1',state.jobs['u:1'])) throw Error('Could not prepare content');
        const qa = startReleaseQA(state,plan.id);
        if (!qa.ok) throw Error(qa.error);
        const job = state.jobs['releaseqa:' + plan.id];
        job.prog = job.need;
        finishReleaseQATest(state,plan.id,{roll:1});
        const completed = completeReleaseQA(state,plan.id);
        if (!completed.ok) throw Error(completed.error);
        const first = state.bans.find(b => b.id === 7);
        first.pool = [3, 1, 4, 5];
        state.bans.push({ ...first, id:9, pool:[6,5,4,3], item:6, name:'Starfall', w:1, slot:1 });
        window.R({persist:false});
        document.querySelector('#banner-studio [onclick="openBannerSchedule()"]').click();
        const root = document.querySelector('#md #banner-showcase');
        const lead = root.querySelector('.banner-key-art .art-r5');
        const image = new Image();
        image.src = getComputedStyle(lead, '::before').backgroundImage.slice(5, -2);
        await image.decode();
        const rect = node => node.getBoundingClientRect();
        const cast = [...root.querySelectorAll('.banner-companion .art-r4')];
        const narrow = document.querySelector('#md [data-banner-timeline-id="9"]');
        const result = {
          art: image.src.endsWith('banner-heroes.webp') && image.naturalWidth >= 1000,
          lead: root.querySelector('.banner-draft-featured').textContent,
          stars: cast.length,
          scale: cast.every(node => rect(node).width > 30 && rect(lead).width > 2 * rect(node).width),
          fits: root.scrollWidth <= root.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 2,
          week: narrow.querySelectorAll('.banner-mini .art-r4').length === 3 &&
            rect(narrow.querySelector('.banner-mini')).bottom <= rect(narrow.querySelector('.banner-timeline-card-actions')).top + 1
        };
        root.querySelector('[aria-label="Next banner"]').click();
        result.next = root.querySelector('.banner-draft-featured').textContent;
        result.focus = document.activeElement === root.querySelector('[aria-label="Next banner"]');
        document.querySelector('#md [data-banner-timeline-id="7"]').click();
        result.restored = root.querySelector('.banner-draft-featured').textContent;
        return result;
      } finally {
        window.mc(0);
        window.runtime.S = old;
        window.R({persist:false});
      }
    })()`);
    assert.deepEqual(poster, { art:true, lead:'Celestial Hero', stars:3, scale:true, fits:true, week:true,
      next:'Nova', focus:true, restored:'Celestial Hero' }, 'Banner Studio at ' + width + 'px · ' + JSON.stringify(poster));
  }

  // Navigate through the actual R&D subtabs on both layouts, including a redraw mid-search.
  for (const width of [1440, 390]) {
    await send('Emulation.setDeviceMetricsOverride',
      { width, height: width === 390 ? 844 : 900, deviceScaleFactor: 1, mobile: width === 390 }, sessionId);
    const lab = await evaluate(`(async () => {
      const old = window.runtime.S, state = window.runtime.S = structuredClone(old);
      try {
        state.settings.appearance = innerWidth < 600 ? 'light' : 'dark';
        state.items.push(...['Ember','Sol','Tide'].map((n,i) => ({ id:i+3, t:'4c', r:4, n, done:1 })));
        state.bans.find(b => b.id === 5).pool = [1,3,4,5];
        state.bans.push({ id:11, kind:'weapon', name:'Nightfall', pool:[2], item:2, s:6, w:2, rate:.8, rerun:true });
        state.items[0].type = state.items[1].type = 'Sword';
        state.items[1].signatureCharacterId = 1;
        state.gachaPulls = {byBanner:{11:{id:11,revenue:900},5:{id:5,revenue:450}}};
        window.selectDepartment('development');
        const open = tab => [...document.querySelectorAll('.department-workspace-subnav button')]
          .find(button => button.textContent.includes(tab)).click();
        open('Released roster');
        const roster = document.querySelector('#released-roster');
        const result = {
          standalone: !roster.querySelector('[data-gallery-key="top"]') && !document.querySelector('.development-roster-list'),
          characters: roster.querySelectorAll('.collection-card').length,
          fitsRoster: roster.scrollWidth <= roster.clientWidth + 1
        };
        const credits = state.cash;
        const card = () => document.querySelector('#released-roster [data-gallery-key="member:1"]');
        card().click();
        const picker = () => document.querySelector('#md .portrait-picker');
        const expand = () => new Promise(resolve => {
          const node = picker();
          node.addEventListener('toggle',resolve,{once:true});
          node.querySelector('summary').click();
        });
        await expand();
        const packs = [...picker().querySelectorAll('[data-portrait-pack]')].map(b => b.dataset.portraitPack);
        result.packs = packs;
        result.loaded = [];
        for (const pack of packs.slice(1)) {
          picker().querySelector('[data-portrait-pack="' + pack + '"]').click();
          const tiles = picker().querySelectorAll('[data-portrait-id]');
          tiles[5].click();
          const preview = picker().querySelector('.portrait-feature .item-art');
          const image = new Image();
          image.src = getComputedStyle(preview,'::before').backgroundImage.slice(5,-2);
          await image.decode();
          if (image.src.endsWith('portraits-' + pack + '.webp') && image.naturalWidth >= 1000 &&
              tiles.length === 16 && preview.offsetHeight >= 64) result.loaded.push(pack);
        }
        result.pickerFits = picker().scrollWidth <= picker().clientWidth + 1;
        picker().querySelector('[data-portrait-action="cancel"]').click();
        result.canceled = !state.items[0].portraitId;
        const last = picker();
        if (last.querySelector('.portrait-options'))
          await new Promise(resolve => last.addEventListener('toggle',resolve,{once:true}));
        await expand();
        picker().querySelector('[data-portrait-pack="urban"]').click();
        picker().querySelector('[data-portrait-id="urban:5"]').click();
        picker().querySelector('[data-portrait-action="apply"]').click();
        result.applied = state.items[0].portraitId === 'urban:5' && state.cash === credits &&
          !!document.querySelector('#md .profile-art [data-art-pack="urban"]');
        document.querySelector('#md .profile-close').click();
        result.card = !!card().querySelector('[data-art-pack="urban"]');
        open('Released banners');
        const archive = () => document.querySelector('#released-banners');
        const keyArt = archive().querySelector('.banner-key-art [data-art-pack="urban"]');
        result.banner = !!keyArt && getComputedStyle(keyArt,'::before').backgroundImage.includes('portraits-urban.webp');
        result.ids = [...archive().querySelectorAll('[data-released-banner]')].map(card => card.dataset.releasedBanner);
        result.fitsArchive = archive().scrollWidth <= archive().clientWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth + 2;
        const control = key => archive().querySelector('[data-gallery-key="' + key + '"]');
        control('tab:all').dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));
        result.past = control('tab:ended').getAttribute('aria-selected') === 'true' &&
          document.activeElement === control('tab:ended') && archive().querySelectorAll('.archive-banner').length === 2;
        control('reruns').click();
        result.reruns = archive().querySelectorAll('table .archive-banner').length;
        control('run:11').click();
        control('member:2').click();
        await expand();
        result.classicWeapons = picker().querySelectorAll('[data-portrait-id]').length;
        result.weaponPacks = [];
        for (const pack of packs.slice(1)) {
          picker().querySelector('[data-portrait-pack="' + pack + '"]').click();
          const tiles = picker().querySelectorAll('[data-portrait-id]');
          tiles[15].click();
          const preview = picker().querySelector('.portrait-feature .art-weapon');
          const image = new Image();
          image.src = getComputedStyle(preview,'::before').backgroundImage.slice(5,-2);
          await image.decode();
          if (image.src.endsWith('weapons-' + pack + '.webp') && image.naturalWidth >= 1000 &&
              tiles.length === 16 && preview.offsetHeight >= 64 &&
              picker().scrollWidth <= picker().clientWidth + 1) result.weaponPacks.push(pack);
        }
        picker().querySelector('[data-portrait-action="cancel"]').click();
        result.weaponCancel = !state.items[1].weaponArtId;
        const prevWeapon = picker();
        if (prevWeapon.querySelector('.portrait-options'))
          await new Promise(resolve => prevWeapon.addEventListener('toggle',resolve,{once:true}));
        await expand();
        picker().querySelector('[data-portrait-pack="space"]').click();
        picker().querySelector('[data-portrait-id="space:2"]').click();
        picker().querySelector('[data-portrait-action="apply"]').click();
        result.weaponArt = state.items[1].weaponArtId === 'space:2' && state.items[1].type === 'Sword' &&
          state.items[1].signatureCharacterId === 1 && state.cash === credits &&
          !!document.querySelector('#md .profile-art .art-weapon[data-art-pack="space"]');
        document.querySelector('#md .profile-close').click();
        result.weaponReturn = document.activeElement === control('member:2') &&
          !!archive().querySelector('.archive-weapon .art-weapon[data-art-pack="space"]') &&
          archive().scrollWidth <= archive().clientWidth + 1;
        control('reruns').click();
        control('tab:all').click();
        control('sort').value = 'sales';
        control('sort').dispatchEvent(new Event('change',{bubbles:true}));
        result.sales = archive().querySelector('.archive-banner').dataset.releasedBanner;
        const input = archive().querySelector('input[type="search"]');
        input.focus();
        input.value = 'Ember';
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.setSelectionRange(2,2);
        window.R({persist:false});
        result.search = document.activeElement === archive().querySelector('input') &&
          document.activeElement.value === 'Ember' && document.activeElement.selectionStart === 2;
        control('run:5').click();
        result.cast = archive().querySelectorAll('.banner-companion').length;
        result.expandedFits = archive().scrollWidth <= archive().clientWidth + 1;
        result.matches = archive().querySelectorAll('.archive-banner').length;
        open('Research');
        result.research = !!document.querySelector('[data-department-subtab="research"]');
        open('Released banners');
        result.retained = archive().querySelector('input').value;
        return result;
      } finally {
        window.runtime.S = old;
        window.runtime.tab = old.ui.tab;
        window.R({persist:false});
      }
    })()`);
    assert.deepEqual(lab, { standalone:true, characters:4, fitsRoster:true, ids:['6','11','5'], fitsArchive:true,
      past:true, reruns:1, classicWeapons:9, weaponPacks:['fantasy','space','urban','dark-fantasy'],
      weaponCancel:true, weaponArt:true, weaponReturn:true, sales:'11', expandedFits:true,
      packs:['classic','fantasy','space','urban','dark-fantasy'], loaded:['fantasy','space','urban','dark-fantasy'],
      pickerFits:true, canceled:true, applied:true, card:true, banner:true,
      search:true, cast:3, matches:1, research:true, retained:'Ember' }, 'R&D collections at ' + width + 'px · ' + JSON.stringify(lab));
  }

  // Choose cosmetic art independently on a standalone weapon and a paired commission.
  const equipment = await evaluate(`(async () => {
    const old = window.runtime.S, state = window.runtime.S = structuredClone(old);
    try {
      state.ph = 1;
      state.cash = 5000000;
      state.items = [];
      state.bans = [];
      state.iid = 0;
      state.framework = {elements:['Fire'],roles:['Damage'],types:['Sword'],functions:['Power']};
      const setArt = async (kind,pack,index) => {
        const picker = document.querySelector('#md .portrait-picker[data-art-kind="' + kind + '"]');
        await new Promise(resolve => {
          picker.addEventListener('toggle',resolve,{once:true});
          picker.querySelector('summary').click();
        });
        picker.querySelector('[data-portrait-pack="' + pack + '"]').click();
        picker.querySelector('[data-portrait-id="' + pack + ':' + index + '"]').click();
        picker.querySelector('[data-portrait-action="apply"]').click();
      };
      window.addItem('4w');
      await setArt('weapon','urban',10);
      const preview = !!document.querySelector('#weapon-preview [data-art-pack="urban"]');
      document.querySelector('#rn').value = 'Traffic Light';
      window.mc(0);
      if (window.runtime.modalOpen) return {error:document.querySelector('#roster-commission-error')?.textContent};
      window.addItem('5c');
      document.querySelector('#rn').value = 'Sky Courier';
      document.querySelector('#rr').value = 'Damage';
      document.querySelector('#r-add-signature').click();
      document.querySelector('#r-hero-signature-details > details').open = true;
      document.querySelector('#r-hero-weapon-name').value = 'Starhook';
      await setArt('character','fantasy',5);
      await setArt('weapon','dark-fantasy',3);
      window.mc(0);
      if (window.runtime.modalOpen) return {error:document.querySelector('#roster-commission-error')?.textContent};
      const items = state.items.map(item=>[item.t,item.portraitId||item.weaponArtId,item.signatureCharacterId||0]);
      const [,hero,weapon] = state.items, edits = [];
      window.addItem('5c');
      document.querySelector('#rn').value = 'Sky Partner';
      document.querySelector('#rr').value = 'Damage';
      document.querySelector('#r-banner-tier-limited').click();
      const partner = document.querySelector('#r-synergy-partner');
      partner.value = hero.id;
      partner.dispatchEvent(new Event('change',{bubbles:true}));
      if (!document.querySelector('#character-preview').textContent.includes('limited banners overlap'))
        return {error:'Missing synergy preview'};
      window.mc(0);
      const second = state.items[3], cash = state.cash;
      if (second?.synergyPartnerId !== hero.id) return {error:'Missing five-star partner'};
      state.framework = {elements:['Fire','Water'],roles:['Damage','Support'],types:['Sword','Bow'],functions:['Power','Energy']};
      state.releasePlans = [];
      for (const phase of [1,3]) {
        state.ph = phase;
        const before = JSON.stringify(state.items);
        window.editRosterCommission(hero.id);
        const form = () => document.querySelector('#commission-editor');
        if (!form()) return {error:'Editor missing', phase};
        const choices = [...form().elements.namedItem('synergyPartnerId').options];
        if (!choices.some(o => +o.value === second.id && !o.disabled) ||
            choices.some(o => +o.value === hero.id || +o.value === weapon.id)) return {error:'Partner options',phase};
        const set = (key,value) => {
          const field = form().elements.namedItem(key);
          field.value = value;
          field.dispatchEvent(new Event('input',{bubbles:true}));
        };
        set('n','Discarded');
        await setArt('character','space',3);
        window.mc(1);
        if (JSON.stringify(state.items) !== before) return {error:'Cancel changed the roster',phase};
        window.editRosterCommission(hero.id);
        set('n',weapon.n);
        window.mc(0);
        if (!window.runtime.modalOpen || !form().querySelector('.commission-change.bad')) return {error:'Duplicate name',phase};
        set('n','Courier ' + phase);
        set('synergyPartnerId',second.id);
        set('role',phase === 1 ? 'Support' : 'Damage');
        set('element',phase === 1 ? 'Water' : 'Fire');
        set('type',phase === 1 ? 'Bow' : 'Sword');
        await setArt('character','urban',phase);
        const fits = form().scrollWidth <= form().clientWidth + 2;
        window.mc(0);
        if (window.runtime.modalOpen) return {error:form()?.textContent.slice(-160),phase};
        if (hero.synergyPartnerId !== second.id) return {error:'Partner edit failed',phase};
        window.editRosterCommission(weapon.id);
        set('n','Starhook ' + phase);
        set('role',phase === 1 ? 'Energy' : 'Power');
        await setArt('weapon','space',phase);
        window.mc(0);
        if (window.runtime.modalOpen) return {error:form()?.textContent.slice(-160),phase};
        edits.push([hero.n,hero.role,hero.element,hero.portraitId,weapon.n,weapon.type,weapon.role,weapon.weaponArtId,
          weapon.signatureCharacterId === hero.id,state.cash === cash,fits]);
      }
      return {preview,items,edits};
    } finally {
      if (window.runtime.modalOpen) window.mclose();
      window.runtime.S = old;
      window.runtime.tab = old.ui.tab;
      window.R({persist:false});
    }
  })()`);
  assert.deepEqual(equipment,{preview:true,items:[['4w','urban:10',0],['5c','fantasy:5',0],['5w','dark-fantasy:3',2]],
    edits:[['Courier 1','Support','Water','urban:1','Starhook 1','Bow','Energy','space:1',true,true,true],
      ['Courier 3','Damage','Fire','urban:3','Starhook 3','Sword','Power','space:3',true,true,true]]},
    'Launch and live commission editing, artwork and signatures · ' + JSON.stringify(equipment));

  // The hero creator shows direct radio tags, not a dropdown or separate box.
  const tierPicker = await evaluate('(() => { const s = window.runtime.S;' +
    's.ph = 1; s.iid = Math.max(s.iid || 0, ...s.items.map(item => item.id || 0));' +
    's.framework = {elements:["Fire"],roles:["Damage"],types:["Sword"],functions:["Damage"]};' +
    'const cashBefore = s.cash, countBefore = s.items.length;' +
    'window.addItem("5c"); const group = document.querySelector(".roster-tier-picker");' +
    'if (!group) return { found:false, modal:document.querySelector("#md")?.textContent?.slice(0,150) };' +
    'const options = [...group.querySelectorAll("input[type=radio]")].map(input=>input.value);' +
    'const initial = group.querySelector("input:checked")?.value;' +
    'group.querySelector("input[value=special]").click();' +
    'return {found:true, options, initial, active:group.querySelector("input:checked")?.value,' +
    'isRadioGroup:group.getAttribute("role")==="radiogroup",' +
    'hasDropdown:!!document.querySelector("#r-banner-tier"),' +
    'outerFrame:!!group.closest(".roster-banner-tier-field"),' +
    'border:getComputedStyle(group.parentElement).borderTopWidth,' +
    'hasArchon:document.querySelector("#roster-draft")?.textContent?.includes("Archon") || false,' +
    'quoted:document.querySelector("#rq")?.textContent?.includes("Banner tag: Special"),' +
    'untouched:s.cash===cashBefore && s.items.length===countBefore}; })()');
  assert.equal(tierPicker.found, true, JSON.stringify(tierPicker));
  assert.deepEqual(tierPicker.options, ['standard','limited','special']);
  assert.equal(tierPicker.initial, 'standard');
  assert.equal(tierPicker.active, 'special', 'tag click selects a single classification');
  assert.equal(tierPicker.isRadioGroup, true, 'radio buttons share an accessible group');
  assert.equal(tierPicker.hasDropdown, false);
  assert.equal(tierPicker.outerFrame, false, 'classification uses the same field layout as other inputs');
  assert.equal(tierPicker.border, '0px', 'extra field wrapper border was removed');
  assert.equal(tierPicker.hasArchon, false);
  assert.equal(tierPicker.quoted, true);
  assert.equal(tierPicker.untouched, true, 'choosing a tag does not commission or spend anything');

  const draftPortrait = await evaluate(`(async () => {
    const picker = document.querySelector('#roster-draft .portrait-picker');
    const before = window.runtime.S.cash;
    await new Promise(resolve => {
      picker.addEventListener('toggle',resolve,{once:true});
      picker.querySelector('summary').click();
    });
    picker.querySelector('[data-portrait-pack="space"]').click();
    picker.querySelector('[data-portrait-id="space:9"]').click();
    picker.querySelector('[data-portrait-action="apply"]').click();
    return !picker.open && before === window.runtime.S.cash &&
      !!document.querySelector('#character-preview [data-art-pack="space"]');
  })()`);
  assert.equal(draftPortrait,true,'choosing a portrait updates the draft without charging the studio');

  // A commissioned hero's Reconfigure button must reuse the full creation
  // form, preselect its saved data, and safely update only its active stage.
  const editingHero = await evaluate(`(() => {
    const state = window.runtime.S, name = 'Browser Reconfigure Hero ' + (state.iid + 1);
    document.querySelector('#rn').value = name;
    document.querySelector('#rr').value = state.framework.roles[0];
    document.querySelector('#md .modal-actions button').click();
    const item = state.items.find(member => member.n === name);
    if (!item) return { created:false, feedback:document.querySelector('#roster-commission-error')?.textContent };
    const job = state.jobs['r:' + item.id];
    const original = { id:item.id, name:item.n, style:item.style, role:item.role,
      cost:item.productionCost, count:state.items.length, approved:!!job?.stages[0].approved };
    const before = { phase:state.ph, itemDone:item.done, jobId:job?.itemId,
      progress:job?.prog, total:job?.need, activeStageNeed:job?.stages[0]?.need,
      activeStageApproved:job?.stages[0]?.approved, version:state.version || null };
    const opened = window.reconfigureRosterItem(item.id, 0);
    const modal = document.querySelector('#md .roster-creation-dialog');
    const draft = document.querySelector('#roster-draft');
    return { created:true, opened, original, before, portraitId:item.portraitId,
      modalTitle:document.querySelector('#modal-title')?.textContent,
      modern:!!modal && !!draft && !document.querySelector('#roster-stage-config'),
      correctName:document.querySelector('#rn')?.value === item.n,
      correctRole:document.querySelector('#rr')?.value === item.role,
      lockedName:document.querySelector('#rn')?.disabled,
      editableRole:!document.querySelector('#rr')?.disabled,
      activeChoice:!document.querySelector('#roster-plan-option-0')?.disabled,
      futureLocked:document.querySelector('#roster-plan-option-1')?.disabled,
      quote:document.querySelector('#rq')?.textContent,
      modalOverflow:modal?.scrollWidth > innerWidth + 2 };
  })()`);
  assert.equal(editingHero.created, true, JSON.stringify(editingHero));
  assert.equal(editingHero.opened, true, JSON.stringify(editingHero));
  assert.equal(editingHero.original.approved, true);
  assert.equal(editingHero.portraitId,'space:9');
  assert.equal(editingHero.modern, true);
  assert.equal(editingHero.correctName, true);
  assert.equal(editingHero.correctRole, true);
  assert.equal(editingHero.lockedName, true);
  assert.equal(editingHero.editableRole, true);
  assert.equal(editingHero.activeChoice, true);
  assert.equal(editingHero.futureLocked, true);
  assert.match(editingHero.quote, /Review changes/);
  assert.equal(editingHero.modalOverflow, false);
  const reconfigureScreenshot = await send('Page.captureScreenshot',
    { format:'png', captureBeyondViewport:false }, sessionId);
  await writeFile('artifacts/browser-smoke/mobile-roster-reconfigure.png',
    Buffer.from(reconfigureScreenshot.data, 'base64'));

  const heroRevision = await evaluate(`(() => {
    const state = window.runtime.S, id = ${editingHero.original.id};
    const job = state.jobs['r:' + id], beforeCash = state.cash;
    const beforeCount = state.items.length;
    const priority = document.querySelector('#roster-plan-priority-0');
    priority.value = 'quality-focus';
    priority.dispatchEvent(new Event('change', { bubbles:true }));
    const preview = document.querySelector('#rq')?.textContent;
    const submitDisabled = document.querySelector('#md .modal-actions button')?.disabled;
    window.mc(0);
    return { beforeCount, afterCount:state.items.length, charged:beforeCash - state.cash,
      changed:job.stages[0].design?.priorityId,
      revisions:job.stages[0].revisions, afterName:state.items.find(item => item.id === id)?.n,
      preview, submitDisabled };
  })()`);
  assert.equal(heroRevision.beforeCount, heroRevision.afterCount);
  assert.ok(heroRevision.charged > 0, 'reconfiguration charges only the incremental approved stage revision');
  assert.equal(heroRevision.changed, 'quality-focus');
  assert.equal(heroRevision.revisions, 1);
  assert.equal(heroRevision.afterName, editingHero.original.name);
  assert.match(heroRevision.preview, /Additional cost/);
  assert.equal(heroRevision.submitDisabled, false);
  // Social: the actual DOM offers one-click posts, with a generated caption
  // and hype reward. The X-style timeline still has player/poll tag controls.
  const socialRestored = await evaluate('(() => { const s=window.runtime.S;' +
    's.ph=3;s.over=0;s.socialPublicity={hype:0,lastPostDay:null,lastDecayDay:null,totalPosts:0,lastGain:0,lastReach:0};' +
    'window.selectSocialTab("media");' +
    'const composer=document.querySelector("[data-studio-post-composer]");' +
    'const hasTyping=!!composer?.querySelector("textarea,input[type=text]");' +
    'const types=[...composer?.querySelectorAll("[data-studio-post-type]")||[]].map(x=>x.dataset.studioPostType);' +
    'composer?.querySelector("[data-studio-post-type=teaser]")?.click();' +
    'const caption=document.querySelector(".x-studio-post-preview p")?.textContent||"";' +
    'const before=s.socialPublicity.hype;' +
    'document.querySelector(".x-compose-submit")?.click();' +
    'const post=s.posts[0];' +
    'const visible=!!document.querySelector("[data-post-id=\\""+post.id+"\\"]");' +
    'const cooldown=!!document.querySelector(".x-compose-submit:disabled");' +
    'const categories=[...document.querySelectorAll("[data-post-type]")].map(x=>x.dataset.postType);' +
    'return {composer:!!composer,hasTyping,types,caption,before,after:s.socialPublicity.hype,' +
    'autoKind:post.autoKind,visible,cooldown,categories,' +
    'overflow:document.documentElement.scrollWidth>innerWidth+2}; })()');
  assert.equal(socialRestored.composer,true,'Social studio composer is restored');
  assert.equal(socialRestored.hasTyping,false,'the studio never needs to type a post');
  assert.deepEqual(socialRestored.types,['hype','teaser','devlog','character','announcement']);
  assert.ok(socialRestored.caption.length>10,'message is generated from the game');
  assert.ok(socialRestored.after>socialRestored.before,'posting adds publicity');
  assert.equal(socialRestored.autoKind,'teaser');
  assert.equal(socialRestored.visible,true);
  assert.equal(socialRestored.cooldown,true,'cooldown is shown on the button');
  assert.ok(socialRestored.categories.includes('players')&&socialRestored.categories.includes('polls'));
  assert.equal(socialRestored.overflow,false);
  const socialScreenshot = await send('Page.captureScreenshot',
    {format:'png',captureBeyondViewport:false},sessionId);
  await writeFile('artifacts/browser-smoke/mobile-social-mixed.png',
    Buffer.from(socialScreenshot.data,'base64'));

  // Both fictional review destinations must render as genuinely dark pages,
  // including nested review/history cards rather than only their outer shells.
  await send('Emulation.setDeviceMetricsOverride',
    {width:1440,height:900,deviceScaleFactor:1,mobile:false},sessionId);
  await evaluate(`(() => {
    const s = window.runtime.S;
    s.ph = 3;
    s.releases = [
      {id:1,key:'launch',type:'launch',version:'1.0.0',name:'Initial launch',
        notes:['Welcome to the game'],satisfaction:52,players:1200,day:0,week:1},
      {id:2,key:'plan:2',type:'feature',version:'1.1.0',name:'Winter festival',
        notes:['New events','Quality improvements'],satisfaction:86,players:4500,day:70,week:11}
    ];
    s.reviews = [
      {id:1,version:'1.0.0',rating:2,day:0,week:1,author:'Player A',text:'Needs polish'},
      {id:2,version:'1.1.0',rating:5,day:72,week:11,author:'Player B',text:'Great update'},
      {id:3,version:'1.1.0',rating:4,day:73,week:11,author:'Player C',text:'Enjoying the events'}
    ];
    window.selectSocialTab('reviews');
  })()`);
  const themeProbe = `(() => {
    const colorLuminance = color => {
      const rgb = (color.match(/[0-9.]+/g) || []).slice(0,3).map(Number);
      if (rgb.length < 3) return -1;
      const c = rgb.map(channel => {
        const x = channel/255;
        return x <= .04045 ? x/12.92 : Math.pow((x+.055)/1.055,2.4);
      });
      return .2126*c[0]+.7152*c[1]+.0722*c[2];
    };
    const sample = selector => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const style = getComputedStyle(el);
      return { bg: colorLuminance(style.backgroundColor),
        text: colorLuminance(style.color) };
    };
    return {
      shell: sample('.store-shell,.critic-shell'),
      header: sample('.store-topbar,.critic-site-header'),
      panels: [...document.querySelectorAll('.store-review-card,.store-version-ratings>div,.store-history-details,' +
        '.critic-score-card,.critic-review-summary,.critic-reviews')].slice(0,8).map(el =>
        ({bg:colorLuminance(getComputedStyle(el).backgroundColor),
          text:colorLuminance(getComputedStyle(el).color)})),
      overflow: document.documentElement.scrollWidth > innerWidth + 2
    };
  })()`;
  const assertDark = (result, label, minPanels) => {
    assert.ok(result.shell && result.shell.bg < .06 && result.shell.text > .55,
      label + ': dark page with light foreground ' + JSON.stringify(result.shell));
    assert.ok(result.header && result.header.bg < .08,
      label + ': header must also be dark');
    assert.ok(result.panels.length >= minPanels, label + ': nested cards/history exist');
    assert.ok(result.panels.every(item => item.bg < .09 && item.text > .4),
      label + ': all review/score/history panels remain dark and readable ' +
      JSON.stringify(result.panels));
    assert.equal(result.overflow,false,label + ': no horizontal page overflow');
  };
  const storeDark = await evaluate(themeProbe);
  assertDark(storeDark,'App Store desktop',3);
  assert.equal(await evaluate('document.querySelectorAll(".store-review-card").length'),3);
  await evaluate(`(() => {
    const s=window.runtime.S;
    for(let i=4;i<=22;i++)s.reviews.push({
      id:i,version:'1.1.0',rating:(i%5)+1,day:73+i,week:11+Math.floor(i/7),
      author:'reviewer_'+i,text:'A different opinion from player '+i
    });
    window.selectSocialTab('reviews');
  })()`);
  assert.equal(await evaluate('document.querySelectorAll(".store-review-card").length'),8,
    'App Store shows eight player comments initially');
  assert.equal(await evaluate('document.querySelectorAll("[data-store-more]").length'),1);
  assert.match(await evaluate('document.querySelector(".store-review-footer").textContent'),/Showing 8 of 22/);
  await evaluate('document.querySelector("[data-store-more]").click()');
  assert.equal(await evaluate('document.querySelectorAll(".store-review-card").length'),16,
    'See more expands comments eight at a time');
  await evaluate('document.querySelector("[data-store-more]").click()');
  assert.equal(await evaluate('document.querySelectorAll(".store-review-card").length'),22);
  assert.equal(await evaluate('!!document.querySelector("[data-store-more]")'),false,
    'See more disappears when all comments are shown');
  await evaluate('document.querySelector(".store-review-less").click()');
  assert.equal(await evaluate('document.querySelectorAll(".store-review-card").length'),8);
  await evaluate('document.querySelector(".store-review-sort button:nth-child(3)").click()');
  assert.equal(await evaluate('document.querySelector(".store-review-sort button:nth-child(3)").getAttribute("aria-pressed")'),
    'true','review sorting remains interactive in dark mode');
  assert.equal(await evaluate('document.querySelectorAll(".store-review-card").length'),8,
    'sorting resets the expanded review list to eight');
  await send('Emulation.setDeviceMetricsOverride',
    {width:390,height:844,deviceScaleFactor:1,mobile:true},sessionId);
  assertDark(await evaluate(themeProbe),'App Store mobile',3);
  await evaluate('document.querySelector("#main").scrollTop = 0');
  const storeDarkShot = await send('Page.captureScreenshot',
    {format:'png',captureBeyondViewport:false},sessionId);
  await writeFile('artifacts/browser-smoke/mobile-app-store-dark.png',
    Buffer.from(storeDarkShot.data,'base64'));

  await evaluate('window.selectSocialTab("critics")');
  const criticDark = await evaluate(themeProbe);
  assertDark(criticDark,'Metacritic mobile',3);
  assert.ok(await evaluate('document.querySelectorAll(".critic-review-card").length > 0'),
    'Metacritic still renders score-aware critic reviews');
  assert.ok(await evaluate('!!document.querySelector(".critic-version-option.on")'),
    'version picker retains its selected state');
  await evaluate('document.querySelector(".critic-version-option:not(.on)")?.click()');
  assertDark(await evaluate(themeProbe),'Metacritic version change',3);
  await evaluate('document.querySelector("#main").scrollTop = 0');
  const criticDarkShot = await send('Page.captureScreenshot',
    {format:'png',captureBeyondViewport:false},sessionId);
  await writeFile('artifacts/browser-smoke/mobile-metacritic-dark.png',
    Buffer.from(criticDarkShot.data,'base64'));

  // Unreleased critic pages and unrated App Store empty states are dark too.
  await evaluate(`(() => {
    window.runtime.S.releases = [];
    window.runtime.S.reviews = [];
    window.selectSocialTab('critics');
  })()`);
  assert.ok(await evaluate('!!document.querySelector(".critic-empty")'),
    'unreleased Metacritic page keeps its empty state');
  const criticEmpty = await evaluate('(() => {const s=getComputedStyle(document.querySelector(".critic-empty"));return s.backgroundColor;})()');
  assert.equal(criticEmpty,'rgb(29, 37, 55)','unreleased Metacritic empty state is dark');
  await evaluate('window.selectSocialTab("reviews")');
  assertDark(await evaluate(themeProbe),'unrated App Store',0);
  assert.ok(await evaluate('!!document.querySelector(".store-review-grid .empty-state")'),
    'App Store retains its unrated message');

  // Real browser interaction: launch marketing in Live Operations on mobile.
  const marketingInteraction = await evaluate(`(async () => {
    const { advanceMarketingActivities } = await import('./src/marketing-activities.js');
    window.runtime.S.ph = 3;
    window.runtime.S.cash = Math.max(window.runtime.S.cash, 10000);
    window.selectLiveTab('marketing');
    const screen = document.querySelector('[data-marketing-hype="true"]');
    const card = document.querySelector('[data-marketing-activity="dev-diary"]');
    const before = window.runtime.S.cash, hype = window.runtime.S.socialPublicity.hype;
    card?.querySelector('button')?.click();
    const instantHype = window.runtime.S.socialPublicity.hype;
    window.runtime.S.d++;
    advanceMarketingActivities(window.runtime.S);
    window.R();
    return {hasScreen: !!screen, hasCard: !!card,
      spent: before - window.runtime.S.cash,
      instantHype: instantHype === hype,
      gradualHype: window.runtime.S.socialPublicity.hype > hype,
      active: window.runtime.S.marketingActivities?.history?.length,
      progress: Number(document.querySelector('.marketing-work-track')?.getAttribute('aria-valuenow')),
      refreshed: !!document.querySelector('.marketing-active-campaigns'),
      overflow: document.documentElement.scrollWidth > innerWidth + 2};
  })()`);
  assert.deepEqual(marketingInteraction,{
    hasScreen:true,hasCard:true,spent:5000,instantHype:true,gradualHype:true,
    active:1,progress:10,refreshed:true,overflow:false
  },'Live Marketing charges once and gradually builds hype with visible production progress');

  // Confirmed reset must persist a fresh title screen; the saved game must
  // still be importable afterward through the actual Settings controls.
  await evaluate('window.selectTab("settings")');
  const beforeReset = stableBrowserBackup;
  assert.ok(JSON.parse(beforeReset).g?.n,'known-valid backup survives the full smoke journey');
  const resetConfirmed = await evaluate(`(async () => {
    const { readSnapshots } = await import('./src/indexeddb-save-store.js');
    window.confirmResetGame();
    const buttons=[...document.querySelectorAll('#md .modal-actions button')];
    const reset=buttons.find(button=>button.textContent.includes('Reset game'));
    if (!reset) return {hasButton:false};
    reset.click();
    await window.runtime.indexedDBSaveQueue;
    await new Promise(resolve => setTimeout(resolve,20));
    const snapshots=await readSnapshots();
    const primary=JSON.parse(snapshots.current);
    const backup=snapshots.previous;
    return {hasButton:true,game:window.runtime.S.g,phase:primary.ph,
      backupPhase:backup ? JSON.parse(backup).ph : null,
      backupGame:backup ? JSON.parse(backup).g : null,
      protection:window.runtime.saveProtection};
  })()`);
  assert.deepEqual(resetConfirmed,{
    hasButton:true,game:null,phase:0,backupPhase:resetConfirmed.backupPhase,
    backupGame:null,protection:null
  },'confirmed reset persists a clean game and never retains an old playable backup');
  assert.ok(resetConfirmed.backupPhase === null || resetConfirmed.backupPhase === 0,
    'a subsequent UI autosave can rotate only a newly reset phase-0 backup');
  await send('Page.reload',{ignoreCache:true},sessionId);
  await waitFor(() => evaluate('window.runtime?.S?.ph === 0 && !!document.querySelector("#splash .big")'),
    'reset to title persists through browser reload');
  assert.equal(await evaluate('window.runtime.saveProtection'),null);
  const importedAfterReset = await evaluate(`(async () => {
    const { readSnapshots } = await import('./src/indexeddb-save-store.js');
    window.selectTab('settings');
    const imported=await window.importSave(new File([${JSON.stringify(beforeReset)}],'before-reset.txt'));
    return { imported,game:window.runtime.S.g?.n,
      saved:JSON.parse((await readSnapshots()).current).g?.n,
      recovery:window.runtime.saveProtection };
  })()`);
  assert.deepEqual(importedAfterReset,{
    imported:true,game:'Browser Smoke RPG',saved:'Browser Smoke RPG',recovery:null
  },'Settings can import a pre-reset backup and resume game');
  await send('Page.reload',{ignoreCache:true},sessionId);
  await waitFor(() => evaluate('window.runtime?.S?.g?.n === "Browser Smoke RPG"'),
    'imported game restored across another full reload');

  // IndexedDB must support the former failure range and payload sizes well
  // beyond the usual 5 MiB localStorage limit.
  const longSave = await evaluate(`(async () => {
    const {readSnapshots}=await import('./src/indexeddb-save-store.js');
    window.runtime.S.d=135*7;
    window.runtime.S.ui.largeHistoryProbe='h'.repeat(5_300_000);
    const saved=await window.manualSave();
    const snapshot=(await readSnapshots()).current;
    return {saved,week:Math.floor(window.runtime.S.d/7)+1,
      size:snapshot?.length||0,backend:window.runtime.storageMode};
  })()`);
  assert.equal(longSave.saved,true,'IndexedDB saves payloads larger than localStorage quota');
  assert.equal(longSave.week,136,'the old recovery threshold is explicitly exercised');
  assert.ok(longSave.size>5_000_000,'large snapshot was persisted without data loss');
  assert.equal(longSave.backend,'indexeddb');
  await send('Page.reload',{ignoreCache:true},sessionId);
  await waitFor(() => evaluate('window.runtime?.S?.ui?.largeHistoryProbe?.length===5300000'),
    'week-136 large game recovered from IndexedDB');
  assert.equal(await evaluate('window.runtime.saveProtection'),null);
  const beyondWeek136 = await evaluate(`(async () => {
    delete window.runtime.S.ui.largeHistoryProbe;
    window.runtime.S.d=155*7;
    const saved=await window.manualSave();
    return {saved,week:Math.floor(window.runtime.S.d/7)+1};
  })()`);
  assert.deepEqual(beyondWeek136,{saved:true,week:156});
  await send('Page.reload',{ignoreCache:true},sessionId);
  await waitFor(() => evaluate('window.runtime?.S?.d===155*7'),
    'continued progress beyond week 136');
  assert.equal(await evaluate('window.runtime.saveProtection'),null);

  // Legacy migration uses original localStorage data once and never removes it.
  const migrationBefore = await evaluate(`(async () => {
    const {readSnapshots,DATABASE_NAME}=await import('./src/indexeddb-save-store.js');
    const primary=(await readSnapshots()).current;
    localStorage.setItem('gachaTycoon080',primary);
    window.runtime.S.settings.autoSave=false;
    const db=await new Promise((resolve,reject)=>{
      const request=indexedDB.open(DATABASE_NAME,1);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('snapshots','readwrite');
      tx.objectStore('snapshots').clear();
      tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
    });
    db.close();
    return {saved:primary.length,legacy:localStorage.getItem('gachaTycoon080')?.length};
  })()`);
  assert.equal(migrationBefore.saved,migrationBefore.legacy);
  await send('Page.reload',{ignoreCache:true},sessionId);
  await waitFor(() => evaluate('window.runtime?.storageMode==="indexeddb" && window.runtime?.S?.d===155*7'),
    'legacy localStorage save migrated into IndexedDB');
  assert.equal(await evaluate('window.runtime.saveProtection'),null);
  const afterMigration = await evaluate(`(async () => {
    const {readSnapshots}=await import('./src/indexeddb-save-store.js');
    return {new:JSON.parse((await readSnapshots()).current).d,
      original:JSON.parse(localStorage.getItem('gachaTycoon080')).d};
  })()`);
  assert.deepEqual(afterMigration,{new:155*7,original:155*7},
    'original localStorage bytes remain available after successful migration');

  assert.deepEqual(exceptions, [], 'browser runtime must not throw uncaught exceptions');
  console.log('Browser smoke passed: startup, keyboard navigation, 390px mobile/reduced motion, banner timeline, current/upcoming filtering, history and pagination.');
} finally {
  socket?.close();
  chrome.kill('SIGTERM');
  await new Promise(resolve => http.close(resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
}
