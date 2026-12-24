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
  await evaluate('window.accountView("guest-warning")');
  assert.match(await evaluate('document.querySelector("#account-root [role=alert]")?.textContent'),
    /Guest saves stay in this browser/i);
  assert.equal(await evaluate('window.accountContinueGuest()'),true);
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
    await waitFor(() => evaluate('!!document.querySelector("#gn")'), 'new-game dialog', 2500);
  } catch (error) {
    throw new Error(error.message + '; keyboard trace: ' +
      JSON.stringify(await evaluate('window.__keyboardTrace')));
  }
  const identityFields = await evaluate('({ company: !!document.querySelector("#studio-name"),' +
    ' ceo: !!document.querySelector("#ceo-name"), game: !!document.querySelector("#gn"),' +
    ' companyLimit: document.querySelector("#studio-name")?.maxLength,' +
    ' ceoLimit: document.querySelector("#ceo-name")?.maxLength })');
  assert.deepEqual(identityFields, { company: true, ceo: true, game: true, companyLimit: 40, ceoLimit: 60 });
  await evaluate('document.querySelector("#studio-name").value = "Nova & Aster Studios";' +
    'document.querySelector("#ceo-name").value = "";' +
    'document.querySelector("#gn").value = "Browser Smoke RPG"; window.mc(0)');
  assert.equal(await evaluate('window.runtime.S.g === null'), true,
    'blank CEO cannot silently create the game');
  assert.match(await evaluate('document.querySelector("#studio-create-error")?.textContent'),
    /company name, CEO name and game title/);
  await evaluate('document.querySelector("#ceo-name").value = "Jordan Vale";' +
    'document.querySelector("#md .modal-actions button").focus()');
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

  const menu = await evaluate('(() => { const nav=document.querySelector("[data-department-nav]"); return {' +
    ' departments:nav?.querySelectorAll(".department-metrics-link").length,' +
    ' ceo:[...document.querySelectorAll("#nav button")].some(button=>button.textContent.includes("CEO Office")),' +
    ' hasQuality:nav?.textContent.includes("Quality Assurance"),' +
    ' hasResearch:nav?.textContent.includes("R&D Lab")}; })()');
  assert.deepEqual(menu, { departments: 6, ceo: true, hasQuality: true, hasResearch: true });
  await evaluate('(() => { const nav=document.querySelector("[data-department-nav]"); nav.open=true;' +
    ' [...nav.querySelectorAll(".department-metrics-link")].find(b=>b.textContent.includes("Marketing & Community")).click(); })()');
  assert.equal(await evaluate('window.runtime.S.ui.tab'), 'department');
  assert.equal(await evaluate('window.runtime.S.ui.departmentId'), 'marketing');
  assert.equal(await evaluate('!!document.querySelector("[data-department-metrics=marketing] button")'), false);
  await evaluate('window.selectSocialTab("watch")');
  assert.equal(await evaluate('window.runtime.S.ui.tab'), 'department');
  assert.equal(await evaluate('window.runtime.S.ui.departmentId'), 'social-community');
  assert.equal(await evaluate('window.runtime.S.ui.departmentTab'), 'watch');
  assert.equal(await evaluate('window.runtime.S.ui.socialTab'), 'watch');
  await evaluate('window.selectTab("ceo")');
  assert.equal(await evaluate('document.querySelector("#main h2")?.textContent'), 'CEO Office - Browser Smoke RPG');
  await evaluate('window.selectTrainingTab("staff")');
  assert.equal(await evaluate('!!document.querySelector("#training-staff")'), true);
  await evaluate('window.selectTab("finance")');
  assert.equal(await evaluate('!!document.querySelector(".finance-screen")'), true);
  await send('Emulation.setDeviceMetricsOverride',
    { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
  const mobile = await evaluate('(() => { const nav=document.querySelector("[data-department-nav]"); nav.open=true; return {' +
    ' viewport:innerWidth, documentWidth:document.documentElement.scrollWidth,' +
    ' menuWidth:nav.querySelector(".department-nav-list").getBoundingClientRect().width }; })()');
  assert.ok(mobile.menuWidth <= mobile.viewport);
  assert.ok(mobile.documentWidth <= mobile.viewport + 2);
  // HR career/benefits workflow works through real browser controls, not just
  // the standalone model functions. Exercise save/reload after the decisions.
  await evaluate('window.selectTrainingTab("policies")');
  const policyPage = await evaluate('({found:!!document.querySelector("#training-policies"),' +
    'options:document.querySelectorAll("#training-policies .config-frame").length})');
  assert.deepEqual(policyPage, { found: true, options: 3 });
  const policyAction = await evaluate('(() => { const btn=[...document.querySelectorAll("#training-policies button")].find(b =>' +
    ' b.getAttribute("onclick")==="applyHRBenefits(\u0027standard\u0027)");' +
    ' if (!btn || btn.disabled) return false; btn.click(); return window.runtime.S.employeeWellbeing.benefitPlan==="standard"; })()');
  assert.equal(policyAction, true, 'a real click adopts a recurring benefits policy');
  await evaluate('window.hire("eng",1)');
  await evaluate('window.selectTrainingTab("career")'); // Legacy route.
  const careerPage = await evaluate('(() => {' +
    'const hr=document.querySelector("#training-staff");' +
    'const dev=hr?.querySelector("[data-staff-department=development]");' +
    'const tables=hr?.querySelectorAll(".staff-department-table");' +
    'return {page:!!hr,selected:window.runtime.S.ui.departmentTab,' +
    ' employeeCount:window.runtime.S.staff?.employees?.length,' +
    ' tables:tables?.length||0,' +
    ' grouped:!!dev?.querySelector("[data-staff-employee-id]"),' +
    ' career:!!dev?.querySelector("[data-staff-career-id]"),' +
    ' buttons:!!dev?.querySelector("[onclick^=mentorHRStaff]"),' +
    ' oldTab:[...document.querySelectorAll(".department-workspace-subnav button")].some(b=>b.textContent.trim()==="Careers")};' +
    '})()');
  assert.deepEqual(careerPage, {page:true,selected:'staff',
    employeeCount:1,tables:6,grouped:true,career:true,buttons:true,oldTab:false},
  'saved Careers links now open department employee tables with career controls');
  const mentor = await evaluate('(() => {' +
    'const id=window.runtime.S.staff.employees[0].id;' +
    'const detail=document.querySelector("[data-staff-training-id=\\""+id+"\\"] details");' +
    'detail.open=true;' +
    'const button=document.querySelector("[data-staff-career-id=\\""+id+"\\"] [onclick^=mentorHRStaff]");' +
    'const before=window.runtime.S.employeeWellbeing.employees[id].happiness;' +
    'if (!button || button.disabled) return {clicked:false}; button.click(); return {' +
    'clicked:true,happiness:window.runtime.S.employeeWellbeing.employees[id].happiness,before};' +
    '})()');
  assert.equal(mentor.clicked,true);
  assert.ok(mentor.happiness>mentor.before,'mentorship has real wellbeing effects');
  await evaluate('window.selectTrainingTab("leave")');
  assert.equal(await evaluate('!!document.querySelector("[aria-label=\\"Leave coverage forecast\\"]")'),
    true, 'HR Leave shows actual future team capacity');
  const persisted = await evaluate('(async () => await window.manualSave())()');
  assert.equal(persisted, true, 'HR benefits and mentoring can be saved');
  await send('Page.reload', { ignoreCache: true }, sessionId);
  await waitFor(() => evaluate('window.runtime?.S?.employeeWellbeing?.benefitPlan==="standard" && ' +
    'window.runtime.S.staff?.employees?.length===1'), 'restored HR decisions');
  assert.equal(await evaluate('window.runtime.S.employeeWellbeing.employees[1].happiness > 70'),
    true, 'mentorship effects survive reload');
  const group = await evaluate(`(() => {
    window.hire('art', 1);
    window.selectTrainingTab('facilities');
    for (const id of ['qa','training']) document.querySelector('.'+id+'-capacity button.on').click();
    document.querySelector('.training-capacity button[onclick^="openGroupTraining"]').click();
    const panel=document.querySelector('#md .training-dialog');
    const select=panel.querySelector('[data-fill]'), search=panel.querySelector('input[type=search]');
    const start=panel.querySelector('.modal-actions button'), state=window.runtime.S;
    search.value='artist';
    search.dispatchEvent(new Event('input'));
    select.click();
    const filtered=panel.querySelectorAll('input:checked').length;
    search.value='';
    search.dispatchEvent(new Event('input'));
    select.click();
    const total=panel.querySelectorAll('input:checked').length;
    const fits=panel.scrollWidth<=panel.clientWidth && panel.getBoundingClientRect().width<=innerWidth;
    const cash=state.cash;
    start.click();
    return {filtered,total,fits,fee:cash-state.cash,active:state.staff.employees.filter(e=>e.training).length};
  })()`);
  assert.deepEqual(group,{filtered:1,total:2,fits:true,fee:4000,active:2});
  assert.equal(await evaluate('window.manualSave()'),true);
  await send('Page.reload', { ignoreCache: true }, sessionId);
  await waitFor(() => evaluate('window.runtime?.S?.staff?.employees?.filter(e=>e.training).length===2'),
    'both training courses restored');
  assert.deepEqual(await evaluate('window.runtime.S.staff.facilities'),{office:0,training:1,qa:1});
  assert.deepEqual(exceptions, []);
  console.log('HR career browser smoke passed: benefits, mentorship, leave, group training and facility reload.');


} finally {
  socket?.close();
  chrome.kill('SIGTERM');
  await new Promise(resolve => http.close(resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
}
