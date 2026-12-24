import { motionViewKey } from './motion.js';

/* Display-only rolling statistics for the original DOM-rendered game.
   The canonical textContent stays at the final value. Animation uses a
   CSS pseudo-element, never edits the game's state or source numeric nodes. */

const STAT_SELECTOR = [
  '#top .st b',
  '.m > div > b',
  '.workspace-stats > div > b',
  '.workspace-stats > div > strong',
  '.finance-stat > strong',
  '.finance-pair > b',
  '.finance-live-kpis strong',
  '.finance-analytics .finance-analytics-section strong',
  '.live-metric > strong',
  '.live-stat-grid strong',
  '.market-headline-stats strong',
  '.market-calendar-stats strong',
  '.market-trend-card > strong',
  '.readiness-overall strong',
  '.dashboard-live-stats strong',
  '.live-dashboard-stats strong',
  '.live-calendar-summary b',
  '.store-highlight strong',
  '.store-rating-summary .review-rating',
  '.staff-table .staff-money-cell strong',
  '.finance-banner-total strong'
].join(',');

const VALUE_PATTERN = /^(\s*(?:[+−-]?\s*\$?|[$€£][+−-]?))(\d[\d,]*(?:\.\d+)?)([KMBTkmbt]?)(\s*(?:%|RP|\/100)?\s*)$/;
const digits = (value) => (value.split('.')[1] || '').length;
const numberFormatter = (places) => new Intl.NumberFormat('en-US', {
  minimumFractionDigits: places,
  maximumFractionDigits: places
});

/** Parse only standalone numeric labels, never dates, descriptions or titles. */
export function parseStatistic(text) {
  const match = VALUE_PATTERN.exec(text);
  if (!match) return null;
  const numeric = Number(match[2].replaceAll(',', ''));
  if (!Number.isFinite(numeric) || numeric > 1e15) return null;
  return {
    value: numeric,
    prefix: match[1],
    suffix: match[3] + match[4],
    decimals: digits(match[2]),
    formatted: text
  };
}

/** Preserve the original currency, compact unit, decimal precision and sign. */
export function formatStatistic(parsed, value) {
  const rounded = Math.max(0, Math.min(1e15, value));
  return parsed.prefix + numberFormatter(parsed.decimals).format(rounded) + parsed.suffix;
}

export function countEase(progress) {
  const t = Math.max(0, Math.min(1, progress));
  return 1 - Math.pow(1 - t, 3);
}

/** A change of workspace or subtab should replay values even when unchanged. */
export function statisticPageKey(runtime) {
  const tab = runtime?.tab || 'startup';
  const ui = runtime?.S?.ui || {};
  const title = runtime?.S?.gameId;
  return (title ? title + '/' : '') + motionViewKey(tab, ui);
}

/** Returning to a page replays its cards without forgetting unchanged HUD values. */
export function clearPageStatisticHistory(previous) {
  for (const key of previous.keys()) {
    if (!key.startsWith('hud:')) previous.delete(key);
  }
}

/** Re-rendering replaces nodes frequently; key by active workspace and label. */
export function startStatisticAnimations() {
  if (typeof document === 'undefined' || typeof window === 'undefined' ||
      typeof MutationObserver === 'undefined' || typeof requestAnimationFrame !== 'function' ||
      !document.querySelectorAll || !document.body) return () => {};

  const previous = new Map();
  const running = new Map();
  let scheduledScan = false;
  let framePending = false;
  let stopped = false;
  let lastPageKey = null;

  const reduced = () => document.documentElement?.dataset?.reducedMotion === 'true' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function finish(element) {
    running.delete(element);
    element.classList.remove('stat-counting');
    delete element.dataset.statDisplay;
    element.style.removeProperty('--stat-original-color');
  }

  function tick(now) {
    framePending = false;
    for (const [element, animation] of running) {
      if (!element.isConnected || reduced()) {
        finish(element);
        continue;
      }
      const elapsed = (now - animation.started) / animation.duration;
      if (elapsed >= 1) {
        finish(element);
        continue;
      }
      const next = animation.from + (animation.to - animation.from) * countEase(elapsed);
      element.dataset.statDisplay = formatStatistic(animation.parsed, next);
    }
    if (running.size) {
      framePending = true;
      requestAnimationFrame(tick);
    }
  }

  function scheduleFrame() {
    if (framePending) return;
    framePending = true;
    requestAnimationFrame(tick);
  }

  function scan() {
    scheduledScan = false;
    if (stopped) return;
    const activeRoute = statisticPageKey(window.runtime);
    const pageChanged = lastPageKey !== null && activeRoute !== lastPageKey;
    if (pageChanged) {
      // Replay statistics inside the visited page, but never reset the top HUD.
      // Cash, players, satisfaction, hype, etc. should only animate on
      // actual changes, not when switching workspaces or subtabs.
      clearPageStatisticHistory(previous);
      for (const element of [...running.keys()]) {
        if (!element.closest('#top')) finish(element);
      }
    }
    lastPageKey = activeRoute;
    const targets = document.querySelectorAll(STAT_SELECTOR);
    const pending = [];
    const skipMotion = reduced();
    let processed = 0;
    for (const element of targets) {
      if (++processed > 220) break;
      if (!element.isConnected || element.children.length || element.closest('[hidden]')) continue;
      const parsed = parseStatistic(element.textContent.trim());
      if (!parsed || parsed.value === 0) continue;
      const isFinance = !!element.closest('.finance-screen,.finance-stat,.finance-live-kpis,.finance-analytics,.finance-pair');
      const group = element.closest('.st,.finance-stat,.live-metric,.finance-pair,.m > div,.workspace-stats > div,.market-headline-stats > div');
      const label = group?.querySelector('small,span')?.textContent?.trim()?.slice(0,55) || '';
      const key = (element.closest('#top') ? 'hud' : activeRoute) +
        ':' + element.tagName + ':' + processed + ':' + label;
      const existing = previous.get(key);
      // The HUD does not replay on tab switches (and does not count up on
      // initial load); only values that actually changed should roll.
      if (key.startsWith('hud:') && !existing) {
        previous.set(key, parsed);
        continue;
      }
      // Exact same formatted value should never animate again on a daily rerender.
      if (existing?.formatted === parsed.formatted) continue;
      previous.set(key, parsed);
      if (previous.size > 600) previous.delete(previous.keys().next().value);
      if (skipMotion) continue;
      const startValue = existing && existing.prefix === parsed.prefix &&
        existing.suffix === parsed.suffix ? existing.value : 0;
      if (startValue === parsed.value) continue;
      if (running.has(element)) finish(element);
      const duration = key.startsWith('hud:') ? 240 : isFinance ? 540 : 410;
      pending.push({ element, parsed, startValue, duration, color:getComputedStyle(element).color });
    }
    // Batch reads before writes so a finance dashboard animates as one group.
    const started = performance.now();
    for (const { element, parsed, startValue, duration, color } of pending) {
      element.style.setProperty('--stat-original-color', color);
      element.dataset.statDisplay = formatStatistic(parsed, startValue);
      element.classList.add('stat-counting');
      running.set(element, { from: startValue, to: parsed.value, started, duration, parsed });
    }
    scheduleFrameIfNeeded();
  }

  function scheduleFrameIfNeeded() { if (running.size) scheduleFrame(); }
  function scheduleScan() {
    if (scheduledScan || stopped) return;
    scheduledScan = true;
    queueMicrotask(scan);
  }
  const observer = new MutationObserver((records) => {
    // Only watch node replacement/text changes, not our animation attributes.
    if (records.some(record => record.type === 'childList' || record.type === 'characterData')) {
      scheduleScan();
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  scheduleScan();

  return () => {
    stopped = true;
    observer.disconnect();
    for (const element of running.keys()) finish(element);
    previous.clear();
  };
}
