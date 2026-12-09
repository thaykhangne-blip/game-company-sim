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

export function failLoadingScreen() {
  const screen = document.getElementById?.('game-loading');
  if (!screen || screen.dataset.finished === 'true') return;
  screen.classList.add('has-error');
  const message = document.getElementById?.('game-loading-message');
  if (message) message.textContent = 'Could not start the game. Your saved data has not been changed.';
  const retry = document.getElementById?.('game-loading-retry');
  if (retry) {
    retry.hidden = false;
    retry.addEventListener('click', () => location.reload(), { once:true });
  }
}
