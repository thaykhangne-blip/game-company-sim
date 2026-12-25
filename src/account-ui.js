import { hasStudio } from './studio-identity.js';
import { practiceFrame, runPractice } from './practice.js';
// Account UI and mode switching, kept outside the simulation state.
// Guest uses the existing IndexedDB recovery pipeline. Signed-in accounts
// use the MongoDB-backed API exclusively and never mutate guest save slots.
import { runtime, init } from './state.js';
import { startupLoad, load, savePersisted, parseGameSave } from './storage.js';
import { CREATOR_CREDIT, downloadSave } from './settings.js';
import { R, hud, setup } from './ui.js';
import { normalizeNavigation } from './navigation.js';
import { setSpeed, presentPendingSalesReports } from './simulation.js';
import { showLoadingScreen, finishLoadingScreen, failLoadingScreen } from './loading-screen.js';
import { apiRequest, remoteSaveFor, cloudSessionToken,
  clearRememberedSession, activateCloudSession, clearCloudSession, cloudIdentity,
  isCloudActive, cloudSyncState, cloudStatusText, flushCloudSave } from './cloud-save.js';

import { decodeAccountSave, resumeAccount, guestRemembered, rememberGuest, uploadCloudSnapshot, requestedSections } from './cloud-transport.js';
import { accountSyncIcon, buttonActivity } from './request-feedback.js';
import { beginPractice, validChapter } from './tutorial-model.js';
import { tutorialChapterPicker } from './tutorial-picker.js';

let paneOpen=false, view='welcome', busy=false, message='', choice=null, warning='';
// A returning account resumes immediately; new visitors see the account
// choice first, with no loading bar obscuring it.
export function hasStoredAccountChoice() {
  return !!cloudSessionToken() || guestRemembered();
}
async function allowLoadingPaint() {
  if(typeof requestAnimationFrame==='function')
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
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
  if(practiceFrame) {
    init();
    beginPractice(runtime,practiceFrame.dataset);
    if(practiceFrame.dataset.practiceChapter!==undefined) {
      const {prepareChapter}=await import('./tutorial-chapters.js');
      prepareChapter(Number(practiceFrame.dataset.practiceChapter));
    }
    entryGate(false);
    return 'practice';
  }
  const token=cloudSessionToken();
  if(token) {
    try {
      const session=await resumeAccount(token);
      const {remote}=session;
      init();
      if(remote.snapshot && !load(remote.snapshot))
        throw new Error('Your account progress could not be opened. Your saved data was not changed.');
      activateCloudSession(token,session.user,remote.revision,
        remote.snapshot?JSON.stringify(runtime.S):null,remote);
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
  if (guestRemembered()) {
    await useGuestSave();
    entryGate(false);
    return 'guest';
  }
  // Opening the gateway needs no guest database access or save migration.
  init();
  runtime.accountMode='entry';
  runtime.storageMode='account-choice';
  paneOpen=true;view='welcome';message='';
  entryGate(true);
  return 'entry';
}
export function accountDisplayName() {
  if(isCloudActive())return cloudIdentity()?.name||'Your account';
  return 'Guest';
}
// Use vector icons instead of swapping an emoji for text. The sync arrows
// preserve their rotation phase across periodic HUD redraws.
const accountCloudIcon='<svg class="account-button-icon" viewBox="0 0 24 24" fill="none" '+
  'stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
  '<path d="M20 16.6A4.6 4.6 0 0 0 18 7.9 6.6 6.6 0 0 0 5.4 10a4.2 4.2 0 0 0 1 8.2H18a4.6 4.6 0 0 0 2-1.6Z"/></svg>';
export function updateAccountIndicator() {
  if(typeof document==='undefined')return;
  const sync=cloudSyncState();
  const settingsStatus=document.getElementById?.('settings-account-sync');
  if(settingsStatus && sync.active)settingsStatus.textContent=cloudStatusText(sync);
  // The account panel can be open when a slow save finishes.
  const panelStatus=paneOpen && !busy && root()?.querySelector?.('.account-sync');
  if(panelStatus && sync.active && panelStatus.dataset.status!==sync.status) {
    renderAccountPanel();
    return;
  }
  const button=document.getElementById?.('account-indicator');
  if(!button)return;
  if(practiceFrame) {
    button.textContent='Practice';
    button.disabled=true;
    return;
  }
  if(!isCloudActive()) {
    button.textContent='Guest · Log in';
    button.setAttribute('aria-label','Guest session, sign in');
    button.removeAttribute?.('aria-busy');
    return;
  }
  const saving=sync.status==='syncing';
  const offline=sync.status==='error'||sync.status==='conflict';
  const icon=saving?accountSyncIcon:offline?
    '<span class="account-button-alert" aria-hidden="true">⚠</span>':accountCloudIcon;
  const name=offline?'Save issue':accountDisplayName();
  button.innerHTML=icon+'<span class="account-button-name">'+escape(name)+'</span>';
  button.classList?.toggle?.('is-syncing',saving);
  // HUD markup is refreshed on simulation ticks. A negative offset keeps the
  // spinner rotating smoothly when its SVG is recreated.
  if(saving)button.style?.setProperty?.('--account-spin-offset','-'+(Date.now()%1200)+'ms');
  else button.style?.removeProperty?.('--account-spin-offset');
  button.setAttribute('aria-busy',saving?'true':'false');
  button.setAttribute('aria-label',saving?'Saving progress for '+accountDisplayName():
    sync.status==='queued'?'Changes waiting to save for '+accountDisplayName():
    offline?'Save issue. Open account for details.':'Account and saved progress');
}
export function openAccountPanel(start='welcome') {
  if(practiceFrame || busy)return false;
  pauseForAccount();
  paneOpen=true;message='';
  view=start==='guest-warning' && runtime.accountMode==='guest'?'guest-warning':'welcome';
  renderAccountPanel();
  return true;
}
export function closeAccountPanel() {
  if(busy || runtime.entryPending || runtime.accountMode==='blocked')return false;
  if(choice)return accountCancelLogin();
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
function practiceSection() {
  return '<section class="account-practice" aria-label="Tutorial"><h3>Tutorial</h3>'+
    '<p>Practice a launch or update without changing your saves.</p>'+
    cardButton('Play tutorial','accountStartTutorial(this)')+tutorialChapterPicker(true)+'</section>';
}
function form(action,submitLabel,isRegister) {
  return '<form class="account-form" onsubmit="return accountSubmit(event)" autocomplete="on">' +
    (isRegister?'<label>Display name<input name="name" required minlength="2" maxlength="30" autocomplete="nickname"></label>':'') +
    '<label>Email<input name="email" type="email" autocomplete="email" required maxlength="254"></label>' +
    '<label>Password<input name="password" type="password" autocomplete="'+
      (isRegister?'new-password':'current-password')+'" required'+(isRegister?' minlength="8"':'')+' maxlength="128"></label>'+
    '<input type="hidden" name="action" value="'+action+'">' +
    (isRegister?'<p class="mu account-password-hint">Use at least 8 characters.</p>':'')+
    '<p class="account-error" role="alert" hidden></p>'+
    '<button class="bt on account-primary" type="submit">'+escape(submitLabel)+'</button></form>';
}
export function renderAccountPanel() {
  const el=root();
  if(!el)return;
  const blocking=runtime.accountMode==='blocked',gateway=!!runtime.entryPending;
  const visible=paneOpen || blocking || gateway;
  if(typeof document!=='undefined')
    document.body?.classList?.toggle?.('account-gateway',gateway);
  const previous = !el.hidden && el.dataset?.accountView;
  el.hidden=!visible;
  if(!visible){el.innerHTML='';updateAccountIndicator();return;}
  let body='';
  if(view==='blocked') {
    body='<h2 class="account-kicker">Couldn’t connect</h2>'+
      '<p>Your save is unchanged.</p>'+
      '<p class="account-error" role="alert">'+escape(warning)+'</p>'+
      '<div class="account-buttons">'+cardButton('Try again','accountRetryStartup(this)',true)+
      cardButton('Play as guest','accountContinueGuest()')+'</div>';
  } else if(view==='login'||view==='register') {
    body='<h2 class="account-kicker">'+(view==='register'?'Create account':'Welcome back')+'</h2>'+
      form(view,view==='register'?'Create account':'Log in',view==='register')+
      cardButton('Back','accountView(\'welcome\')');
  } else if(view==='guest-warning') {
    body='<h2 class="account-kicker">Play as guest</h2>'+
      '<div class="account-local-notice" role="alert"><strong>Guest saves stay in this browser.</strong></div>'+
      practiceSection()+
      '<div class="account-buttons">'+
      cardButton('Continue as guest','accountContinueGuest()',true)+
      cardButton('Back',gateway?'accountView(\'welcome\')':'closeAccountPanel()')+'</div>';
  } else if(view==='choose-save' && choice) {
    const hasCloud=!!choice.remote.snapshot,hasGuest=!!choice.guestSnapshot;
    body='<h2>Welcome, '+escape(choice.user.name)+'</h2>'+
      practiceSection()+
      '<section class="account-play" aria-label="Your game"><h3>Your game</h3>'+
      '<div class="account-buttons">'+
      cardButton(hasCloud?'Load cloud save':'Create your studio','accountOpenCloud(this)',true)+
      (hasGuest ? cardButton(hasCloud?'Replace with guest save':'Import guest save','accountUploadGuest(false,this)'):'')+
      cardButton('Cancel','accountCancelLogin(this)')+'</div></section>';
  } else if(view==='confirm-overwrite') {
    body='<h2>Replace account progress?</h2><p>Your progress from this browser will replace your account\'s saved progress. The previous version will remain available for recovery.</p>'+
      '<div class="account-buttons">'+cardButton('Confirm replacement','accountUploadGuest(true,this)',true)+
      cardButton('Back','accountView(\'choose-save\')')+'</div>';
  } else if(isCloudActive()) {
    const sync=cloudSyncState();
    const failed=sync.status==='error'||sync.status==='conflict';
    body='<h2>'+escape(accountDisplayName())+'</h2><p class="mu">'+
      escape(cloudIdentity()?.email||'')+'</p><p class="account-sync" data-status="'+escape(sync.status)+'">'+
      (failed?'⚠ ':sync.status==='saved'?'✓ ':'')+escape(cloudStatusText(sync))+'</p>'+
      (failed && sync.error?'<p class="account-error" role="alert">'+escape(sync.error)+'</p>':'')+
      '<div class="account-buttons">'+
      (sync.status==='error'?cardButton('Retry saving','accountRetrySync(this)',true):'')+
      (failed?cardButton('Download backup','accountDownloadBackup(this)'):'')+
      (sync.status==='conflict'?cardButton('Reload account progress','accountReloadCloud(this)',true):'')+
      cardButton('Log out','accountLogOut(this)')+
      cardButton('Close','closeAccountPanel()')+'</div>';
  } else {
    body='<h2 class="account-kicker">'+(gateway?'Welcome':'Account')+'</h2>'+
      '<p class="mu">Sign in to play across devices.</p>'+
      '<div class="account-buttons account-entry-actions">'+
      cardButton('Create account','accountView(\'register\')',true)+
      cardButton('Log in','accountView(\'login\')')+
      cardButton('Play as guest','accountView(\'guest-warning\')')+'</div>';
  }
  if(gateway || view==='login' || view==='register') body+=CREATOR_CREDIT;
  if(gateway) {
    const hero='<div class="account-hero">'+
      '<div class="account-brand"><svg viewBox="0 0 64 64" aria-hidden="true"><use href="#studio-star"/></svg>'+
      '<h1>Gacha <b>Tycoon</b></h1></div></div>';
    el.innerHTML='<main class="account-gateway-screen"><div class="account-gateway-layout">'+hero+
      '<section class="account-entry-panel" aria-label="Account access">'+
      '<div class="account-entry-content">'+body+
      (message?'<p class="account-error" role="alert">'+escape(message)+'</p>':'')+
      '</div>'+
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
  if (el.dataset) el.dataset.accountView=view;
  if (!previous) {
    el.querySelector?.('.account-entry-panel, .account-dialog')?.classList.add('motion-open');
  } else if (previous!==view) {
    // Only move the form. Errors and background cloud status changes keep
    // the current screen in place, as do repeated submits.
    const back=view==='welcome' || (view==='choose-save' && previous==='confirm-overwrite');
    el.querySelector?.('.account-entry-content, .account-body')
      ?.setAttribute('data-motion-direction',back?'back':'forward');
  }
  updateAccountIndicator();
}
// Lock only for the duration of the operation, including retries and errors.
async function accountTask(button,operation) {
  if(busy)return false;
  busy=true;message='';
  const release=buttonActivity(button,button && root()?.contains?.(button)?root():null);
  try { return await operation(); }
  catch(error) {
    message=error.message || 'Could not connect. Try again.';
    const alert=root()?.querySelector?.('.account-form [role=alert]');
    if(alert){alert.textContent=message;alert.hidden=false;}
    else {
      if(view==='blocked'){warning=message;message='';}
      paneOpen=true;
      renderAccountPanel();
    }
    return false;
  } finally {release();busy=false;}
}
async function guestForImport() {
  if(runtime.accountMode==='entry'){
    try {await useGuestSave();}
    finally {runtime.storageMode='account-choice';runtime.accountMode='entry';}
  }
  return ['guest','entry'].includes(runtime.accountMode) && hasStudio(runtime.S) ?
    JSON.stringify(runtime.S) : null;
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
  const alert=form.querySelector?.('[role=alert]');
  if(alert)alert.hidden=true;
  return accountTask(event.submitter || form.querySelector?.('[type=submit]'),async()=>{
    const response=await apiRequest('/api/'+action,'POST',{
      email,password,includeSave:true,sections:requestedSections,...(action==='register'?{name}:{})
    },null);
    if(!response.token || !response.user?.id)throw Error('Please log in again.');
    const remote=await (response.save===undefined ?
      remoteSaveFor(response.token) : decodeAccountSave(response.save));
    const guestSnapshot=await guestForImport();
    choice={user:response.user,token:response.token,remote,guestSnapshot};
    view='choose-save';
    renderAccountPanel();
    return false;
  });
}
export function accountCancelLogin(button) {
  return accountTask(button,async()=>{
    const token=choice?.token;
    if(token)await apiRequest('/api/logout','POST',{},token).catch(()=>{});
    choice=null;view='welcome';message='';
    paneOpen=!!runtime.entryPending;
    renderAccountPanel();return true;
  });
}
async function enterCloudSession(session, snapshot=null, revision=session.remote.revision) {
  if(snapshot)showLoadingScreen('Opening your saved company…');
  else showLoadingScreen('Preparing your studio…');
  await allowLoadingPaint();
  try {
    // Validate before switching storage modes so a malformed remote snapshot
    // cannot replace the guest's active in-memory company.
    if(snapshot && !load(snapshot)) {
      message='Your saved progress could not be opened. Neither version was replaced.';
      renderAccountPanel();return false;
    }
    if(!snapshot){init();runtime.tab='dev';}
    if(!activateCloudSession(session.token,session.user,revision,
      snapshot?JSON.stringify(runtime.S):null,session.remote))return false;
    runtime.mem=null;runtime.saveProtection=null;
    runtime.accountMode='cloud';
    rememberGuest(false);
    entryGate(false);
    choice=null;paneOpen=false;message='';
    normalizeNavigation();
    R();hud();renderAccountPanel();
    if(!snapshot)void savePersisted({force:true});
    if(!hasStudio(runtime.S))setup();
    else presentPendingSalesReports();
    return true;
  } finally { finishLoadingScreen(); }
}
async function openChosenStudio() {
  // Practice may take a while. Another device could have advanced this save.
  // Keep the login pending on connection failure and retry before activation.
  if(choice.refreshRequired) {
    const current=await remoteSaveFor(choice.token);
    if(current.revision<choice.remote.revision)
      throw Error('Your latest progress is unavailable. Please try again.');
    choice.remote=current;
    choice.refreshRequired=false;
  }
  return enterCloudSession(choice,choice.remote.snapshot);
}
export async function accountStartTutorial(button,chapter=null) {
  if(practiceFrame || busy || !paneOpen || (chapter!==null && !validChapter(chapter)))return false;
  const guest=view==='guest-warning' && !choice && ['entry','guest'].includes(runtime.accountMode);
  if(!guest && (!choice || view!=='choose-save'))return false;
  pauseForAccount();
  const ready=await accountTask(button,async()=>{
    if(guest)return (await runPractice('guest',chapter))==='ready';
    choice.refreshRequired=true;
    const action=await runPractice(choice.remote.snapshot?'resume':'create',chapter);
    return action==='ready' && openChosenStudio();
  });
  // Practice must not open browser storage or select guest mode on exit.
  // Release the account controls before using the normal guest entry path.
  if(guest && ready) {
    const opened=await accountContinueGuest();
    if(opened && !hasStudio(runtime.S) && !runtime.saveProtection && !runtime.saveValidationError)setup();
    return opened;
  }
  if(button?.isConnected)button.focus();
  return ready;
}
export function accountOpenCloud(button) {
  if(!choice || busy)return false;
  pauseForAccount();
  return accountTask(button,openChosenStudio);
}
export async function accountUploadGuest(confirmed=false,button) {
  if(!choice?.guestSnapshot || busy)return false;
  if(choice.remote.snapshot && !confirmed) {
    view='confirm-overwrite';renderAccountPanel();return false;
  }
  return accountTask(button,async()=>{
    const result=await uploadCloudSnapshot(choice.token,choice.remote.revision,choice.guestSnapshot);
    return enterCloudSession({...choice,remote:{...result,snapshot:choice.guestSnapshot}},choice.guestSnapshot);
  });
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
export async function accountRetryStartup(button) {
  if(busy)return false;
  const token=cloudSessionToken();
  if(!token){view='welcome';runtime.accountMode='entry';paneOpen=true;
    entryGate(true);renderAccountPanel();return false;}
  return accountTask(button,async()=>{
    try {
      const session=await resumeAccount(token);
      return await enterCloudSession(session,session.remote.snapshot);
    } catch(error) {
      if(error.status===401){
        clearRememberedSession();
        runtime.accountMode='entry';view='login';
      }
      throw error;
    }
  });
}
export async function accountRetrySync(button) {
  if(!isCloudActive())return false;
  return accountTask(button,async()=>{
    const saved=await savePersisted({force:true});
    renderAccountPanel();return saved;
  });
}
export function accountDownloadBackup(button) {
  if(!isCloudActive())return false;
  return accountTask(button,()=>{
    const snapshot=JSON.stringify(runtime.S);
    parseGameSave(snapshot);
    if(!downloadSave(snapshot))throw Error('Could not download the backup. Check browser permissions.');
    return true;
  });
}
export async function accountReloadCloud(button) {
  if(!isCloudActive()||busy)return false;
  if(typeof window!=='undefined' && !window.confirm(
    'Discard unsaved changes on this device and load your account progress?'))return false;
  return accountTask(button,async()=>{
    const token=cloudSessionToken();
    const remote=await remoteSaveFor(token);
    if(!remote.snapshot)throw Error('No cloud save found.');
    return enterCloudSession({token,user:cloudIdentity(),remote},remote.snapshot);
  });
}
export async function accountLogOut(button) {
  if(busy||!isCloudActive())return false;
  pauseForAccount();
  return accountTask(button,async()=>{
    // Never revoke a session with unsynced changes.
    const saved=await savePersisted({force:true});
    const synced=saved && await flushCloudSave();
    if(!synced || cloudSyncState().status!=='saved')
      throw Error('Save failed. Retry or use Save now to download a copy before logging out.');
    await apiRequest('/api/logout','POST',{},cloudSessionToken());
    clearCloudSession();
    rememberGuest(false);
    init();
    runtime.mem=null;runtime.saveProtection=null;
    runtime.storageMode='account-choice';runtime.accountMode='entry';
    entryGate(true);
    paneOpen=true;view='welcome';message='';choice=null;
    R();hud();renderAccountPanel();
    return true;
  });
}
