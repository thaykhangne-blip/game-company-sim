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
  const motionPreference = value => send('Emulation.setEmulatedMedia',
    { features:[{ name:'prefers-reduced-motion', value }] },sessionId);
  await motionPreference('no-preference');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);
  const evaluate = async expression => {
    const reply = await send('Runtime.evaluate',
      { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
    return reply.result?.value;
  };
  const key = async value => {
    const keyCode = { Enter:13, Escape:27, Tab:9 }[value];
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
  const guide = method => evaluate(`import(location.origin+'/tests/helpers/tutorial-browser.js').then(m=>m.${method}())`);
  await send('Emulation.setDeviceMetricsOverride',{width:375,height:667,deviceScaleFactor:1,mobile:true},sessionId);
  await evaluate('document.querySelector("#account-root .account-entry-actions button:last-child").click()');
  assert.match(await evaluate('document.querySelector("#account-root [role=alert]")?.textContent'),
    /Guest saves stay in this browser/i);
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".account-entry-content")).animationName'),
    'motion-surface','the guest form moves independently of the login background');
  await guide('beginGuest');
  const practiceControl=selector=>evaluate(`!!document.querySelector('.practice-window iframe')?.contentDocument.querySelector('${selector}')`);
  await key('Escape');
  assert.ok(await practiceControl('[data-guide="leave"]'),'Escape asks before leaving the chapter');
  await key('Escape');
  assert.ok(await practiceControl('[data-guide-target]'),'Escape dismisses the exit confirmation');
  let guestFinished=false;
  for(let step=0;step<70 && !guestFinished;step++)guestFinished=await guide('advanceGuest');
  assert.ok(guestFinished,'Guest tutorial reaches studio creation without an account');
  await send('Emulation.clearDeviceMetricsOverride',{},sessionId);
  await waitFor(() => evaluate('!document.body.classList.contains("account-gateway") && !!document.querySelector("#splash .big")'),
    'confirmed guest access');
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
  assert.equal(await evaluate(`(() => {
    const dialog=document.querySelector('.pitch-dialog');
    if(dialog.scrollWidth>dialog.clientWidth+2 || dialog.querySelectorAll('[data-pitch]').length!==6)return false;
    dialog.querySelector('[data-pitch="qa"] [data-pitch-action="ok"]').click();
    dialog.querySelector('[data-pitch="finance"] [data-pitch-action="edit"]').click();
    document.querySelector('#pitch-budget').value='925000';
    dialog.querySelector('[data-pitch-action="save"]').click();
    return dialog.querySelectorAll('[data-agreed=true]').length===2;
  })()`),true,'Department decisions are independent');
  await evaluate('document.querySelector("#md .modal-actions button").focus()');
  await key('Enter');
  await waitFor(() => evaluate('!!document.querySelector("#pitch-results:not([hidden])")'), 'meeting results');
  assert.equal(await evaluate('window.runtime.S.g'),null,'review happens before creation');
  assert.equal(await evaluate('document.querySelector("#pitch-results").dataset.motionDirection'),'forward');
  assert.equal(await evaluate('document.querySelector("#md").inert'),false,'the review remains interactive');
  assert.ok(await evaluate(`document.querySelector('#pitch-results').textContent.includes('$925,000')`));
  await evaluate(`document.querySelector('[data-pitch-action="revise"]').click()`);
  assert.equal(await evaluate('document.querySelector("#pitch-room").dataset.motionDirection'),'back');
  assert.equal(await evaluate('document.querySelector("#gn").value'),'Browser Smoke RPG');
  await evaluate('document.querySelector("#md .modal-actions button").click()');
  await evaluate('document.querySelector("#md .modal-actions button").focus()');
  await key('Enter');
  await waitFor(() => evaluate('document.querySelector("#nav").hidden === false && ' +
    'document.querySelectorAll("#nav button").length >= 7'), 'created game navigation');
  assert.deepEqual(await evaluate('window.runtime.S.studio'),
    { name: 'Nova & Aster Studios', ceo: 'Jordan Vale' });
  assert.equal(await evaluate('window.runtime.S.g.n'), 'Browser Smoke RPG');
  assert.ok(await evaluate('document.querySelector("#md").inert && document.querySelector("#md").hidden'),
    'a fading dialog cannot intercept the next action');
  assert.equal(await evaluate('document.querySelector("#top .brand")?.textContent.includes("Nova & Aster Studios")'), true);
  assert.equal(await evaluate('document.querySelector("#top .brand")?.textContent.includes("CEO Jordan Vale")'), true);
  assert.equal(await evaluate('document.querySelector("#nav [aria-current=page]")?.textContent.includes("Launch-a-Game")'),
    true, 'new games open Launch-a-Game in the Development department');

  // The icon set is decorative. Names, state and unlock conditions stay available as text.
  for (const width of [320, 768, 1440]) {
    await send('Emulation.setDeviceMetricsOverride',
      { width, height: 855, deviceScaleFactor: 1, mobile: width < 768 }, sessionId);
    const controls = await evaluate(`(() => {
      const chat = document.querySelector('#advisor-chat-fab').getBoundingClientRect();
      const nav = document.querySelector('#nav').getBoundingClientRect();
      const project = document.querySelector('.project-workspace-label');
      const speed = document.querySelector('.hud-speed-controls');
      const icons = [...document.querySelectorAll('#workspace-toolbar .ui-icon, #main .subnav .ui-icon')];
      return {
        chatInToolbar: chat.top >= nav.top && chat.bottom <= nav.bottom && chat.right <= innerWidth,
        labelFits: project.scrollWidth <= project.clientWidth + 1,
        decorative: icons.length > 0 && icons.every(i => i.getAttribute('aria-hidden') === 'true'),
        speed: [...speed.querySelectorAll('button')].map(b => b.getAttribute('aria-label')),
        selectedSpeed: speed.querySelectorAll('[aria-pressed=true]').length,
        locks: [...document.querySelectorAll('.grouped-subnav button:disabled small')].map(n => n.textContent)
      };
    })()`);
    assert.deepEqual(controls, {
      chatInToolbar: true, labelFits: true, decorative: true,
      speed: ['Pause', 'Normal speed', 'Triple speed'], selectedSpeed: 1,
      locks: ['Opens in production', 'Opens in post-production', 'Opens in production']
    }, 'navigation at ' + width + 'px');
    if (width === 320) {
      assert.equal(await evaluate(`(() => {
        const label = document.querySelector('.project-workspace-label');
        const original = label.style.fontFamily;
        label.style.fontFamily = '"DejaVu Sans", sans-serif';
        const fits = label.scrollWidth <= label.clientWidth + 1 && label.scrollHeight <= label.clientHeight + 1;
        label.style.fontFamily = original;
        return fits;
      })()`), true, 'Launch-a-Game fits with a wide fallback font at 320px');
    }
    await evaluate('document.querySelector("[data-department-nav] summary").click()');
    assert.equal(await evaluate(`(() => {
      const rect = document.querySelector('.department-nav-list').getBoundingClientRect();
      return rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
    })()`), true, 'Departments fits the viewport at ' + width + 'px');
    const findTool=await evaluate(`(() => {
      const input=document.querySelector('.department-search'), old=runtime.speed;
      input.focus();
      input.value='managers';
      input.dispatchEvent(new Event('input',{bubbles:true}));
      try { runtime.speed=3; window.R({persist:false}); } finally { runtime.speed=old; }
      const hits=document.querySelectorAll('.department-results button');
      const rect=hits[0].getBoundingClientRect();
      return [hits.length,hits[0].textContent.includes('Managers'),input===document.activeElement,
        rect.width>0 && rect.left>=0 && rect.right<=innerWidth+1];
    })()`);
    assert.deepEqual(findTool,[1,true,true,true],'Search survives a simulation repaint at '+width+'px');
    await key('Escape');
    assert.equal(await evaluate('document.activeElement.matches("[data-department-nav]:not([open]) > summary")'), true);
  }
  const projectMenu=await evaluate(`(() => {
    const menu=document.querySelector('.subnav-dropdown');
    menu.querySelector('summary').click();
    menu.querySelector('button:enabled').focus();
    const old=runtime.speed;
    try { runtime.speed=3; window.R({persist:false}); } finally { runtime.speed=old; }
    return document.activeElement.matches('.subnav-dropdown[open] button');
  })()`);
  assert.ok(projectMenu,'Open production menu keeps keyboard focus across a simulation repaint');
  await evaluate('document.querySelector("#advisor-chat-fab").click()');
  assert.equal(await evaluate('!!document.querySelector(".subnav-dropdown[open]")'), false);
  assert.equal(await evaluate('document.querySelector("#advisor-chat-panel").hidden'), false);
  assert.deepEqual(await evaluate(`(() => {
    const name = selector => getComputedStyle(document.querySelector(selector)).animationName;
    const entry = name('#advisor-chat-panel');
    document.querySelector('.studio-chat-tab:not(.is-selected)').click();
    const switched = name('#advisor-chat-thread');
    const panel = name('#advisor-chat-panel');
    document.querySelector('.studio-chat-tab.is-selected').click();
    return [entry, switched, panel, name('#advisor-chat-thread'), name('#advisor-chat-panel')];
  })()`), ['advisor-chat-open','motion-surface','none','none','none'],
  'changing channels moves only the thread and refreshing it replays nothing');
  await key('Escape');
  assert.equal(await evaluate('document.querySelector("#advisor-chat-panel").hidden && ' +
    'document.activeElement.id === "advisor-chat-fab"'), true);
  await send('Emulation.clearDeviceMetricsOverride', {}, sessionId);

  const menu = await evaluate('(() => { const nav=document.querySelector("[data-department-nav]"); return {' +
    ' departments:nav?.querySelectorAll(".department-metrics-link").length,' +
    ' ceo:[...document.querySelectorAll("#nav button")].some(button=>button.textContent.includes("CEO Office")),' +
    ' hasQuality:nav?.textContent.includes("Quality Assurance"),' +
    ' hasResearch:nav?.textContent.includes("R&D Lab"),' +
    ' project:!!document.querySelector("#nav [data-project-tab=launch]")}; })()');
  assert.deepEqual(menu, { departments: 6, ceo: true, hasQuality: true, hasResearch: true, project: true });
  await evaluate('(() => { const nav=document.querySelector("[data-department-nav]"); nav.open=true;' +
    ' const link=[...nav.querySelectorAll(".department-metrics-link")].find(g=>g.textContent.includes("Marketing & Community"));' +
    ' link.click(); })()');
  assert.equal(await evaluate('window.runtime.S.ui.tab'), 'department');
  assert.equal(await evaluate('window.runtime.S.ui.departmentId'), 'marketing');
  assert.equal(await evaluate('!!document.querySelector("[data-department-metrics=marketing]")'), true);
  assert.equal(await evaluate('!!document.querySelector("[data-department-metrics=marketing] button")'), false,
    'department dashboards remain metrics-only');
  await evaluate(`(() => {
    const menu=document.querySelector('[data-department-nav]');
    menu.open=true;
    const input=menu.querySelector('.department-search');
    input.focus();
    input.value='watch';
    input.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  await key('Enter');
  assert.equal(await evaluate('window.runtime.S.ui.tab'), 'department');
  assert.equal(await evaluate('window.runtime.S.ui.departmentId'), 'social-community');
  assert.equal(await evaluate('window.runtime.S.ui.departmentTab'), 'watch');
  assert.equal(await evaluate('window.runtime.S.ui.socialTab'), 'watch');
  assert.equal(await evaluate('!!document.querySelector("#social-tab-watch[aria-current=page]") && !document.querySelector(".watch-social-dropdown")'),true);
  await evaluate('window.selectTab("settings");document.querySelector("#main .workspace-header button").click()');
  assert.equal(await evaluate('window.runtime.S.ui.departmentTab'), 'watch');
  await evaluate('window.selectTab("ceo")');
  assert.equal(await evaluate('document.querySelector("#main h2")?.textContent'), 'CEO Office - Browser Smoke RPG');
  await evaluate('window.selectTrainingTab("staff")');
  assert.equal(await evaluate('!!document.querySelector("#training-staff")'), true);
  // Work-mode selectors must never run into the department title or its metrics.
  const workModeSpacing = async () => evaluate(`(() => [...document.querySelectorAll(".hr-workmode-card")].map(card => {
    const label=card.querySelector("label").getBoundingClientRect();
    const select=card.querySelector("select").getBoundingClientRect();
    const meta=card.querySelector(".hr-workmode-meta").getBoundingClientRect();
    const frame=card.getBoundingClientRect();
    return {name:card.querySelector("label").textContent,
      titleClear:select.left>=label.right+8 || select.top>=label.bottom+8,
      metaClear:meta.top>=Math.max(select.bottom,label.bottom)+8,
      withinCard:select.right<=frame.right+1};
  }))()`);
  for (const viewport of [1600,390]) {
    await send('Emulation.setDeviceMetricsOverride',
      {width:viewport,height:900,deviceScaleFactor:1,mobile:viewport===390},sessionId);
    for (const appearance of ['light','dark']) {
      const motion=await evaluate(`(() => {
        const main=document.querySelector('#main');
        const name=(selector,pseudo)=>getComputedStyle(main.querySelector(selector),pseudo).animationName;
        runtime.S.settings.appearance='${appearance}';
        selectTrainingTab('recruitment');
        selectTrainingTab('staff');
        const entering=name('.department-workspace-content');
        const direction=main.dataset.motionDirection;
        const indicator=name('.department-workspace-subnav .on','::before');
        const nav=name('.department-workspace-subnav');
        selectTrainingTab('recruitment');
        const back=main.dataset.motionDirection;
        R({persist:false});
        return { entering,direction,back,nav,indicator,refresh:name('.department-workspace-content'),
          fits:document.documentElement.scrollWidth<=innerWidth+1 };
      })()`);
      assert.equal(motion.entering,'motion-surface');
      assert.equal(motion.nav,'none');
      assert.equal(motion.direction,'forward');
      assert.equal(motion.back,'back');
      assert.equal(motion.refresh,'none');
      assert.ok(motion.fits);
      if (viewport>1000) assert.equal(motion.indicator,'motion-indicator');
    }
    await motionPreference('reduce');
    assert.deepEqual(await evaluate(`(() => {
      selectTrainingTab('staff');
      const main=document.querySelector('#main');
      return [getComputedStyle(main.querySelector('.department-workspace-content')).animationName,
        main.querySelector('.motion-tab')===null,main.dataset.motionDirection===undefined];
    })()`),['none',true,true],'system reduced motion bypasses motion and selection travel');
    await motionPreference('no-preference');
    await evaluate('window.selectTrainingTab("wellbeing")');
    const cards=await workModeSpacing();
    assert.equal(cards.length,6,'all six department work-mode cards render');
    for(const card of cards) {
      assert.ok(card.titleClear,card.name+' dropdown overlaps its label at '+viewport+'px');
      assert.ok(card.metaClear,card.name+' dropdown touches stats at '+viewport+'px');
      assert.ok(card.withinCard,card.name+' dropdown overflows its card at '+viewport+'px');
    }
  }
  // Manager table actions open the existing modal; the table stays intact.
  const hiredManager = await evaluate("(async () => {" +
    " const {refreshCandidates}=await import('./src/studio-staff.js');" +
    " const {hireManagerCandidate}=await import('./src/department-managers.js');" +
    " const state=window.runtime.S; refreshCandidates(state);" +
    " const candidate=state.staff.candidates.find(c=>c.role==='hr');" +
    " return candidate ? hireManagerCandidate(state,'hr',candidate.id).ok : false;" +
    "})()");
  assert.equal(hiredManager,true,'an HR head can be hired from real applicants');
  for (const width of [1500,390]) {
    await send('Emulation.setDeviceMetricsOverride',
      {width,height:900,deviceScaleFactor:1,mobile:width===390},sessionId);
    await evaluate('window.selectTrainingTab("managers")');
    const table = await evaluate('(() => {' +
      'const main=document.querySelector("#main");' +
      'const roster=main.querySelector("[data-manager-table]");' +
      'const scroller=main.querySelector(".manager-table-scroll");' +
      'return {rows:roster.querySelectorAll("tbody [data-manager-department]").length,' +
      ' inlineEditors:main.querySelectorAll("[data-manager-editor]").length,' +
      ' overflow:document.documentElement.scrollWidth>innerWidth+2,' +
      ' tableScroll:scroller.scrollWidth>scroller.clientWidth};' +
      '})()');
    assert.equal(table.rows,6,'every department appears once in the manager table');
    assert.equal(table.inlineEditors,0,'the editor must not appear below the table');
    assert.equal(table.overflow,false,'manager table must not overflow the page');
    if(width===390) assert.equal(table.tableScroll,true,
      'the roster scrolls inside its own container on narrow screens');

    await evaluate('document.querySelector("[data-manager-department=hr] .manager-row-action").click()');
    const layout=await evaluate('(() => {' +
      'const md=document.querySelector("#md");' +
      'const dialog=md.querySelector(".manager-config-dialog");' +
      'const editor=dialog.querySelector("[data-manager-editor=hr]");' +
      'const rows=[...editor.querySelectorAll(".manager-permission-row")];' +
      'const rect=dialog.getBoundingClientRect();' +
      'const boxes=rows.map(row=>{' +
      ' const b=row.getBoundingClientRect();' +
      ' const copy=row.querySelector(".manager-permission-copy").getBoundingClientRect();' +
      ' const checkbox=row.querySelector("input").getBoundingClientRect();' +
      ' return {top:b.top,bottom:b.bottom,copyRight:copy.right,' +
      ' checkboxLeft:checkbox.left,checkboxRight:checkbox.right,right:b.right};' +
      '});' +
      'return {visible:!md.hidden,modalOpen:window.runtime.modalOpen,' +
      ' aria:dialog.getAttribute("aria-modal"),role:dialog.getAttribute("role"),' +
      ' inlineEditors:document.querySelectorAll("#main [data-manager-editor]").length,' +
      ' editors:dialog.querySelectorAll("[data-manager-editor]").length,' +
      ' permissions:rows.length,boxes,hasSave:!!editor.querySelector("[onclick*=saveDepartmentPolicy]"),' +
      ' hasLimits:!!dialog.querySelector("[id^=auto-week-],[id^=auto-action-]"),' +
      ' hasRequestForm:!!dialog.querySelector("[data-management-actions],#manager-action-employee"),' +
      ' dialogFits:rect.left>=-1&&rect.right<=innerWidth+1&&rect.top>=-1&&rect.bottom<=innerHeight+1};' +
      '})()');
    assert.equal(layout.visible,true);
    assert.equal(layout.modalOpen,true);
    assert.equal(layout.aria,'true');
    assert.equal(layout.role,'dialog');
    assert.equal(layout.inlineEditors,0);
    assert.equal(layout.editors,1);
    const permissionCount=await evaluate('(async()=>{const module=await import("./src/department-automation.js");return module.DEPARTMENT_PERMISSIONS.hr.length;})()');
    assert.equal(layout.permissions,permissionCount,'one checkbox row for each HR permission');
    assert.equal(layout.dialogFits,true,'dialog fits desktop and phone viewports');
    assert.equal(layout.hasSave,true);
    assert.equal(layout.hasLimits,false);
    assert.equal(layout.hasRequestForm,false);
    for (const [i,box] of layout.boxes.entries()) {
      assert.ok(box.checkboxLeft>=box.copyRight+6,
        'permission text overlaps checkbox at '+width+'px');
      assert.ok(box.checkboxRight<=box.right+1,
        'checkbox overflows row at '+width+'px');
      if(i) assert.ok(box.top>=layout.boxes[i-1].bottom-1,
        'permission rows overlap vertically at '+width+'px');
    }
    if(width===1500){
      await evaluate('(() => {' +
        'document.querySelector("#auto-mode-hr").value="supervised";' +
        'document.querySelector("#auto-permission-hr-coaching").checked=true;' +
        'window.saveDepartmentPolicy("hr");' +
        '})()');
      const saved=await evaluate('({'+
        'mode:window.runtime.S.departmentAutomation.policies.hr.mode,' +
        'permission:window.runtime.S.departmentAutomation.policies.hr.permissions.includes("coaching"),' +
        'modalOpen:window.runtime.modalOpen,' +
        'persisted:document.querySelector("#md #auto-mode-hr")?.value,' +
        'dialogCount:document.querySelectorAll("#md .manager-config-dialog").length})');
      assert.equal(saved.mode,'supervised');
      assert.equal(saved.permission,true);
      assert.equal(saved.modalOpen,true,'saving permissions should keep the dialog open');
      assert.equal(saved.persisted,'supervised');
      assert.equal(saved.dialogCount,1);
    }
    await evaluate('window.mc(0)');
    const closed=await evaluate('({hidden:document.querySelector("#md").hidden,' +
      'open:window.runtime.modalOpen,focused:document.activeElement?.matches(' +
      '"[data-manager-department=hr] .manager-row-action")})');
    assert.deepEqual(closed,{hidden:true,open:false,focused:true},
      'Close returns focus to Manage without changing the main table');

    await evaluate('document.querySelector("[data-manager-department=development] .manager-row-action").click()');
    assert.equal(await evaluate('!!document.querySelector("#md [data-manager-editor=development] #manager-promote-development")'),
      true,'Appoint opens the same modal with promotion controls');
    await evaluate('window.mc(0)');
    assert.equal(await evaluate('document.querySelector("#md").hidden'),true);
  }
  await evaluate('window.selectTab("finance")');
  assert.equal(await evaluate('!!document.querySelector(".finance-screen")'), true);
  await send('Emulation.setDeviceMetricsOverride',
    { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
  const mobile = await evaluate('(() => { const nav=document.querySelector("[data-department-nav]"); nav.open=true; return {' +
    ' viewport:innerWidth, documentWidth:document.documentElement.scrollWidth,' +
    ' menuWidth:nav.querySelector(".department-nav-list").getBoundingClientRect().width }; })()');
  assert.ok(mobile.menuWidth <= mobile.viewport);
  assert.ok(mobile.documentWidth <= mobile.viewport + 2);

  // Exercise the actual CEO Create Update button, not just the model method.
  // Set the game into Live phase for this routing smoke, without replaying the
  // full launch workload or changing the production rules being tested.
  await evaluate('window.runtime.S.ph=3; window.runtime.S.mau=12000;' +
    'window.runtime.S.q={gameplay:3,story:3,art:3,audio:3,tech:3,comm:3};' +
    'window.selectTab("ceo")');
  assert.equal(await evaluate('document.querySelector(".ceo-game-overview h3")?.textContent'),
    'Browser Smoke RPG at a glance');
  assert.equal(await evaluate('document.querySelectorAll("#nav [data-ceo-nav] .office-create").length'),1);
  assert.equal(await evaluate('document.querySelectorAll("#main .office-create").length'),0);
  assert.equal(await evaluate(`(() => {
    const card = [...document.querySelectorAll('.ceo-game-overview .workspace-stats > div')]
      .find(row => row.querySelector('span').textContent === 'Sales today');
    const original = runtime.S.drev;
    runtime.S.drev = 735;
    hud();
    const updated = card.isConnected && card.querySelector('b').textContent === '$735';
    runtime.S.drev = original;
    hud();
    return updated;
  })()`), true, 'daily sales refresh in place for a single game');
  assert.equal(await evaluate('!!document.querySelector(".ceo-create-update")'),true);
  assert.equal(await evaluate('!!document.querySelector("#nav [data-project-tab=update]")'),false);
  await evaluate('document.querySelector(".ceo-create-update").click()');
  await waitFor(() => evaluate('!!document.querySelector("#new-live-update-name")'),
    'CEO update creation modal');
  await evaluate('document.querySelector("#new-live-update-name").value="Frostlight Update";' +
    'document.querySelector("#new-live-release-week").value=String(Math.floor(window.runtime.S.d/7)+8);' +
    'document.querySelector("#md .modal-actions button").click()');
  assert.ok(await evaluate('document.querySelector("#pitch-results:not([hidden])")?.textContent.includes("Frostlight Update")'));
  await evaluate('document.querySelector("#md .modal-actions button").click()');
  await waitFor(() => evaluate('window.runtime.S.ui.tab==="live" && window.runtime.S.ui.liveTab==="brief"'),
    'new live project and executive brief');
  const updateTab = '#nav [data-project-tab=update]';
  assert.equal(await evaluate(`document.querySelector("${updateTab} .project-workspace-label")?.textContent`),
    'Browser Smoke RPG - Frostlight Update');
  assert.match(await evaluate(`document.querySelector("${updateTab}")?.title`), /Update \d+\.\d+\.\d+ \(workspace\)/);
  assert.equal(await evaluate('/^Update [0-9]+[.][0-9]+[.][0-9]+$/.test(document.querySelector("#main h2")?.textContent||"")'),true);
  assert.equal(await evaluate('!!document.querySelector("#main [data-ceo-approval] .ceo-brief-summary-grid")'),true);
  assert.equal(await evaluate('!!document.querySelector("[data-ceo-directives=live]")'),true);
  assert.equal(await evaluate('!!document.querySelector("[data-update-estimate]")'),true);
  const briefReview=await evaluate('(() => {' +
    'const subtab=[...document.querySelectorAll("#main .subnav button")].find(b=>b.textContent.startsWith("CEO Brief"));' +
    'const panel=document.querySelector("[data-ceo-approval]");' +
    'const chip=panel.querySelector(".ceo-review-status");' +
    'const action=panel.querySelector(".ceo-brief-primary-action");' +
    'const right=panel.getBoundingClientRect().right;' +
    'return {marked:!!subtab?.querySelector(".pending-design-mark"),' +
    ' alert:subtab?.getAttribute("aria-label"),' +
    ' state:panel.dataset.approvalState,chipText:chip.textContent.trim(),' +
    ' role:chip.getAttribute("role"),' +
    ' headline:!!panel.querySelector(".ceo-brief-summary-grid .is-target strong"),' +
    ' budget:!!panel.querySelector(".ceo-brief-summary-grid .is-budget strong") || ' +
    '!!document.querySelector("[data-manager-first=live] .ceo-manager-primary-grid"),' +
    ' forecast:!!panel.querySelector(".ceo-brief-summary-grid .is-forecast strong"),' +
    ' action:!!action&&!action.disabled,fontWeight:Number(getComputedStyle(action).fontWeight),' +
    ' fits:right<=innerWidth+2};' +
    '})()');
  assert.equal(briefReview.marked,true,'CEO Brief shows ! while awaiting approval');
  assert.match(briefReview.alert,/CEO approval required before production/);
  assert.equal(briefReview.state,'ready');
  assert.match(briefReview.chipText,/CEO approval required/);
  assert.equal(briefReview.role,'status');
  assert.equal(briefReview.headline,true);
  assert.equal(briefReview.budget,true);
  assert.equal(briefReview.forecast,true);
  assert.equal(briefReview.action,true);
  assert.ok(briefReview.fontWeight>=650,'approval CTA has clear visual priority');
  assert.equal(briefReview.fits,true,'mobile review panel fits within viewport');
  assert.equal(await evaluate('window.approveCEOReport(window.runtime.S.releasePlans.find(p=>p.status==="draft").id)'),true);
  assert.equal(await evaluate('!!document.querySelector("#live-releases [data-release-forecast]")'),true);
  assert.equal(await evaluate('document.querySelectorAll("#live-releases [data-release-next]").length'),1);
  assert.equal(await evaluate('(() => {' +
    'const row=document.querySelector("#live-releases .readiness-circle-scroll");' +
    'return row.scrollWidth<=row.clientWidth+1 && row.querySelectorAll(".readiness-circle-tile").length===11;' +
    '})()'),true,'all eleven update rings fit at phone width');
  await evaluate('window.selectLiveTab("brief")');
  const approvedReview=await evaluate('(() => {' +
    'const subtab=[...document.querySelectorAll("#main .subnav button")].find(b=>b.textContent.startsWith("CEO Brief"));' +
    'const panel=document.querySelector("[data-ceo-approval]");' +
    'return {marked:!!subtab?.querySelector(".pending-design-mark"),state:panel.dataset.approvalState,' +
    ' text:panel.querySelector(".ceo-review-status")?.textContent.trim()};' +
    '})()');
  assert.equal(approvedReview.marked,false,'CEO ! disappears on successful approval');
  assert.equal(approvedReview.state,'approved');
  assert.match(approvedReview.text,/Approved/);
  await evaluate('window.selectLiveTab("releases")');
  assert.equal(await evaluate('!!document.querySelector("#live-releases")'),true);
  await evaluate('window.selectTab("ceo");window.selectCEOTab("performance")');
  assert.equal(await evaluate('!!document.querySelector("[data-ceo-live-overview] [data-live-trend=mau]")'),true,
    'former Live Overview graphs now render in CEO Office → Live performance');
  await evaluate('window.selectCEOTab("overview")');
  assert.equal(await evaluate('!!document.querySelector(".ceo-create-update")'),false,
    'creating an active version must replace the Create button with a workspace link');
  assert.equal(await evaluate('!!document.querySelector("#nav [data-project-tab=update]")'),true,
    'the named project tab persists beside CEO Office');
  const researchLink=await evaluate(`(() => {
    const get=selector=>document.querySelector(selector);
    const s=runtime.S, points=s.research.points;
    const destinations=new Set([...document.querySelectorAll('[data-ceo-project-launcher] button')].map(b=>b.getAttribute('onclick')));
    s.ui.researchFocus='graphics';
    window.selectLiveTab('releases');
    get('[data-requirement="signaturePairs"]').click();
    return [destinations.size,s.ui.departmentTab,document.activeElement.dataset.researchTopic,points===s.research.points];
  })()`);
  assert.deepEqual(researchLink,[2,'research','roster-expansion',true],
    'Distinct CEO links and the exact missing research card without buying it');
  const lab=await evaluate(`(() => {
    const get=selector=>document.querySelector(selector);
    const rosterOpen=get('[data-research-branch="roster"]').open;
    window.runtime.S.research={earned:500,points:500,unlocked:{}};
    window.openReleaseResearch('learn-qhd');
    const topic=document.activeElement.dataset.researchTopic;
    const learn=()=>get('[data-research-tech="learn-qhd"]').click();
    learn();
    const modal=get('#md .research-confirm-dialog');
    if(!modal || modal.scrollWidth>modal.clientWidth+2 || !modal.textContent.includes('1440p') ||
        runtime.S.research.points!==500)throw Error('Review the research price before purchase');
    get('#md .modal-actions button:last-child').click();
    if(runtime.S.research.points!==500 || runtime.S.research.unlocked['learn-qhd'])throw Error('Cancel spent RP');
    learn();
    get('#md .modal-actions button:first-child').click();
    const panel=get('[data-research-track="graphics"]');
    const progress=[...panel.querySelectorAll('.lab-tier-meter strong')].map(el=>el.textContent);
    return {rosterOpen,topic,progress,open:panel.open,visible:!!panel.querySelector('.tier-learned').offsetWidth,
      locked:!get('[data-research-tech="learn-uhd"]'),fit:panel.scrollWidth<=panel.clientWidth+1};
  })()`);
  assert.deepEqual(lab,{rosterOpen:true,topic:'learn-qhd',progress:['6/9','0/5','0/5'],
    open:true,visible:true,locked:true,fit:true},'Research shortcuts reveal the study and the group stays open after learning');
  const study=await evaluate(`(() => {
    const s=window.runtime.S, plan=s.releasePlans.find(p=>p.status==='draft');
    s.research={earned:500,points:500,unlocked:{}};
    window.selectLiveTab('features');
    const get=selector=>document.querySelector(selector);
    get('[data-live-area="art"]').click();
    window.showFeature('dynamic-weather');
    const collection=get('#catalog-art [data-feature-collection="upgrades"]');
    const grouped=collection.open && collection.scrollWidth<=collection.clientWidth+2 &&
      !get('.live-feature-catalog :is(.feature-table,[data-feature-filter],[data-feature-kind])');
    const before=JSON.stringify(plan), cash=s.cash;
    const path=[];
    for(let i=0;i<4;i++){
      const action=get('[data-live-feature="dynamic-weather"] [data-research-step]');
      if(!action || action.disabled || !action.offsetWidth)break;
      path.push(action.dataset.researchStep);
      action.click();
      get('#md .modal-actions button:first-child').click();
    }
    get('.feature-research-drawer summary').click();
    const groups=get('.feature-study-controls select');
    groups.value='sound';
    groups.dispatchEvent(new Event('change'));
    get('.feature-research-drawer [data-research-topic="learn-surround"] button').click();
    get('#md .modal-actions button:first-child').click();
    const drawer=get('.feature-research-drawer');
    return {path,grouped,points:s.research.points,tab:s.ui.liveTab,category:s.ui.featureArea,
      unlocked:!!get('[data-pick-feature="dynamic-weather"]:enabled'),
      sound:!!s.research.unlocked['learn-surround'],open:drawer.open,fit:drawer.scrollWidth<=drawer.clientWidth+2,
      untouched:JSON.stringify(plan)===before && cash===s.cash};
  })()`);
  assert.deepEqual(study,{path:['events','feature-lab','learn-hdr','weather-rendering'],
    grouped:true,points:351,tab:'features',category:'art',unlocked:true,sound:true,open:true,fit:true,untouched:true},
    'Grouped choices and inline research work on mobile without changing the approved scope');
  const tracked=await evaluate(`(()=>{
    const get=selector=>document.querySelector(selector);
    const s=runtime.S, before=JSON.stringify(s.releasePlans), cash=s.cash;
    window.openFeatureLab();
    const input=get('[data-finder="lab"] input');
    input.value='4K';
    input.focus();
    input.dispatchEvent(new Event('input',{bubbles:true}));
    window.R();
    const retained=document.activeElement.value;
    get('.catalog-matches .bt').click();
    const steps=[];
    for(let i=0;i<8 && get('[data-goal-next]');i++){
      const step=get('[data-goal-next]');
      steps.push(step.dataset.goalNext);
      step.click();
      get('#md .modal-actions button:first-child').click();
    }
    const goal=get('[data-research-goal]');
    const fit=goal.scrollWidth<=goal.clientWidth+1;
    goal.querySelector('[onclick*=showFeature]').click();
    const target=document.activeElement.dataset.techOption;
    const focused=get('[data-tech-track=graphics]').open;
    window.trackResearch('');
    return {steps,target,fit,focused,retained,area:s.ui.featureArea,
      same:JSON.stringify(s.releasePlans)===before && cash===s.cash};
  })()`);
  assert.deepEqual(tracked,{steps:['learn-qhd','learn-fps90','learn-fsr','learn-uhd'],target:'uhd',
    retained:'4K',area:'tech',fit:true,focused:true,same:true},
    'Track a locked study, skip owned prerequisites and reveal its production option without selecting it');
  const socialSwitch=await evaluate(`(async()=>{
    const {startSecondGame}=await import('/src/game-portfolio.js');
    const state=window.runtime.S;
    const error=startSecondGame(state,{n:'Second Dawn',logo:'🌊',col:'#147af0'});
    if(error) throw new Error(error);
    return ['media','watch','reviews','critics'].map(tab=>{
      window.selectSocialTab(tab);
      const button=document.querySelector('.social-game-switch button');
      const rect=button.getBoundingClientRect();
      const id=state.gameId;
      button.click();
      return rect.width>0 && rect.right<=innerWidth && state.gameId!==id &&
        state.ui.socialTab===tab && state.ui.departmentTab===tab &&
        !!document.querySelector('[data-department-subtab="'+tab+'"] #social-panel');
    });
  })()`);
  assert.deepEqual(socialSwitch,[true,true,true,true],'Switch game without leaving the current social view');
  const handoff=await evaluate(`(() => {
    const s=runtime.S, cash=s.cash, day=s.d;
    const notice=document.querySelector('#hint [data-time-pause-kind="other-game"]');
    const button=notice.querySelector('button');
    const fits=button.getBoundingClientRect().right<=innerWidth+1 && button.scrollWidth<=button.clientWidth+1;
    button.click();
    const result=[fits,s.gameId,s.ui.tab,s.ui.liveTab,runtime.speed,cash===s.cash,day===s.d];
    window.switchGame();
    return result;
  })()`);
  assert.deepEqual(handoff,[true,1,'live','releases',0,true,true],
    'Paused game shortcut opens the blocked release, preserving the clock and studio cash');
  await guide('begin');
  let finished=false;
  for (let step=0;step<1650 && !finished;step++) finished=await guide('advance');
  assert.ok(finished,'Practice, replay, account handoffs and return from Settings all complete');
  assert.deepEqual(exceptions, []);
  console.log('Department browser smoke passed: CEO Office, six metric dashboards, tools, mobile, guest and signed-in chapters, retry, Escape, replay, account handoffs, Settings return and all six chapters.');


} finally {
  socket?.close();
  chrome.kill('SIGTERM');
  await new Promise(resolve => http.close(resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
}
