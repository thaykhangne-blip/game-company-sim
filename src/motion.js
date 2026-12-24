// Shared, presentation-only animation helpers. No save data or simulation RNG is touched.
const CHART_SELECTOR = '[data-motion-chart]';
const CHART_AXES = new Set(['width', 'height']);

function motionViewKey(tab, ui = {}) {
  if (tab === 'department') {
    return 'department:' + (ui.departmentId || 'development') + ':' + (ui.departmentTab || 'metrics');
  }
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
// Compare only tabs in the same title and workspace. A new department may
// reuse both the previous tab name and its position.
function activeTab(root) {
  const nav = root?.querySelector?.(':scope > nav.subnav');
  const button = nav?.querySelector?.(':scope > button.on, :scope > details > summary.on');
  if (!button) return null;
  const box = button.getBoundingClientRect(), bar = nav.getBoundingClientRect();
  if (!box.width || !bar.width) return null;
  return { button, left:box.left - bar.left, top:box.top - bar.top, width:box.width, scroll:nav.scrollLeft || 0,
    visible:box.left >= bar.left - 1 && box.right <= bar.right + 1 };
}

function siblingTabs(key, previous) {
  return !!previous && key !== previous &&
    previous.slice(0, previous.lastIndexOf(':')) === key.slice(0, key.lastIndexOf(':'));
}

function captureTabMotion(root, key, previous, reduced) {
  if (reduced || !siblingTabs(key, previous)) return null;
  return activeTab(root);
}

function markViewTransition(root, key, previous, reduced, from = null) {
  if (!root?.classList) return false;
  root.classList.remove('motion-view-enter');
  root.removeAttribute?.('data-motion-direction');
  if (reduced || key === previous) return false;

  const to = from && activeTab(root);
  const distance = to && to.left + to.scroll - from.left - from.scroll;
  if (to && Math.abs(from.top - to.top) < 3 && Math.abs(distance) > 2) {
    root.setAttribute?.('data-motion-direction', distance > 0 ? 'forward' : 'back');
    // The rail may have scrolled to reveal a new selection. Never slide the
    // highlight from an offscreen tab, or between rows of a wrapped menu.
    if (from.visible && to.visible && from.scroll === to.scroll) {
      to.button.style.setProperty('--tab-offset', (from.left - to.left) + 'px');
      to.button.style.setProperty('--tab-ratio', String(from.width / to.width));
      to.button.classList.add('motion-tab');
    }
  } else if (key.endsWith('/settings:') || previous?.endsWith('/settings:')) {
    root.setAttribute?.('data-motion-direction', key.endsWith('/settings:') ? 'forward' : 'back');
  }
  root.classList.add('motion-view-enter');
  return true;
}

// Interpolate from the last committed values. Avoid a synchronous layout
// read for every individual project, QA or production bar on each tick.
function captureProgressMotion(root) {
  const previous = new Map();
  for (const bar of root?.querySelectorAll?.('[data-progress]') || []) {
    if (!bar.dataset?.progress) continue;
    const value = chartPercent(bar.querySelector('i')?.style.width);
    if (value !== null) previous.set(bar.dataset.progress, value);
  }
  return previous;
}

function animateProgressMotion(root, previous) {
  if (!previous?.size) return;
  for (const bar of root.querySelectorAll('[data-progress]')) {
    if (!bar.dataset?.progress) continue;
    const fill = bar.querySelector('i'), from = previous.get(bar.dataset.progress);
    const target = chartPercent(fill?.style.width);
    if (target === null || from == null || Math.abs(from - target) < .01) continue;
    fill.animate?.([{ width:from + '%' }, { width:target + '%' }],
      { duration:280, easing:'cubic-bezier(.2,.85,.25,1)' });
  }
}

export { motionViewKey, siblingTabs, chartPercent, captureChartMotion, animateChartMotion, captureTabMotion,
  markViewTransition, captureProgressMotion, animateProgressMotion };
