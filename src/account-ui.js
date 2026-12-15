// Account UI and mode switching, kept outside the simulation state.
// Guest uses the existing IndexedDB recovery pipeline. Signed-in accounts
// use the MongoDB-backed API exclusively and never mutate guest save slots.
import { runtime, init } from './state.js';
import { startupLoad, load, savePersisted } from './storage.js';
import { R, hud } from './ui.js';
import { normalizeNavigation } from './navigation.js';
import { setSpeed, presentPendingSalesReports } from './simulation.js';
import { showLoadingScreen, finishLoadingScreen, failLoadingScreen } from './loading-screen.js';
import { apiRequest, remoteSessionFor, remoteSaveFor, cloudSessionToken,
  clearRememberedSession, activateCloudSession, clearCloudSession, cloudIdentity,
  isCloudActive, cloudSyncState, flushCloudSave, retryCloudSave } from './cloud-save.js';

let paneOpen=false, view='welcome', busy=false, message='', choice=null, warning='';
const GUEST_SESSION_KEY = 'gcs-guest-entry-v1';
function guestRemembered() {
  try { return sessionStorage.getItem(GUEST_SESSION_KEY)==='yes'; }
  catch { return false; }
}
// A returning account resumes immediately; new visitors see the account
// choice first, with no loading bar obscuring it.
export function hasStoredAccountChoice() {
  return !!cloudSessionToken() || guestRemembered();
}
async function allowLoadingPaint() {
  if(typeof requestAnimationFrame==='function')
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
}
function rememberGuest(enabled) {
  try {
    if(enabled) sessionStorage.setItem(GUEST_SESSION_KEY,'yes');
    else sessionStorage.removeItem(GUEST_SESSION_KEY);
  } catch {}
}
function entryGate(open) {
  runtime.entryPending=!!open;
  if(typeof document!=='undefined')
    document.body?.classList?.toggle?.('account-gateway',!!open);
}

const escape=value=>String(value??'').replace(/[&<>"']/g,char=>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const root=()=>typeof document==='undefined'?null:document.getElementById?.('account-root');
function pauseForAccount() {
  if(runtime.S) setSpeed(0);
  runtime.speed=0;
}
async function useGuestSave() {
  // Do not read local guest saves while in cloud mode; leaving an account
  // must first revoke the session and clear its in-memory credentials.
  const existing=await startupLoad();
  if(!existing)init();
  runtime.accountMode='guest';
  normalizeNavigation();
  return existing;
}
export async function bootAccountMode() {
  const token=cloudSessionToken();
  if(token) {
    try {
      const session=await remoteSessionFor(token);
      const remote=await remoteSaveFor(token);
      init();
      if(remote.snapshot && !load(remote.snapshot))
        throw new Error('Cloud save failed validation. Existing cloud data was not overwritten.');
      activateCloudSession(token,session.user,remote.revision);
      rememberGuest(false);
      entryGate(false);
      return 'cloud';
    } catch(error) {
      if(error.status===401) clearRememberedSession();
      else {
        init();runtime.storageMode='account-choice';
        runtime.accountMode='blocked';warning=error.message;
        paneOpen=true;view='blocked';entryGate(true);
        return 'blocked';
      }
    }
  }
  await useGuestSave();
  if (guestRemembered()) {
    entryGate(false);
    return 'guest';
  }
  // Lock the pending guest snapshot read-only until the player chooses a
  // storage mode. Existing IndexedDB companies stay available for import.
  runtime.accountMode='entry';
  runtime.storageMode='account-choice';
  paneOpen=true;view='welcome';message='';
  entryGate(true);
  return 'entry';
}
export function accountDisplayName() {
  if(isCloudActive())return cloudIdentity()?.name||'Cloud account';
  return 'Guest';
}
export function updateAccountIndicator() {
  if(typeof document==='undefined')return;
  const button=document.getElementById?.('account-indicator');
  if(!button)return;
  const sync=cloudSyncState();
  const offline=sync.active && (sync.status==='error'||sync.status==='conflict');
  button.textContent=isCloudActive() ? (offline?'⚠ Cloud sync':'☁ '+accountDisplayName()) : 'Guest · Log in';
  button.setAttribute('aria-label',isCloudActive() ?
    'Account and cloud save' : 'Guest session, sign in');
}
export function openAccountPanel() {
  if(busy)return false;
  pauseForAccount();
  paneOpen=true;view='welcome';message='';
  renderAccountPanel();
  return true;
}
export function closeAccountPanel() {
  if(busy || runtime.entryPending || runtime.accountMode==='blocked')return false;
  paneOpen=false;choice=null;message='';
  renderAccountPanel();return true;
}
export function accountView(next) {
  if(busy || !['welcome','login','register','guest-warning','choose-save','confirm-overwrite'].includes(next))return false;
  if(['choose-save','confirm-overwrite'].includes(next) && !choice)return false;
  view=next;message='';renderAccountPanel();return true;
}
function cardButton(label,action,primary=false) {
  return '<button type="button" class="bt '+(primary?'on':'')+
    ' account-action" onclick="'+action+'">'+escape(label)+'</button>';
}
function form(action,submitLabel,isRegister) {
  return '<form class="account-form" onsubmit="return accountSubmit(event)" autocomplete="on">' +
    (isRegister?'<label>Display name<input name="name" required minlength="2" maxlength="30" autocomplete="nickname"></label>':'') +
    '<label>Email<input name="email" type="email" autocomplete="email" required maxlength="254"></label>' +
    '<label>Password<input name="password" type="password" autocomplete="'+
      (isRegister?'new-password':'current-password')+'" required minlength="12" maxlength="128"></label>'+
    '<input type="hidden" name="action" value="'+action+'">' +
    '<p class="mu">Passwords must contain at least 12 characters.</p>'+
    '<button class="bt on account-primary" type="submit"'+(busy?' disabled':'')+'>'+
      escape(busy?'Connecting…':submitLabel)+'</button></form>';
}
export function renderAccountPanel() {
  const el=root();
  if(!el)return;
  const blocking=runtime.accountMode==='blocked',gateway=!!runtime.entryPending;
  const visible=paneOpen || blocking || gateway;
  if(typeof document!=='undefined')
    document.body?.classList?.toggle?.('account-gateway',gateway);
  el.hidden=!visible;
  if(!visible){el.innerHTML='';updateAccountIndicator();return;}
  let body='';
  if(view==='blocked') {
    body='<p class="account-kicker">CONNECTION</p><h2>Cloud account unavailable</h2><p>We could not restore your account securely. '+
      'The cloud save has not been replaced.</p><p class="account-error" role="alert">'+escape(warning)+'</p>'+
      '<div class="account-buttons">'+cardButton('Retry cloud connection','accountRetryStartup()',true)+
      cardButton('Use guest save instead','accountContinueGuest()')+'</div>';
  } else if(view==='login'||view==='register') {
    body='<p class="account-kicker">CLOUD ACCOUNT</p><h2>'+(view==='register'?'Create your account':'Welcome back')+'</h2>'+
      '<p class="mu">'+(view==='register'
        ?'Create an account to keep your company on MongoDB and continue on another device.'
        :'Sign in to continue managing your studio.')+'</p>'+
      form(view,view==='register'?'Create account':'Log in',view==='register')+
      cardButton('Back to options','accountView(\'welcome\')');
  } else if(view==='guest-warning') {
    body='<p class="account-kicker">GUEST ACCESS</p><h2>Play as guest</h2>'+
      '<div class="account-local-notice" role="alert"><strong>Progress stays on this device</strong>'+
      '<p>Guest data is saved in your browser\'s IndexedDB. It will not sync to other devices and may be lost if you clear site data, use private browsing, or reset your browser.</p></div>'+
      '<p class="mu">You can export a backup or create an account later.</p>'+
      '<div class="account-buttons">'+
      cardButton('Continue as guest','accountContinueGuest()',true)+
      cardButton('Back to options','accountView(\'welcome\')')+'</div>';
  } else if(view==='choose-save' && choice) {
    const hasCloud=!!choice.remote.snapshot,hasGuest=!!choice.guestSnapshot;
    body='<h2>Choose your save</h2><p class="mu">Signed in as '+escape(choice.user.name)+
      '. Cloud and guest progress are kept separate.</p>'+
      '<div class="account-buttons">'+
      cardButton(hasCloud?'Open cloud company':'Start a new cloud company','accountOpenCloud()',true)+
      (hasGuest ? cardButton(hasCloud?'Replace cloud with guest save':'Copy guest company to cloud','accountUploadGuest()'):'')+
      cardButton('Cancel','accountCancelLogin()')+'</div>'+
      (hasCloud && hasGuest?'<p class="mu">Replacing a cloud save requires confirmation. MongoDB retains the previous cloud snapshot.</p>':'');
  } else if(view==='confirm-overwrite') {
    body='<h2>Replace your cloud save?</h2><p>This will replace your account\'s latest save with the guest company currently on this browser. The previous cloud save is retained for recovery.</p>'+
      '<div class="account-buttons">'+cardButton('Confirm replacement','accountUploadGuest(true)',true)+
      cardButton('Back','accountView(\'choose-save\')')+'</div>';
  } else if(isCloudActive()) {
    const sync=cloudSyncState();
    body='<h2>'+escape(accountDisplayName())+'</h2><p class="mu">'+
      escape(cloudIdentity()?.email||'')+'</p><p class="account-sync">'+
      (sync.status==='saved'?'✓ Cloud save connected':sync.status==='syncing'?'Syncing to MongoDB…':
        sync.status==='conflict'?'⚠ Cloud save changed on another device':
        '⚠ Cloud sync is unavailable')+'</p>'+
      '<p class="mu">Cloud saves are separate from guest IndexedDB data.</p>'+
      '<div class="account-buttons">'+
      (sync.status==='error'?cardButton('Retry cloud sync','accountRetrySync()',true):'')+
      (sync.status==='conflict'?cardButton('Reload cloud save','accountReloadCloud()',true):'')+
      cardButton('Log out and return to guest','accountLogOut()')+
      cardButton('Close','closeAccountPanel()')+'</div>';
  } else {
    body='<p class="account-kicker">YOUR STUDIO STARTS HERE</p>'+
      '<h2>'+ (gateway?'Play your way':'Account access') +'</h2>'+
      '<p class="mu">Create an account to save progress across devices, or play privately on this device.</p>'+
      '<div class="account-buttons account-entry-actions">'+
      cardButton('Create account','accountView(\'register\')',true)+
      cardButton('Log in','accountView(\'login\')')+
      cardButton('Play as guest','accountView(\'guest-warning\')')+'</div>';
  }
  if(gateway) {
    const hero='<div class="account-hero" aria-hidden="true">'+
      '<div class="account-brand"><span class="account-brand-symbol">✦</span>'+
      '<span>GACHA <b>TYCOON</b></span></div>'+
      '<div class="account-hero-main"><span class="account-hero-kicker">GAME COMPANY SIMULATOR</span>'+
      '<h2>Build a studio.<br>Make your mark.</h2>'+
      '<p>Make the calls that turn a great idea into the next big release.</p></div>'+
      '<div class="account-hero-preview"><div class="account-preview-title"><span class="account-preview-dot"></span> STUDIO OVERVIEW</div>'+
      '<div class="account-preview-bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>'+
      '<div class="account-preview-stats"><span>CREATIVE VISION</span><span>LIVE OPERATIONS</span></div></div>'+
      '<p class="account-hero-footer">PLAN · LAUNCH · LEAD</p></div>';
    el.innerHTML='<main class="account-gateway-screen"><div class="account-gateway-layout">'+hero+
      '<section class="account-entry-panel" aria-label="Account access">'+
      '<div class="account-entry-brand"><span class="account-brand-symbol">✦</span> Gacha Tycoon</div>'+
      '<div class="account-entry-content">'+body+
      (message?'<p class="account-error" role="alert">'+escape(message)+'</p>':'')+
      '</div><footer class="account-entry-footer">Your studio. Your progress. Your choice.</footer>'+
      '</section></div></main>';
  } else {
    el.innerHTML='<div class="account-backdrop" onclick="closeAccountPanel()"></div>'+
      '<section class="account-dialog" role="dialog" aria-modal="true" aria-labelledby="account-title">'+
      '<div class="account-heading"><span class="account-mark" aria-hidden="true">✦</span>'+
      '<strong id="account-title">Gacha Tycoon Account</strong>'+
      '<button type="button" class="account-close" aria-label="Close" onclick="closeAccountPanel()">×</button>'+
      '</div><div class="account-body">'+body+
      (message?'<p class="account-error" role="alert">'+escape(message)+'</p>':'')+
      '</div></section>';
  }
  updateAccountIndicator();
}
export async function accountSubmit(event) {
  event?.preventDefault?.();
  if(busy || !['login','register'].includes(view))return false;
  const form=event?.currentTarget||event?.target;
  const data=form?.elements;
  if(!data)return false;
  const email=data.namedItem('email')?.value||'';
  const password=data.namedItem('password')?.value||'';
  const name=data.namedItem('name')?.value||'';
  const action=view;
  busy=true;message='';renderAccountPanel();
  try {
    const response=await apiRequest('/api/'+action,'POST',{
      email,password,...(action==='register'?{name}:{})
    },null);
    const remote=await remoteSaveFor(response.token);
    choice={user:response.user,token:response.token,remote,
      guestSnapshot:['guest','entry'].includes(runtime.accountMode) && runtime.S?.g ?
        JSON.stringify(runtime.S) : null};
    view='choose-save';
  } catch(error) {message=error.message||'Could not sign in.';}
  busy=false;renderAccountPanel();
  return false;
}
export function accountCancelLogin() {
  const token=choice?.token;
  choice=null;view='welcome';message='';
  paneOpen=!!runtime.entryPending;
  if(token)void apiRequest('/api/logout','POST',{},token).catch(()=>{});
  renderAccountPanel();return true;
}
async function enterCloudSession(session, snapshot=null, revision=session.remote.revision) {
  showLoadingScreen('Opening your cloud company…');
  await allowLoadingPaint();
  try {
    // Validate before switching storage modes so a malformed remote snapshot
    // cannot replace the guest's active in-memory company.
    if(snapshot && !load(snapshot)) {
      message='The cloud save could not be validated. Neither save was overwritten.';
      renderAccountPanel();return false;
    }
    if(!snapshot)init();
    if(!activateCloudSession(session.token,session.user,revision))return false;
    runtime.mem=null;runtime.saveProtection=null;
    runtime.accountMode='cloud';
    rememberGuest(false);
    entryGate(false);
    choice=null;paneOpen=false;message='';
    normalizeNavigation();
    R();hud();renderAccountPanel();
    if(!snapshot)void savePersisted({force:true});
    presentPendingSalesReports();
    return true;
  } finally { finishLoadingScreen(); }
}
export function accountOpenCloud() {
  if(!choice || busy)return false;
  pauseForAccount();
  return enterCloudSession(choice,choice.remote.snapshot);
}
export async function accountUploadGuest(confirmed=false) {
  if(!choice?.guestSnapshot || busy)return false;
  if(choice.remote.snapshot && !confirmed) {
    view='confirm-overwrite';renderAccountPanel();return false;
  }
  busy=true;message='';renderAccountPanel();
  try {
    const result=await apiRequest('/api/save','PUT',{
      revision:choice.remote.revision,snapshot:choice.guestSnapshot
    },choice.token);
    const session=choice;
    const snapshot=choice.guestSnapshot;
    busy=false;
    return enterCloudSession(session,snapshot,result.revision);
  } catch(error) {message=error.message||'Could not upload guest save.';}
  busy=false;renderAccountPanel();return false;
}
export async function accountContinueGuest() {
  if(busy || isCloudActive())return false;
  if(runtime.accountMode==='guest' && !runtime.entryPending)
    return closeAccountPanel();
  busy=true;
  showLoadingScreen('Opening your guest studio…');
  await allowLoadingPaint();
  try {
    clearCloudSession();choice=null;
    await useGuestSave();
    rememberGuest(true);
    entryGate(false);
    busy=false;paneOpen=false;view='welcome';message='';
    R();hud();renderAccountPanel();
    presentPendingSalesReports();
    return true;
  } catch(error) {
    busy=false;
    failLoadingScreen(error);
    return false;
  } finally {
    if(!busy && !runtime.entryPending)finishLoadingScreen();
  }
}
export async function accountRetryStartup() {
  if(busy)return false;
  const token=cloudSessionToken();
  if(!token){view='welcome';runtime.accountMode='entry';paneOpen=true;
    entryGate(true);renderAccountPanel();return false;}
  busy=true;renderAccountPanel();
  try {
    const session=await remoteSessionFor(token);
    const remote=await remoteSaveFor(token);
    busy=false;
    const pendingSession={token,user:session.user,remote};
    return enterCloudSession(pendingSession,remote.snapshot);
  } catch(error){warning=error.message;busy=false;renderAccountPanel();return false;}
}
export async function accountRetrySync() {
  if(busy || !isCloudActive())return false;
  busy=true;renderAccountPanel();
  const ok=await retryCloudSave(JSON.stringify(runtime.S));
  busy=false;
  if(!ok)message='Cloud sync failed. Keep this tab open or export a backup.';
  renderAccountPanel();return !!ok;
}
export async function accountReloadCloud() {
  if(!isCloudActive()||busy)return false;
  if(typeof window!=='undefined' && !window.confirm(
    'Discard unsynced changes on this device and load the latest cloud save?'))return false;
  busy=true;renderAccountPanel();
  try {
    const token=cloudSessionToken();
    const remote=await remoteSaveFor(token);
    const session={token,user:cloudIdentity(),remote};
    busy=false;
    if(!remote.snapshot)throw Error('There is no cloud save to reload.');
    return enterCloudSession(session,remote.snapshot);
  } catch(error) {busy=false;message=error.message;renderAccountPanel();return false;}
}
export async function accountLogOut() {
  if(busy||!isCloudActive())return false;
  paneOpen=true;view='welcome';message='';
  busy=true;renderAccountPanel();
  const synced=await flushCloudSave();
  if(!synced || cloudSyncState().status!=='saved'){
    busy=false;message='Cloud progress has not synced. Retry sync or export a backup before logging out.';
    renderAccountPanel();return false;
  }
  try {await apiRequest('/api/logout','POST',{},cloudSessionToken());}
  catch(error) {busy=false;message=error.message;renderAccountPanel();return false;}
  clearCloudSession();
  rememberGuest(false);
  // Restore a guest snapshot for later use but keep it read-only until
  // "Play as guest" is explicitly confirmed. No cloud progress leaks locally.
  init();
  await useGuestSave();
  runtime.storageMode='account-choice';runtime.accountMode='entry';
  entryGate(true);
  busy=false;paneOpen=true;view='welcome';message='';choice=null;
  R();hud();renderAccountPanel();
  return true;
}
