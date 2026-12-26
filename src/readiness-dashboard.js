import { featureStatus } from './feature-production.js';
import { launchQuote, launchWork } from './launch-features.js';
import { launchEvents } from './launch-workflow.js';
import { ASP } from './config.js';
import { rosterProgress } from './roster-production.js';
import { pendingDesignTabs } from './navigation.js';
import { MARKETING_CAMPAIGNS } from './marketing.js';
import { marketingActivitiesStatus } from './marketing-activities.js';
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
  if(job?.featureProduction && stage)return {percent,status:featureStatus(job,stage)};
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

function readinessSnapshot(state, pending = pendingDesignTabs(state), launchAttention = postProductionAttention(state)) {
  const phase = state?.ph ?? 0, jobs = state?.jobs || {};
  const concept = phase === 0 ? gameConceptStatus(state) : null;
  const tiles = ASP.map(([id, label, icon]) => {
    const job = jobs['a:' + id] || jobs['i:' + id];
    let result;
    if (phase === 0) {
      const invested = state.inv?.[id] != null;
      const chosen = id === 'story' ? concept.theme || concept.legacy
        : id === 'gameplay' ? concept.mechanics || concept.legacy : true;
      const requiresConcept = id === 'story' || id === 'gameplay';
      result = { percent: requiresConcept ? (Number(invested) + Number(chosen)) * 50 : invested ? 100 : 0,
        status: !chosen ? id === 'story' ? 'Choose world theme' : 'Choose RPG mechanics'
          : invested ? 'Feature scope planned' : 'Choose features' };
    }
    else if (job) result = jobTile(job);
    else if (phase >= 2 || state.q?.[id] != null || state.inv?.[id] === 0)
      result = { percent: 100, status: state.inv?.[id] === 0 ? 'No features selected' : 'Ready' };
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
    percent: fraction(1+standard.limited+standard.weapon-standard.remaining,1+standard.limited+standard.weapon),
    status: launchStandardBannerSummary(standard),
    alert: launchStandardBannerNeedsAttention(state),
    warningMessage: standard.count?'Schedule the remaining Limited banners':'Standard launch banner required'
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
// The release planner uses the same underlying readiness data as older
// launch dashboards, plus the engagement requirements of this release.
function launchPlannerSnapshot(state,quote=launchQuote(state)) {
  const phase = state.ph;
  const attention = postProductionAttention(state);
  const pending = pendingDesignTabs(state);
  const summary = readinessSnapshot(state, pending, attention);
  const {rows:events,target,scheduled,missing}=launchEvents(state);
  const finished = events.filter(update => update.done).length;
  const eventPercent = events.length ? Math.floor(events.reduce((total, update) => {
    const job = state.jobs?.['u:' + update.id];
    return total + (update.done ? 100 : Math.min(99, fraction(job?.prog, job?.need)));
  }, 0) / Math.max(target,events.length)) : 0;
  const eventTile = {
    id: 'events', label: 'Events', icon: '🎉',
    required: phase === 2 && events.length > 0,
    percent: phase === 2 ? fraction(scheduled,events.length) : eventPercent,
    status: phase === 0 ? target ? target+' planned' : 'Unlocks in production' :
      phase === 1 && target>events.length ? events.length+'/'+target+' commissioned' :
      !events.length ? 'Optional' :
      phase === 2 && attention.events ? scheduled+'/'+events.length+' scheduled · '+finished+' developed' :
        phase === 2 ? 'Dates confirmed · ' + finished + '/' + events.length + ' developed' :
        finished + '/' + events.length + ' developed',
    pending: pending.events || 0, alert: !!attention.events || phase===1 && missing>0,
    warningMessage: phase===1 && missing ? 'Commission before QA' : attention.events
  };
  const marketing = marketingActivitiesStatus(state);
  const campaignRequired = phase === 2;
  const plan=state.executivePlanning?.launch?.directives?.launchMarketing;
  const campaign=MARKETING_CAMPAIGNS.find(c=>c.id===(state.marketingCampaign?.id||plan?.campaign));
  const stream=plan?.livestream ? ' · Livestream '+(state.lw?'W'+state.lw:'on launch day') : '';
  const marketingTile = {
    id: 'marketing', label: 'Marketing', icon: '📣', required: campaignRequired,
    percent: campaignRequired ? (state.mk != null ? 100 : 0) :
      marketing.active.length ? Math.floor(marketing.active.reduce((n, entry) => n + entry.progress, 0) / marketing.active.length) :
        marketing.history.length ? 100 : 0,
    status: campaignRequired ?
      (state.mk != null ? (plan && campaign ? campaign.name : 'Launch campaign committed') : 'Choose launch campaign')+stream :
      plan ? (campaign?.name||'Choose campaign later')+stream :
      marketing.active.length ? marketing.active.length + (marketing.active.length===1 ? ' active campaign' : ' active campaigns') :
        marketing.history.length ? 'Campaigns completed' : 'Optional campaigns',
    pending: 0, alert: campaignRequired && state.mk == null,
    warningMessage: 'Launch campaign required'
  };
  const {total,done}=launchWork(state,quote.areas);
  const featurePending=quote.areas.reduce((n,area)=>n+(pending[area.key]||0),0);
  const active=quote.areas.some(area=>state.jobs?.['a:'+area.key]);
  const features={
    id:'features',label:'Features',icon:'🎮',required:true,count:quote.count,pending:featurePending,
    percent:phase===0 ? (quote.count?100:0) : phase>=2 || !active ? 100 : Math.min(99,fraction(done,total)),
    status:phase===0 ? (quote.count ? 'Planned · '+quote.work+' WP' : 'Choose launch features') :
      active ? Math.floor(done)+' / '+Math.ceil(total)+' WP' : 'Production complete',
    alert:phase===0 && !quote.count,warningMessage:'Choose launch features'
  };
  const tiles = [features, ...['roster','economy'].map(id => summary.tiles.find(tile => tile.id === id)),
    eventTile, summary.tiles.find(tile=>tile.id==='qa') ||
      {id:'qa',label:'Release QA',icon:'🧪',required:false,percent:0,status:'After production'},
    summary.tiles.find(tile => tile.id === 'banners'), marketingTile];
  const roster=tiles.find(tile=>tile.id==='roster');
  if(phase===1 || phase===2){
    const quota=launchRosterStatus(state);
    roster.caption=quota.ready ? summary.roster.finished+'/'+state.items.length+' developed' :
      '5★ '+quota.fiveStar+'/'+quota.requiredFiveStar+' · 4★ '+quota.fourStar+'/'+quota.requiredFourStar+
      (quota.requiredLimited>quota.limited?' · Limited heroes '+quota.limited+'/'+quota.requiredLimited:'')+
      (quota.requiredWeapons>quota.weapons?' · Limited weapons '+quota.weapons+'/'+quota.requiredWeapons:'');
  }
  if(phase===2){
    const banners=tiles.find(tile=>tile.id==='banners');
    const status=launchStandardBannerStatus(state);
    const count=1+status.limited+status.weapon;
    banners.caption=(count===1?'Standard banner '+Number(status.count>0)+'/1':
      (count-status.remaining)+'/'+count+' scheduled')+(!state.lw?' · Set week first':'');
  }
  const required = tiles.filter(tile => tile.required);
  // The week selector sits below the rings and counts toward launch readiness.
  const checks=phase===2 ? [...required,{percent:attention.overview ? 0 : 100}] : required;
  const ready=checks.filter(tile => tile.percent === 100).length;
  return { ...summary, tiles, ready,
    required: checks.length, percent: ready===checks.length?100:Math.min(99,Math.round(checks.reduce((n,tile) => n+tile.percent,0)/checks.length)),
    pendingCount: tiles.reduce((n,tile) => n + (tile.pending || 0),0) };
}

export { readinessSnapshot, launchPlannerSnapshot, fraction, activeStage };
