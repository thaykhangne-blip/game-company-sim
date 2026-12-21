import { esc } from './utils.js';

const CASH_FEEDBACK_LIFETIME = 1800;
const CASH_FEEDBACK_LIMIT = 5;
const MAX_AMOUNT = Number.MAX_SAFE_INTEGER;
const validNumber = value => typeof value === 'number' && Number.isFinite(value);
const defaultClock = () => typeof performance !== 'undefined' && typeof performance.now === 'function'
  ? performance.now() : Date.now();
const defaultMotionPreference = () => typeof matchMedia === 'function' &&
  matchMedia('(prefers-reduced-motion: reduce)').matches;

function amountLabel(amount) {
  const value = Math.abs(amount);
  const unit = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']].find(([size]) => value >= size);
  const scaled = unit ? value / unit[0] : value;
  const formatted = scaled.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return (amount > 0 ? '+' : '-') + '$' + formatted + (unit ? unit[1] : '');
}

// The controller keeps presentation-only transactions outside the saved game.
// Its clock/timer dependencies also allow expiry to be tested without real waits.
function createCashFeedback({ clock = defaultClock, schedule = (callback, delay) => setTimeout(callback, delay),
  cancel = timer => clearTimeout(timer), prefersReducedMotion = defaultMotionPreference } = {}) {
  let trackedState = null, trackedGame = null, balance = null;
  let events = [], nextId = 0, attached = null, timer = null;
  const nowValue = supplied => {
    const value = supplied === undefined ? clock() : supplied;
    return validNumber(value) ? value : 0;
  };
  const snapshot = () => events.map(event => ({ ...event }));
  const prune = now => { events = events.filter(event => event.expiresAt > now); };

  function cancelExpiry() {
    if (timer !== null) cancel(timer);
    timer = null;
  }

  function clearAttached() {
    if (attached && attached.isConnected !== false) attached.innerHTML = '';
    attached = null;
  }

  function resetCashFeedback() {
    cancelExpiry();
    clearAttached();
    trackedState = null;
    trackedGame = null;
    balance = null;
    events = [];
  }

  function synchronize(state, now) {
    // The bank belongs to the studio. The simulation swaps to both games
    // during each tick, so use the founding title as the stable identity.
    const game = state?.gameId===2 && state.otherGame ? state.otherGame.g : state?.g;
    const changed = trackedState !== state || trackedGame !== game;
    if (changed) {
      cancelExpiry();
      clearAttached();
      events = [];
      trackedState = state;
      trackedGame = game;
      balance = validNumber(state?.cash) ? state.cash : null;
    }
    prune(now);
    return changed;
  }

  function append(amount, reason, now) {
    if (!validNumber(amount) || Math.abs(amount) < .005) return;
    const bounded = Math.max(-MAX_AMOUNT, Math.min(MAX_AMOUNT, amount));
    const label = typeof reason === 'string' ? reason.trim().slice(0, 60) : '';
    events.push({ id: ++nextId, amount: bounded, reason: label || (bounded > 0 ? 'Income' : 'Spending'),
      createdAt: now, expiresAt: now + CASH_FEEDBACK_LIFETIME });
    events = events.slice(-CASH_FEEDBACK_LIMIT);
  }

  function observeCash(state, suppliedNow) {
    const now = nowValue(suppliedNow);
    synchronize(state, now);
    const current = validNumber(state?.cash) ? state.cash : null;
    if (current !== null && balance !== null) append(current - balance, '', now);
    balance = current;
    return snapshot();
  }

  function recordCashChange(state, amount, reason = '', suppliedNow) {
    const now = nowValue(suppliedNow);
    const changed = synchronize(state, now);
    const current = validNumber(state?.cash) ? state.cash : null;
    if (current === null || !validNumber(amount)) {
      balance = current;
      return snapshot();
    }
    const previous = balance;
    balance = current;
    // A repeated hook with no balance change must not manufacture offsetting
    // income/spending. New state can still report its first real transaction.
    if (!changed && previous !== null && current === previous) return snapshot();
    if (!changed && previous !== null) append(current - previous - amount, '', now);
    append(amount, reason, now);
    return snapshot();
  }

  function render(now) {
    if (!attached || attached.isConnected === false) return;
    const reduced = trackedState?.settings?.reducedMotion === true || prefersReducedMotion();
    attached.innerHTML = events.slice().reverse().map(event => {
      const elapsed = Math.max(0, Math.min(CASH_FEEDBACK_LIFETIME, now - event.createdAt));
      return '<span class="cash-feedback-item ' + (event.amount > 0 ? 'is-income' : 'is-spending') +
        (reduced ? ' is-reduced-motion' : '') + '" data-cash-event="' + event.id + '"' +
        (reduced ? '' : ' style="animation-delay:-' + Math.round(elapsed) + 'ms"') + '>' +
        '<strong class="cash-feedback-amount">' + amountLabel(event.amount) + '</strong>' +
        '<small class="cash-feedback-reason">' + esc(event.reason) + '</small></span>';
    }).join('');
  }

  function scheduleExpiry(now) {
    cancelExpiry();
    if (!events.length) return;
    const remaining = Math.max(1, Math.ceil(Math.min(...events.map(event => event.expiresAt)) - now));
    timer = schedule(() => {
      timer = null;
      const time = nowValue();
      prune(time);
      render(time);
      scheduleExpiry(time);
    }, remaining);
    timer?.unref?.();
  }

  function updateCashFeedback(state, rootElement = null, suppliedNow) {
    const now = nowValue(suppliedNow);
    const result = observeCash(state, now);
    attached = rootElement;
    render(now);
    scheduleExpiry(now);
    return result;
  }

  return { observeCash, recordCashChange, updateCashFeedback, resetCashFeedback };
}

const cashFeedback = createCashFeedback();
const { observeCash, recordCashChange, updateCashFeedback, resetCashFeedback } = cashFeedback;

export { CASH_FEEDBACK_LIFETIME, CASH_FEEDBACK_LIMIT, createCashFeedback,
  observeCash, recordCashChange, updateCashFeedback, resetCashFeedback };
