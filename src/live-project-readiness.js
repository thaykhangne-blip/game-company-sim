import { fraction, activeStage } from './readiness-dashboard.js';
import { ASP } from './config.js';
import { releaseReadiness,hasPackagedScope } from './release-planning.js';
import { reportedBugList } from './live-bugfixes.js';
import { endgameProgress } from './live-endgame.js';
import { majorScopeDecision,checkpointRequired,checkpointReady } from './release-scope.js';

// The Release Planner rings are navigational shortcuts to actual Live tabs.
// This is a view of in-progress work; no game state is modified here.
const CATEGORY = [
  { id: 'features', label: 'New Features', icon: '🛠️',
    detail: 'Patches, new features and story chapters' },
  { id: 'roster', label: 'New Characters & Weapons', icon: '🧑‍🎤',
    detail: 'Characters, weapons and signature equipment' },
  { id: 'improvements', label: 'Improvements', icon: '✨',
    detail: 'Gameplay, art, story, technology, audio and community' },
  { id: 'cosmetics', label: 'Cosmetics', icon: '👗',
    detail: 'Character outfits, weapon appearances and profile customization' },
  { id: 'endgame', label: 'End-game', icon: '🏆',
    detail: 'Optional challenge rotation and balance adjustments' },
  { id: 'events', label: 'Events', icon: '🎉',
    detail: 'Limited-time player activities' },
  { id: 'qa', label: 'Release QA', icon: '🧪',
    detail: 'Test the combined package before release' },
  { id: 'bugfix', label: 'Bug Fixing', icon: '🐛',
    detail: 'Fix player-reported technical problems' },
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
    status: 'No active work', count: 0, pending: 0, scopeMissing: [] }));
  const groups = Object.fromEntries(CATEGORY.map(category => [category.id, []]));
  if (state?.ph !== 3) return { tiles: empty, groups, percent: 0, pending: 0, active: 0 };
  const issues=reportedBugList(state).filter(issue=>issue.observed);
  for(const issue of issues)groups.bugfix.push({
    key:'bugfix:'+issue.id,name:issue.title,category:'bugfix',id:issue.id,type:'bugfix',
    percent:issue.work?Math.min(100,Math.round(issue.progress/issue.work*100)):0,
    status:issue.ready?'Ready for QA':issue.planId?'In progress':'Awaiting assignment',
    pending:issue.priority==='Critical'&&!issue.planId
  });
  for (const update of state.updates || []) {
    // Pre-launch event commissions belong to the original game, not the
    // next release package's Production Readiness ring.
    if (update.done || update.launchEvent === true) continue;
    if (update.type === 'event' && (state.releasePlans || []).some(plan =>
      plan.status === 'published' &&
      (plan.id === update.commissionPlanId || (plan.contentKeys || []).includes('u:' + update.id))))
      continue;
    const category = update.type === 'event' ? 'events' : update.type === 'cosmetic' ? 'cosmetics' : 'features';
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
  for (const plan of state.releasePlans || []) {
    if (['published','cancelled'].includes(plan.status)) continue;
    const progress = endgameProgress(state,plan);
    if (progress.rotation) groups.endgame.push({key:'endgame:'+progress.rotation.id,
      name:progress.rotation.name,category:'endgame',percent:progress.percent,
      status:progress.ready?'Ready for Release QA':'Challenge development in progress',pending:false});
  }
  const scopeGaps=Object.fromEntries(CATEGORY.map(category => [category.id,[]]));
  for (const plan of state.releasePlans || []) {
    if (['published','cancelled'].includes(plan.status)) continue;
    for (const requirement of majorScopeDecision(state,plan,releaseReadiness(state,plan)) || []) {
      if (scopeGaps[requirement.tab]) scopeGaps[requirement.tab].push(requirement);
    }
  }
  const items = Object.values(groups).flat();
  const tiles = CATEGORY.map(category => {
    const entries = groups[category.id], count = entries.length;
    const pending = entries.filter(item => item.pending).length;
    return { ...category, count, pending, scopeMissing:scopeGaps[category.id],
      percent: count ? Math.round(entries.reduce((sum, item) => sum + item.percent, 0) / count) : 0,
      status: count ? count + (count === 1 ? ' item' : ' items') +
        (pending ? ' · ' + pending + ' needs approval' : '') : 'No active work' };
  });
  return { tiles, groups, active: items.length,
    percent: items.length ? Math.round(items.reduce((sum, item) => sum + item.percent, 0) / items.length) : 0,
    pending: items.filter(item => item.pending).length };
}

// Only actionable work is flagged in Live navigation. Work in progress and
// an empty studio do not produce permanent red warnings. Each nav marker is
// deduplicated per tab, with specific reasons exposed through tooltips/ARIA.
function liveAttentionTabs(state) {
  const messages = {};
  if (state?.ph !== 3) return messages;
  const add = (id, message) => {
    (messages[id] ||= []).push(message);
  };
  for (const tile of liveProjectReadiness(state).tiles) {
    if (tile.pending) add(tile.id, tile.pending + ' production stage' +
      (tile.pending === 1 ? '' : 's') + ' awaiting design approval');
  }
  if(reportedBugList(state).some(issue=>issue.observed &&
      ['Critical','High'].includes(issue.priority)&&!issue.planId))
    add('bugfix','High-priority player reports await repairs');
  for (const plan of state.releasePlans || []) {
    if (['published', 'cancelled'].includes(plan?.status)) continue;
    const readiness = releaseReadiness(state, plan);
    const name = plan.name || 'Upcoming update';
    if(checkpointRequired(plan)&&!checkpointReady(plan))
      add('releases',name+': approve all seven major-version checkpoints before production');
    if (checkpointReady(plan) && !hasPackagedScope(plan))
      add('releases', name + ': Edit package ! — add content before time can resume');
    else if (readiness.missing.length)
      add('releases', name + ': repair unavailable release content');
    if(readiness.bugIds?.length&&!readiness.bugsReady)
      add('bugfix',name+': complete selected bug fixes');
    if(readiness.majorScope?.required&&!readiness.scopeReady)
      add('releases',name+': major-version content checklist incomplete');
    for(const requirement of majorScopeDecision(state,plan,readiness) || [])
      add(requirement.tab,name+': '+requirement.label+' '+requirement.count+'/'+
        requirement.minimum+' ('+requirement.remaining+' remaining)');
    if (readiness.contentReady && !readiness.qaPassed && readiness.qa.status === 'idle')
      add('releases', name + ': start Release QA');
    if (readiness.qaPassed) {
      if (readiness.bannerChoice === null)
        add('releases', name + ': choose whether this release includes banners');
      else if (readiness.bannerChoice === true && !readiness.bannersReady)
        add('banners', name + ': complete and link its banner lineup');
      if (!Number.isSafeInteger(plan.targetWeek) || plan.targetWeek < 1)
        add('releases', name + ': set the release week');
      if (!readiness.eventsReady) {
        add('events', name + ': schedule ' + readiness.eventSchedule.missing.length +
          ' packaged event(s) before publication');
        add('releases', name + ': finish event calendar after Release QA');
      }
      if (plan.autoPublishError)
        add('releases', name + ': ' + plan.autoPublishError);
    }
  }
  return messages;
}

export { CATEGORY, projectTile, liveProjectReadiness, liveAttentionTabs };
