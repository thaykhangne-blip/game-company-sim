import { fraction, activeStage } from './readiness-dashboard.js';
import { ASP } from './config.js';
import { bannerState } from './banners.js';
import { releaseReadiness } from './release-planning.js';

// The five Release Planner rings are navigational shortcuts to actual Live tabs.
// This is a view of in-progress work; no game state is modified here.
const CATEGORY = [
  { id: 'features', label: 'New Features', icon: '🛠️',
    detail: 'Patches, new features and story chapters' },
  { id: 'roster', label: 'New Characters & Weapons', icon: '🧑‍🎤',
    detail: 'Characters, weapons and signature equipment' },
  { id: 'improvements', label: 'Improvements', icon: '✨',
    detail: 'Gameplay, art, story, technology, audio and community' },
  { id: 'events', label: 'Events', icon: '🎉',
    detail: 'Seasonal events and banner lineups' },
  { id: 'qa', label: 'Release QA', icon: '🧪',
    detail: 'Test the combined package before release' }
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
  const groups = Object.fromEntries(CATEGORY.map(category => [category.id, []]));
  if (state?.ph !== 3) return { tiles: empty, groups, percent: 0, pending: 0, active: 0 };
  for (const update of state.updates || []) {
    if (update.done) continue;
    const category = update.type === 'event' ? 'events' : 'features';
    groups[category].push({ key: 'update:' + update.id, name: update.name || 'Update',
      type: update.type, id: update.id, category,
      ...projectTile(state.jobs?.['u:' + update.id], !!update.ready || !!update.releasePending) });
  }
  for (const item of state.items || []) {
    if (item.done && !item.releasePending) continue;
    groups.roster.push({ key: 'roster:' + item.id, name: item.n || 'Roster member',
      type: item.t?.[1] === 'w' ? 'weapon' : 'character', id: item.id, category: 'roster',
      ...projectTile(state.jobs?.['r:' + item.id], !!item.releasePending || !!item.done) });
  }
  for (const [key, job] of Object.entries(state.jobs || {})) {
    if (!key.startsWith('i:') || !job) continue;
    const area = key.slice(2);
    if (!ASP.some(([aspect]) => aspect === area)) continue;
    groups.improvements.push({ key: 'improvement:' + area,
      name: (ASP.find(([id]) => id === area)?.[1] || area) + ' improvement',
      area, category: 'improvements', ...projectTile(job, !!job.releaseReady) });
  }
  for (const banner of state.bans || []) {
    const status = bannerState(state, banner);
    if (!['active', 'scheduled'].includes(status)) continue;
    groups.events.push({ key: 'banner:' + banner.id, name: banner.name || 'Banner #' + banner.id,
      type: 'banner', id: banner.id, category: 'events', percent: 100, pending: false,
      status: status === 'active' ? 'Banner live' : 'Banner scheduled' });
  }
  for (const plan of state.releasePlans || []) {
    if (['published', 'cancelled'].includes(plan.status)) continue;
    const readiness = releaseReadiness(state, plan);
    groups.qa.push({ key: 'qa:' + plan.id, id: plan.id,
      name: 'v' + (plan.version || 'next') + ' · ' + plan.name, category: 'qa',
      percent: readiness.qaPassed ? 100 :
        readiness.qa.status === 'running' && readiness.qa.need ?
          fraction(readiness.qa.prog, readiness.qa.need) : 0,
      status: readiness.qaPassed ? 'QA passed' :
        readiness.qa.status === 'running' ? 'QA in progress' :
          readiness.contentReady ? 'Ready to test' : 'Waiting for packaged content',
      pending: false });
  }
  const items = Object.values(groups).flat();
  const tiles = CATEGORY.map(category => {
    const entries = groups[category.id], count = entries.length;
    const pending = entries.filter(item => item.pending).length;
    return { ...category, count, pending,
      percent: count ? Math.round(entries.reduce((sum, item) => sum + item.percent, 0) / count) : 0,
      status: count ? count + (count === 1 ? ' item' : ' items') +
        (pending ? ' · ' + pending + ' needs approval' : '') : 'No active work' };
  });
  return { tiles, groups, active: items.length,
    percent: items.length ? Math.round(items.reduce((sum, item) => sum + item.percent, 0) / items.length) : 0,
    pending: items.filter(item => item.pending).length };
}

export { CATEGORY, projectTile, liveProjectReadiness };
