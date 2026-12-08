import { ASP } from './config.js';
import { rosterProgress } from './roster-production.js';
import { pendingDesignTabs } from './navigation.js';
import { postProductionAttention } from './post-production-attention.js';
import { gameConceptStatus } from './game-concept.js';
import { launchRosterStatus, launchRosterSummary, launchRosterNeedsAttention } from './launch-roster.js';
import { launchStandardBannerStatus, launchStandardBannerSummary, launchStandardBannerNeedsAttention } from './banners.js';

// Read-only snapshot for Overview. The production engine remains the source of
// truth for stage progress and transition gates; these are navigation previews.
const fraction = (progress, need) => Number.isFinite(need) && need > 0
  ? (Number.isFinite(progress) && progress >= need - 1e-8 ? 100 :
    Math.max(0, Math.min(99, Math.floor((Number.isFinite(progress) ? progress : 0) / need * 100))))
  : 0;

function activeStage(job) {
  if (!Array.isArray(job?.stages) || !Number.isFinite(job?.prog)) return null;
  let cumulative = 0;
  for (let index = 0; index < job.stages.length; index++) {
    const stage = job.stages[index];
    cumulative += stage.need || 0;
    if (job.prog < cumulative - 1e-8)
      return { index, count: job.stages.length, name: stage.name || 'Stage ' + (index + 1), approved: !!stage.approved };
  }
  return null;
}
function jobTile(job) {
  const percent = fraction(job?.prog, job?.need);
  const stage = activeStage(job);
  const status = stage
    ? (stage.approved ? 'Stage ' + (stage.index + 1) + '/' + stage.count + ' in progress' :
      'Stage ' + (stage.index + 1) + '/' + stage.count + ' needs design')
    : percent === 100 ? 'Production finished' : 'Work queued';
  return { percent, status };
}
// Initial launch readiness is based on the required number of *completed*
// characters of each rarity, not a tiny fully-developed roster. Partial work
// on a commissioned qualifying hero still advances the ring before completion.
// Extra characters cannot compensate for a missing rarity; weapons never count.
function launchRosterProgress(state, items, requirement) {
  const rarityWork = (type, required) => items
    .filter(item => item?.t === type)
    .map(item => item.done && !item.releasePending ? 1 :
      item.done ? 0 : Math.min(0.999, Math.max(0, rosterProgress(state, item).percent / 100)))
    .sort((a, b) => b - a).slice(0, required)
    .reduce((sum, value) => sum + value, 0);
  const total = requirement.requiredFiveStar + requirement.requiredFourStar;
  const progress = rarityWork('5c', requirement.requiredFiveStar) +
    rarityWork('4c', requirement.requiredFourStar);
  // All commissioned items also need to finish before the production circle
  // displays 100%. Post-launch Development uses its original status instead.
  const allDeveloped = items.length > 0 && items.every(item => !!item.done);
  return requirement.ready && allDeveloped ? 100 :
    Math.min(99, Math.floor(progress / total * 100));
}

function readinessSnapshot(state) {
  const phase = state?.ph ?? 0, jobs = state?.jobs || {}, pending = pendingDesignTabs(state);
  const launchAttention = postProductionAttention(state);
  const tiles = ASP.map(([id, label, icon]) => {
    const job = jobs['a:' + id] || jobs['i:' + id];
    let result;
    if (phase === 0) {
      const invested = state.inv?.[id] != null;
      const concept = gameConceptStatus(state);
      const chosen = id === 'story' ? concept.theme || concept.legacy
        : id === 'gameplay' ? concept.mechanics || concept.legacy : true;
      const requiresConcept = id === 'story' || id === 'gameplay';
      result = { percent: requiresConcept ? (Number(invested) + Number(chosen)) * 50 : invested ? 100 : 0,
        status: !chosen ? id === 'story' ? 'Choose world theme' : 'Choose RPG mechanics'
          : invested ? requiresConcept ? 'Concept and investment planned' : 'Investment planned' : 'Choose investment' };
    }
    else if (job) result = jobTile(job);
    else if (phase >= 2 || state.q?.[id] != null || state.inv?.[id] === 0)
      result = { percent: 100, status: state.inv?.[id] === 0 ? 'No investment needed' : 'Ready' };
    else result = { percent: 0, status: 'Production not started' };
    return { id, label, icon, required: true, ...result, pending: pending[id] || 0 };
  });
  const gacha = phase === 0 ? { percent: 0, status: 'Unlocks in production' } :
    jobs.gacha ? jobTile(jobs.gacha) :
    state.gacha ? { percent: 100, status: 'System completed' } :
      { percent: 0, status: 'Configure pull system' };
  tiles.push({ id: 'economy', label: 'Economy', icon: '💎', required: phase !== 0,
    ...gacha, pending: pending.economy || 0 });

  const items = Array.isArray(state.items) ? state.items : [];
  const roster = items.reduce((totals, item) => {
    const itemProgress = rosterProgress(state, item);
    totals.need += itemProgress.need;
    totals.done += itemProgress.prog;
    totals.finished += Number(!!item.done);
    return totals;
  }, { need: 0, done: 0, finished: 0 });
  const launch = launchRosterStatus(state);
  const prelaunch = phase === 1 || phase === 2;
  const rosterValue = phase === 0 ?
    { percent: 0, status: 'Unlocks in production' } :
    prelaunch ? {
      percent: launchRosterProgress(state, items, launch),
      status: launchRosterSummary(launch),
      alert: launchRosterNeedsAttention(state)
    } :
    items.length === 0 ? { percent: 0, status: 'Commission roster members' } :
      { percent: roster.finished === items.length ? 100 : fraction(roster.done, roster.need),
        status: roster.finished + ' of ' + items.length + ' developed' };
  tiles.push({ id: 'roster', label: 'Roster', icon: '🧑‍🎤', required: phase !== 0,
    ...rosterValue, pending: pending.roster || 0 });

  // Final launch QA is a required circle only during post-production.
  // It is hidden in pre-production/production and once the title goes live.
  if (phase === 2) {
    const qaJob = jobs.qa;
    const result = state.qa ? { percent: 100, status: 'Final QA passed' } :
      qaJob ? (qaJob.prog >= qaJob.need ? { percent: 99, status: 'Awaiting final QA pass' } :
        jobTile(qaJob)) : { percent: 0, status: 'QA not started' };
    tiles.push({ id: 'qa', label: 'QA', icon: '🧪', required: true,
      ...result, pending: pending.qa || 0, alert: !!launchAttention.qa,
      warningMessage: launchAttention.qa, destination: 'qa' });
  }

  const banners = Array.isArray(state.bans) ? state.bans : [];
  const standard = launchStandardBannerStatus(state);
  const launchBannerRequired = phase === 2;
  const bannerValue = launchBannerRequired ? {
    percent: standard.ready ? 100 : 0,
    status: launchStandardBannerSummary(standard),
    alert: launchStandardBannerNeedsAttention(state),
    warningMessage: 'Standard launch banner required'
  } : {
    percent: phase === 3 && banners.length ? 100 : 0,
    status: phase < 2 ? 'Unlocks in post-production' :
      banners.length ? banners.length + ' configured' : 'No banners planned'
  };
  tiles.push({ id: 'banners', label: 'Banners', icon: '🎟️', required: launchBannerRequired,
    ...bannerValue, pending: pending.banners || 0 });

  if (phase === 2 && (state.updates || []).some(update => update.type === 'event' && update.launchEvent === true)) {
    const allScheduled = !launchAttention.events;
    tiles.push({ id: 'events', label: 'Events', icon: '🎉', required: false,
      percent: allScheduled ? 100 : 0,
      status: allScheduled ? 'Launch events scheduled' : launchAttention.events,
      alert: !allScheduled, warningMessage: launchAttention.events,
      pending: pending.events || 0 });
  }

  // Post-production adds mandatory QA and one valid Standard launch banner.
  // Before post-production Banners stay locked, and live-service banners are optional.
  const required = tiles.filter(tile => tile.required);
  const ready = required.filter(tile => tile.percent === 100).length;
  const percent = required.length
    ? Math.round(required.reduce((sum, tile) => sum + tile.percent, 0) / required.length) : 0;
  return { tiles, ready, required: required.length, percent,
    pendingCount: tiles.reduce((sum, tile) => sum + tile.pending, 0), roster };
}
export { readinessSnapshot, fraction, activeStage };
