import { fraction, activeStage } from './readiness-dashboard.js';

const KIND = {
  patch: { icon: '🛠️', label: 'Quality patch' },
  event: { icon: '🎉', label: 'Event' },
  chapter: { icon: '📖', label: 'Story chapter' },
  feature: { icon: '✨', label: 'Game feature' }
};
const safe = value => Number.isFinite(value) ? value : 0;

function projectTile(job, finished, released = false) {
  if (released) return { percent: 100, status: 'Published', pending: false };
  if (finished) return { percent: 100, status: 'Ready to package', pending: false };
  if (!job) return { percent: 0, status: 'Not started', pending: false };
  const stage = activeStage(job);
  const percent = fraction(safe(job.prog), safe(job.need));
  return {
    percent,
    status: stage ? stage.approved ?
      'Stage ' + (stage.index + 1) + '/' + stage.count + ' in production' :
      'Stage ' + (stage.index + 1) + '/' + stage.count + ' needs approval' :
      percent === 100 ? 'Awaiting completion check' : 'In production',
    pending: !!stage && !stage.approved
  };
}

function liveProjectReadiness(state) {
  if (state?.ph !== 3) return { tiles: [], percent: 0, pending: 0, active: 0 };
  const tiles = [];
  for (const update of state.updates || []) {
    if (update.done) continue;
    const job = state.jobs?.['u:' + update.id];
    tiles.push({ key: 'update:' + update.id, name: update.name || KIND[update.type]?.label || 'Update',
      icon: KIND[update.type]?.icon || '✨', type: update.type,
      action: 'update', id: update.id, ...projectTile(job, !!update.ready || !!update.releasePending) });
  }
  for (const item of state.items || []) {
    const job = state.jobs?.['r:' + item.id];
    if (!job || item.done) continue;
    tiles.push({ key: 'roster:' + item.id, name: item.n || 'Roster member', icon: '🧑‍🎤',
      type: 'roster', action: 'roster', id: item.id, ...projectTile(job, false) });
  }
  for (const [key, job] of Object.entries(state.jobs || {})) {
    if (!key.startsWith('i:') || !job || safe(job.prog) >= safe(job.need)) continue;
    const area = key.slice(2);
    tiles.push({ key: 'improvement:' + area, name: area + ' improvement', icon: '⚙️',
      type: 'improvement', action: 'aspect', area, ...projectTile(job, false) });
  }
  if (!tiles.length) {
    for (const [type, value] of Object.entries(KIND))
      tiles.push({ key: 'empty:' + type, name: value.label, icon: value.icon,
        type, action: 'commission', percent: 0, pending: false, status: 'Start a new project' });
  }
  const active = tiles.filter(tile => !tile.key.startsWith('empty:'));
  return { tiles, percent: active.length ?
    Math.round(active.reduce((sum, tile) => sum + tile.percent, 0) / active.length) : 0,
    pending: tiles.filter(tile => tile.pending).length, active: active.length };
}

export { liveProjectReadiness, projectTile };
