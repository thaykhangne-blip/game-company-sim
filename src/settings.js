import { runtime, init } from './state.js';
import { $, esc } from './utils.js';
import { save, load } from './storage.js';
import { R, hud, modal } from './ui.js';
import { setSpeed } from './simulation.js';

const DEFAULT_SETTINGS = Object.freeze({ autoSave: true, pauseOnHidden: true, reducedMotion: false });
let saveDraft = '';

function normalizeSettings(state) {
  const source = state.settings && typeof state.settings === 'object' && !Array.isArray(state.settings)
    ? state.settings : {};
  state.settings = Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([key, fallback]) =>
    [key, typeof source[key] === 'boolean' ? source[key] : fallback]));
  return state.settings;
}

function setSaveDraft(value) {
  saveDraft = typeof value === 'string' ? value : '';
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

function settingsScreen() {
  const state = runtime.S;
  const preferences = Object.fromEntries(Object.entries(DEFAULT_SETTINGS).map(([key, fallback]) =>
    [key, typeof state.settings?.[key] === 'boolean' ? state.settings[key] : fallback]));
  const controls = [
    ['autoSave', 'Autosave', 'Save your progress automatically while playing. Save now and export remain available when this is off.'],
    ['pauseOnHidden', 'Pause when the page is hidden', 'Pause the simulation when you switch away from the game. It resumes at your selected speed when you return.'],
    ['reducedMotion', 'Reduce motion', 'Limit progress animations and interface transitions. Your device’s reduced motion preference is also respected.']
  ];
  return '<header class="workspace-header"><div><h2>⚙ Settings</h2><p class="mu">Game preferences, saves and backups.</p></div></header>' +
    (!state.g ? '<div class="workspace-actions"><button class="bt" onclick="selectTab(\'dev\')">Back to title</button></div>' : '') +
    '<div class="workspace-grid"><section class="c workspace-panel"><h3>Preferences</h3><div class="settings-options">' +
    controls.map(([key, label, description]) => '<div class="settings-row"><label class="settings-toggle" for="setting-' + key + '">' +
      '<input id="setting-' + key + '" type="checkbox"' + (preferences[key] ? ' checked' : '') +
      ' onchange="changeSetting(\'' + key + '\',this.checked)"><span><strong>' + label + '</strong><small class="mu">' + description + '</small></span></label></div>').join('') +
    '</div></section><section class="c workspace-panel settings-data"><h3>Save data</h3>' +
    '<p class="mu">Save in this browser, export a text backup, or paste an existing backup to continue your game. Import replaces the current game after the save is validated.</p>' +
    '<div class="settings-actions workspace-actions"><button class="bt on" onclick="manualSave()">Save now</button>' +
    '<button class="bt" onclick="exportSave()">Export backup</button></div>' +
    '<label for="settings-save">Backup text</label><textarea id="settings-save" rows="8" spellcheck="false" autocomplete="off" ' +
    'placeholder="Export a backup, or paste save data here to import." oninput="setSaveDraft(this.value)">' + esc(saveDraft) + '</textarea>' +
    '<div class="settings-actions workspace-actions"><button class="bt" onclick="importSave()">Import backup</button></div>' +
    '<p id="settings-status" class="settings-status ' + (state.ui?.settingsError ? 'bad' : 'ok') + '" role="status" aria-live="polite">' +
    esc(state.ui?.settingsMessage || '') + '</p></section></div>' +
    '<section class="c workspace-panel"><h3>Start over</h3><p class="mu">Reset removes your game, roster, production progress, research, reviews and release history. Your preferences are kept. Export a backup first if you want to keep this game.</p>' +
    '<button class="bt" onclick="confirmResetGame()">Reset game…</button></section>';
}

function changeSetting(key, value) {
  if (!Object.hasOwn(DEFAULT_SETTINGS, key) || typeof value !== 'boolean') return false;
  const field = $('#settings-save');
  if (field) setSaveDraft(field.value);
  normalizeSettings(runtime.S)[key] = value;
  const persisted = save({ force: true });
  settingsMessage(persisted ? 'Preferences saved.' : 'Preferences changed for this session. Export a backup to keep them.', !persisted);
  R();
  hud();
  return true;
}

function manualSave() {
  const persisted = save({ force: true });
  settingsMessage(persisted ? 'Game saved in this browser.' : 'Browser storage is unavailable. Export a backup to keep your progress.', !persisted);
  return persisted;
}

function exportSave() {
  try {
    setSaveDraft(JSON.stringify(runtime.S, null, 2));
    const field = $('#settings-save');
    if (field) {
      field.value = saveDraft;
      field.focus();
      field.select();
    }
    settingsMessage('Backup ready. Copy the selected text and keep it somewhere safe.');
    return saveDraft;
  } catch {
    settingsMessage('The game could not be exported. Your current progress has not been changed.', true);
    return false;
  }
}

function importSave() {
  const field = $('#settings-save');
  if (field) setSaveDraft(field.value);
  if (!saveDraft.trim()) {
    settingsMessage('Paste a save backup before importing.', true);
    return false;
  }
  if (!load(saveDraft)) {
    settingsMessage('This backup is not a valid game save. Check the text and try again; your current game is unchanged.', true);
    return false;
  }
  // Loading is validated before the running game is paused or its view changes.
  setSpeed(0);
  runtime.tab = 'settings';
  runtime.S.ui ||= {};
  runtime.S.ui.tab = 'settings';
  const persisted = save({ force: true });
  settingsMessage(persisted ? 'Backup imported. The simulation is paused; choose a speed when you are ready.' :
    'Backup imported and paused. Browser storage is unavailable, so keep your backup text.', !persisted);
  R();
  hud();
  return true;
}

function confirmResetGame() {
  modal('Reset this game?', '<p>This will remove the current game and all planned and completed roster members, production progress, banners, research points, unlocked research, social posts, reviews and release history.</p>' +
    '<p>Your preferences will be kept. This cannot be undone without an exported backup.</p>', [
    ['Cancel', () => {}],
    ['Reset game', () => {
      const preferences = { ...normalizeSettings(runtime.S) };
      setSpeed(0);
      init();
      runtime.S.settings = preferences;
      runtime.tab = 'dev';
      runtime.S.ui = { tab: 'dev', devTab: 'overview', socialTab: 'media' };
      setSaveDraft('');
      save({ force: true });
      R();
      hud();
    }]
  ], 'config-dialog');
}

export { DEFAULT_SETTINGS, normalizeSettings, settingsScreen, changeSetting, manualSave, exportSave,
  importSave, confirmResetGame, setSaveDraft };
