import { fraction, activeStage } from './readiness-dashboard.js';
import { ASP } from './config.js';

const CATEGORY = [
  { id: 'updates', label: 'Updates', icon: '🛠️', detail: 'Patches, events, chapters and features' },
  { id: 'characters', label: 'Character creation', icon: '🧑‍🎤', detail: 'Hero commissions and release readiness' },
  { id: 'weapons', label: 'Weapons', icon: '⚔️', detail: 'Weapons and signature gear' },
  { id: 'improvements', label: 'Improvements', icon: '✨', detail: 'Gameplay, story, art, audio, technology and community' },
  { id: 'qa', label: 'Release QA', icon: '🧪', detail: 'Verification before scheduling a version' }
];
const safe = value => Number.isFinite(value) ? value : 0;

function projectTile(job, finished, released = false) {
  if (released) return { percent: 100, status: 'Published', pending: false };
  if (finished) return { percent: 100, status: 'Ready for release', pending: false };
  if (!job) return { percent: 0, status: 'Not started', pending: false };
  const stage = activeStage(job), percent = fraction(safe(job.prog), safe(job.need));
  return { percent, status: stage ? stage.approved ?
    'Stage ' + (stage.index + 1) + '/' + stage.count + ' in progress' :
    'Stage ' + (stage.index + 1) + '/' + stage.count + ' needs approval' :
    percent === 100 ? 'Awaiting QA result' : 'In production',
    pending: !!stage && !stage.approved };
}

function liveProjectReadiness(state) {
  const empty = CATEGORY.map(category => ({ ...category, percent: 0,
    status: 'No active work', count: 0, pending: 0 }));
  if (state?.ph !== 3) return { tiles: empty, groups: {}, percent: 0, pending: 0, active: 0 };
  const groups = Object.fromEntries(CATEGORY.map(category => [category.id, []]));
  for (const update of state.updates || []) {
    if (update.done) continue;
    const job = state.jobs?.['u:' + update.id];
    groups.updates.push({ key: 'update:' + update.id, name: update.name || 'Update',
      type: update.type, id: update.id, category: 'updates',
      ...projectTile(job, !!update.ready || !!update.releasePending) });
  }
  for (const item of state.items || []) {
    if (item.done && !item.releasePending) continue;
    const category = item.t?.[1] === 'w' ? 'weapons' : 'characters';
    const job = state.jobs?.['r:' + item.id];
    groups[category].push({ key: 'roster:' + item.id, name: item.n || 'Roster member',
      id: item.id, category, ...projectTile(job, !!item.releasePending || !!item.done) });
  }
  for (const [key, job] of Object.entries(state.jobs || {})) {
    if (!key.startsWith('i:') || !job) continue;
    const area = key.slice(2);
    if (!ASP.some(([aspect]) => aspect === area)) continue;
    groups.improvements.push({ key: 'improvement:' + area, name: area + ' improvement',
      area, category: 'improvements', ...projectTile(job, !!job.releaseReady) });
  }
  for (const plan of state.releasePlans || []) {
    if (['published','cancelled'].includes(plan.status) || !plan.qa) continue;
    const job = state.jobs?.['releaseqa:' + plan.id];
    const passed = plan.qa?.status === 'passed';
    if (!job && !passed) continue;
    groups.qa.push({ key: 'qa:' + plan.id, id: plan.id, name: 'Version: ' + plan.name,
      category: 'qa', ...projectTile(job, passed) });
  }
  const active = Object.values(groups).flat();
  const tiles = CATEGORY.map(category => {
    const entries = groups[category.id], count = entries.length;
    const pending = entries.filter(entry => entry.pending).length;
    return { ...category, count, pending, percent: count ?
      Math.round(entries.reduce((sum, entry) => sum + entry.percent, 0) / count) : 0,
      status: count ? count + (count === 1 ? ' project' : ' projects') +
        (pending ? ' · ' + pending + ' need approval' : '') : 'No active work' };
  });
  return { tiles, groups, active: active.length,
    percent: active.length ? Math.round(active.reduce((sum, entry) => sum + entry.percent, 0) / active.length) : 0,
    pending: active.filter(entry => entry.pending).length };
}

export { CATEGORY, projectTile, liveProjectReadiness };
