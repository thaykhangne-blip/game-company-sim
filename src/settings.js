import { resumeLaunchStages } from './department-automation.js';
import { uiIcon } from './ui-icons.js';
import { runtime, init } from './state.js';
import { cloudIdentity, cloudSyncState, cloudStatusText } from './cloud-save.js';
import { $, esc } from './utils.js';
import { savePersisted, saveResetGame, parseGameSave, loadSavedBackup, hasStoredSnapshot,
  hasStoredBackup, storedSaveText, recoveryStatus } from './storage.js';
import { MAX_EXPANDED_BYTES } from './cloud-save-payload.js';
import { R, hud, modal } from './ui.js';
import { setSpeed } from './simulation.js';
import { tabBeforeSettings } from './navigation.js';
import { practiceFrame, runPractice } from './practice.js';
import { guideChapters, chapterTopics, validChapter } from './tutorial-model.js';
import { buttonActivity } from './request-feedback.js';
import { trackTopLoading } from './top-loading.js';

export const CREATOR_CREDIT = '<footer class="creator-credit">(c) Khang</footer>';
const APPEARANCES = Object.freeze(['dark','light']);
const DEFAULT_SETTINGS = Object.freeze({
  autoSave: true, pauseOnHidden: true, reducedMotion: false, appearance: 'dark'
});
const settleSave = (result, finish) =>
  result && typeof result.then === 'function' ? result.then(finish) : finish(result);

function normalizeSettings(state) {
  const source = state.settings && typeof state.settings === 'object' && !Array.isArray(state.settings)
    ? state.settings : {};
  state.settings = Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([key, fallback]) =>
    [key, key === 'appearance' ?
      (APPEARANCES.includes(source[key]) ? source[key] : fallback) :
      typeof source[key] === 'boolean' ? source[key] : fallback]));
  return state.settings;
}

function settingsMessage(message, error = false) {
  runtime.S.ui ||= {};
  runtime.S.ui.settingsMessage = message;
  runtime.S.ui.settingsError = error;
  const status = $('#settings-status');
  if (status) {
    status.textContent = message;
    status.className = 'settings-status ' + (error ? 'bad' : 'ok');
  }
}

export async function replayTutorial(chapter=null) {
  if (chapter!==null && !validChapter(chapter)) return false;
  if (practiceFrame || runtime.entryPending || runtime.tab!=='settings' || runtime.modalOpen ||
      document.querySelector('dialog.practice-window[open]')) return false;
  const state=runtime.S, ui=state.ui, tab=tabBeforeSettings(state);
  setSpeed(0);
  await runPractice('current',chapter);
  // Return directly to the existing workspace. Reopening a saved copy could
  // lose unsaved work, and a fresh navigation can trigger manager decisions.
  if (runtime.S!==state || state.ui!==ui || runtime.tab!=='settings') return false;
  runtime.tab=ui.tab=tab;
  R({persist:false});
  hud();
  return true;
}

function settingsScreen() {
  const state = runtime.S;
  const saveError = runtime.saveProtection?.detail || runtime.saveValidationError;
  const preferences = Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([key, fallback]) =>
    [key, key === 'appearance' ?
      (APPEARANCES.includes(state.settings?.[key]) ? state.settings[key] : fallback) :
      typeof state.settings?.[key] === 'boolean' ? state.settings[key] : fallback]));
  const controls = [
    ['autoSave', 'Autosave', 'You can still save manually.'],
    ['pauseOnHidden', 'Pause in background', 'Stop time when you switch tabs.'],
    ['reducedMotion', 'Reduce motion', 'Limit animations and transitions.']
  ];
  const cloud=runtime.storageMode==='cloud';
  const account=cloudIdentity();
  const previous=!cloud && hasStoredBackup();
  const archived=!cloud && hasStoredSnapshot('unreadable');
  const original=!cloud && recoveryStatus() && hasStoredSnapshot();
  return '<header class="workspace-header"><div><h2>' + uiIcon('settings') + 'Settings</h2></div></header>' +
    (!state.g ? '<div class="workspace-actions"><button class="bt" onclick="selectTab(\'dev\')">Back to title</button></div>' : '') +
    '<section class="c workspace-panel settings-account"><div class="settings-account-layout">'+
    '<div><h3>Account</h3><p class="mu">'+(cloud
      ?'Signed in as <strong>'+esc(account?.name||'Player')+'</strong> · '+esc(account?.email||'')+
        ' · <span id="settings-account-sync">'+esc(cloudStatusText())+'</span>'
      :'Playing as guest · Progress saved locally in this browser.')+'</p></div>'+
    (cloud?'<button type="button" class="bt settings-logout" onclick="accountLogOut(this)">Log out</button>'
      :'<button type="button" class="bt" onclick="openAccountPanel()">Log in or create account</button>')+
    '</div></section>' +
    '<section class="c workspace-panel settings-tutorial">'+
    '<div><h3>Tutorial</h3><p class="mu">Practice in a separate studio. Your game stays paused until you resume.</p></div>'+
    '<button type="button" class="bt" onclick="replayTutorial()">Replay tutorial</button>'+
    '<details class="tutorial-chapters" data-detail-key="settings:tutorial"><summary>Choose a chapter</summary>'+
    '<div class="tutorial-chapter-list">'+guideChapters.map((name,index)=>
      '<button type="button" class="bt" data-practice-chapter="'+index+'" onclick="replayTutorial('+index+')">'+
      '<span class="tutorial-number">'+(index+1)+'</span><span><strong>'+esc(name)+'</strong>'+
      '<small class="mu">'+esc(chapterTopics[index])+'</small></span></button>').join('')+
    '</div></details></section>'+
    '<section class="c workspace-panel settings-appearance"><h3>Appearance</h3>' +
    '<div class="appearance-choice-group" role="group" aria-label="Interface appearance">' +
    [['light','Light mode'],['dark','Dark mode']].map(([value,label]) =>
      '<button type="button" class="appearance-choice' + (preferences.appearance===value?' is-selected':'') +
      '" data-appearance-choice="' + value + '" aria-pressed="' +
      (preferences.appearance===value) + '" onclick="changeAppearance(\'' + value + '\')">' +
      '<span class="appearance-preview appearance-preview-' + value + '" aria-hidden="true">' +
      '<span class="appearance-preview-toolbar"><i></i><i></i><i></i></span>' +
      '<span class="appearance-preview-layout"><i></i><i></i><i></i></span></span>' +
      '<span class="appearance-choice-copy"><strong>' + label + '</strong></span>' +
      '<span class="appearance-choice-check" aria-hidden="true">✓</span></button>').join('') +
    '</div></section>' +
    '<div class="workspace-grid"><section class="c workspace-panel"><h3>Preferences</h3><div class="settings-options">' +
    controls.map(([key, label, description]) => '<div class="settings-row"><label class="settings-toggle" for="setting-' + key + '">' +
      '<input id="setting-' + key + '" type="checkbox"' + (preferences[key] ? ' checked' : '') +
      ' onchange="changeSetting(\'' + key + '\',this.checked)"><span><strong>' + label + '</strong><small class="mu">' + description + '</small></span></label></div>').join('') +
    '</div></section><section class="c workspace-panel settings-data"><h3>Save data</h3>' +
    (state.otherGame ? '<p class="mu">Saving, importing and restoring apply to both games and their teams.</p>' : '') +
    (runtime.saveValidationError && !runtime.saveProtection ?
      '<p class="bad" role="alert">Autosave paused: '+esc(
        runtime.saveValidationError.message||'The current game state did not pass validation.')+
      ' '+(cloud?'Your last saved account progress remains available.' :
        'Your previous browser save has not been changed.')+
      '</p>' : '') +
    (recoveryStatus() ? '<p class="bad" role="alert">' +
      (recoveryStatus() === 'backup' ? 'Recovered an earlier autosave. Confirm restoration to resume saving.' :
      recoveryStatus() === 'storage' ? 'Browser storage could not be read. Autosave paused. Allow site storage and reload.' :
      'Couldn’t load your browser save. Autosave paused to protect it.') + '</p>' : '') +
    (saveError ? '<details class="save-recovery-diagnostics"><summary>Technical save error details</summary>' +
      '<p class="mu">These details exclude save data.</p>' +
      '<pre class="save-recovery-diagnostic-text">' + esc([
        'Operation: ' + saveError.operation,
        'Error: ' + saveError.name,
        'Message: ' + saveError.message,
        saveError.code ? 'Code: ' + saveError.code : '',
        'Storage: ' + (saveError.storageMode || runtime.storageMode || 'localStorage'),
        'Game day: ' + (saveError.day ?? state.d ?? 'unknown'),
        'Phase: ' + (saveError.phase ?? state.ph ?? 'unknown'),
        saveError.stack ? 'Stack trace:\n' + saveError.stack : ''
      ].filter(Boolean).join('\n')) + '</pre>' +
      '<button type="button" class="bt" onclick="copySaveDiagnostics()">Copy technical error</button></details>' : '') +
    '<div class="settings-actions workspace-actions">'+
    '<button type="button" class="bt on" onclick="manualSave(this)">' + uiIcon('download') + 'Save now</button>'+
    '<button type="button" class="bt" id="settings-import" onclick="this.nextElementSibling.click()">' + uiIcon('upload') + 'Import</button>'+
    '<input type="file" accept=".txt" hidden aria-label="Import a save file" '+
    'onchange="importSave(this.files[0]);this.value=\'\'"></div>'+
    (previous || archived || original ?
      '<details class="settings-recovery" data-detail-key="save-recovery"'+(recoveryStatus()?' open':'')+'>'+
      '<summary>Recovery</summary><div class="settings-actions workspace-actions save-recovery-actions">' +
      (original ? '<button class="bt" onclick="exportStoredSave()">Download original browser save</button>' : '') +
      (previous ? '<button class="bt" onclick="exportStoredSave(\'backup\')">Download previous autosave</button>' : '') +
      (archived ? '<button class="bt" onclick="exportStoredSave(\'unreadable\')">Download archived original</button>' : '') +
      (previous ? '<button class="bt" onclick="restoreStoredBackup()">Restore previous autosave</button>' : '') +
      (recoveryStatus() === 'backup' ?
        '<button class="bt on" onclick="acceptRecoveredSave()">Use recovered progress</button>' : '') +
      '</div></details>' : '') +
    '<p id="settings-status" class="settings-status ' + (state.ui?.settingsError ? 'bad' : 'ok') + '" role="status" aria-live="polite">' +
    esc(state.ui?.settingsMessage || '') + '</p></section></div>' +
    '<section class="c workspace-panel"><h3>Start over</h3><p class="mu">Reset clears your progress and keeps your preferences. Use Save now to download a copy first.</p>' +
    '<button class="bt reset-game-action" onclick="confirmResetGame()">' + uiIcon('reset') + (state.otherGame ? 'Reset both games…' : 'Reset game…')+'</button></section>' +
    CREATOR_CREDIT;
}

function copySaveDiagnostics() {
  const detail = runtime.saveProtection?.detail || runtime.saveValidationError;
  if (!detail) return false;
  const text = [
    'Operation: ' + detail.operation,
    'Error: ' + detail.name,
    'Message: ' + detail.message,
    detail.code ? 'Code: ' + detail.code : '',
    'Storage: ' + (detail.storageMode || runtime.storageMode || 'localStorage'),
    'Game day: ' + (detail.day ?? 'unknown'),
    'Phase: ' + (detail.phase ?? 'unknown'),
    detail.stack ? 'Stack trace:\n' + detail.stack : ''
  ].filter(Boolean).join('\n');
  const selectDetails=()=>{
    const details=$('.save-recovery-diagnostic-text');
    if (!details || !document.createRange || !window.getSelection) return;
    const range=document.createRange(), selection=window.getSelection();
    range.selectNodeContents(details);
    selection?.removeAllRanges();
    selection?.addRange(range);
  };
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText)
    navigator.clipboard.writeText(text).catch(selectDetails);
  else selectDetails();
  return text;
}
function changeSetting(key, value) {
  if (!Object.hasOwn(DEFAULT_SETTINGS, key) ||
      (key === 'appearance' ? !APPEARANCES.includes(value) : typeof value !== 'boolean'))
    return false;
  const settings = normalizeSettings(runtime.S);
  if (settings[key] === value) return true;
  settings[key] = value;
  // Apply and rerender immediately; persistence happens through the existing
  // validated save pipeline without pausing time or changing game state.
  R({persist:false}); hud();
  return settleSave(savePersisted({ force: true }), persisted => {
    settingsMessage(persisted ? 'Preferences saved.' :
      'Preferences changed for this session. Use Save now to download a copy.', !persisted);
    return true;
  });
}
// Crossfade the *whole rendered window*, including navigation and panels, instead
// of only transitioning a few CSS colors. This is presentation-only: the normal
// settings change still owns rendering, validation and save persistence.
let activeAppearanceTransition = null;
let requestedAppearance = null;
function changeAppearance(mode) {
  if (!APPEARANCES.includes(mode)) return false;
  if (requestedAppearance === mode && activeAppearanceTransition)
    return activeAppearanceTransition.updateCallbackDone.then(() => true);
  requestedAppearance = mode;
  // Switching quickly must not allow an older snapshot callback to overwrite
  // the latest choice. The old animation is skipped; stale callbacks do nothing.
  activeAppearanceTransition?.skipTransition?.();
  activeAppearanceTransition = null;
  if (runtime.S?.settings?.appearance === mode) return true;
  const apply = () => requestedAppearance === mode ? changeSetting('appearance', mode) : true;
  const reduced = !!runtime.S?.settings?.reducedMotion ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (reduced || typeof document === 'undefined' ||
      typeof document.startViewTransition !== 'function')
    return apply();
  let transition;
  try { transition = document.startViewTransition(apply); }
  catch { return apply(); }
  activeAppearanceTransition = transition;
  // Finishing / skipping a visual effect must never block the saved setting.
  Promise.resolve(transition.finished).catch(() => {}).then(() => {
    if (activeAppearanceTransition === transition) activeAppearanceTransition = null;
  });
  return transition.updateCallbackDone.then(() => runtime.S.settings.appearance === mode);
}

export function downloadSave(text, label='save') {
  let url,link;
  try {
    const date=new Date().toISOString().slice(0,19).replace(/:/g,'-');
    url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    link=document.createElement('a');
    link.download='gacha-tycoon-'+label+'-'+date+'.txt';
    link.href=url;
    document.body.appendChild(link);
    link.click();
    return true;
  } catch {
    return false;
  } finally {
    link?.remove();
    if(url)setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
}

function manualSave(button) {
  if(button?.disabled || importPending)return false;
  // Retry transient write failures using the normal validation path. A
  // blocked startup or damaged original must stay read-only.
  if (recoveryStatus()==='storage' && runtime.mem && runtime.saveProtection.retryable)
    runtime.saveProtection=null;
  if (recoveryStatus()) {
    settingsMessage('Use Recovery to download the original save, or import a save file.',true);
    return false;
  }
  const account=runtime.storageMode==='cloud', state=runtime.S;
  const release=button && account ? buttonActivity(button) : null;
  // Use the exact validated snapshot being saved. Start the download in the
  // click handler, before waiting for IndexedDB or a cloud round trip.
  let downloaded=false;
  const options={force:true};
  if(button)options.onSnapshot=text=>{downloaded=downloadSave(text);};
  const pending=savePersisted(options);
  return settleSave(pending,persisted=>{
    release?.();
    if(runtime.S!==state)return persisted;
    const status=persisted ? (account ? 'Saved to your account.' : 'Saved in this browser.') :
      runtime.saveValidationError ? 'This game could not be saved. Check the save details.' :
      account ? 'Account save failed. '+(cloudSyncState().error || 'Check your connection and retry.') :
      'Browser storage is unavailable.';
    const download=!button ? '' : downloaded ? ' Download started.' :
      runtime.saveValidationError ? '' : ' Could not download the .txt file. Check browser permissions.';
    settingsMessage(status+download,!persisted || (!!button && !downloaded));
    return persisted;
  });
}

function exportStoredSave(kind = 'current') {
  if(runtime.storageMode==='cloud')return false;
  const text=storedSaveText(kind);
  if(!text) {
    settingsMessage('This browser save is unavailable.',true);
    return false;
  }
  const started=downloadSave(text,kind);
  settingsMessage(started ? 'Recovery download started.' : 'Could not download the file. Check browser permissions.',!started);
  return text;
}
function acceptRecoveredSave() {
  if (recoveryStatus() !== 'backup') return false;
  setSpeed(0);
  return settleSave(savePersisted({ force: true, replace: true }), persisted => {
    settingsMessage(persisted ? 'Recovered game restored. Autosave is enabled again.' :
      'Cannot safely archive the previous save in browser storage. Download the original before trying again.', !persisted);
    R({persist:false}); hud();
    return persisted;
  });
}
function restoreStoredBackup() {
  if (!hasStoredBackup()) {
    settingsMessage('No previous autosave is available in this browser.', true);
    return false;
  }
  modal('Restore previous autosave?', '<p>This replaces the current game with a previously saved snapshot. If a game could not load, its original data will be archived first.</p>' +
    '<p>Use Save now first to keep a copy of your current progress.</p>', [
    ['Cancel', () => {}],
    ['Restore autosave', () => {
      const previous = { state: runtime.S, tab: runtime.tab, protection: runtime.saveProtection,
        mem: runtime.mem };
      if (!loadSavedBackup()) {
        settingsMessage('The previous autosave failed validation and was not restored.', true);
        return false;
      }
      setSpeed(0);
      runtime.tab = 'settings';
      runtime.S.ui ||= {};
      runtime.S.ui.tab = 'settings';
      return settleSave(savePersisted({ force: true, replace: true }), persisted => {
        if (!persisted) {
          restorePreviousSession(previous);
          settingsMessage('Restore could not be written safely. Your previous game remains active, and the backup is unchanged. Check browser storage.', true);
          R({persist:false}); hud();
          return false;
        }
        settingsMessage('Previous autosave restored. Your game is paused.');
        R({persist:false}); hud();
        return true;
      });
    }]
  ], 'config-dialog');
  return true;
}
// Failed import/restore/reset must not leave an unsaved replacement active
// or let a pending in-memory save silently take precedence on next startup.
function restorePreviousSession(previous) {
  runtime.S = previous.state;
  runtime.tab = previous.tab;
  runtime.saveProtection = previous.protection || null;
  runtime.saveValidationError = previous.validationError || null;
  runtime.mem = previous.mem || null;
}

let importPending=false;
async function importSave(file) {
  if(!file || importPending)return false;
  if(!/\.txt$/i.test(file.name)) {
    settingsMessage('Choose a .txt save file.',true);
    return false;
  }
  const state=runtime.S,mode=runtime.storageMode;
  if(mode==='cloud' && file.size>MAX_EXPANDED_BYTES){
    settingsMessage('Account saves can be up to 24 MB.',true);
    return false;
  }
  importPending=true;
  try {
    let text;
    try { text=await file.text(); }
    catch {
      if(state===runtime.S)settingsMessage('This file could not be read. Try another save.',true);
      return false;
    }
    if(state!==runtime.S || mode!==runtime.storageMode)return false;
    let candidate;
    try { candidate=parseGameSave(text); }
    catch {
      settingsMessage('This file is not a compatible game save. Your progress is unchanged.',true);
      return false;
    }
    if(mode!=='cloud')return await performImportSave(candidate);
    modal('Import save into your account?',
      '<p>Replace your account progress with this save? Your guest game stays on this device.</p>'+
      '<p>Your previous account save will be kept for recovery.</p>',[
        ['Cancel',()=>{candidate=null;}],
        ['Import',async ()=>{
          if(!candidate || importPending || state!==runtime.S || mode!==runtime.storageMode)return false;
          importPending=true;
          const release=buttonActivity($('#settings-import'));
          try { return await performImportSave(candidate); }
          finally {candidate=null;importPending=false;release();}
        }]
      ],'config-dialog');
    return true;
  } finally { importPending=false; }
}

function performImportSave(candidate) {
  delete candidate.firstGameGuide;
  resumeLaunchStages(candidate);
  const accountImport = runtime.storageMode === 'cloud';
  const previous = { state: runtime.S, tab: runtime.tab, protection: runtime.saveProtection,
    validationError:runtime.saveValidationError, mem: runtime.mem };
  setSpeed(0);
  runtime.S=candidate;
  runtime.tab='settings';
  candidate.ui.tab='settings';
  delete candidate.ui.settingsMessage;
  delete candidate.ui.settingsError;
  const pendingSave = savePersisted({ force: true, replace: true });
  return settleSave(accountImport ? trackTopLoading(pendingSave, { delay:0 }) : pendingSave, persisted => {
    if (!persisted) {
      const reason = accountImport ? (cloudSyncState().error ||
        runtime.saveValidationError?.message ||
        'Check your connection and try again.') : null;
      restorePreviousSession(previous);
      settingsMessage(accountImport ?
        'Could not import this save to your account. '+reason+' Your previous progress is unchanged.' :
        'Import failed. Your previous game is still active. Check browser storage and try again.',true);
      R({persist:false}); hud();
      return false;
    }
    settingsMessage(accountImport ?
      'Save imported to your account. Game paused.' : 'Save imported. Game paused.');
    R({persist:false}); hud();
    return true;
  });
}

// Keep the current studio available until storage confirms the Settings reset.
function resetAfterConfirmation() {
  const previous = { state: runtime.S, tab: runtime.tab, protection: runtime.saveProtection,
    validationError: runtime.saveValidationError, mem: runtime.mem };
  const preferences = { ...normalizeSettings(runtime.S) };
  setSpeed(0);
  init();
  const fresh = runtime.S;
  fresh.settings = preferences;
  runtime.tab = 'dev';
  fresh.ui = { tab: 'dev', devTab: 'overview', socialTab: 'media' };
  return settleSave(saveResetGame(), persisted => {
    if (runtime.S !== fresh) return false;
    if (!persisted) restorePreviousSession(previous);
    return persisted;
  });
}

function confirmResetGame() {
  const both=!!runtime.S.otherGame;
  modal(both ? 'Reset both games?' : 'Reset this game?', (both ?
    '<p>This permanently removes both games, their teams and all studio progress.</p>' :
    '<p>This permanently removes your game, release history and progress.</p>') +
    '<p>Your preferences will be kept. You’ll need a save file to restore your game.</p>', [
    ['Cancel', () => {}],
    [both ? 'Reset both games' : 'Reset game', () => settleSave(resetAfterConfirmation(), persisted => {
      if (!persisted) {
        runtime.tab = 'settings';
        runtime.S.ui ||= {};
        runtime.S.ui.tab = 'settings';
        settingsMessage('Reset could not be saved safely. Your previous session remains active. Check browser storage permissions.', true);
      } else {
        settingsMessage('Reset complete. A fresh game is saved and autosave is available.');
      }
      R({persist:false}); hud();
      return persisted;
    })]
  ], 'config-dialog');
}

export { APPEARANCES, DEFAULT_SETTINGS, normalizeSettings, settingsScreen, changeSetting, changeAppearance,
  copySaveDiagnostics, manualSave,
  importSave, confirmResetGame, resetAfterConfirmation, exportStoredSave, restoreStoredBackup, acceptRecoveredSave };
