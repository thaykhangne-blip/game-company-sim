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
import { ASP } from '../src/config.js';

const root = process.cwd();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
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
  await delay(1200);
  const bootDiagnostics = await evaluate('({ready:document.readyState, loading:document.querySelector("#game-loading-message")?.textContent, detail:document.querySelector("#game-loading-recovery-status")?.textContent, gateway:!!document.querySelector("#account-root .account-gateway-screen"), main:!!window.runtime})');
  console.log('Startup diagnostics', JSON.stringify(bootDiagnostics), 'Browser exceptions:', JSON.stringify(exceptions));
  await waitFor(() => evaluate('document.readyState === "complete" && !!document.querySelector("#account-root .account-gateway-screen")'),
    'account entry screen');
  assert.equal(await evaluate('document.querySelector("#game-loading").hidden'),true,
    'fresh visitors must see account choices before the progress overlay');
  assert.equal(await evaluate('document.querySelector("#top-loading").hidden'),true,
    'the top loading bar stays hidden on an idle account entry');
  const entry=await evaluate('({options:[...document.querySelectorAll("#account-root .account-entry-actions button")].map(b=>b.textContent.trim()),' +
    'topHidden:getComputedStyle(document.querySelector("#top")).display===' + "'none'" + ',' +
    'navHidden:getComputedStyle(document.querySelector("#nav")).display===' + "'none'" + ',' +
    'workspaceEmpty:!document.querySelector("#main").childElementCount})');
  assert.deepEqual(entry.options,['Create account','Log in','Play as guest']);
  assert.equal(entry.topHidden,true,'the entry screen has no empty header bar');
  assert.equal(entry.navHidden,true,'the game navigation is hidden before access is chosen');
  assert.equal(entry.workspaceEmpty,true,'studio creation is deferred until entry');
  const guestGeometry=`(() => {
    const button=document.querySelector('.account-entry-actions button:last-child');
    const rect=button.getBoundingClientRect(),style=getComputedStyle(button);
    const range=document.createRange();
    range.selectNodeContents(button);
    const label=range.getBoundingClientRect();
    return {x:rect.left+rect.width/2,y:rect.top+rect.height/2,textY:label.top+label.height/2,
      radius:parseFloat(style.borderTopLeftRadius),hover:button.matches(':hover')};
  })()`;
  // Measure hover after the entry animation has settled, even on a slow startup.
  await evaluate(`Promise.all(document.querySelector('.account-entry-panel').getAnimations()
    .map(animation=>animation.finished)).then(()=>true)`);
  const guest=await evaluate(guestGeometry);
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:guest.x,y:guest.y},sessionId);
  await delay(200);
  const hovered=await evaluate(guestGeometry);
  assert.ok(hovered.hover && hovered.radius>0,'Guest hover retains the button corners');
  assert.ok(Math.abs(hovered.y-hovered.textY)<2 && hovered.y===guest.y,
    'The guest label stays centered without shifting on hover');
  // Verify the full entry layout never creates a page scrollbar, even on
  // shorter desktop and mobile viewports. Login forms can scroll internally
  // only when constrained by unusually small displays or browser zoom.
  for(const [width,height] of [[1440,800],[1280,720],[900,600],[390,720]]){
    await send('Emulation.setDeviceMetricsOverride',
      {width,height,deviceScaleFactor:1,mobile:width<691},sessionId);
    const bounds=await evaluate('(() => {const frame=document.querySelector(".account-gateway-layout").getBoundingClientRect();' +
      'const root=document.querySelector("#account-root");' +
      'return {top:frame.top,bottom:frame.bottom,left:frame.left,right:frame.right,' +
      'scrollHeight:root.scrollHeight,clientHeight:root.clientHeight,' +
      'docScroll:document.documentElement.scrollHeight,docClient:document.documentElement.clientHeight,' +
      'bodyScroll:document.body.scrollHeight,bodyClient:document.body.clientHeight};})()');
    assert.ok(bounds.top>=-1 && bounds.bottom<=height+1,
      'login card must fit viewport height '+height+': '+JSON.stringify(bounds));
    assert.ok(bounds.left>=-1 && bounds.right<=width+1,
      'login card must fit viewport width '+width+': '+JSON.stringify(bounds));
    assert.ok(bounds.scrollHeight<=bounds.clientHeight+1,
      'account gateway must never have a page scrollbar: '+JSON.stringify(bounds));
    assert.ok(bounds.docScroll<=bounds.docClient+1,
      'document must not scroll behind the gateway: '+JSON.stringify(bounds));
    for(const view of ['register','login']){
      await evaluate('window.accountView("'+view+'")');
      const content=await evaluate('(() => {const c=document.querySelector(".account-entry-content");' +
        'const r=c.getBoundingClientRect();const heading=c.querySelector(".account-kicker").getBoundingClientRect();' +
        'const back=c.querySelector(".account-action").getBoundingClientRect();' +
        'return {height:c.clientHeight,scroll:c.scrollHeight,top:r.top,bottom:r.bottom,' +
        'first:heading.top,last:back.bottom,overflow:getComputedStyle(c).overflowY};})()');
      assert.equal(content.overflow,'hidden',view+' should not have an internal scrollbar');
      assert.ok(content.scroll<=content.height+2,
        view+' must fit '+width+'x'+height+' without content overflow: '+JSON.stringify(content));
      assert.ok(content.first>=content.top-2 && content.last<=content.bottom+2,
        view+' must keep every control inside the panel: '+JSON.stringify(content));
    }
    await evaluate('window.accountView("welcome")');
  }
  // The desktop navigation checks need a width above the compact toolbar breakpoint.
  await send('Emulation.setDeviceMetricsOverride',
    { width: 1440, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
  await evaluate('window.accountView("register")');
  assert.equal(await evaluate('!!document.querySelector("#account-root input[name=name]")'),true,
    'Create account opens the registration form');
  await evaluate('window.accountView("login")');
  assert.equal(await evaluate('!!document.querySelector("#account-root input[name=email]")'),true,
    'Log in opens the sign-in form');
  // Hold a rejected sign-in open to verify the actual pressed control and
  // retry behavior. No credentials or traffic leave the browser.
  const loginFeedback=await evaluate(`(async()=>{
    const original=window.fetch;
    let finish,requests=0;
    window.fetch=()=>{requests++;return new Promise(resolve=>{finish=resolve;});};
    try {
      const form=document.querySelector('.account-form');
      const button=form.querySelector('[type=submit]');
      form.elements.email.value='test@example.com';
      form.elements.password.value='test-password';
      button.click();button.click();
      const spinning=!!button.querySelector('svg.account-button-sync-icon') &&
        button.disabled && button.getAttribute('aria-busy')==='true';
      finish(Response.json({error:'Sign-in failed.'},{status:401}));
      await new Promise(resolve=>setTimeout(resolve,20));
      return {requests,spinning,restored:button.isConnected && !button.disabled &&
        !button.querySelector('svg') && !button.hasAttribute('aria-busy'),
        email:form.elements.email.value,error:form.querySelector('[role=alert]').textContent};
    } finally {window.fetch=original;}
  })()`);
  assert.deepEqual(loginFeedback,{requests:1,spinning:true,restored:true,
    email:'test@example.com',error:'Sign-in failed.'});
  await evaluate('window.accountView("guest-warning")');
  assert.match(await evaluate('document.querySelector("#account-root [role=alert]")?.textContent'),
    /Guest saves stay in this browser/i);
  const guestTransition=await evaluate(`(async()=>{
    const going=window.accountContinueGuest();
    const overlay=document.querySelector('#game-loading');
    const shown=!overlay.hidden && overlay.getAttribute('aria-hidden')==='false';
    await going;
    return {shown,finished:overlay.dataset.finished==='true'};
  })()`);
  assert.deepEqual(guestTransition,{shown:true,finished:true},
    'progress bar is shown only after guest consent and completes after startup');
  await waitFor(() => evaluate('!document.body.classList.contains("account-gateway") && !!document.querySelector("#splash .big")'),
    'confirmed local guest access');
  await send('Page.bringToFront', {}, sessionId);
  const splash = await evaluate('({ navHidden: document.querySelector("#nav").hidden,' +
    ' navCount: document.querySelectorAll("#nav button").length,' +
    ' title: document.querySelector("#splash h1")?.textContent })');
  assert.equal(splash.navHidden, true, 'workspace tabs must be hidden on the title screen');
  assert.equal(splash.navCount, 0, 'no Development/Live/Finance tabs exist before a game starts');
  assert.match(splash.title, /Gacha Tycoon/);
  const designTokens=await evaluate('(() => {' +
    'const root=getComputedStyle(document.documentElement);' +
    'const sheet=[...document.styleSheets].some(s=>s.href?.endsWith("/src/studio-os.css"));' +
    'return {sheet,bg:root.getPropertyValue("--bg").trim(),' +
    'motion:root.getPropertyValue("--motion-standard").trim(),' +
    'splashRadius:getComputedStyle(document.querySelector(".big")).borderRadius};})()');
  assert.deepEqual(designTokens,{sheet:true,bg:'#0b0b0d',motion:'210ms',splashRadius:'15px'},
    'the shared design layer must load with the game, rather than being a disconnected mockup');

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
  assert.equal(await evaluate('getComputedStyle(document.querySelector("#md>div")).borderRadius'),
    '18px','the actual creation dialog uses the same modern surface radius');
  const modalFooter=await evaluate('(() => {const actions=document.querySelector("#md .modal-actions");' +
    'const style=getComputedStyle(actions);return {position:style.position,' +
    'paddingTop:style.paddingTop,borderTop:style.borderTopWidth,background:style.backgroundColor};})()');
  assert.deepEqual(modalFooter,{position:'static',paddingTop:'0px',
    borderTop:'0px',background:'rgba(0, 0, 0, 0)'},
    'modal buttons belong directly on the panel with no separate footer surface');
  await createStudio(evaluate,key);
  await openFirstPitch(evaluate,key);
  await evaluate(`document.querySelector('[data-pitch="development"] [data-pitch-action="edit"]').click();
    document.querySelector('#pitch-pack').value='manual';
    document.querySelector('[data-pitch-action="save"]').click()`);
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
  const masthead=await evaluate('(() => {const date=document.querySelector("#top .st[data-stat=date]");' +
    'const first=document.querySelector("#top .st");return {' +
    'date:!!date,display:getComputedStyle(first).display,' +
    'minDate:parseFloat(getComputedStyle(date).minWidth),' +
    'speed:!!document.querySelector("#top .hud-speed-controls")};})()');
  assert.equal(masthead.date,true,'date has a stable stat identity for spacing');
  assert.equal(masthead.display,'grid','top metrics align their labels and values');
  assert.ok(masthead.minDate>=145,'the date is wide enough for week and day values');
  assert.equal(masthead.speed,true);
  assert.equal(await evaluate('getComputedStyle(document.querySelector("#nav .bt")).borderRadius'),
    '11px', 'primary tabs use the unified Apple dark control shape');
  // Saved accessibility settings disable motion everywhere, not just in CEO Brief.
  await evaluate('window.runtime.S.settings.reducedMotion=true;window.R()');
  const reduced=await evaluate('({flag:document.documentElement.dataset.reducedMotion,' +
    'transition:getComputedStyle(document.querySelector("#nav .bt")).transitionDuration})');
  assert.deepEqual(reduced,{flag:'true',transition:'0s'});
  await evaluate('window.runtime.S.settings.reducedMotion=false;window.R()');
  assert.equal(await evaluate('document.documentElement.dataset.reducedMotion'),'false');
  assert.equal(await evaluate('document.documentElement.dataset.appearance'),'dark',
    'the existing dark UI remains the default for current and older saves');
  await evaluate('window.selectTab("settings")');
  const bar=await evaluate('(() => {const el=document.querySelector("#top-loading");' +
    'const style=getComputedStyle(el);const rect=el.getBoundingClientRect();' +
    'return {shown:!el.hidden,position:style.position,top:rect.top,height:rect.height,pointer:style.pointerEvents};})()');
  assert.equal(bar.shown,true,'navigation opens a short top-edge loading pulse');
  assert.equal(bar.position,'fixed');
  assert.ok(bar.top<1 && bar.top>=-1);
  assert.equal(bar.height,3);
  assert.equal(bar.pointer,'none','top indicator cannot block clicks');
  const choices=await evaluate('(() => {const items=[...document.querySelectorAll("[data-appearance-choice]")];' +
    'return items.map(item=>[item.dataset.appearanceChoice,item.getAttribute("aria-pressed")])})()');
  assert.deepEqual(choices,[['light','false'],['dark','true']]);
  const viewTransitionsSupported = await evaluate('typeof document.startViewTransition==="function"');
  assert.equal(await evaluate('window.changeAppearance("light")'),true);
  if (viewTransitionsSupported) {
    const fade = await evaluate('(() => ({old:getComputedStyle(document.documentElement,"::view-transition-old(root)").animationName,' +
      'next:getComputedStyle(document.documentElement,"::view-transition-new(root)").animationName}))()');
    assert.match(fade.old,/studio-appearance-fade-out/);
    assert.match(fade.next,/studio-appearance-fade-in/);
  }
  const bright=await evaluate('(() => {const get=s=>getComputedStyle(document.querySelector(s));' +
    'return {mode:document.documentElement.dataset.appearance,' +
    'rootColor:getComputedStyle(document.documentElement).getPropertyValue("--brand").trim(),' +
    'body:get("body").backgroundColor,nav:get("#nav").backgroundColor,' +
    'panel:get(".settings-appearance").backgroundColor,' +
    'modalTheme:document.querySelector("meta[name=theme-color]").content,' +
    'selected:document.querySelector("[data-appearance-choice=light]").getAttribute("aria-pressed"),' +
    'font:get("body").fontFamily,' +
    'displayFont:get("#main h2").fontFamily,' +
    'buttonFont:get(".appearance-choice").fontFamily,' +
    'fileType:document.querySelector(".settings-data input[type=file]").accept,' +
    'sheet:[...document.styleSheets].some(x=>x.href?.endsWith("/src/apple-light.css"))};})()');
  assert.equal(bright.mode,'light');
  assert.equal(bright.rootColor,'#007aff');
  assert.equal(bright.body,'rgb(245, 245, 247)');
  assert.equal(bright.panel,'rgb(255, 255, 255)');
  assert.equal(bright.modalTheme,'#f5f5f7');
  assert.equal(bright.selected,'true');
  assert.equal(bright.sheet,true);
  assert.match(bright.font,/SF Pro Text/,'Apple devices use San Francisco Text');
  assert.match(bright.font,/Inter/,'Windows and Linux use Inter as a close SF alternative');
  assert.match(bright.displayFont,/SF Pro Display/,'headings use the display-weight family');
  assert.match(bright.displayFont,/Inter/,'display typography retains the Inter fallback');
  assert.match(bright.buttonFont,/SF Pro Text|Inter/,'buttons match the light UI typeface');
  assert.equal(bright.fileType,'.txt');
  await evaluate('window.selectDepartment("market-research")');
  const lightMarket=await evaluate('(() => {const tile=document.querySelector(".market-headline-stats>div");' +
    'const table=document.querySelector(".market-ranking-row");return {' +
    'tile:getComputedStyle(tile).backgroundColor,ranking:getComputedStyle(table).backgroundColor,' +
    'title:getComputedStyle(document.querySelector("#main h2")).color};})()');
  assert.match(lightMarket.tile,/rgb\(249, 250, 252\)|rgb\(255, 255, 255\)/);
  assert.match(lightMarket.ranking,/rgb\(255, 255, 255\)/);
  assert.equal(lightMarket.title,'rgb(29, 29, 31)');
  await evaluate('window.openStudioChat()');
  const brightChat=await evaluate('(() => {const shell=document.querySelector(".advisor-chat-shell");' +
    'return {visible:!!shell,background:shell?getComputedStyle(shell).backgroundColor:null};})()');
  assert.deepEqual(brightChat,{visible:true,background:'rgb(255, 255, 255)'},
    'CEO chat should switch with the rest of the light UI');
  await evaluate('window.closeAdvisorChat()');
  assert.equal(await evaluate('window.manualSave()'),true);
  await send('Page.reload',{ignoreCache:true},sessionId);
  await waitFor(()=>evaluate('window.runtime?.S?.settings?.appearance==="light" && ' +
    'document.documentElement.dataset.appearance==="light"'),
    'light appearance persisted through browser reload');
  await evaluate('window.selectTab("settings")');
  assert.equal(await evaluate('window.changeAppearance("dark")'),true);
  const darkAgain=await evaluate('(() => ({mode:document.documentElement.dataset.appearance,' +
    'bg:getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(),' +
    'panel:getComputedStyle(document.querySelector(".settings-appearance")).backgroundColor,' +
    'selected:document.querySelector("[data-appearance-choice=dark]").getAttribute("aria-pressed")}))()');
  assert.deepEqual(darkAgain,{mode:'dark',bg:'#0b0b0d',panel:'rgb(28, 28, 30)',selected:'true'},
    'switching back restores the Apple-inspired dark palette, not a light recoloring');
  await evaluate('window.selectTab("dev")');
  assert.equal(await evaluate('document.querySelector("#nav [aria-current=page]")?.textContent.includes("Launch-a-Game")'),
    true, 'new games open Launch-a-Game in the Development department');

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
  await evaluate('(() => {const dropdown=document.querySelector("[data-department-nav]");dropdown.open=true;' +
    'const market=[...dropdown.querySelectorAll(".department-tool-link")].find(x=>x.textContent.includes("Market Research"));' +
    'market.click();})()');
  const refinedNav=await evaluate('(() => {const nav=document.querySelector("#main > nav.subnav");' +
    'const button=nav.querySelector(".subnav-button");const active=nav.querySelector("[aria-current=page]");' +
    'const context=document.querySelector(".market-context-note");return {' +
    'height:nav.getBoundingClientRect().height,buttonHeight:parseFloat(getComputedStyle(button).minHeight),' +
    'gap:parseFloat(getComputedStyle(nav).marginBottom),' +
    'activeShadow:getComputedStyle(active).boxShadow,' +
    'context:!!context,contextOpen:context?.open||false};})()');
  assert.ok(refinedNav.height<60,'secondary nav should be compact');
  assert.equal(refinedNav.buttonHeight,34);
  assert.ok(refinedNav.gap<=12,'content should sit closer to the nav');
  assert.match(refinedNav.activeShadow,/inset/,'secondary active state uses the same purple accent');
  assert.equal(refinedNav.context,true,'market caveats remain available contextually');
  assert.equal(refinedNav.contextOpen,false,'market caveats do not dominate the screen');
  await evaluate('window.selectSocialTab("watch")');
  assert.equal(await evaluate('window.runtime.S.ui.tab'), 'department');
  assert.equal(await evaluate('window.runtime.S.ui.departmentId'), 'social-community');
  assert.equal(await evaluate('window.runtime.S.ui.departmentTab'), 'watch');
  assert.equal(await evaluate('window.runtime.S.ui.socialTab'), 'watch');
  await evaluate('window.selectTab("ceo")');
  assert.equal(await evaluate('document.querySelector("#main h2")?.textContent'), 'CEO Office - Browser Smoke RPG');
  assert.equal(await evaluate('!!document.querySelector("[data-ceo-office-section=overview]")'),true);
  await evaluate('window.selectCEOTab("decisions")');
  assert.equal(await evaluate('!!document.querySelector("[data-ceo-office-section=decisions]")'),true);
  await evaluate('window.selectCEOTab("overview")');
  assert.equal(await evaluate('!!document.querySelector("[data-ceo-office-section=overview]")'),true);
  await evaluate('window.selectTrainingTab("staff")');
  assert.equal(await evaluate('!!document.querySelector("#training-staff")'), true);
  // The frost must extend beyond #main's overflow clip, behind the
  // notification and primary nav, with no side or top seam.
  await delay(450);
  await evaluate('document.querySelector("#hint").innerHTML=' +
    '"<strong>Action required</strong><span> Review staffing before resuming.</span>"');
  assert.equal(await evaluate('document.querySelector("#sticky-menu-frost").classList.contains("is-active")'),false);
  await evaluate('(() => {const main=document.querySelector("#main");' +
    'const spacer=document.createElement("div");spacer.style.height="1900px";' +
    'main.appendChild(spacer);main.scrollTop=520;main.dispatchEvent(new Event("scroll"));})()');
  const sticky=await evaluate('(() => {const main=document.querySelector("#main");' +
    'const menu=main.querySelector(":scope > nav.subnav");' +
    'const frost=document.querySelector("#sticky-menu-frost");' +
    'const nav=document.querySelector("#nav"),hint=document.querySelector("#hint");' +
    'const fr=frost.getBoundingClientRect(),mr=menu.getBoundingClientRect();' +
    'return {stuck:menu.classList.contains("is-stuck"),' +
    'active:frost.classList.contains("is-active"),' +
    'filter:getComputedStyle(frost).backdropFilter||getComputedStyle(frost).webkitBackdropFilter,' +
    'pointer:getComputedStyle(frost).pointerEvents,' +
    'edge:getComputedStyle(frost).borderBottomWidth,' +
    'shadow:getComputedStyle(frost).boxShadow,' +
    'frostMask:getComputedStyle(frost).maskImage||getComputedStyle(frost).webkitMaskImage,' +
    'frostComposite:getComputedStyle(frost).maskComposite,' +
    'menuBackground:getComputedStyle(menu).backgroundColor,' +
    'left:fr.left,right:fr.right,width:fr.width,windowWidth:innerWidth,' +
    'top:fr.top,bottom:fr.bottom,primaryBottom:nav.getBoundingClientRect().bottom,' +
    'menuBottom:mr.bottom,hintTop:hint.getBoundingClientRect().top,' +
    'hintBottom:hint.getBoundingClientRect().bottom,' +
    'mainTop:main.getBoundingClientRect().top,menuTop:mr.top,' +
    'topPadding:parseFloat(getComputedStyle(main).paddingTop),' +
    'layers:[getComputedStyle(frost).zIndex,getComputedStyle(menu).zIndex,' +
    'getComputedStyle(hint).zIndex,getComputedStyle(nav).zIndex].map(Number)};})()');
  assert.equal(sticky.stuck,true,'submenu should stick while workspace content scrolls');
  assert.equal(sticky.active,true,'global frost follows the sticky state');
  assert.match(sticky.filter,/blur\(42px\)/);
  assert.equal(sticky.pointer,'none','frost cannot block banner or menu interactions');
  assert.equal(sticky.edge,'0px','the blur has no horizontal bottom rule');
  assert.equal(sticky.shadow,'none','the frost has no edge shadow beneath the submenu');
  assert.match(sticky.frostMask,/calc\(100% - 56px\)/,
    'the soft frost fades gradually below the menu rather than across its text');
  assert.match(sticky.frostMask,/24px/,
    'both side edges also have a gradual fade');
  assert.match(sticky.frostComposite,/^intersect(?:, intersect)*$/,
    'the horizontal and vertical edge masks must combine');
  assert.ok(Math.abs(sticky.left)<1 && Math.abs(sticky.right-sticky.windowWidth)<1,
    'frost fills both gutters and the entire viewport');
  assert.ok(Math.abs(sticky.top-sticky.primaryBottom)<=2,
    'frost begins directly below the primary menu without a seam');
  assert.ok(Math.abs(sticky.bottom-sticky.menuBottom-68)<=2,
    'frost extends 68px below the submenu so the 56px feather is fully outside it');
  assert.equal(sticky.menuBackground,'rgb(28, 28, 30)',
    'the Apple dark sticky menu remains opaque while its background feathers into content');
  assert.ok(sticky.top<=sticky.hintTop+1 && sticky.bottom>=sticky.hintBottom-1,
    'frost extends behind the whole notification banner');
  assert.ok(sticky.layers[0]<sticky.layers[1] && sticky.layers[1]<sticky.layers[2] &&
    sticky.layers[2]<sticky.layers[3], 'frost stays behind all navigation controls and notifications');
  assert.ok(Math.abs(sticky.menuTop-sticky.mainTop-sticky.topPadding)<2);
  await evaluate('(() => {const main=document.querySelector("#main");' +
    'main.scrollTop=0;main.dispatchEvent(new Event("scroll"));})()');
  assert.equal(await evaluate('document.querySelector("#sticky-menu-frost").classList.contains("is-active")'),false);
  assert.equal(await evaluate('document.querySelector("#main > nav.subnav")?.classList.contains("is-stuck")'),false);
  await evaluate('window.selectTab("finance")');
  assert.equal(await evaluate('!!document.querySelector(".finance-screen")'), true);
  await send('Emulation.setDeviceMetricsOverride',
    { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
  const mobile = await evaluate('(() => { const nav=document.querySelector("[data-department-nav]"); nav.open=true; return {' +
    ' viewport:innerWidth, documentWidth:document.documentElement.scrollWidth,' +
    ' menuWidth:nav.querySelector(".department-nav-list").getBoundingClientRect().width }; })()');
  assert.ok(mobile.menuWidth <= mobile.viewport);
  assert.ok(mobile.documentWidth <= mobile.viewport + 2);

  // A new studio starts under explicit CEO approval, without a hired manager.
  await evaluate('window.selectTab("ceo")');
  assert.equal(await evaluate('!!document.querySelector("[data-ceo-project-launcher] .world-art")'), true);
  assert.equal(await evaluate('!!document.querySelector("[data-ceo-directives=launch]")'), false);
  await evaluate('window.selectDevelopmentTab("brief")');
  const launchMenus = await evaluate(`(async()=>{
    const results=[];
    for (const group of document.querySelectorAll('.development-subnav details')) {
      group.querySelector('summary').click();
      // Wait for native details content to become visible before measuring.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const menu=group.querySelector('.subnav-dropdown-menu');
      const {left,right,width}=menu.getBoundingClientRect();
      results.push(group.open && left>=0 && right<=innerWidth && width>0 && menu.scrollWidth<=menu.clientWidth+1);
      group.open=false;
    }
    return results;
  })()`);
  assert.deepEqual(launchMenus,[true,true],'both launch menus fit the mobile viewport');
  assert.equal(await evaluate(`document.querySelector('.development-subnav > button:nth-child(4)')?.textContent.trim()`),'Roster');
  const start = await evaluate('({draft:window.runtime.S.executivePlanning?.launch?.status,' +
    'form:!!document.querySelector("[data-ceo-directives=launch]"),' +
    'review:!!document.querySelector("[data-ceo-approval=launch]"),' +
    'saved:document.querySelector("#ceo-strategy")?.value})');
  assert.deepEqual(start, { draft:'draft',form:true,review:true,saved:'balanced' });
  const brief=await evaluate('({direction:!!document.querySelector(".ceo-brief-core-fields"),' +
    ' targets:document.querySelectorAll(".ceo-proposal-table input[type=number]").length,' +
    ' summary:!!document.querySelector(".ceo-brief-summary-grid"),' +
    ' extras:[...document.querySelectorAll("details[data-detail-key]")].some(d=>d.dataset.detailKey==="executive:forecast"),' +
    ' managerCards:document.querySelectorAll(".executive-manager-grid").length})');
  assert.deepEqual(brief,{direction:true,targets:3,summary:true,extras:true,managerCards:0});
  const mode=await evaluate(`(()=>{
    const button=document.querySelector('.ceo-scope-toggle');
    const visible=()=>document.querySelector('#ceo-target-characters').getClientRects().length>0;
    const initial=visible();
    button.click();
    return {initial,editing:visible(),label:button.textContent};
  })()`);
  assert.deepEqual(mode,{initial:false,editing:true,label:'Save'});
  assert.equal(await evaluate('!!document.querySelector("#ceo-notes")'),false);
  await evaluate('window.runtime.S.executivePlanning.launch.directives.notes="Legacy note"');
  await evaluate('(() => { document.querySelector("#ceo-strategy").value="roster";' +
    ' document.querySelector("#ceo-quality").value="polish";' +
    ' document.querySelector("#ceo-launch-limited").value="2";' +
    ' document.querySelector("#ceo-launch-weapon").value="1";' +
    ' document.querySelector("#ceo-launch-campaign").value="community";' +
    ' document.querySelector("#ceo-launch-livestream").value="yes";' +
    ' document.querySelector("#ceo-budget").value="950000"; })()');
  assert.deepEqual(await evaluate(`(() => {
    document.querySelector('#ceo-launch-weapon').dispatchEvent(new Event('input',{bubbles:true}));
    return [document.querySelector('[data-launch-estimate]')?.innerText.includes('4 banners'),
      runtime.S.executivePlanning.launch.directives.launchBanners.weapon];
  })()`),[true,0],'Preview updates without changing the saved order');
  await evaluate('document.querySelector(".ceo-scope-toggle").click()');
  assert.equal(await evaluate('document.querySelector(".ceo-scope-toggle").textContent'),'Edit');
  assert.equal(await evaluate('window.approveCEOReport(null)'),false,
    'the incomplete launch concept must block approval after saving the visible edits');
  assert.equal(await evaluate('window.runtime.S.executivePlanning.launch.directives.strategy'),'roster',
    'Approve uses visible choices instead of an older saved snapshot');
  assert.equal(await evaluate('window.runtime.S.executivePlanning.launch.status'),'draft');
  assert.equal(await evaluate('window.saveCEODirectives(null)'), true);
  assert.equal(await evaluate('window.runtime.S.executivePlanning.launch.directives.strategy'),
    'roster');
  assert.equal(await evaluate('window.runtime.S.executivePlanning.launch.status'), 'draft',
    'saving instructions is not approval');
  const didSave = await evaluate('window.manualSave()');
  assert.equal(didSave, true, 'new CEO directives must save correctly');
  await send('Page.reload', { ignoreCache: true }, sessionId);
  await waitFor(() => evaluate('window.runtime?.S?.executivePlanning?.launch?.directives?.strategy==="roster"'),
    'CEO directive restored from local save');
  assert.equal(await evaluate('window.runtime.S.executivePlanning.launch.directives.quality'),'polish');
  assert.equal(await evaluate('window.runtime.S.executivePlanning.launch.directives.notes'),'Legacy note');
  assert.deepEqual(await evaluate('window.runtime.S.executivePlanning.launch.directives.launchMarketing'),
    {campaign:'community',livestream:true});
  assert.deepEqual(await evaluate('window.runtime.S.executivePlanning.launch.directives.launchBanners'),
    {limited:2,weapon:1});

  await evaluate('window.selectDevelopmentTab("brief")');
  // Verify the shipped styles and actual artwork, including both sprite sheets.
  const artwork = await evaluate(`(async () => {
    const worlds = [...document.querySelectorAll('.launch-choice .world-art')];
    const { itemArt } = await import('./src/gacha-art.js');
    const sample = document.createElement('div');
    sample.innerHTML = itemArt({}, {id:1,t:'5c'}) + itemArt({}, {id:2,t:'4w',type:'bow'});
    document.body.append(sample);
    try {
      return await Promise.all([...worlds, ...sample.children].map(async node => {
        const pseudo = node.classList.contains('item-art') ? '::before' : null;
        const url = getComputedStyle(node,pseudo).backgroundImage.slice(5,-2);
        const picture = new Image();
        picture.src = url;
        await picture.decode();
        return node.offsetWidth > 0 && node.offsetHeight > 0 && picture.naturalWidth > 0
          ? new URL(url).pathname.split('/').pop() : null;
      }));
    } finally { sample.remove(); }
  })()`);
  assert.deepEqual(artwork.sort(), ['armory.webp','dark-fantasy.webp','fantasy.webp',
    'heroes.webp','space.webp','urban.webp']);
  await evaluate('document.querySelectorAll(".launch-concept-group")[0].querySelector(".launch-choice").click()');
  await evaluate('document.querySelectorAll(".launch-concept-group")[1].querySelector(".launch-choice").click()');
  assert.equal(await evaluate('window.runtime.S.g.theme'), 'fantasy');
  assert.equal(await evaluate('window.runtime.S.g.mechanics'), 'action-rpg');
  await evaluate('document.querySelector(".launch-brief-features button").click()');
  assert.equal(await evaluate('window.runtime.S.ui.devTab'),'features',
    'a fresh brief should open feature selection in one click');
  assert.equal(await evaluate('document.querySelectorAll(".launch-feature-option").length'),24);
  await evaluate('document.querySelector(".launch-catalog-header .workspace-actions button").click()');
  assert.equal(await evaluate('window.runtime.S.ui.devTab'),'overview');
  assert.equal(await evaluate('document.querySelectorAll("[data-open-catalog=launch]").length'),1);
  await evaluate('document.querySelector("[data-open-catalog=launch]").click()');
  assert.equal(await evaluate('document.querySelectorAll(".launch-feature-option").length'),24);
  for (const [key] of ASP) {
    await evaluate(`document.querySelector('[data-live-area="${key}"]').click()`);
    const track=await evaluate(`(() => {
      const panels=document.querySelectorAll('[data-feature-area]:not([hidden])');
      const card=panels[0];
      if(panels.length!==1 || card.dataset.featureArea!=='${key}') return 'wrong category';
      card.querySelector('.launch-feature-option').click();
      return card.querySelector('[data-tech-track]')?.dataset.techTrack || null;
    })()`);
    assert.equal(track,({tech:'graphics',audio:'sound',comm:'languages'})[key]||null);
    assert.equal(await evaluate(`window.runtime.S.inv["${key}"]`), 1);
  }
  assert.equal(await evaluate('document.querySelectorAll(".launch-feature-option[aria-pressed=true]").length'),6);
  const trackSelection=await evaluate(`(() => {
    chooseFeatureArea('gameplay');
    const find=()=>document.querySelector('[data-aspect-track="gameplay:1"]');
    const pick=()=>find().querySelector('[data-feature="aspect-gameplay-character-trial"]');
    const before=runtime.S.cash;
    find().querySelector('summary').click();
    const includesPrice=/WP/.test(pick().innerText) && /pts/.test(pick().innerText);
    pick().click();
    return [document.querySelectorAll('[data-aspect-track]').length,includesPrice,
      find().open,pick().getAttribute('aria-pressed'),runtime.S.launchFeatures.length,before===runtime.S.cash];
  })()`);
  assert.deepEqual(trackSelection,[30,true,true,'true',7,true]);
  const shortcut=await evaluate(`(() => {
    const cash=runtime.S.cash, link=document.querySelector('#hint .project-next button');
    const fits=link.getBoundingClientRect().right<=innerWidth+1;
    link.click();
    return [fits,runtime.S.ui.devTab,runtime.S.executivePlanning.launch.status,runtime.S.cash===cash];
  })()`);
  assert.deepEqual(shortcut,[true,'brief','draft',true],'Feature handoff opens review without spending or approving');
  await evaluate('document.querySelector(".launch-brief-features button").click()');
  assert.equal(await evaluate('window.runtime.S.ui.devTab'),'overview',
    'a brief with selected features should open the planner');
  assert.equal(await evaluate('document.querySelectorAll("[data-readiness-tab=features]").length'),1);
  assert.equal(await evaluate('document.querySelectorAll("[data-readiness-tab=gameplay]").length'),0);
  await evaluate('window.hire("des",1);window.hire("art",1);window.hire("eng",1);window.hire("cm",1)');
  assert.equal(await evaluate('window.runtime.S.ph'),0);
  assert.equal(await evaluate('window.beginProd()'),false,
    'engine must reject unapproved launch commissions');
  const before = await evaluate('window.runtime.S.cash');
  assert.equal(await evaluate('window.openLaunchExecutiveReview()'),true);
  assert.equal(await evaluate('!document.querySelector("#md").hidden'),true,
    'one launch approval dialog opens');
  assert.equal(await evaluate('!!document.querySelector("[data-executive-report=launch]")'),true);
  assert.match(await evaluate('document.querySelector("#md [data-executive-report]").innerText'),
    /Community preview.*Launch day livestream/);
  await evaluate('window.mc(0)');
  await waitFor(() => evaluate('window.runtime.S.ph===1'),'CEO approval begins actual production');
  assert.equal(await evaluate('window.runtime.S.executivePlanning.launch.status'),'approved');
  const cost = await evaluate('window.runtime.S.executivePlanning.launch.approvedReport.financial.plannedInvestment');
  assert.ok(cost > 0);
  assert.equal(await evaluate('window.runtime.S.cash'),before-cost);
  const after = await evaluate('window.runtime.S.cash');
  assert.equal(await evaluate('window.beginProd()'),false);
  assert.equal(await evaluate('window.runtime.S.cash'),after,
    'production launch costs cannot be charged twice');
  assert.equal(await evaluate('window.runtime.S.managementLegacy.entries.some(e=>e.kind==="launch-approval")'),
    true);
  // Check the rendered arc, not just the CSS class. Scrub the browser's
  // actual animation so this test doesn't depend on frame rates in CI.
  const rings = await evaluate(`(() => {
    const select = selector => document.querySelector(selector);
    const phaseLine = () => getComputedStyle(select('.release-ring-group[aria-current] .ring-heading'),'::after').animationName;
    const arc = () => select('[data-readiness-tab=features] .readiness-circle-ring');
    const result = { production:phaseLine() };
    const original=runtime.S;
    try {
      const state = runtime.S = structuredClone(original);
      const draw = () => R({persist:false});
      draw();
      const jobs = Object.entries(state.jobs).filter(([id])=>id.startsWith('a:'));
      for (const [,job] of jobs) job.prog = job.need / 2;
      draw();
      const target = Number(arc().closest('button').dataset.completion);
      const motion = arc().getAnimations().find(animation=>animation.animationName==='ring-fill');
      if (!motion) throw Error('No progress animation at '+target+'%');
      motion.pause();
      motion.currentTime = motion.effect.getTiming().duration / 2;
      const visible = parseFloat(getComputedStyle(arc()).getPropertyValue('--readiness-progress'));
      result.partial = visible > 0 && visible < target;
      result.gradient = getComputedStyle(arc()).backgroundImage.includes('conic-gradient');
      motion.finish();
      result.settled = parseFloat(getComputedStyle(arc()).getPropertyValue('--readiness-progress'))===target;
      for (const [id] of jobs) { state.q[id.slice(2)] = 80; delete state.jobs[id]; }
      state.ph=2;
      draw();
      result.complete = getComputedStyle(arc(),'::after').animationName;
      result.post = phaseLine();
      result.badge = getComputedStyle(select('[data-production-phase]')).animationName;
      result.final = arc().closest('button').dataset.completion;
      state.settings.reducedMotion=true;
      draw();
      result.quiet = [getComputedStyle(arc()).animationName,getComputedStyle(arc(),'::after').animationName,phaseLine()];
      return result;
    } finally { runtime.S=original; R({persist:false}); }
  })()`);
  assert.deepEqual(rings, {production:'phase-line',partial:true,gradient:true,settled:true,
    complete:'ring-finish',post:'phase-line',badge:'phase-focus',final:'100',quiet:['none','none','none']});
  const batch=await evaluate(`(() => {
    gachaConfig();
    mc(0);
    selectDevelopmentTab('overview');
    const cash=runtime.S.cash;
    const auto=Object.entries(runtime.S.jobs).filter(([key])=>key.startsWith('a:'))
      .every(([,job])=>job.featureProduction && job.stages.every(stage=>stage.approved));
    const duplicate=!!document.querySelector('[onclick="reviewLaunchDesigns()"]');
    configureDesignPlan('gacha');
    const separate=!!document.querySelector('#design-plan-editor');
    const unchanged=cash===runtime.S.cash;
    mc(0);
    return [auto,separate,unchanged,!duplicate,runtime.S.jobs.gacha.stages.every(stage=>stage.approved)];
  })()`);
  assert.deepEqual(batch,[true,true,true,true,true],'Only gacha needs a separate design decision');
  assert.deepEqual(exceptions, []);
  console.log('CEO project browser smoke passed: separate brief, persisted directives, report, approval and once-only launch.');


} finally {
  socket?.close();
  chrome.kill('SIGTERM');
  await new Promise(resolve => http.close(resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
}
