import { featureSelectionQuote } from './live-feature-plan.js';
import { featureStatus } from './feature-production.js';
import { fraction, activeStage } from './readiness-dashboard.js';
import { ASP } from './config.js';
import { releaseReadiness,hasPackagedScope } from './release-planning.js';
import { reportedBugList, shortlistedBugIds, bugKey } from './live-bugfixes.js';
import { endgameProgress } from './live-endgame.js';
import { videoForPlan } from './watch-model.js';
import { packageGaps,majorScopeDecision,checkpointRequired,checkpointReady,requiresFlagshipEvent } from './release-scope.js';
import { isExecutiveAuthorized, needsExecutiveApproval } from './executive-planning.js';

// The Release Planner rings are navigational shortcuts to actual Live tabs.
// This is a view of in-progress work; no game state is modified here.
const CATEGORY = [
  { id: 'features', label: 'Features & Patches', icon: '🛠️',
    detail: 'Shows new features, quality patches and story chapters separately' },
  { id: 'roster', label: 'New Characters & Weapons', icon: '🧑‍🎤',
    detail: 'Characters, weapons and signature equipment' },
  { id: 'improvements', label: 'Improvements', icon: '✨',
    detail: 'Gameplay, art, story, technology, audio and community' },
  { id: 'cosmetics', label: 'Cosmetics', icon: '👗',
    detail: 'Character outfits, weapon appearances and profile customization' },
  { id: 'endgame', label: 'End-game', icon: '🏆',
    detail: 'Optional challenge rotation and balance adjustments' },
  { id: 'events', label: 'Events', icon: '🎉',
    detail: 'Limited-time player activities and their calendar dates' },
  { id: 'promotions', label: 'Promotion', icon: '🏷️',
    detail: 'Shop discounts and promotional packs included in this release' },
  { id: 'bugfix', label: 'Bug Fixing', icon: '🐛',
    detail: 'Player-reported bugs selected in Edit package' },
  { id: 'qa', label: 'Release QA', icon: '🧪',
    detail: 'Test the combined package before release' },
  { id: 'banners', label: 'Banners', icon: '🎟️',
    detail: 'Post-QA banner decision and linked limited or standard lineup' },
  { id: 'marketing', label: 'Marketing', icon: '📣',
    detail: 'Optional campaigns · tracks ongoing campaign activity' },
];

const safe = value => Number.isFinite(value) ? value : 0;
function projectTile(job, finished, released = false) {
  if (released) return { percent: 100, status: 'Published', pending: false };
  if (finished) return { percent: 100, status: 'Ready for release', pending: false };
  if (!job) return { percent: 0, status: 'Not started', pending: false };
  const stage = activeStage(job), percent = fraction(safe(job.prog), safe(job.need));
  if(job.featureProduction && stage)return {percent,status:featureStatus(job,stage),pending:false};
  return { percent, status: stage ? stage.approved ?
    'Stage ' + (stage.index + 1) + '/' + stage.count + ' in progress' :
    'Stage ' + (stage.index + 1) + '/' + stage.count + ' needs approval' :
    percent === 100 ? 'Awaiting QA result' : 'In production',
    pending: !!stage && !stage.approved };
}

// A banner is release setup, not development work: make the choice itself
// visible even if no banner was commissioned. A hotfix explicitly needs none.
function bannerSetupTile(state, plan, readiness) {
  if (!plan) return { percent: 0, pending: 0, status: 'No planned release', optional: true };
  if (plan.updateKind === 'hotfix')
    return { percent: 100, pending: 0, status: 'Not needed for hotfix', optional: true };
  const ids = Array.isArray(plan.bannerIds) ? plan.bannerIds : [];
  if (readiness.bannerChoice === false && plan.bannerRequired !== true)
    return { percent: 100, pending: 0, status: 'No banners · confirmed', complete: true };
  if (readiness.bannerChoice === null && plan.bannerRequired !== true) return {
    percent: 0, pending: readiness.qaPassed ? 1 : 0,
    status: readiness.qaPassed ? 'Choose banners or no banners' : 'Decision opens after QA',
    optional: !readiness.qaPassed
  };
  const invalid = new Set(readiness.bannerIssues || []);
  const valid = ids.filter(id => !invalid.has('banner:' + id)).length;
  const target=plan.executive?.directives?.goals?.banners;
  const short=target>valid;
  return {
    percent: short?Math.floor(100*valid/target):
      readiness.bannersReady ? 100 : ids.length ? Math.floor(valid / ids.length * 100) : 0,
    pending: readiness.qaPassed && !readiness.bannersReady ? 1 : 0,
    status: target ? valid+'/'+target+' planned banners linked' +
      (invalid.size?' · Review lineup':short && readiness.bannersReady?' · Minimum met':readiness.bannersReady?' · Lineup ready':'') :
      readiness.bannersReady ? valid + ' linked · Lineup ready' :
      ids.length ? valid + '/' + ids.length + ' banners valid' : 'Link at least one banner',
    complete: readiness.bannersReady && !short
  };
}

// A new proposal has no production package yet. Existing commissions
// stay visible if a CEO reopens a plan for revision.
export function awaitingPackageApproval(state,plan) {
  return plan?.status==='draft' && !isExecutiveAuthorized(state,plan) && !hasPackagedScope(plan);
}

function liveProjectReadiness(state) {
  const empty = CATEGORY.map(category => ({ ...category, percent: 0,
    status: 'No active work', count: 0, pending: 0, scopeMissing: [] }));
  const groups = Object.fromEntries(CATEGORY.map(category => [category.id, []]));
  if (state?.ph !== 3) return { tiles: empty, groups, percent: 0, pending: 0, active: 0, actions: 0 };
  const activePlans = (state.releasePlans || []).filter(plan =>
    plan && !['published', 'cancelled'].includes(plan.status));
  const readinessById = new Map(activePlans.map(plan => [plan.id, releaseReadiness(state, plan)]));
  const focusedPlan = activePlans.find(plan => plan.id === state.ui?.activeReleasePlanId) || activePlans[0];
  const focusedReadiness = focusedPlan ? readinessById.get(focusedPlan.id) : null;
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
  // The Banners ring represents the upcoming version's actual linked lineup,
  // never unrelated banners already running in the live game.
  if (focusedPlan) for (const id of focusedPlan.bannerIds || []) {
    const banner = (state.bans || []).find(item => item.id === id);
    const invalid = focusedReadiness.bannerIssues.includes('banner:' + id);
    groups.banners.push({ key: 'banner:' + id, id,
      name: banner?.name || 'Missing banner #' + id, category: 'banners', type: 'banner',
      percent: invalid ? 0 : 100, status: invalid ? 'Lineup needs repair' : 'Linked to release',
      pending: invalid && focusedReadiness.qaPassed });
  }
  // Promotions are selected commercial items, not development jobs. Only
  // offers and packs belonging to the *focused version* count toward this ring.
  // Historical promotions never leak into a new release.
  if (focusedPlan) {
    for (const promo of state.livePromotions || []) {
      if (promo.planId !== focusedPlan.id) continue;
      groups.promotions.push({ key:'promotion:' + promo.id, id:promo.id,
        name:promo.presetId === 'discount' ? 'Shop discount' : 'Promotion offer',
        type:'promotion',category:'promotions',percent:100,
        status:'Included in current release',pending:false });
    }
    for (const pack of state.economyPacks?.packs || []) {
      if (pack.source !== 'live' || pack.createdPlanId !== focusedPlan.id || pack.enabled === false) continue;
      groups.promotions.push({ key:'promotion-pack:' + pack.id, id:pack.id,
        name:pack.name || 'New shop pack',type:'promotion',category:'promotions',
        percent:100,status:'Included in current release',pending:false });
    }
  }
  // Only packaged bugs contribute to readiness. Shortlisting is a planning
  // action, not Engineering production, and must not inflate the ring.
  if (focusedPlan) for (const id of focusedPlan.bugFixIds || []) {
    const issue = reportedBugList(state).find(issue => issue.id === id);
    const job = state.jobs?.[bugKey(id)];
    const percent = job?.need > 0 ? fraction(safe(job.prog), job.need) : 0;
    groups.bugfix.push({ key: bugKey(id), id,
      name: issue?.title || 'Bug #' + id, type: 'bugfix', category: 'bugfix',
      percent, status: percent === 100 ? 'Ready for Release QA' :
        job ? 'Engineering repair in progress' : 'Awaiting Engineering assignment',
      pending: !job || !issue });
  }
  for (const plan of activePlans) {
    if(awaitingPackageApproval(state,plan))continue;
    const readiness = readinessById.get(plan.id);
    groups.qa.push({ key: 'qa:' + plan.id, id: plan.id,
      name: 'v' + (plan.version || 'next') + ' · ' + plan.name, category: 'qa',
      percent: readiness.qaPassed ? 100 :
        readiness.qa.status === 'running' && readiness.qa.need ?
          fraction(readiness.qa.prog, readiness.qa.need) : 0,
      status: readiness.qaPassed ? 'QA passed' :
        readiness.qa.status === 'running' ? 'QA in progress' :
          readiness.contentReady ? 'Ready to test' : 'Waiting for packaged content',
      pending: readiness.contentReady && !readiness.qaPassed && readiness.qa.status === 'idle' });
  }
  for (const plan of activePlans) {
    const progress = endgameProgress(state,plan);
    if (progress.rotation) groups.endgame.push({key:'endgame:'+progress.rotation.id,
      name:progress.rotation.name,category:'endgame',percent:progress.percent,
      status:progress.ready?'Ready for Release QA':'Challenge development in progress',pending:false});
  }
  const scopeGaps=Object.fromEntries(CATEGORY.map(category => [category.id,[]]));
  for (const plan of activePlans) {
    if(awaitingPackageApproval(state,plan))continue;
    for (const requirement of packageGaps(plan,readinessById.get(plan.id))) {
      scopeGaps[requirement.tab].push(requirement);
    }
  }
  const bannerSetup = bannerSetupTile(state, focusedPlan, focusedReadiness);
  const ongoingCampaigns = (state.marketingActivities?.history || []).filter(entry =>
    entry.phase === 3 && Number.isSafeInteger(entry.endDay) && entry.endDay > state.d);
  if (ongoingCampaigns.length) {
    for (const entry of ongoingCampaigns) {
      groups.marketing.push({key:'marketing:' + entry.id, id:entry.id,
        name:entry.type, category:'marketing', type:'campaign',
        percent:state.d >= entry.endDay ? 100 :
        Math.max(0,Math.min(99,Math.round(100*(state.d-entry.day)/(entry.endDay-entry.day)))),
        status:state.d >= entry.endDay ? 'Completed' : 'Campaign running',pending:false});
    }
  }
  const upcomingVideo=focusedPlan ? videoForPlan(state,focusedPlan.id) : null;
  if(upcomingVideo)groups.marketing.push({
    key:'watch:'+upcomingVideo.id,id:upcomingVideo.id,
    name:upcomingVideo.title,type:'livestream',category:'marketing',
    percent:upcomingVideo.premiered?100:0,
    status:upcomingVideo.premiered?'Livestream premiered':'Watch livestream scheduled',
    pending:false
  });
  const items = Object.values(groups).flat();
  const unscheduledEvents = focusedReadiness?.qaPassed && !focusedReadiness.eventsReady ?
    focusedReadiness.eventSchedule?.missing.length || 0 : 0;
  const drafting=awaitingPackageApproval(state,focusedPlan);
  const picks=focusedPlan?.featurePicks?.length?featureSelectionQuote(state,focusedPlan):null;
  const tiles = CATEGORY.map(category => {
    const entries = groups[category.id];
    let count = entries.length;
    let pending = entries.filter(item => item.pending).length;
    let percent = count ? Math.round(entries.reduce((sum, item) => sum + item.percent, 0) / count) : 0;
    let status = count ? count + (count === 1 ? ' item' : ' items') +
      (pending ? ' · ' + pending + ' needs approval' : '') : 'No active work';
    if (category.id === 'features') {
      // The ring includes quality patches and chapters, but only genuine
      // type='feature' commissions satisfy the CEO's five-feature target.
      const selected=new Set(focusedPlan?.contentKeys||[]);
      const packaged=(state.updates||[]).filter(row=>
        selected.has('u:'+row.id));
      const featureCount=focusedPlan ? packaged.filter(row=>row.type==='feature').length :
        entries.filter(row=>row.type==='feature').length;
      count+=picks?.selected.length||0;
      // Draft selections have a workload but earn no progress until approved.
      // Historic jobs without a stored estimate keep the old percentage fallback.
      const jobs=entries.map(item=>state.jobs?.['u:'+item.id]||state.releaseContent?.['u:'+item.id]?.job);
      if(jobs.every(job=>job?.need>0)){
        const total=jobs.reduce((sum,job)=>sum+job.need,picks?.work||0);
        const done=jobs.reduce((sum,job,i)=>sum+(entries[i].percent===100?job.need:safe(job.prog)),0);
        percent=fraction(done,total);
      }
      const patches=entries.filter(row=>row.type==='patch').length;
      const chapters=entries.filter(row=>row.type==='chapter').length;
      const goal=Math.max(
        focusedReadiness?.majorScope?.required ? 5 : 0,
        focusedPlan?.executive?.directives?.targets?.features||0);
      const parts=picks ? [picks.selected.length+' selected for approval'] :
        [(goal>0 ? featureCount+'/'+goal : featureCount)+' new feature'+(goal===1?'':'s')];
      if(picks && featureCount)parts.push(featureCount+' packaged');
      if(patches)parts.push(patches+' quality patch'+(patches===1?'':'es'));
      if(chapters)parts.push(chapters+' story chapter'+(chapters===1?'':'s'));
      status=parts.join(' · ');
      if(pending)status+=' · '+pending+' awaiting approval';
    } else if (category.id === 'marketing') {
      const campaigns=entries.filter(item=>item.type==='campaign').length;
      const livestreams=entries.filter(item=>item.type==='livestream');
      percent=count ? Math.round(entries.reduce((sum,item)=>sum+item.percent,0)/count) : 0;
      status=campaigns ? campaigns+' ongoing campaign'+(campaigns===1?'':'s') :
        'Optional · no ongoing campaigns';
      if(livestreams.length)status += ' · '+(livestreams[0].percent===100 ?
        'Livestream premiered':'Livestream scheduled');
      pending = 0;
    } else if (category.id === 'promotions') {
      status = focusedPlan ? count ?
        count + ' packaged offer' + (count === 1 ? '' : 's') :
        'No promotions in release package' : 'No planned release';
    } else if (category.id === 'bugfix') {
      status = focusedPlan ? count ?
        count + ' packaged bug' + (count === 1 ? '' : 's') +
          ' · ' + entries.filter(item => item.percent === 100).length + ' fixed' :
        'No bugs in release package' : 'No planned release';
    } else if (category.id === 'banners') {
      pending = bannerSetup.pending;
      percent = bannerSetup.percent;
      status = drafting && !focusedPlan.bannerIds?.length && focusedPlan.updateKind!=='hotfix' ? 'After QA' : bannerSetup.status;
    } else if (category.id === 'events' && focusedReadiness?.flagship?.required &&
       !focusedReadiness.flagship.ready) {
      status=drafting?'Flagship event required':'Flagship event required · 0/1 packaged';
    } else if (category.id === 'events' && unscheduledEvents) {
      // Fully developed events still require an explicit post-QA calendar date.
      pending += unscheduledEvents;
      const {scheduled,count:total}=focusedReadiness.eventSchedule;
      percent = Math.floor(scheduled*100/total);
      status = unscheduledEvents + ' event' + (unscheduledEvents === 1 ? '' : 's') +
        ' need calendar dates · '+scheduled+'/'+total+' scheduled';
    } else if (category.id==='events' && focusedReadiness?.qaPassed && focusedReadiness.eventSchedule.count) {
      count=focusedReadiness.eventSchedule.count;
      percent=100;
      status=count+'/'+count+' scheduled';
    } else if (category.id === 'qa' && drafting && !count) {
      status='After production';
    } else if (category.id === 'qa' && count === 1) {
      status = entries[0].status;
    }
    return { ...category, count, pending, scopeMissing: scopeGaps[category.id],
      percent, status,
      complete: category.id === 'marketing' ? false :
        category.id === 'banners' ? bannerSetup.complete === true :
        count > 0 && percent === 100 && pending === 0 && !scopeGaps[category.id].length,
      optional: category.id === 'marketing' ? true :
        category.id === 'banners' ? bannerSetup.optional === true :
          scopeGaps[category.id].length || category.id==='events'&&focusedReadiness?.flagship?.required?false:count===0 };
  });
  return { tiles, groups, active: items.length, featureQuote:picks, readinessById,
    percent: items.length ? Math.round(items.reduce((sum, item) => sum + item.percent, 0) / items.length) : 0,
    pending: tiles.reduce((total,tile) => total + tile.pending, 0),
    actions: tiles.filter(tile => tile.pending || tile.scopeMissing.length).length };
}

// Only actionable work is flagged in Live navigation. Work in progress and
// an empty studio do not produce permanent red warnings. Each nav marker is
// deduplicated per tab, with specific reasons exposed through tooltips/ARIA.
function liveAttentionTabs(state,board) {
  const messages = {};
  if (state?.ph !== 3) return messages;
  const add = (id, message) => {
    (messages[id] ||= []).push(message);
  };
  // Use the canonical executive approval gate, not the selected UI tab.
  // Drafts and amended briefs get an alert until the CEO authorizes them.
  const executivePlan=needsExecutiveApproval(state);
  if (executivePlan) add('brief',
    executivePlan.executive?.status==='revision' ?
      'CEO reapproval required for amended production plan' :
      'CEO approval required before production');
  for (const tile of (board||liveProjectReadiness(state)).tiles) {
    if (!tile.pending) continue;
    if (tile.id === 'marketing') add('marketing', tile.status);
    else if (tile.id === 'banners') add('banners', tile.status);
    else if (tile.id === 'qa') add('releases', 'Release QA is ready to start');
    else if (tile.id === 'events' && tile.status.includes('calendar dates'))
      add('events', tile.status);
    else add(tile.id, tile.pending + ' production stage' +
      (tile.pending === 1 ? '' : 's') + ' awaiting design approval');
  }
  const shortlisted = shortlistedBugIds(state);
  if (reportedBugList(state).some(issue => issue.observed &&
      ['Critical','High'].includes(issue.priority) && !issue.planId &&
      !shortlisted.includes(issue.id)))
    add('bugfix','High-priority player reports await triage in Bug Fixing');
  if ((state.releasePlans || []).some(plan => !['published','cancelled'].includes(plan.status)) &&
      shortlisted.some(id => !(state.releasePlans || []).some(plan =>
        !['published','cancelled'].includes(plan.status) && plan.bugFixIds?.includes(id))))
    add('releases','Shortlisted bug fixes are ready to include in Edit package');
  for (const plan of state.releasePlans || []) {
    if (['published', 'cancelled'].includes(plan?.status)) continue;
    if(awaitingPackageApproval(state,plan))continue;
    const readiness=board?.readinessById?.get(plan.id) || releaseReadiness(state,plan);
    const name = plan.name || 'Upcoming update';
    if(checkpointRequired(plan)&&!checkpointReady(plan))
      add('releases',name+': approve all seven major-version checkpoints before production');
    if (checkpointReady(plan) && !hasPackagedScope(plan))
      add('releases', name + ': Edit package ! — add content before time can resume');
    else if (readiness.missing.length)
      add('releases', name + ': repair unavailable release content');
    if(readiness.bugIds?.length&&!readiness.bugsReady)
      add('releases',name+': complete packaged bug fixes before Release QA');
    if(readiness.majorScope?.required&&!readiness.scopeReady)
      add('releases',name+': major-version content checklist incomplete');
    if(readiness.limitedRoster?.required && !readiness.limitedRoster.ready)
      add('roster',name+': '+readiness.limitedRoster.reason);
    if(requiresFlagshipEvent(plan)&&!readiness.flagship?.ready&&
       !readiness.majorScope?.required){
      add('events',name+': one flagship event must be commissioned and packaged');
      add('releases',name+': add a flagship event before Release QA');
    }
    for(const requirement of majorScopeDecision(state,plan,readiness) || [])
      add(requirement.tab,name+': '+requirement.label+' '+requirement.count+'/'+
        requirement.minimum+' ('+requirement.remaining+' remaining)');
    if (readiness.contentReady && !readiness.qaPassed && readiness.qa.status === 'idle')
      add('releases', name + ': start Release QA');
    if (readiness.qaPassed) {
      if (readiness.bannerChoice === null && plan.bannerRequired !== true) {
        add('releases', name + ': choose whether this release includes banners');
        add('banners', name + ': awaiting banner selection in Release Planner');
      }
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
