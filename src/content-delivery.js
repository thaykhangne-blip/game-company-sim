import { UPDATE_TYPES } from './config.js';
import { releaseDesigns } from './design.js';
import { recordRelease } from './releases.js';
import { qualityJobReady } from './quality.js';

const clone = value => JSON.parse(JSON.stringify(value));
const clamp = value => Math.max(0, Math.min(100, value));

// Shared by legacy automatic delivery and the explicit release planner. The
// planner applies a bundle without recording individual versions, then records
// its one publication after all included content has reached players.
function deliverContent(state, key, job, { record = true } = {}) {
  if (state?.ph !== 3 || typeof key !== 'string' || job?.qualityManaged === true && !qualityJobReady(job)) return null;
  let release;
  const week = Math.floor(state.d / 7) + 1;
  if (key.startsWith('r:')) {
    const item = state.items.find(item => item.id === Number(key.slice(2)));
    if (!item?.done) return null;
    item.releasePending = false;
    item.releasedWeek = week;
    release = { key: 'roster:' + item.id, type: item.t[1] === 'w' ? 'weapon' : 'character',
      name: item.n, itemId: item.id, notes: [item.r + '★ ' + (item.t[1] === 'w' ? 'weapon' : 'character') + ' released.',
        [item.role, item.type].filter(Boolean).join(' · '), item.lore || 'Individual production pipeline completed.'] };
  } else if (key.startsWith('i:')) {
    const aspect = key.slice(2);
    if (!job || !Number.isFinite(state.q[aspect])) return null;
    releaseDesigns(state, key, job);
    state.q[aspect] = Math.min(5, state.q[aspect] + 1);
    release = { key: job.releaseKey || 'improvement:' + aspect + ':legacy:' + state.d,
      type: 'improvement', name: job.lb + ' improvement',
      notes: ['Quality improved to ' + state.q[aspect].toFixed(1) + ' / 5.',
        ...(job.stages || []).map(stage => stage.name + ': ' + (stage.choice || 'Completed'))] };
  } else if (key.startsWith('u:')) {
    const update = state.updates?.find(update => update.id === Number(key.slice(2)));
    if (!update || update.done || !job) return null;
    releaseDesigns(state, key, job);
    update.done = true;
    update.ready = false;
    update.completed = week;
    update.production = { need: job.need, stages: clone(job.stages || []) };
    // Bundled versions award one quality-based reception gain. Standalone
    // legacy releases continue to grant their original immediate bonus.
    if (record) {
      state.sat = clamp(state.sat + (update.bonus || 0));
      state.updateBoost = Math.max(state.updateBoost || 0, update.bonus || 0);
    }
    release = { key: 'update:' + update.id, type: update.type, name: update.name,
      notes: [update.description || UPDATE_TYPES[update.type]?.name || 'Live update released.',
        ...(job.stages || []).map(stage => stage.name + ': ' + (stage.choice || 'Completed'))] };
  }
  if (!release) return null;
  if (record) recordRelease(state, release);
  return release;
}

export { deliverContent, deliverContent as applyCompletedContent };
