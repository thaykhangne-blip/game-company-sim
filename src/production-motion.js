// The planner replaces its DOM on every work update. Retain only the visible
// project's numbers and animation times, never nodes or fields on a save.
const history = new WeakMap();
const FILL_MS = 480, COMPLETE_MS = 520, PHASE_MS = 560;

function displayedProgress(ring, now) {
  if (ring.from == null || now >= ring.end) return ring.value;
  // Same ease-out curve as the arc in motion.css. An interrupted fill picks
  // up at the visible point, even when another tick lands inside 480ms.
  const remaining = (ring.end - now) / FILL_MS;
  return ring.value - (ring.value - ring.from) * remaining ** 3;
}

function nextRing(previous, value, mode, now) {
  const done = mode === 'done';
  const current = { value, done, locked:mode === 'locked' };
  if (!previous || previous.locked || current.locked || value < previous.value) return current;
  if (previous.value === value && previous.done === done) return previous;
  if (value > previous.value) {
    current.from = displayedProgress(previous, now);
    current.end = now + FILL_MS;
  } else if (previous.end > now) {
    current.from = previous.from;
    current.end = previous.end;
  }
  if (done && !previous.done) current.completed = current.end ?? now;
  return current;
}

function paintRing(node, ring, now) {
  if (ring.end > now) {
    node.style.setProperty('--ring-from', ring.from + '%');
    node.style.setProperty('--ring-fill-time', FILL_MS + 'ms');
    node.style.setProperty('--ring-fill-delay', (ring.end - FILL_MS - now) + 'ms');
    node.classList.add('ring-filling');
  }
  if (ring.completed != null && ring.completed + COMPLETE_MS > now) {
    node.style.setProperty('--ring-cue-time', COMPLETE_MS + 'ms');
    node.style.setProperty('--ring-cue-delay', (ring.completed - now) + 'ms');
    node.classList.add('ring-completed');
  }
}

export function syncProductionMotion(root, state, reduced, now = performance.now()) {
  if (reduced || !state?.g) {
    history.delete(state);
    return;
  }
  const marker = root?.querySelector?.('[data-production-phase]');
  if (!marker?.dataset?.productionProject) return;
  const phase = Number(marker.dataset.productionPhase);
  const key = (state.gameId || 1) + '/' + marker.dataset.productionProject;
  let previous = history.get(state);
  if (previous?.key !== key) previous = null;

  const board = root.querySelector('.readiness-dashboard');
  const advanced = previous && phase === previous.phase + 1;
  const changed = advanced ? now : previous?.phase === phase ? previous.changed : null;
  if (changed != null && now - changed < PHASE_MS) {
    for (const target of [marker, board]) {
      if (!target) continue;
      target.style.setProperty('--phase-time', PHASE_MS + 'ms');
      target.style.setProperty('--phase-delay', (changed - now) + 'ms');
      target.classList.add('phase-advanced');
    }
  }

  // A visit to the roster or banner editor can finish a task. Compare the
  // next board by category, even when events move into post-production.
  const rings = board ? new Map() : previous?.rings;
  for (const tile of board?.querySelectorAll('.readiness-circle-tile') || []) {
    const id = tile.dataset.readinessTab || tile.dataset.liveReadiness;
    const value = Number(tile.dataset.completion ?? tile.dataset.readinessPercent);
    const arc = tile.querySelector('.readiness-circle-ring');
    if (!arc || !id || !Number.isFinite(value) || value < 0 || value > 100) continue;
    const ring = nextRing(previous?.rings?.get(id), value, tile.dataset.ringState, now);
    rings.set(id, ring);
    paintRing(arc, ring, now);
  }
  history.set(state, { key, phase, changed, rings });
}
