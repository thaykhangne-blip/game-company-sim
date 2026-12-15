// Shared, presentation-only animation helpers. No save data or simulation RNG is touched.
const CHART_SELECTOR = '[data-motion-chart]';
const CHART_AXES = new Set(['width', 'height']);

function motionViewKey(tab, ui = {}) {
  const field = { ceo:'ceoTab', dev: 'devTab', live: 'liveTab', finance: 'financeTab',
    market: 'marketTab', social: 'socialTab', training: 'trainingTab' }[tab];
  return String(tab || 'dev') + ':' + (field ? String(ui?.[field] || '') : '') +
    (tab === 'finance' && ui?.financeTab === 'live' ? ':' + (ui?.financeRevenueView || 'day') : '');
}
function chartPercent(value) {
  const match = typeof value === 'string' && /^\s*(-?\d+(?:\.\d+)?)%\s*$/.exec(value);
  return match ? Math.max(0, Math.min(100, Number(match[1]))) : null;
}
function chartElements(root) {
  return Array.from(root?.querySelectorAll?.(CHART_SELECTOR) || []);
}
// Capture the intended data level before the full HTML-render replaces the bars.
function captureChartMotion(root) {
  const snapshot = new Map();
  for (const element of chartElements(root)) {
    const key = element.dataset?.motionChart, axis = element.dataset?.motionAxis;
    if (!key || !CHART_AXES.has(axis)) continue;
    const value = chartPercent(element.style?.[axis]);
    if (value !== null) snapshot.set(axis + ':' + key, value);
  }
  return snapshot;
}
function animateChartMotion(root, previous, reduced = false, frame = globalThis.requestAnimationFrame) {
  if (reduced || typeof frame !== 'function') return 0;
  const updates = [];
  for (const element of chartElements(root)) {
    const key = element.dataset?.motionChart, axis = element.dataset?.motionAxis;
    if (!key || !CHART_AXES.has(axis)) continue;
    const target = chartPercent(element.style?.[axis]);
    if (target === null) continue;
    const from = previous?.get(axis + ':' + key) ?? 0;
    if (Math.abs(from - target) < .25) continue;
    element.style[axis] = from + '%';
    element.classList?.add('motion-chart-fill');
    updates.push({ element, axis, target });
  }
  if (updates.length) frame(() => {
    for (const { element, axis, target } of updates) {
      if (element.isConnected === false) continue;
      element.style[axis] = target + '%';
    }
  });
  return updates.length;
}
function markViewTransition(root, key, previous, reduced) {
  if (!root?.classList) return false;
  root.classList.remove('motion-view-enter');
  if (reduced || key === previous) return false;
  root.classList.add('motion-view-enter');
  return true;
}
export { motionViewKey, chartPercent, captureChartMotion, animateChartMotion, markViewTransition };
