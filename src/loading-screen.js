/* The loading presentation does not touch save state or the simulation. */
export function finishLoadingScreen() {
  const screen = document.getElementById?.('game-loading');
  if (!screen || screen.dataset.finished === 'true') return;
  screen.dataset.finished = 'true';
  screen.classList.add('is-finished');
  screen.setAttribute('aria-hidden', 'true');
  // Never block play waiting for CSS animation events (e.g. reduced motion).
  const remove = () => screen.remove();
  screen.addEventListener('transitionend', remove, { once:true });
  setTimeout(remove, 650);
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
  const screen = document.getElementById?.('game-loading');
  if (!screen || screen.dataset.finished === 'true') return;
  screen.classList.add('has-error');
  const message = document.getElementById?.('game-loading-message');
  if (message) message.textContent = 'Could not start the game. Existing browser saves were not intentionally modified.';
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
