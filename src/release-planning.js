import { postProduction, scopeLocked, scopeLockMessage, unpackagedReleaseContent } from './production-phase.js';
import { projectCash } from './company-resources.js';
import { aspectFeature, applyAspectFeatures } from './aspect-features.js';
import { incrementalImpact, shippedTechnology, technologyAudience, technologySummary } from './game-technology.js';
import { validFeaturePicks } from './live-feature-plan.js';
import { ASP, RO, UPDATE_TYPES } from './config.js';
import { completeRosterJob } from './roster-production.js';
import { applyCompletedContent } from './content-delivery.js';
import { releaseSatisfaction } from './release-satisfaction.js';
import { openReleaseAudience } from './release-audience.js';
import { minimumUpdateWeek, MAX_UPDATE_LEAD_WEEKS, releasePolish, productionWindow, aspectQualityLoss } from './update-timing.js';
import { RELEASE_REWARDS, recordRelease, nextVersion } from './releases.js';
import { livestreamQuote } from './release-livestream.js';
import { videoForPlan, moveLivestreamForDelay } from './watch-model.js';
import { BANNER_TYPES, bannerPool, bannerState, bannerScheduleConflicts } from './banners.js';
import { validFlagshipPackage, releaseEventScheduleStatus } from './live-event-calendar.js';
import { recordManagementDecision } from './management-legacy.js';
import { compileExecutiveReleaseReview, validExecutiveReleaseReview } from './executive-release-review.js';
import { limitedRosterStatus, pairedRelease, MAX_LIMITED_PAIRS } from './release-roster-policy.js';
import { initialLiveApproval, isExecutiveAuthorized, markExecutiveScopeAmendment } from './executive-planning.js';
import { qualityJobReady } from './quality.js';
import { automaticSocialPost } from './social-model.js';
import { releaseMarketingStatus } from './marketing-activities.js';
import { cancelPlanPromotions } from './live-promotions.js';
import { majorScopeStatus,flagshipPackageStatus,checkpointRequired,checkpointReady,checkpointPlanValid,
  checkpointTargetValid,checkpointPlanningStatus,isMajorSeries } from './release-scope.js';
import { issueOf, bugKey, bugFixJob, plannedBugIds } from './live-bugfixes.js';
import { researchProductionQuote, validResearchProductionSnapshot } from './research-progression.js';
import { endgameForPlan, endgameProgress, endgameJobKey, cancelPlanEndgame, publishPlanEndgame } from './live-endgame.js';

import { prepareManagerBanners, clearManagerBanners } from './manager-banners.js';

const EPSILON = 1e-8;
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => integer(value) && value > 0;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const clone = value => JSON.parse(JSON.stringify(value));
const dayOf = state => Math.max(0, Math.floor(finite(state?.d) ? state.d : 0));
const weekOf = state => Math.floor(dayOf(state) / 7) + 1;
const plansOf = state => Array.isArray(state?.releasePlans) ? state.releasePlans : [];
const activePlan = plan => ['draft', 'qa', 'ready'].includes(plan?.status);
const pendingReleasePlan = state => plansOf(state).find(activePlan) || null;
// Selected content is the production hand-off, not merely work commissioned
// under the update. Bug fixes are selected in Edit package alongside content;
// optional End-game work also counts as genuine scope (especially for a hotfix).
const hasPackagedScope = plan => !!plan && (
  (Array.isArray(plan.contentKeys) && plan.contentKeys.length>0) ||
  (Array.isArray(plan.bugFixIds) && plan.bugFixIds.length>0) ||
  Number.isSafeInteger(plan.endgameRotationId) && plan.endgameRotationId>0);
function canCommissionForRelease(state,type=null) {
  if (state?.ph !== 3) return state?.ph !== 2;
  const plan = pendingReleasePlan(state);
  return plan?.status === 'draft' && isExecutiveAuthorized(state,plan) && checkpointReady(plan) &&
    (type == null || plan.updateKind !== 'hotfix' || type === 'patch' || type === 'bugfix');
}
const planOf = (state, id) => positive(id) ? plansOf(state).find(plan => plan.id === id) : undefined;
// A missing choice comes only from legacy saves; modern drafts require an explicit decision.
const bannerChoiceOf = plan => plan?.updateKind === 'hotfix' ? false :
  plan?.bannerRequired === true ? true :
  plan?.bannerChoice === null ? null :
  typeof plan?.bannerChoice === 'boolean' ? plan.bannerChoice :
  plan ? (plan.bannerIds || []).length > 0 : null;
const fail = error => ({ ok: false, error });
const unique = values => new Set(values).size === values.length;
const sameSet = (left, right) => left.length === right.length && left.every(value => right.includes(value));
const contentKey = (key, job) => key.startsWith('i:') ? job?.releaseKey : key;
const validContentKey = key => typeof key === 'string' && (/^[ur]:[1-9]\d*$/.test(key) ||
  /^improvement:[a-z]+:[1-9]\d*$/.test(key));
const qaKey = id => 'releaseqa:' + id;
const qaNeed=plan=>8+2*((plan.contentKeys?.length||0)+plannedBugIds(plan).length)+(plan.endgameRotationId ? 4 : 0);

function validJob(job) {
  return record(job) && finite(job.need) && job.need > 0 && finite(job.prog) && job.prog >= 0 &&
    (job.researchSnapshot == null || validResearchProductionSnapshot(job.researchSnapshot)) &&
    (job.stages == null || Array.isArray(job.stages) && job.stages.length > 0 && job.stages.every(stage =>
      record(stage) && finite(stage.need) && stage.need > 0 && typeof stage.name === 'string'));
}

function committedQA(plan) {
  const baseNeed = qaNeed(plan), qa = plan.qa;
  if (!record(qa)) return null;
  // Earlier QA saves have their original workload but no research snapshot.
  // They remain fixed even if automation is researched after loading them.
  if (qa.baseNeed === undefined && qa.workMultiplier === undefined && qa.sources === undefined) {
    return qa.need === baseNeed ? { baseNeed, need: baseNeed, workMultiplier: 1, sources: [] } : null;
  }
  const snapshot = { version: 1, kind: 'release-qa', baseCost: 0, cost: 0, costMultiplier: 1,
    baseNeed: qa.baseNeed, need: qa.need, workMultiplier: qa.workMultiplier, sources: qa.sources };
  return qa.baseNeed === baseNeed && validResearchProductionSnapshot(snapshot) ? snapshot : null;
}

function qaRework(test) {
  return test?.reworkWork === undefined ? 0 : finite(test.reworkWork) && test.reworkWork >= 0 ? test.reworkWork : NaN;
}

function finishedJob(job) {
  return validJob(job) && job.prog >= job.need - EPSILON &&
    (!job.stages || job.stages.every(stage => stage.approved === true || stage.approved === 1)) && qualityJobReady(job);
}

function source(state, key, job, held = false) {
  if (!validJob(job) || job.releaseManaged !== true) return null;
  if (/^r:[1-9]\d*$/.test(key)) {
    const id = Number(key.slice(2)), item = state.items?.find(item => item.id === id);
    if (!item || !Object.hasOwn(RO, item.t || '') || job.itemId !== id ||
        (held ? !item.done || item.releasePending !== true : !!item.done)) return null;
    return { key, jobKey: key, type: item.t[1] === 'w' ? 'weapon' : 'character', name: item.n, itemId: id };
  }
  if (/^u:[1-9]\d*$/.test(key)) {
    const id = Number(key.slice(2)), update = state.updates?.find(update => update.id === id);
    if (!update || update.done || !Object.hasOwn(UPDATE_TYPES, update.type || '')) return null;
    return { key, jobKey: key, type: update.type, name: update.name, updateId: id };
  }
  if (key.startsWith('i:') && ASP.some(([aspect]) => aspect === key.slice(2)) &&
      finite(state.q?.[key.slice(2)]) && validContentKey(job.releaseKey) &&
      job.releaseKey.startsWith('improvement:' + key.slice(2) + ':')) {
    return { key: job.releaseKey, jobKey: key, type: 'improvement',
      name: (job.lb || key.slice(2)) + ' improvement', aspect: key.slice(2) };
  }
  return null;
}

function heldSource(state, entry) {
  if (!record(entry) || entry.publishedPlanId || !finishedJob(entry.job)) return null;
  const descriptor = source(state, entry.jobKey, entry.job, true);
  if (!descriptor || descriptor.key !== entry.key || descriptor.type !== entry.type) return null;
  if (!entry.jobKey.startsWith('r:')) {
    const current = state.jobs?.[entry.jobKey];
    if (!finishedJob(current) || current.releaseReady !== true || current.releaseManaged !== true ||
        contentKey(entry.jobKey, current) !== entry.key) return null;
  }
  return descriptor;
}

// An event commissioned for a published version stays with its original
// calendar even if scheduled for a future week or held for publication.
function eventFromPublishedVersion(state, descriptor, publishedIds) {
  if (descriptor.type !== 'event' || !descriptor.updateId) return false;
  const update = state.updates?.find(item => item.id === descriptor.updateId);
  return publishedIds.has(update?.commissionPlanId);
}

function availableReleaseContent(state) {
  if (state?.ph !== 3) return [];
  const descriptors = new Map();
  const publishedIds = new Set(plansOf(state).filter(plan => plan.status === 'published').map(plan => plan.id));
  for (const [key, job] of Object.entries(state.jobs || {})) {
    const descriptor = source(state, key, job);
    if (!descriptor || state.releaseContent?.[descriptor.key] ||
        eventFromPublishedVersion(state, descriptor, publishedIds)) continue;
    const prog = Math.min(job.need, job.prog);
    descriptors.set(descriptor.key, { ...descriptor, ready: false, need: job.need, prog,
      remaining: Math.max(0, job.need - prog) });
  }
  for (const entry of Object.values(state.releaseContent || {})) {
    const descriptor = heldSource(state, entry);
    if (descriptor && !eventFromPublishedVersion(state, descriptor, publishedIds))
      descriptors.set(entry.key, { ...descriptor, ready: true, need: entry.job.need,
      prog: entry.job.need, remaining: 0 });
  }
  return [...descriptors.values()].map(descriptor => ({ ...descriptor,
    reservedBy: plansOf(state).find(plan => activePlan(plan) && plan.contentKeys?.includes(descriptor.key))?.id ?? null }));
}

// Version numbers are created by the game from the packaged content at
// publication, so drafts cannot reserve/collide on a number ahead of time.
function previewReleaseVersion(state, keys, updateKind = null, versionBump = 'minor') {
  if (updateKind === 'hotfix') return nextVersion(state, 'patch');
  if (updateKind === 'major') return nextVersion(state, versionBump === 'major' ? 'major' : 'event');
  const catalog = availableReleaseContent(state);
  const entries = (Array.isArray(keys) ? keys : []).map(key => catalog.find(item => item.key === key)).filter(Boolean);
  const kind = entries.find(item => !['patch', 'improvement'].includes(item.type))?.type || 'patch';
  return nextVersion(state, kind);
}
function bannerProblems(state, plan) {
  const errors = [];
  for (const id of plan.bannerIds || []) {
    const banner = state.bans?.find(banner => banner.id === id);
    if (!banner || banner.releasePlanId !== plan.id || finite(banner.startedDay)) {
      errors.push('banner:' + id); continue;
    }
    const ids = Array.isArray(banner.pool) ? banner.pool : [banner.item];
    const pool = bannerPool(state, banner);
    if (!BANNER_TYPES.some(type => type.id === banner.kind) || !positive(banner.s) ||
        !finite(banner.rate) || banner.rate <= 0 || banner.rate > 100 ||
        (banner.kind === 'standard' ? banner.w !== null : !positive(banner.w)) ||
        !Array.isArray(ids) || !ids.length || !unique(ids) || pool.length !== ids.length ||
        pool.some(item => item.releasePending === true && !plan.contentKeys.includes('r:' + item.id))) errors.push('banner:' + id);
  }
  return errors;
}

function qaSignature(state, plan) {
  // Release QA validates content, not the commercial banner lineup selected
  // afterward. Changing banners cannot invalidate content that already passed QA.
  return JSON.stringify({ content: [...plan.contentKeys].sort().map(key => {
    const entry = state.releaseContent?.[key];
    const item = entry?.itemId ? state.items?.find(item => item.id === entry.itemId) : null;
    const update = entry?.updateId ? state.updates?.find(update => update.id === entry.updateId) : null;
    return [key, entry?.job, entry?.readyDay, item && [item.n, item.t, item.pw, item.quality, item.production],
      update && [update.type, update.name, update.bonus, update.description]];
  }), ...(plannedBugIds(plan).length ? { bugs: [...plannedBugIds(plan)].sort((a,b)=>a-b) } : {}),
    ...(endgameForPlan(state,plan) ? { endgame: endgameForPlan(state,plan) } : {}) });
}

function matchingQASignature(state, plan) {
  const expected = qaSignature(state, plan);
  if (plan.qa?.signature === expected) return true;
  // v0.9.5 signed banners with QA. Migrate only when the original saved
  // CONTENT signature still matches, never when content has changed.
  try {
    const legacy = JSON.parse(plan.qa?.signature);
    return Array.isArray(legacy?.banners) && Array.isArray(legacy?.content) &&
      JSON.stringify({ content: legacy.content }) === expected;
  } catch { return false; }
}

// A character/weapon can receive cosmetics as soon as its live roster
// commission exists. It need not have finished production or been published.
function cosmeticTargetAvailable(state,item,target=null){
  if(!item || !Number.isSafeInteger(item.id) || item.id<=0 ||
     !['c','w'].includes(item.t?.[1]) ||
     target && item.t[1] !== (target==='character'?'c':'w'))return false;
  if(item.done && !item.releasePending)return true;
  const key='r:'+item.id;
  const liveJob=state?.jobs?.[key];
  const held=state?.releaseContent?.[key];
  return state?.ph===3 && (liveJob?.releaseManaged===true ||
    !!held && !held.publishedPlanId && held.type===(item.t[1]==='c'?'character':'weapon'));
}
function cosmeticPackageDependencies(state,keys){
  const selected=new Set(keys||[]),missing=[];
  for(const key of selected){
    if(!/^u:[1-9]\d*$/.test(key))continue;
    const update=state.updates?.find(row=>row.id===Number(key.slice(2)));
    if(update?.type!=='cosmetic' || !Number.isSafeInteger(update.cosmeticTargetId))continue;
    const target=state.items?.find(row=>row.id===update.cosmeticTargetId);
    if(!target || !cosmeticTargetAvailable(state,target)){
      missing.push({key,rosterKey:null,name:update.cosmeticTargetName||'Roster member'});
      continue;
    }
    if(target.done && !target.releasePending)continue;
    const rosterKey='r:'+target.id;
    if(!selected.has(rosterKey))missing.push({key,rosterKey,name:target.n});
  }
  return missing;
}
function releaseReadiness(state, idOrPlan) {
  const plan = record(idOrPlan) ? plansOf(state).find(plan => plan === idOrPlan) : planOf(state, idOrPlan);
  const empty = { ready: false, contentReady: false, qaPassed: false, due: false, missing: [], unfinished: [],
    content: [], need: 0, prog: 0, remaining: 0, eventsReady: false, eventSchedule: null,
    qa: { status: 'idle', need: 0, prog: 0 } };
  if (!plan) return { ...empty, reason: 'This release plan is no longer available.' };
  if (state?.ph !== 3 || !activePlan(plan)) return { ...empty,
    reason: plan.status === 'published' ? 'This release has already been published.' : 'This release plan is not active.' };
  const catalog = availableReleaseContent(state), content = [], missing = [], unfinished = [];
  for (const key of plan.contentKeys) {
    const item = catalog.find(item => item.key === key);
    if (!item || item.reservedBy !== plan.id) missing.push(key);
    else { content.push(item); if (!item.ready) unfinished.push(key); }
  }
  const cosmeticDependencies=cosmeticPackageDependencies(state,plan.contentKeys);
  const bugIds=plannedBugIds(plan), unavailableBugs=bugIds.filter(id=>!issueOf(state,id));
  const bugJobs=bugIds.map(id=>state.jobs?.[bugKey(id)]).filter(Boolean);
  const bugsReady=bugIds.length===bugJobs.length&&!unavailableBugs.length&&
    bugJobs.every(job=>validJob(job)&&job.prog>=job.need);
  const majorScope=majorScopeStatus(state,plan);
  const flagship=flagshipPackageStatus(state,plan);
  const limitedRoster=limitedRosterStatus(state,plan);
  const planningReady=checkpointReady(plan);
  const scopeReady=(!majorScope.required||majorScope.ready)&&
    flagship.ready&&limitedRoster.ready;
  const minorValid=plan.updateKind!=='hotfix'||plan.contentKeys.every(key=>
    catalog.find(item=>item.key===key)?.type==='patch');
  const endgame = endgameProgress(state,plan);
  const endgameReady = !plan.endgameRotationId || endgame.ready;
  const marketing = releaseMarketingStatus(state, plan);
  const livestreamReady = plan.livestream !== true || !!videoForPlan(state,plan.id);
  const contentReady=hasPackagedScope(plan)&&
    !missing.length&&!unfinished.length&&!cosmeticDependencies.length&&bugsReady&&planningReady&&scopeReady&&minorValid&&endgameReady;
  const bannerIssues = bannerProblems(state, plan), bannerChoice = bannerChoiceOf(plan);
  const bannersReady = (plan.updateKind!=='hotfix'||bannerChoice===false) && (bannerChoice === false ||
    bannerChoice === true && (plan.bannerIds || []).length > 0 && bannerIssues.length === 0);
  const eventSchedule = releaseEventScheduleStatus(state, plan);
  const eventsReady = eventSchedule.ready;
  const need = content.reduce((sum, item) => sum + item.need, 0), prog = content.reduce((sum, item) => sum + item.prog, 0);
  const signature = contentReady ? qaSignature(state, plan) : null;
  const currentQA = state.jobs?.[qaKey(plan.id)], committed = committedQA(plan);
  const projected = researchProductionQuote(state, 'release-qa', 0, qaNeed(plan));
  const qaMatches = !!committed && contentReady && matchingQASignature(state, plan);
  const qaScope = ['running', 'passed'].includes(plan.qa?.status) && qaMatches ? committed : projected;
  const expectedQA = qaScope.need + qaRework(currentQA?.qualityTest);
  const qaPassed = qaMatches && plan.qa?.status === 'passed' && Number.isFinite(qaRework(plan.qa.quality)) &&
    (plan.qa.qualityManaged !== true && !plan.qa.quality || qualityJobReady({ qualityManaged: true, qualityTest: plan.qa.quality }));
  const running = qaMatches && plan.qa?.status === 'running' && validJob(currentQA) &&
    Math.abs(currentQA.need - expectedQA) < EPSILON && currentQA.planId === plan.id &&
    (!currentQA.researchSnapshot || currentQA.researchSnapshot.need === committed.need);
  const totalQA = qaPassed ? committed.need + qaRework(plan.qa.quality) : running ? expectedQA : projected.need;
  const qa = { status: qaPassed ? 'passed' : running ? 'running' : 'idle', need: totalQA,
    baseNeed: qaScope.baseNeed, workMultiplier: qaScope.workMultiplier, sources: [...qaScope.sources],
    prog: qaPassed ? totalQA : running ? Math.min(totalQA, currentQA.prog) : 0 };
  // A delayed release stays locked to its revised week even if QA finishes early.
  // Publishing ahead of schedule would shift its linked gacha banners and events.
  const due = positive(plan.targetWeek) && weekOf(state) >= plan.targetWeek;
  const reason = !planningReady ? 'Approve every major-version checkpoint in Release Planner before starting production.' :
    plan.updateKind==='hotfix' && plan.contentKeys.some(key=>
    catalog.find(item=>item.key===key)?.type!=='patch') ?
    'Minor updates may only include bug fixes or Quality patches.' :
    !flagship.ready ? 'Include exactly one flagship event in this update before Release QA.' :
    !limitedRoster.ready ? limitedRoster.reason :
    !plan.contentKeys.length&&!bugIds.length&&!endgame.rotation ?
      'Select bugs to fix, commission a Quality patch or commission End-game content before Release QA.' :
    !endgameReady ? 'Finish the End-game rotation before Release QA.' :
    unavailableBugs.length ? 'A selected bug is no longer open. Remove it from Edit package.' :
    !bugsReady ? 'Finish selected bug fixes in the production queue before QA.' :
    !scopeReady ? 'Complete major-version requirements: '+
      majorScope.missing.map(row=>row.label+' '+row.count+'/'+row.minimum).join(' · ') :
    missing.length ? 'Selected content is unavailable. Edit the release package.' :
    unfinished.length ? 'Finish all selected content before release QA.' :
    cosmeticDependencies.length ? 'Include and finish the base character or weapon in this release before its cosmetic can pass Release QA: '+cosmeticDependencies.map(row=>row.name).join(', ')+'.' :
    !livestreamReady ? 'Schedule the developer livestream in Social → Watch.' :
      !qaPassed ? running ? 'Engineers are completing release QA.' : 'Pass release QA before configuring banners or the release week.' :
        bannerChoice === null ? 'Choose Yes or No for release banners before publishing.' :
          !bannersReady ? bannerIssues.length ? 'A linked banner is invalid or unavailable. Fix its lineup before publishing.' :
            'Banner setup required. Plan and link at least one banner on the Banners page.' :
            !positive(plan.targetWeek) ? 'Choose a release week after QA.' :
            !eventsReady ? 'Schedule every packaged event in Events before publishing.' :
              !due ? 'The release week has not arrived yet.' : '';
  const bugWork=bugJobs.reduce((total,job)=>total+job.need,0);
  const bugProg=bugJobs.reduce((total,job)=>total+Math.min(job.need,job.prog),0);
  return {ready:contentReady&&livestreamReady&&qaPassed&&bannersReady&&eventsReady&&due,contentReady,qaPassed,
    cosmeticDependencies,marketing,marketingReady:marketing.ready,livestreamReady,
    bannersReady,bannerChoice,bannerIssues,eventsReady,eventSchedule,due,missing,unfinished,content,
    majorScope,flagship,limitedRoster,scopeReady,planningReady,bugIds,unavailableBugs,bugsReady,bugWork,bugProg,endgame,endgameReady,
    need:need+bugWork+(endgame.job?.need||0),prog:prog+bugProg+(endgame.job?.prog||0),
    remaining:Math.max(0,need-prog)+Math.max(0,bugWork-bugProg)+Math.max(0,(endgame.job?.need||0)-(endgame.job?.prog||0)),qa,reason};
}

function migrateReleasePlanning(state) {
  if (!record(state)) return state;
  if (!Array.isArray(state.releasePlans)) state.releasePlans = [];
  if (!record(state.releaseContent)) state.releaseContent = {};
  state.releasePlanId = state.releasePlans.reduce((highest, plan) => Math.max(highest, positive(plan?.id) ? plan.id : 0),
    integer(state.releasePlanId) ? state.releasePlanId : 0);
  state.releasePlanningVersion = 1;
  // Legacy rushed releases and announced delays no longer apply quality debt
  // or the former deadline-choice mechanic after this model upgrade.
  delete state.rushedReleases;
  for (const plan of state.releasePlans) {
    for (const key of ['rushedRelease','unfinishedKeys','rushedSeverity',
      'announcedDelayWeeks','extensionCount','timingImpact']) delete plan[key];
    if (!Array.isArray(plan.bugFixIds)) plan.bugFixIds = [];
    if (plan.bannerChoice === undefined) plan.bannerChoice = (plan.bannerIds || []).length > 0;
    // Older builds deleted a scheduled banner without unlinking its ID from
    // the release plan. Recover those saves without dropping real banners,
    // changing the player's Yes/No choice or invalidating passed QA.
    if (activePlan(plan) && Array.isArray(plan.bannerIds) && Array.isArray(state.bans)) {
      const availableIds = new Set(state.bans.map(banner => banner.id));
      const linkedIds = plan.bannerIds.filter(id => availableIds.has(id));
      if (linkedIds.length !== plan.bannerIds.length) {
        plan.bannerIds = linkedIds;
        if (record(plan.bannerOffsets)) {
          for (const id of Object.keys(plan.bannerOffsets)) {
            if (!linkedIds.includes(Number(id))) delete plan.bannerOffsets[id];
          }
        }
      }
    }
    if (typeof plan.qa?.signature === 'string' && matchingQASignature(state, plan))
      plan.qa.signature = qaSignature(state, plan);
  }
  // Existing work is deliberately not marked managed: older saves keep their
  // original automatic delivery, while newly commissioned jobs use the planner.
  return state;
}

function resetQA(state, plan) {
  delete state.jobs?.[qaKey(plan.id)];
  plan.qa = { status: 'idle', need: qaNeed(plan) };
  plan.status = 'draft';
}

function bannerSchedule(state, ids, offsets, week) {
  const selected = (state.bans || []).filter(banner => ids.includes(banner.id));
  const proposals = selected.map(banner => ({ ...banner, s: week + offsets[banner.id] }));
  const all = [...(state.bans || []).filter(banner => !ids.includes(banner.id)), ...proposals];
  for (const banner of proposals) {
    if (!positive(banner.s) || bannerScheduleConflicts(state, banner, banner.id, all))
      return null;
  }
  return proposals;
}

function saveReleasePlan(state, input, editId) {
  if (state?.ph !== 3) return fail('Release planning opens after launch.');
  if (!record(input)) return fail('Enter a valid release plan.');
  const plan = editId === undefined ? null : planOf(state, editId);
  if (editId === undefined && postProduction(state)) return fail(scopeLockMessage);
  if (editId !== undefined && !plan) return fail('This release plan is no longer available.');
  if (plan && !activePlan(plan)) return fail('Published and cancelled release plans are locked.');
  if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 80 ||
      (input.notes !== undefined && (typeof input.notes !== 'string' || input.notes.length > 1200)))
    return fail('Use a release name of 1–80 characters and notes of at most 1,200 characters.');
  if (input.livestream !== undefined && typeof input.livestream !== 'boolean')
    return fail('Choose whether to host a livestream.');
  if (input.autoPublish !== undefined && typeof input.autoPublish !== 'boolean')
    return fail('Choose whether the release should publish automatically.');
  if (input.bannerChoice !== undefined && input.bannerChoice !== null && typeof input.bannerChoice !== 'boolean')
    return fail('Choose Yes or No for release banners.');
  if (input.updateKind !== undefined && input.updateKind !== null && !['hotfix', 'major'].includes(input.updateKind))
    return fail('Choose a small hotfix or major update.');
  if (plan?.updateKind && input.updateKind !== undefined && input.updateKind !== plan.updateKind)
    return fail('The update type is fixed when the update is created.');

  const updateKind = plan?.updateKind || input.updateKind || null;
  if(updateKind==='hotfix' && (input.bannerChoice===true||input.livestream===true))
    return fail('Minor bugfix updates cannot contain banners or livestream promotions.');
  // A major update may advance the current minor series or jump to the next
  // major number. This choice is fixed when the update plan is created.
  if (input.versionBump !== undefined &&
      (!['minor', 'major'].includes(input.versionBump) || updateKind !== 'major'))
    return fail('Choose a valid version jump for a major update.');
  if (plan && input.versionBump !== undefined &&
      input.versionBump !== (plan.versionBump || 'minor'))
    return fail('The planned version jump is fixed when the update is created.');
  const versionBump = plan?.versionBump || input.versionBump || 'minor';
  const keys = input.contentKeys;
  if (plan && !checkpointReady(plan) && Array.isArray(keys) && keys.length)
    return fail('Approve the 2.0 / 3.0 checkpoint blueprint before packaging content.');
  const draftShell = updateKind !== null && Array.isArray(keys) && keys.length === 0;
  if (!Array.isArray(keys) || (!keys.length && !draftShell) ||
      !keys.every(validContentKey) || !unique(keys))
    return fail('Select at least one unique content pipeline.');
  if (!validFlagshipPackage(state,plan?.id,keys))
    return fail('Only one flagship event can be included in each update version.');
  // Enforce the cap immediately in Edit package. Incomplete pairs can be
  // assembled in either order, but cannot enter Release QA until complete.
  if (pairedRelease(plan)) {
    const roster=limitedRosterStatus(state,plan,keys);
    if (roster.characters>MAX_LIMITED_PAIRS||roster.weapons>MAX_LIMITED_PAIRS)
      return fail(roster.reason);
  }
  if(updateKind==='hotfix'&&keys.some(key=>
    availableReleaseContent(state).find(item=>item.key===key)?.type!=='patch'))
    return fail('Minor updates only allow bug fixes or Quality patches.');
  const sameContent = !!plan && sameSet(keys, plan.contentKeys);
  const scopeChanged = !!plan && !sameContent;
  // Guard the edit path too: an in-memory save may still reference banners
  // that an older Remove action deleted. Prune *only* already-linked missing
  // IDs; an unknown newly submitted banner ID remains a validation error.
  const originalIds = plan?.bannerIds || [];
  const missingPriorIds = new Set(originalIds.filter(id =>
    !(state.bans || []).some(banner => banner.id === id)));
  const initialIds = originalIds.filter(id => !missingPriorIds.has(id));
  const rawRequestedIds = input.bannerIds === undefined ? initialIds : input.bannerIds;
  const requestedIds = Array.isArray(rawRequestedIds) ?
    rawRequestedIds.filter(id => !missingPriorIds.has(id)) : rawRequestedIds;
  if (!Array.isArray(requestedIds) || !requestedIds.every(positive) || !unique(requestedIds))
    return fail('Select valid, unique banners.');
  const requestedWeek = input.targetWeek === undefined ? plan?.targetWeek ?? null : input.targetWeek;
  // New-version dates are chosen at creation. Explicitly clearing one would
  // create an invalid minimumReleaseWeek/targetWeek combination in the save.
  if (positive(plan?.minimumReleaseWeek) && !positive(requestedWeek))
    return fail('This update already has a release date. Keep an approved week on its timeline.');
  if (positive(plan?.delayCount) && requestedWeek !== plan.targetWeek)
    return fail('This delayed update is locked to its extended release week.');
  const requestedStream = input.livestream === undefined ? plan?.livestream === true : input.livestream;
  // Legacy release plans opt out unless the player explicitly reschedules them.
  const requestedAuto = input.autoPublish === undefined ? plan?.autoPublish === true : input.autoPublish;
  const requestedChoice = plan?.bannerRequired === true ? true :
    input.bannerChoice === undefined ? bannerChoiceOf(plan) : input.bannerChoice;
  if (plan?.bannerRequired === true && input.bannerChoice === false)
    return fail('A banner is required for this release. Complete the lineup in Banners.');
  if(updateKind==='hotfix'&&(requestedChoice===true||requestedStream))
    return fail('Minor updates can only contain fixes.');
  if (!(requestedWeek === null || positive(requestedWeek)) ||
      positive(requestedWeek) && requestedWeek < weekOf(state) && requestedWeek !== plan?.targetWeek)
    return fail('Choose the current week or a later release week.');
  // The original six-week lead time cannot be shortened by later schedule edits.
  if (plan?.minimumReleaseWeek && positive(requestedWeek) &&
      requestedWeek < plan.minimumReleaseWeek)
    return fail('This update needs at least six weeks from its creation date.');
  if(plan?.minimumReleaseWeek && requestedWeek!==plan.targetWeek &&
    requestedWeek>plan.createdWeek+MAX_UPDATE_LEAD_WEEKS)
    return fail('Choose a release date within one game year of creation.');
  const initialSchedule = !plan && draftShell && positive(requestedWeek) && !!updateKind;

  const requestedBugs=input.bugFixIds===undefined?plannedBugIds(plan):input.bugFixIds;
  if(!Array.isArray(requestedBugs)||!requestedBugs.every(positive)||!unique(requestedBugs)||
      requestedBugs.some(id=>!issueOf(state,id)))
    return fail('Select unresolved bugs from Bug Fixing.');
  if(plan&&!checkpointReady(plan)&&requestedBugs.length)
    return fail('Approve the major-version checkpoint blueprint before selecting release bug fixes.');
  const previousBugs = [...plannedBugIds(plan)];
  const sameBugs=!!plan&&sameSet(requestedBugs,previousBugs);
  const changedScope=scopeChanged||!!plan&&!sameBugs;
  if (changedScope && scopeLocked(plan)) return fail(scopeLockMessage);
  const qaPassed = !!plan && sameContent && sameBugs && releaseReadiness(state, plan).qaPassed;
  if (!qaPassed && (!sameSet(requestedIds, initialIds) ||
      (!plan?.minimumReleaseWeek && !initialSchedule && requestedWeek !== (plan?.targetWeek ?? null)) ||
      requestedChoice !== bannerChoiceOf(plan) ||
      (!initialSchedule && requestedAuto !== (plan?.autoPublish === true))))
    return fail('Pass release QA before setting banners, the release week or a livestream.');
  // A changed content selection invalidates QA and all prior release decisions.
  const ids = changedScope ? [] : requestedIds;
  const targetWeek = changedScope && !plan?.minimumReleaseWeek ? null : requestedWeek;
  // A livestream is part of the package and survives content edits.
  const livestream = requestedStream;
  const autoPublish = changedScope && !plan?.minimumReleaseWeek ? false : requestedAuto;
  const bannerChoice = plan?.bannerRequired === true ? true : changedScope ? null : requestedChoice;
  if (bannerChoice !== true && ids.length)
    return fail('Choose Yes for release banners before attaching a lineup.');

  const catalog = availableReleaseContent(state);
  for (const key of keys) {
    const item = catalog.find(item => item.key === key);
    if (!item) return fail('Selected content is no longer available: ' + key + '.');
    if (item.reservedBy !== null && item.reservedBy !== plan?.id)
      return fail('That content is already reserved by another release plan.');
  }
  const banners = [];
  for (const id of ids) {
    const banner = state.bans?.find(banner => banner.id === id);
    if (!banner || finite(banner.startedDay) || bannerState(state, banner) !== 'scheduled')
      return fail('Only unstarted banners can be linked to a release.');
    const previousOwner = plansOf(state).find(other => other.id !== plan?.id &&
      other.status !== 'cancelled' &&
      (other.id === banner.releasePlanId || other.id === banner.planningPlanId));
    if (previousOwner) return fail('A banner from an earlier or different active version cannot be reused.');
    if (plansOf(state).some(other => activePlan(other) && other.id !== plan?.id &&
        (other.bannerIds || []).includes(id))) return fail('That banner is already reserved by another release plan.');
    const pool = bannerPool(state, banner), expected = Array.isArray(banner.pool) ? banner.pool : [banner.item];
    if (!pool.length || pool.length !== expected.length || pool.some(item =>
      item.releasePending === true && !keys.includes('r:' + item.id)))
      return fail('Include every unreleased roster member from the linked banner in this release.');
    banners.push(banner);
  }
  if (banners.filter(banner => banner.kind === 'limited').length > 2 ||
      banners.filter(banner => banner.kind === 'weapon').length > 2)
    return fail('A release supports at most two Limited character banners and two Weapon banners.');
  const sameBanners = !!plan && sameSet(ids, initialIds);
  const earliest = banners.length ? Math.min(...banners.map(banner => banner.s)) : 0;
  const offsets = Object.fromEntries(banners.map(banner => [banner.id,
    sameBanners && integer(plan.bannerOffsets?.[banner.id]) ? plan.bannerOffsets[banner.id] :
      // Calendar placement determines the actual week when linking to an
      // already scheduled release; it must not snap every new banner to the
      // earliest selected banner or to the release week unexpectedly.
      banner.s - (positive(plan?.targetWeek) ? plan.targetWeek : earliest)]));
  const scheduled = targetWeek !== null ? bannerSchedule(state, ids, offsets, targetWeek) : [];
  if (scheduled === null)
    return fail('That release week would overlap another banner of the same type. Choose another week or edit the lineup.');
  const highest = Math.max(integer(state.releasePlanId) ? state.releasePlanId : 0,
    ...plansOf(state).map(plan => plan.id), 0);
  if (!plan && !Number.isSafeInteger(highest + 1)) return fail('No more release plan IDs are available.');
  migrateReleasePlanning(state);
  state.jobs ||= {};
  const saved = plan || { id: ++state.releasePlanId, createdDay: dayOf(state), status: 'draft',
    bannerChoice: null, ...(updateKind==='major'?{limitedRosterPolicy:1}:{}) };
  for (const id of saved.bannerIds || []) {
    if (!ids.includes(id)) {
      const banner = state.bans?.find(banner => banner.id === id);
      if (banner?.releasePlanId === saved.id) delete banner.releasePlanId;
    }
  }
  Object.assign(saved, { name: input.name.trim(), notes: input.notes ?? plan?.notes ?? '',
    livestream, autoPublish, bannerChoice, contentKeys: [...keys],
    ...(!plan && updateKind==='major'?{flagshipRequired:true}:{}),
    ...(updateKind ? { updateKind } : {}),
    ...(updateKind === 'major' ? { versionBump } : {}), bugFixIds:[...requestedBugs], bannerIds: [...ids],
    bannerOffsets: offsets, targetWeek, editedDay: dayOf(state) });
  // Choosing bugs in Edit package is a real production assignment, not just
  // metadata. Commit the queue only after all plan validation succeeds.
  for (const id of previousBugs) if (!requestedBugs.includes(id)) delete state.jobs[bugKey(id)];
  for (const id of requestedBugs) state.jobs[bugKey(id)] ||= bugFixJob(issueOf(state, id));
  // Keep the reference workload stable while jobs progress, avoiding
  // artificial polish inflation the moment production completes. An amended
  // package gets a new staffing/scope estimate before QA is restarted.
  if (updateKind && (!plan || changedScope))
    saved.polishWorkWeeks = productionWindow(state, updateKind, saved).weeks;
  delete saved.autoPublishError;
  if (!plan || changedScope) resetQA(state, saved);
  if (plan && changedScope) markExecutiveScopeAmendment(state, saved);
  if (!plan) state.releasePlans.push(saved);
  if (changedScope && keys.length + requestedBugs.length > 0)
    recordManagementDecision(state, { kind: 'release-scope', planId: saved.id,
      summary: 'Selected production scope for ' + saved.name,
      details: { contentKeys: [...keys], bugFixIds: requestedBugs.map(String), targetWeek: saved.targetWeek || 0 } });
  for (const banner of banners) banner.releasePlanId = saved.id;
  for (const proposal of scheduled) state.bans.find(banner => banner.id === proposal.id).s = proposal.s;
  if (state.jobs[qaKey(saved.id)]) state.jobs[qaKey(saved.id)].lb = 'Release QA: ' + saved.name;
  return { ok: true, plan: saved };
}

// A new version is named and its increment selected BEFORE any development.
// Empty content is allowed only for this explicit draft shell; it cannot enter
// QA or be published until at least one real pipeline is assigned and finished.
function createUpdatePlan(state, name, updateKind, versionBump = 'minor', targetWeek = null) {
  if (pendingReleasePlan(state))
    return fail('An update is already in planning. Finish or cancel it before creating another.');
  if (!['hotfix', 'major'].includes(updateKind))
    return fail('Choose a small hotfix or a major update.');
  if (!['minor', 'major'].includes(versionBump) || updateKind !== 'major' && versionBump !== 'minor')
    return fail('Only major updates can jump to the next major version.');
  if (targetWeek !== null && (!positive(targetWeek) || targetWeek < minimumUpdateWeek(state) ||
      targetWeek > weekOf(state) + MAX_UPDATE_LEAD_WEEKS))
    return fail('Choose a release date at least six weeks away (up to one game year).');
  const result = saveReleasePlan(state, { name, notes: '', contentKeys: [],
    updateKind, ...(updateKind === 'major' ? { versionBump } : {}),
    targetWeek, ...(targetWeek !== null ? { autoPublish: true } : {}) });
  // Marketing is optional; only banner requirements are part of the release gate.
  if (result.ok) {
    result.plan.bannerRequired = updateKind !== 'hotfix';
    if (result.plan.bannerRequired) result.plan.bannerChoice = true;
    // Fresh v0.16 studios and migrated old saves use CEO authorization for
    // newly created updates. Existing in-progress plans remain grandfathered.
    if (state.executivePlanning?.version === 1)
      result.plan.executive = initialLiveApproval(state, result.plan);
  }
  // Major-version requirements are checked from the release package. Players
  // can commission content directly rather than committing preset quantities.
  if (result.ok) recordManagementDecision(state, { kind: 'update-created', planId: result.plan.id,
    summary: 'Created update ' + result.plan.name,
    details: { updateKind, versionBump, targetWeek: targetWeek || 0 } });
  if (result.ok && targetWeek !== null) {
    result.plan.createdWeek = weekOf(state);
    result.plan.minimumReleaseWeek = minimumUpdateWeek(state);
    // Freeze the creation-time *timing* forecast, with a balanced hypothetical
    // package. The empty-draft scope penalty appears separately until content
    // is selected, and cannot rewrite this original baseline.
    result.plan.initialPolishScore = releasePolish(state,result.plan).baseScore;
  }
  return result;
}

// New x.0 versions must explicitly commit every planned checkpoint before
// anyone can commission content. The baseline quota is validated but players
// may choose a larger, harder production target at the cost of lower Polish.
function setMajorCheckpointTarget(state,id,key,quantity) {
  const plan=planOf(state,id);
  if(state?.ph!==3||!plan||!activePlan(plan)||plan.status!=='draft'||
      !checkpointRequired(plan)||checkpointReady(plan))
    return fail('This major-version checkpoint plan is already locked or unavailable.');
  if (!checkpointTargetValid(key,quantity,plan))
    return fail('Choose a valid quantity for this required checkpoint (maximum 2 limited characters and 2 signature weapons).');
  plan.majorCheckpointPlan.targets[key]=quantity;
  return {ok:true,plan,progress:checkpointPlanningStatus(plan).progress};
}
function confirmMajorCheckpointPlan(state,id) {
  const plan=planOf(state,id);
  if(state?.ph!==3||!plan||plan.status!=='draft'||!checkpointRequired(plan)||
      checkpointReady(plan))return fail('Choose an unconfirmed major-version plan.');
  const missing=checkpointPlanningStatus(plan).requirements.filter(rule=>rule.target===null);
  if(missing.length)return fail('Plan every required checkpoint before production: '+
    missing.map(rule=>rule.label).join(', ')+'.');
  if(plan.contentKeys.length||plannedBugIds(plan).length||plan.endgameRotationId)
    return fail('Complete checkpoint planning before commissioning production.');
  plan.majorCheckpointPlan.confirmed=true;
  plan.majorCheckpointPlan.confirmedDay=dayOf(state);
  recordManagementDecision(state, { kind: 'major-checkpoints', planId: plan.id,
    summary: 'Confirmed major update requirements for ' + plan.name,
    details: { targets: Object.entries(plan.majorCheckpointPlan.targets)
      .map(([key, value]) => key + ':' + value) } });
  return {ok:true,plan};
}

function setReleaseBannerChoice(state, id, includeBanners) {
  const plan = planOf(state, id);
  if (!plan || !activePlan(plan) || typeof includeBanners !== 'boolean' ||
      plan.updateKind==='hotfix'&&includeBanners ||
      plan.bannerRequired === true && !includeBanners)
    return fail('Choose an active release and Yes or No for banners.');
  if (!releaseReadiness(state, plan).qaPassed) return fail('Pass release QA before choosing banners.');
  return saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], bannerChoice: includeBanners,
    bannerIds: includeBanners ? [...plan.bannerIds] : [] }, id);
}

function setReleaseLivestream(state, id, enabled) {
  const plan = planOf(state, id);
  if (!plan || !activePlan(plan) || typeof enabled !== 'boolean' ||
      plan.updateKind==='hotfix'&&enabled)
    return fail('Choose an active release and livestream setting.');
  if (!releaseReadiness(state, plan).qaPassed)
    return fail('Pass release QA before choosing the livestream.');
  return saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], livestream: enabled }, id);
}

function setReleaseBannerLinked(state, planId, bannerId, linked) {
  const plan = planOf(state, planId);
  if (!plan || !activePlan(plan) || !positive(bannerId) || typeof linked !== 'boolean')
    return fail('Choose a release and a banner to link.');
  if (!releaseReadiness(state, plan).qaPassed || bannerChoiceOf(plan) !== true)
    return fail('Pass QA and choose Yes for release banners first.');
  const current = plan.bannerIds || [];
  if (linked ? current.includes(bannerId) : !current.includes(bannerId))
    return fail(linked ? 'This banner is already linked.' : 'This banner is not linked to this release.');
  const ids = linked ? [...current, bannerId] : current.filter(id => id !== bannerId);
  return saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], bannerChoice: true, bannerIds: ids }, planId);
}

function cancelReleasePlan(state, id) {
  const plan = planOf(state, id);
  if (state?.ph !== 3 || !plan || !activePlan(plan)) return fail('This release plan cannot be cancelled.');
  delete state.jobs?.[qaKey(id)];
  cancelPlanPromotions(state,id);
  cancelPlanEndgame(state,plan);
  plan.status = 'cancelled';
  clearManagerBanners(state,plan.id);
  plan.cancelledDay = dayOf(state);
  plan.qa = { status: 'idle', need: qaNeed(plan) };
  for(const issueId of plannedBugIds(plan))delete state.jobs?.[bugKey(issueId)];
  // Keep linked banners on hold. A new draft can explicitly claim them without
  // losing their roster selections or accidentally starting them on cancellation.
  return { ok: true, plan };
}

function toggleReleaseBugFix(state,id,selected=true) {
  if(state?.ph!==3||!positive(id)||typeof selected!=='boolean')
    return fail('Choose a valid unresolved issue.');
  const plan=pendingReleasePlan(state), issue=issueOf(state,id);
  if(!plan||!activePlan(plan)||selected&&!issue)
    return fail('Create a release and choose an unresolved bug first.');
  if(!checkpointReady(plan))
    return fail('Approve the major-version checkpoints before assigning bug fixes to production.');
  const ids=plannedBugIds(plan), already=ids.includes(id);
  if(already===selected)return fail('The bug selection is already up to date.');
  const result=saveReleasePlan(state,{name:plan.name,notes:plan.notes,
    contentKeys:[...plan.contentKeys],
    bugFixIds:selected?[...ids,id]:ids.filter(value=>value!==id)},plan.id);
  if(!result.ok)return result;
  return {ok:true,plan:result.plan,id,selected};
}

function completeReleaseContent(state, key, job, { roll = .5 } = {}) {
  if (state?.ph !== 3 || typeof key !== 'string' || job?.releaseManaged !== true) return false;
  const identity = contentKey(key, job), existing = state.releaseContent?.[identity];
  if (existing) return !existing.publishedPlanId && !!heldSource(state, existing);
  if (state.jobs?.[key] !== job || !finishedJob(job)) return false;
  const descriptor = source(state, key, job);
  if (!descriptor) return false;
  const snapshot = clone(job);
  if (key.startsWith('r:')) {
    const item = completeRosterJob(state, key, roll);
    if (!item) return false;
    item.releasePending = true;
  } else {
    job.releaseReady = true;
    if (descriptor.updateId) {
      const update = state.updates.find(update => update.id === descriptor.updateId);
      update.ready = true; update.releasePending = true; update.readyWeek = weekOf(state);
    }
  }
  migrateReleasePlanning(state);
  state.releaseContent[descriptor.key] = { ...descriptor, job: snapshot, readyDay: dayOf(state), readyWeek: weekOf(state) };
  return true;
}

function startReleaseQA(state, id) {
  const plan = planOf(state, id), readiness = releaseReadiness(state, id);
  if (plan && !isExecutiveAuthorized(state, plan))
    return fail('Review and approve the production proposal in CEO Office before starting QA.');
  if (!plan || !activePlan(plan) || !readiness.contentReady)
    return fail(readiness.reason || 'Finish the selected content before starting QA.');
  if (readiness.qaPassed) return fail('This release has already passed QA.');
  if (readiness.qa.status === 'running') return fail('Release QA is already in progress.');
  if (unpackagedReleaseContent(state,plan).length)
    return fail('Add commissioned work to Edit package before starting Release QA.');
  const snapshot = researchProductionQuote(state, 'release-qa', 0, qaNeed(plan));
  const { need, baseNeed, workMultiplier, sources } = snapshot;
  state.jobs ||= {};
  state.jobs[qaKey(id)] = { need, prog: 0, roles: ['eng'], lb: 'Release QA: ' + plan.name, planId: id, researchSnapshot: snapshot, qualityManaged: true };
  plan.qa = { status: 'running', qualityManaged: true, need, baseNeed, workMultiplier, sources: [...sources],
    signature: qaSignature(state, plan), startedDay: dayOf(state) };
  plan.status = 'qa';
  return { ok: true, plan };
}

function completeReleaseQA(state, id) {
  const plan = planOf(state, id), readiness = releaseReadiness(state, id), job = state?.jobs?.[qaKey(id)];
  if (!plan || !activePlan(plan) || !readiness.contentReady || readiness.qa.status !== 'running' ||
      !finishedJob(job) || Math.abs(job.need - plan.qa.need - (job.qualityTest?.reworkWork || 0)) > EPSILON ||
      (job.qualityManaged === true || job.qualityTest) && job.qualityTest?.status !== 'passed') return fail('Release QA is unfinished or its scope has changed.');
  plan.qa.status = 'passed'; plan.qa.passedDay = dayOf(state); plan.status = 'ready';
  if (job.qualityTest) plan.qa.quality = clone(job.qualityTest);
  delete state.jobs[qaKey(id)];
  prepareManagerBanners(state);
  return { ok: true, plan };
}

function publishReleasePlan(state, id, options = {}) {
  const plan = planOf(state, id), readiness = releaseReadiness(state, id);
  if (plan && !isExecutiveAuthorized(state, plan))
    return fail('Approve the amended production package in CEO Office before release.');
  if (positive(plan?.delayCount) && options.scheduled !== true)
    return fail('Delayed updates release automatically on their extended week. Manual publication is disabled to protect the banner and event calendars.');
  if (!readiness.ready) return fail(readiness.reason || 'This release is not ready to publish.');
  if (state.releases?.some(release => release.key === 'plan:' + id || release.planId === id)) return fail('This release has already been published.');
  const show = livestreamQuote(state, plan.livestream === true &&
    plan.livestreamHosted !== true && !videoForPlan(state,plan.id)?.premiered);
  if (show.enabled && (!Array.isArray(state.posts) || !finite(state.cash) || projectCash(state) < show.cost))
    return fail('Not enough funds for the optional livestream. Add funds or turn off the livestream before publishing.');
  if (!validFlagshipPackage(state,plan.id,plan.contentKeys))
    return fail('Only one flagship event can be published in a version.');
  if(plan.endgameRotationId && !endgameProgress(state,plan).ready)
    return fail('Finish the End-game rotation before publishing.');
  if(plan.updateKind==='hotfix' &&
      (plan.bannerIds?.length || plan.livestream || (state.livePromotions||[]).some(p=>p.planId===id)))
    return fail('Bugfix-only updates cannot include promotions or banners.');
  const entries = plan.contentKeys.map(key => state.releaseContent[key]);
  const scheduled = bannerSchedule(state, plan.bannerIds, plan.bannerOffsets, weekOf(state));
  if (scheduled === null) return fail('Publishing now would overlap another banner of the same type. Edit the release week or lineup.');
  // Run the same delivery against a private snapshot first. Missing or damaged
  // source records cannot leave a half-published bundle or partial rewards.
  const preview = clone(state);
  for (const entry of entries) if (!applyCompletedContent(preview, entry.jobKey, entry.job, { record: false })) return fail('A selected content item can no longer be delivered. Edit the plan to replace it.');
  const fixedIssueIds=[...plannedBugIds(plan)];
  const majorScope=majorScopeStatus(state,plan);
  const rewards=entries.reduce((total,entry)=>total+RELEASE_REWARDS[entry.type],0)+
    Math.min(20,fixedIssueIds.length*4);
  const type = entries.find(entry => !['patch', 'improvement'].includes(entry.type))?.type || 'patch';
  const selected=new Set(plan.contentKeys);
  const technology=(state.updates||[]).filter(row=>row.technology?.length && selected.has('u:'+row.id))
    .flatMap(row=>row.technology);
  const previousTechnology=technology.length?shippedTechnology(state):[];
  const upgrades=(state.updates||[]).filter(row=>selected.has('u:'+row.id) && !row.done)
    .map(row=>aspectFeature(row.featureId)).filter(Boolean);
  const delivered = [];
  for (const entry of entries) {
    delivered.push(applyCompletedContent(state, entry.jobKey, entry.job, { record: false }));
    if (!entry.jobKey.startsWith('r:')) delete state.jobs[entry.jobKey];
    if (entry.updateId) state.updates.find(update => update.id === entry.updateId).releasePending = false;
    entry.publishedPlanId = id; entry.publishedWeek = weekOf(state);
  }
  // Regular +1 improvements are applied first. Price and score each new
  // feature once, even when the player reorders the package or reloads QA.
  const gains=applyAspectFeatures(state,upgrades);
  // Content, aspect quality, selected stage designs, roster quality and QA
  // determine one capped gain per publication (not per individual job).
  const polish = Number.isSafeInteger(plan.createdWeek) && Number.isSafeInteger(plan.minimumReleaseWeek) ?
    releasePolish(state, plan, plan.targetWeek) : null;
  const currentTechnology=technology.length?shippedTechnology(state):[];
  const effect=incrementalImpact(previousTechnology,currentTechnology);
  const beforePlayers=state.mau;
  if(effect.reach)state.mau=technologyAudience(state.mau,previousTechnology,currentTechnology);
  const reception = releaseSatisfaction(state, plan, entries, effect.satisfaction);
  state.sat = Math.max(0, Math.min(100, Number((state.sat + reception.gain).toFixed(2))));
  state.updateBoost = Math.max(state.updateBoost || 0, reception.potential);
  // The history ledger stores at most 300 characters per note. Keep the whole
  // 1,200-character editor value by splitting it into bounded ledger entries.
  const notes = plan.notes.trim() ? plan.notes.match(/[\s\S]{1,300}/g) : delivered.map(item => item.name);
  if(technology.length){
    const details=technologySummary(technology).match(/[\s\S]{1,300}/g);
    notes.splice(Math.min(notes.length,12-details.length),0,...details);
  }
  const release = recordRelease(state, { key: 'plan:' + id, type, name: plan.name, notes,
    updateKind: plan.updateKind || undefined,
    ...(plan.updateKind === 'major' ? { versionBump: plan.versionBump || 'minor' } : {}),
    planId: id, contentKeys: [...plan.contentKeys], researchPoints: rewards,
    ...(polish ? { polishScore: polish.score } : {}),
    fixedIssueIds, ...(majorScope.required ? {
      majorFeatureCount:majorScope.counts.features,
      reviewPenalty:majorScope.reviewPenalty
    } : {}) });
  if(upgrades.length)release.aspectFeatureGains=gains;
  plan.satisfactionGain = reception.gain;
  plan.satisfactionFactors = reception.factors;
  if(majorScope.required){
    plan.majorFeatureCount=majorScope.counts.features;
    plan.reviewPenalty=majorScope.reviewPenalty;
  }
  plan.fixedIssueIds=[...fixedIssueIds];
  if (polish) {
    plan.polishScore = polish.score;
    plan.recommendedWeeks = polish.recommendedWeeks;
  }
  release.satisfactionGain = reception.gain;
  release.satisfactionFactors = { ...reception.factors };
  if (polish) {
    release.polishScore = polish.score;
    release.polishSalesMultiplier = polish.salesMultiplier;
  }
  if (plan.livestream === true) {
    // Live audience/hype are delivered at the scheduled Watch premiere,
    // not a second time when the update publishes.
    release.livestream = true;
    release.livestreamViewers = plan.livestreamViewers || 0;
  }
  publishPlanEndgame(state,plan,release);
  clearManagerBanners(state,plan.id);
  plan.status = 'published'; plan.publishedDay = dayOf(state); plan.publishedWeek = weekOf(state);
  delete plan.autoPublishError;
  plan.version = release.version; plan.releaseId = release.id; plan.researchPoints = rewards;
  plan.contents=delivered.map(item=>({type:item.type,name:item.name,key:item.key}));
  for(const issueId of fixedIssueIds)delete state.jobs?.[bugKey(issueId)];
  if (Array.isArray(state.ui?.bugFixCandidates))
    state.ui.bugFixCandidates = state.ui.bugFixCandidates.filter(id => !fixedIssueIds.includes(id));
  for (const proposal of scheduled) state.bans.find(banner => banner.id === proposal.id).s = proposal.s;
  openReleaseAudience(state,plan,release,beforePlayers);
  // A saved publication snapshot preserves original CEO objectives and
  // publication-day outcomes. Historic releases remain read-only and are never
  // assigned invented CEO approvals.
  plan.executiveReview=compileExecutiveReleaseReview(state,plan,true);
  // Delivery, reviews and launch-day reception use the work just shipped.
  // Apply maintenance once per published version, never per item, forecast
  // or save migration. Old undated plans have no measured polish.
  if (polish) {
    release.aspectQualityLoss=aspectQualityLoss(polish.score);
    for (const [key] of ASP) {
      const quality=state.q?.[key];
      if (Number.isFinite(quality))
        state.q[key]=Math.max(0,Number((quality-release.aspectQualityLoss).toFixed(2)));
    }
  }
  recordManagementDecision(state, { kind: 'release-outcome', planId: plan.id,
    summary: 'Published ' + plan.name,
    details: { releaseId: release.id, publishedWeek: plan.publishedWeek,
      satisfactionGain: plan.satisfactionGain || 0 } });
  return { ok: true, plan, release };
}

// One week before every committed release date, unfinished production or QA
// requires an explicit, unavoidable two-week extension acknowledgement.
// This is a pure check shared by the UI, time gate and saved-game recovery.
function releaseDeadlineDecision(state) {
  if (state?.ph !== 3) return null;
  const week = weekOf(state);
  for (const plan of plansOf(state)) {
    if (!activePlan(plan) || !positive(plan.targetWeek) ||
        !hasPackagedScope(plan) || week < plan.targetWeek - 1) continue;
    const readiness = releaseReadiness(state, plan);
    if (readiness.qaPassed) continue;
    const count = (plan.delayCount || 0) + 1;
    return { kind: 'release-extension', area: 'releases', planId: plan.id,
      week, count, oldWeek: plan.targetWeek, newWeek: plan.targetWeek + 2,
      satisfactionPenalty: 3 * count,
      message: 'Version ' + plan.name + ' has unfinished production or Release QA. ' +
        'A mandatory two-week extension and player satisfaction penalty must be acknowledged.' };
  }
  return null;
}
function acknowledgeReleaseDelay(state, id) {
  const decision = releaseDeadlineDecision(state);
  if (!decision || decision.planId !== id) return fail('No unfinished release requires a delay.');
  const plan = planOf(state, id);
  if (!positive(decision.newWeek)) return fail('The release calendar cannot be extended further.');
  const previousWeek = plan.targetWeek, nextWeek = decision.newWeek;
  if (!positive(plan.originalTargetWeek)) plan.originalTargetWeek = previousWeek;
  plan.targetWeek = nextWeek;
  plan.delayCount = decision.count;
  plan.lastDelayWeek = decision.week;
  plan.delayPenaltyTotal = Number(((plan.delayPenaltyTotal || 0) +
    decision.satisfactionPenalty).toFixed(2));
  plan.autoPublish = true;
  delete plan.autoPublishError;
  state.sat = Number(Math.max(0, Math.min(100,
    (Number.isFinite(state.sat) ? state.sat : 65) - decision.satisfactionPenalty)).toFixed(2));
  // Move only this version's linked schedules: keep their relative offsets.
  for (const update of state.updates || []) {
    if (update.type === 'event' && plan.contentKeys.includes('u:' + update.id) &&
        positive(update.eventStartWeek) && update.eventStartWeek >= previousWeek)
      update.eventStartWeek += 2;
  }
  for (const banner of state.bans || []) {
    if (plan.bannerIds?.includes(banner.id) && positive(banner.s) &&
        !finite(banner.startedDay)) banner.s += 2;
  }
  // Shift this release's scheduled, unplayed livestream to the week before
  // its new release date. An already-premiered stream remains in the archive.
  moveLivestreamForDelay(state, plan.id, nextWeek);
  automaticSocialPost(state, 'release', 'release-delay:' + plan.id + ':' + decision.count,
    'Official update: ' + plan.name + ' has been delayed from Week ' + previousWeek +
    ' to Week ' + nextWeek + ' for additional development and testing. ' +
    'We apologize for the wait. The update will automatically release in Week ' + nextWeek + ' after final QA and release setup are complete.',
    'release', -1);
  return {ok:true, plan, penalty:decision.satisfactionPenalty,
    previousWeek, nextWeek, count:plan.delayCount};
}

// Automatic publication never fabricates production or QA completion. Delayed
// versions keep their new release week even if final QA passes earlier.
function processScheduledReleases(state) {
  if (state?.ph !== 3) return [];
  const published = [];
  for (const plan of plansOf(state)) {
    if (!activePlan(plan) || plan.autoPublish !== true ||
        !positive(plan.targetWeek)) continue;
    const delayed = positive(plan.delayCount);
    if (weekOf(state) < plan.targetWeek) {
      // Do not hold work unnecessarily: delayed QA may still start before the week.
      if (delayed) {
        const early = releaseReadiness(state, plan);
        if (early.contentReady && !early.qaPassed && early.qa.status === 'idle')
          startReleaseQA(state, plan.id);
      }
      continue;
    }
    if (releaseDeadlineDecision(state)?.planId === plan.id) continue;
    let readiness = releaseReadiness(state, plan);
    if (delayed && readiness.contentReady && !readiness.qaPassed &&
        readiness.qa.status === 'idle') {
      startReleaseQA(state, plan.id);
      readiness = releaseReadiness(state, plan);
    }
    if (!readiness.qaPassed) {
      if (weekOf(state) >= plan.targetWeek)
        plan.autoPublishError = readiness.reason || 'Production or Release QA is still unfinished.';
      continue;
    }
    // Final QA is not permission to publish: the player must explicitly
    // choose banners and schedule every packaged event, including after delays.
    // Never replace an unanswered banner decision with "No banners".
    if (!readiness.bannersReady || !readiness.eventsReady || !positive(plan.targetWeek)) {
      plan.autoPublishError = readiness.reason || 'Finish banners and event scheduling before release.';
      continue;
    }
    // If a livestream became unaffordable during the delay, publication
    // proceeds without the optional promotional event.
    if (delayed && plan.livestream === true && !plan.livestreamHosted &&
        !videoForPlan(state,plan.id)?.premiered && livestreamQuote(state, true).cost > projectCash(state))
      plan.livestream = false;
    const result = publishReleasePlan(state, plan.id, {scheduled:true});
    if (result.ok) {
      published.push(result);
    } else {
      // Keep the plan queued and expose a repairable reason. Deduplicate
      // notices on subsequent ticks rather than spamming the message feed.
      const message = result.error || 'The scheduled release needs attention.';
      if (plan.autoPublishError !== message) plan.autoPublishError = message;
    }
  }
  return published;
}

function reconcileReleasePlanning(state) {
  for (const plan of plansOf(state)) {
    if (!activePlan(plan)) continue;
    const readiness = releaseReadiness(state, plan);
    if ((plan.qa?.status === 'running' || plan.qa?.status === 'passed') &&
        (!readiness.contentReady || !matchingQASignature(state, plan))) resetQA(state, plan);
  }
  return state;
}

function validReleasePlanningState(state) {
  if (!record(state)) return false;
  if (state.releasePlanningVersion !== undefined && state.releasePlanningVersion !== 1) return false;
  if (state.releasePlanId !== undefined && !integer(state.releasePlanId)) return false;
  if (state.releasePlans !== undefined && !Array.isArray(state.releasePlans) ||
      state.releaseContent !== undefined && !record(state.releaseContent)) return false;
  const plans = state.releasePlans || [], content = state.releaseContent || {};
  if (!plans.every(record)) return false;
  if (!unique(plans.map(plan => plan?.id))) return false;
  for (const plan of plans) {
    if (!record(plan) || !positive(plan.id) || typeof plan.name !== 'string' || !plan.name.trim() || plan.name.length > 80 ||
        typeof plan.notes !== 'string' || plan.notes.length > 1200 ||
        (plan.livestream !== undefined && typeof plan.livestream !== 'boolean') ||
        (plan.limitedRosterPolicy !== undefined &&
          (plan.limitedRosterPolicy !== 1 || plan.updateKind !== 'major')) ||
        !validFeaturePicks(plan,state) || !checkpointPlanValid(plan,state.d) ||
        (checkpointRequired(plan) && !checkpointReady(plan) &&
          (plan.status === 'published' || plan.status === 'qa' || plan.status === 'ready' ||
            plan.contentKeys?.length || plannedBugIds(plan).length || plan.endgameRotationId)) ||
        (plan.autoPublish !== undefined && typeof plan.autoPublish !== 'boolean') ||
        (plan.delayCount !== undefined && (!integer(plan.delayCount) || plan.delayCount > 10000)) ||
        (plan.originalTargetWeek !== undefined && !positive(plan.originalTargetWeek)) ||
        (plan.lastDelayWeek !== undefined && !positive(plan.lastDelayWeek)) ||
        (plan.delayPenaltyTotal !== undefined && (!finite(plan.delayPenaltyTotal) ||
          plan.delayPenaltyTotal < 0 || plan.delayPenaltyTotal > 200000000)) ||
        (plan.autoPublishError !== undefined && (typeof plan.autoPublishError !== 'string' ||
          plan.autoPublishError.length > 300)) ||
        (plan.bannerChoice !== undefined && plan.bannerChoice !== null && typeof plan.bannerChoice !== 'boolean') ||
        (plan.bannerChoice === false && plan.bannerIds?.length > 0) ||
        (plan.livestreamHosted !== undefined && typeof plan.livestreamHosted !== 'boolean') ||
        (plan.livestreamViewers !== undefined && !integer(plan.livestreamViewers)) ||
        (plan.satisfactionGain !== undefined && (!finite(plan.satisfactionGain) ||
          plan.satisfactionGain < -12 || plan.satisfactionGain > 8)) ||
        (plan.polishScore !== undefined && (!integer(plan.polishScore) || plan.polishScore > 100)) ||
        (plan.initialPolishScore !== undefined && (!integer(plan.initialPolishScore) ||
          plan.initialPolishScore < 8 || plan.initialPolishScore > 97)) ||
        (plan.polishWorkWeeks !== undefined && (!integer(plan.polishWorkWeeks) ||
          plan.polishWorkWeeks < 6 || plan.polishWorkWeeks > 52)) ||
        (plan.recommendedWeeks !== undefined && (!integer(plan.recommendedWeeks) || plan.recommendedWeeks < 6 || plan.recommendedWeeks > 52)) ||
        (plan.satisfactionFactors !== undefined && (!record(plan.satisfactionFactors) ||
          Object.keys(plan.satisfactionFactors).some(key =>
            !['content', 'aspects', 'decisions', 'roster', 'qa', 'variety', 'polish', 'patience', 'scope', 'bugs', 'technology'].includes(key) ||
            !finite(plan.satisfactionFactors[key]) || Math.abs(plan.satisfactionFactors[key]) > 12))) ||
        !['draft', 'qa', 'ready', 'published', 'cancelled'].includes(plan.status) ||
        (plan.updateKind !== undefined && plan.updateKind !== null && !['hotfix', 'major'].includes(plan.updateKind)) ||
        (plan.versionBump !== undefined &&
          (plan.updateKind !== 'major' || !['minor', 'major'].includes(plan.versionBump))) ||
        (plan.endgameRotationId !== undefined && (!positive(plan.endgameRotationId) ||
          endgameForPlan(state,plan)?.planId !== plan.id ||
          !['draft','live','archived','cancelled'].includes(endgameForPlan(state,plan)?.status) ||
          plan.status === 'cancelled' && endgameForPlan(state,plan)?.status !== 'cancelled' ||
          plan.status === 'published' && !['live','archived'].includes(endgameForPlan(state,plan)?.status) ||
          !['published','cancelled'].includes(plan.status) && endgameForPlan(state,plan)?.status !== 'draft')) ||
        (plan.bugFixIds!==undefined&&(!Array.isArray(plan.bugFixIds)||
          !plan.bugFixIds.every(positive)||!unique(plan.bugFixIds))) ||
        !Array.isArray(plan.contentKeys) ||
        (!plan.contentKeys.length && !plannedBugIds(plan).length && !plan.endgameRotationId && !(plan.updateKind &&
          (['draft','cancelled'].includes(plan.status) ||
            plan.status === 'published' && positive(plan.releaseId) &&
            typeof plan.version === 'string'))) ||
        !plan.contentKeys.every(validContentKey) || !unique(plan.contentKeys) ||
        !Array.isArray(plan.bannerIds) || !plan.bannerIds.every(positive) || !unique(plan.bannerIds) ||
        !record(plan.bannerOffsets) || !plan.bannerIds.every(id => integer(plan.bannerOffsets[id])) ||
        !(plan.targetWeek === null || positive(plan.targetWeek)) || !integer(plan.createdDay) ||
        !record(plan.qa) || !['idle', 'running', 'passed'].includes(plan.qa.status) ||
        !committedQA(plan) ||
        (plan.qa.qualityManaged !== undefined && typeof plan.qa.qualityManaged !== 'boolean') ||
        (plan.qa.status === 'passed' && (plan.qa.qualityManaged === true || plan.qa.quality) &&
          !qualityJobReady({ qualityManaged: true, qualityTest: plan.qa.quality })) ||
        (plan.qa.status !== 'idle' && typeof plan.qa.signature !== 'string')) return false;
    if (plan.flagshipRequired !== undefined &&
        (typeof plan.flagshipRequired !== 'boolean' ||
          plan.flagshipRequired && plan.updateKind!=='major')) return false;
    if (plan.marketingRequired !== undefined && typeof plan.marketingRequired !== 'boolean') return false;
    if (plan.bannerRequired !== undefined && typeof plan.bannerRequired !== 'boolean') return false;
    if (plan.createdWeek !== undefined && (!positive(plan.createdWeek) ||
        plan.createdWeek !== Math.floor(plan.createdDay / 7) + 1)) return false;
    if (plan.minimumReleaseWeek !== undefined && (!positive(plan.minimumReleaseWeek) ||
        !positive(plan.createdWeek) ||
        plan.minimumReleaseWeek !== plan.createdWeek + 6 ||
        !positive(plan.targetWeek) || plan.targetWeek < plan.minimumReleaseWeek ||
        plan.status !== 'published' && plan.targetWeek > plan.createdWeek + MAX_UPDATE_LEAD_WEEKS +
          2 * (plan.delayCount || 0))) return false;
    for (const key of ['editedDay', 'cancelledDay', 'publishedDay']) if (plan[key] !== undefined && !integer(plan[key])) return false;
    if (plan.publishedWeek !== undefined && !positive(plan.publishedWeek)) return false;
    if (!validFlagshipPackage(state,plan.id,plan.contentKeys) ||
        !validExecutiveReleaseReview(plan.executiveReview,plan,state) ||
        (plan.status==='published'&& !limitedRosterStatus(state,plan).ready)) return false;
    if(plan.updateKind==='hotfix' && activePlan(plan) &&
      plan.contentKeys.some(key => {
        const source=availableReleaseContent(state).find(item=>item.key===key);
        return source&&source.type!=='patch';
      })) return false;
    if(plan.reviewPenalty!==undefined &&
      (!integer(plan.reviewPenalty)||plan.reviewPenalty>16))return false;
    if(plan.majorFeatureCount!==undefined&&!integer(plan.majorFeatureCount))return false;
    if (activePlan(plan) && plans.some(other => other.id !== plan.id && activePlan(other) &&
      (plan.contentKeys.some(key => other.contentKeys?.includes(key)) || plan.bannerIds.some(id => other.bannerIds?.includes(id))))) return false;
  }
  for (const [key, entry] of Object.entries(content)) {
    if (!validContentKey(key) || !record(entry) || entry.key !== key || typeof entry.jobKey !== 'string' ||
        typeof entry.name !== 'string' || !Object.hasOwn(RELEASE_REWARDS, entry.type || '') || entry.type === 'launch' ||
        !finishedJob(entry.job) || entry.job.releaseManaged !== true || contentKey(entry.jobKey, entry.job) !== key ||
        !integer(entry.readyDay) || !positive(entry.readyWeek) ||
        (entry.publishedPlanId !== undefined && !positive(entry.publishedPlanId)) ||
        (entry.publishedWeek !== undefined && !positive(entry.publishedWeek))) return false;
    if (entry.itemId !== undefined && !positive(entry.itemId) || entry.updateId !== undefined && !positive(entry.updateId)) return false;
  }
  return true;
}

export { hasPackagedScope,setMajorCheckpointTarget,confirmMajorCheckpointPlan,
  cosmeticTargetAvailable, cosmeticPackageDependencies,
  availableReleaseContent, previewReleaseVersion, releaseReadiness, saveReleasePlan, createUpdatePlan, pendingReleasePlan, canCommissionForRelease,
  bannerChoiceOf, setReleaseBannerChoice, setReleaseBannerLinked, setReleaseLivestream,
  toggleReleaseBugFix,
  cancelReleasePlan, startReleaseQA, completeReleaseQA, completeReleaseContent, publishReleasePlan,
  processScheduledReleases, releaseDeadlineDecision, acknowledgeReleaseDelay,
  migrateReleasePlanning, reconcileReleasePlanning, validReleasePlanningState };
