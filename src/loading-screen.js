import { practiceFrame, practiceAction } from './practice.js';
import { beginTopLoading } from './top-loading.js';

/* The loading presentation does not touch save state or the simulation.
 * The overlay stays hidden on the account-choice screen, and can be reused
 * for guest access, cloud login and returning sessions. */
let hideTimer = null;
let finishActivity = null;
export function showLoadingScreen(message = 'Loading your studio…') {
  const screen = typeof document === 'undefined' ? null : document.getElementById?.('game-loading');
  if (!screen) return false;
  if (!finishActivity) finishActivity = beginTopLoading({ delay:0 });
  clearTimeout(hideTimer);
  hideTimer = null;
  screen.dataset.finished = 'false';
  screen.hidden = false;
  screen.classList.remove('is-finished', 'has-error');
  screen.setAttribute('aria-hidden', 'false');
  const label = document.getElementById?.('game-loading-message');
  if (label) label.textContent = message;
  const retry = document.getElementById?.('game-loading-retry');
  const recovery = document.getElementById?.('game-loading-recovery');
  if (retry) retry.hidden = true;
  if (recovery) recovery.hidden = true;
  return true;
}
export function finishLoadingScreen() {
  finishActivity?.();
  finishActivity = null;
  const screen = typeof document === 'undefined' ? null : document.getElementById?.('game-loading');
  if (!screen || screen.hidden || screen.dataset.finished === 'true') return;
  screen.dataset.finished = 'true';
  screen.classList.add('is-finished');
  screen.setAttribute('aria-hidden', 'true');
  // Keep the node for the next account switch, but do not block gameplay.
  // Never depend solely on transitionend (including reduced-motion users).
  const hide = () => {
    if (screen.dataset.finished !== 'true') return;
    screen.hidden = true;
    hideTimer = null;
  };
  screen.addEventListener('transitionend', hide, { once:true });
  hideTimer = setTimeout(hide, 650);
}

// Independent, read-only recovery entry point. It runs even when the main
// application cannot initialize, and never mutates IndexedDB/localStorage.
async function exportStartupSnapshot(slot = 'current') {
  const status = document.getElementById('game-loading-recovery-status');
  try {
    const { readSnapshots } = await import('./indexeddb-save-store.js');
    const snapshots = await readSnapshots().catch(() => ({}));
    const key = slot === 'previous' ? 'gachaTycoon080:previous' : 'gachaTycoon080';
    const text = snapshots[slot] ?? localStorage.getItem(key);
    if (typeof text !== 'string' || !text.length)
      throw new Error('No ' + slot + ' snapshot is available in this browser.');
    const url = URL.createObjectURL(new Blob([text], { type:'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'gacha-tycoon-' + slot + '-recovery.txt';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    if (status) status.textContent = 'Raw ' + slot + ' save exported. Keep it safe before attempting any recovery.';
  } catch (error) {
    if (status) status.textContent = error?.message || 'Could not read the save. Browser data was not changed.';
  }
}
export function failLoadingScreen(error) {
  if(practiceFrame){practiceAction('error');return;}
  const screen = typeof document === 'undefined' ? null : document.getElementById?.('game-loading');
  if (!screen) return;
  // Unexpected module errors must still be visible even on the initial
  // account screen, where normal gameplay loading is intentionally hidden.
  showLoadingScreen();
  screen.classList.add('has-error');
  // Fatal errors should not leave a progress line running forever.
  finishActivity?.();
  finishActivity = null;
  const message = document.getElementById?.('game-loading-message');
  if (message) message.textContent = 'Couldn’t start the game. Reload to try again.';
  const detail = document.getElementById('game-loading-recovery-status');
  if (detail && error?.message) detail.textContent = 'Startup error: ' + String(error.message).slice(0,240);
  const current = document.getElementById('game-loading-export-current');
  const previous = document.getElementById('game-loading-export-previous');
  const panel = document.getElementById('game-loading-recovery');
  if (panel) panel.hidden = false;
  if (current && !current.dataset.ready) {
    current.dataset.ready = 'true';
    current.addEventListener('click', () => exportStartupSnapshot('current'));
  }
  if (previous && !previous.dataset.ready) {
    previous.dataset.ready = 'true';
    previous.addEventListener('click', () => exportStartupSnapshot('previous'));
  }
  const retry = document.getElementById?.('game-loading-retry');
  if (retry) {
    retry.hidden = false;
    retry.addEventListener('click', () => location.reload(), { once:true });
  }
}
