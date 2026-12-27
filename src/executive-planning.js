import { guidedStudio } from './tutorial-model.js';
import { MAX_UPDATE_LEAD_WEEKS, releasePolish } from './update-timing.js';
import { validLaunchMarketing, launchMarketingCost } from './launch-marketing.js';
import { DEPARTMENTS } from './organization-model.js';
import { projectCash } from './company-resources.js';
import { featureSelectionQuote, packagedFeatures, liveFeatureLimit } from './live-feature-plan.js';
import { launchQuote, selectedLaunchFeatures, maxLaunchFeatures, launchTarget, validLaunchFeatures } from './launch-features.js';
import { validGoals } from './proposal-goals.js';
// A single CEO-owned planning contract for founder studios and future managers.
// Drafts and reports are pure previews. Explicit CEO approval may commission
// manager-owned scope only with the relevant delegated production permissions.
import { staffPayroll } from './studio-staff.js';
import { weeklyBenefitsCost } from './hr-careers.js';
import { recordManagementDecision } from './management-legacy.js';
import { gameConceptStatus } from './game-concept.js';
import { managerPlanningAdvice, managerProposalDraft, managerPlanningDraft, validManagerProposal } from './manager-proposals.js';
import { commissionApprovedScope, proposeFourStar } from './manager-release-commission.js';
import { requiresFlagshipEvent } from './release-scope.js';
import { pairedRelease, validPairTargets, pairTargetError } from './release-roster-policy.js';

const STRATEGIES = Object.freeze({
  balanced: 'Balanced growth', gameplay: 'Gameplay innovation',
  roster: 'Characters & weapons', audience: 'Player engagement'
});
const QUALITY_POLICIES = Object.freeze({
  balanced: 'Balanced quality', polish: 'High polish', speed: 'Timely delivery'
});
const WORKFORCE_POLICIES = Object.freeze({
  sustainable: 'Sustainable workload', flexible: 'Flexible overtime',
  ambitious: 'Production-first'
});
const TARGETS = Object.freeze({
  features: { label: 'Features', max: liveFeatureLimit },
  patches: { label: 'Quality patches', max: 12 },
  characters: { label: '5★ Characters', max: 8 },
  weapons: { label: '5★ Weapons', max: 8 },
  events: { label: 'Events', max: 18 },
  improvements: { label: 'Improvements', max: 8 }
});
const MAX_BUDGET = 1000000000;
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const integer = n => Number.isSafeInteger(n) && n >= 0;
const positive = n => integer(n) && n > 0;
const dayOf = state => integer(state?.d) ? state.d : 0;
const weekOf = state => Math.floor(dayOf(state) / 7) + 1;
const clone = o => JSON.parse(JSON.stringify(o));
const active = plan => ['draft', 'qa', 'ready'].includes(plan?.status);
const round = n => Math.round(Number.isFinite(n) ? n : 0);
const defaultBudget = state => Math.min(MAX_BUDGET, Math.max(50000, round((projectCash(state) || 0) * .65)));
function defaultDirectives(state, kind = 'launch', plan = null) {
  const hotfix = plan?.updateKind === 'hotfix';
  const majorSeries = plan?.updateKind === 'major' && plan?.versionBump === 'major';
  return { strategy: 'balanced', quality: 'balanced', workforce: 'sustainable',
    budget: defaultBudget(state), notes: '',
    ...(kind==='live'?{rosterExtras:{characters4:false,weapons4:false}}:{launchBanners:{limited:0,weapon:0}}),
    targets: kind === 'launch' ?
      { features: 0, patches: 0, characters: 3, weapons: 3, events: 0, improvements: 0 } :
      hotfix ? { features: 0, patches: 1, characters: 0, weapons: 0, events: 0, improvements: 0 } :
      majorSeries ? { features: 5, patches: 0, characters: 2, weapons: 2, events: 7, improvements: 0 } :
      // The guided update teaches one pair and a flagship. Its research
      // allowance covers those two unlocks and no optional feature.
      { features: guidedStudio(state)?0:1, patches: 0, characters: 1, weapons: 1, events: 1, improvements: 0 } };
}
function validDirectives(d, launch=false) {
  return object(d) && validGoals(d.goals) && Object.hasOwn(STRATEGIES, d.strategy) &&
    Object.hasOwn(QUALITY_POLICIES, d.quality) &&
    Object.hasOwn(WORKFORCE_POLICIES, d.workforce) &&
    (d.launchBanners===undefined || launch && object(d.launchBanners) &&
      ['limited','weapon'].every(key=>integer(d.launchBanners[key]) && d.launchBanners[key]<=2)) &&
    (d.launchMarketing===undefined || launch && validLaunchMarketing(d.launchMarketing)) &&
    positive(d.budget) && d.budget <= MAX_BUDGET &&
    typeof d.notes === 'string' && d.notes.length <= 240 &&
    (d.rosterExtras===undefined ||
      (object(d.rosterExtras) &&
       Object.keys(d.rosterExtras).length===2 &&
       typeof d.rosterExtras.characters4==='boolean' &&
       typeof d.rosterExtras.weapons4==='boolean')) &&
    object(d.targets) && Object.keys(d.targets).length === Object.keys(TARGETS).length &&
    Object.entries(TARGETS).every(([key, definition]) =>
      integer(d.targets[key]) && d.targets[key] <= (launch && key==='features'?maxLaunchFeatures:definition.max));
}
function validApproval(value, state, { allowLegacy = false } = {}) {
  if (!object(value) || value.version !== 1 ||
      !['draft', 'revision', 'approved', ...(allowLegacy ? ['legacy'] : [])].includes(value.status) ||
      !integer(value.revision) || value.revision > 10000 ||
      !validDirectives(value.directives,allowLegacy) || !validManagerProposal(value.managerPlan)) return false;
  // Old approvals have no meeting. The directives remain the only copy of scope.
  if (value.pitch !== undefined && (!Array.isArray(value.pitch) ||
      value.pitch.length !== DEPARTMENTS.length ||
      !DEPARTMENTS.every(dept=>value.pitch.some(entry=>entry?.id===dept.id &&
        typeof entry.edited==='boolean' && (entry.speaker===null ||
          (typeof entry.speaker==='string' && entry.speaker.length<=120))))))return false;
  if (value.retiredRosterCost !== undefined && !integer(value.retiredRosterCost)) return false;
  if (value.awaitingFramework !== undefined && typeof value.awaitingFramework!=='boolean') return false;
  if (value.approvedDay !== null && value.approvedDay !== undefined &&
      (!integer(value.approvedDay) || value.approvedDay > dayOf(state))) return false;
  if (value.approvedRevision !== null && value.approvedRevision !== undefined &&
      (!integer(value.approvedRevision) || value.approvedRevision > value.revision)) return false;
  if (value.approvedReport !== null && value.approvedReport !== undefined &&
      (!object(value.approvedReport) ||
       JSON.stringify(value.approvedReport).length > 16000 ||
       value.approvedReport.version !== 1)) return false;
  if (value.status === 'approved' &&
      (value.approvedDay === null || value.approvedDay === undefined ||
       value.approvedRevision !== value.revision || !object(value.approvedReport))) return false;
  return true;
}
function validExecutivePlanningState(state) {
  if (state?.executivePlanning === undefined) return true;
  const p = state.executivePlanning;
  if (!object(p) || p.version !== 1 || !validApproval(p.launch, state, { allowLegacy: true }) || !validGoals(p.launch.directives.goals,null))
    return false;
  return (state.releasePlans || []).every(plan =>
    plan.executive === undefined || (validApproval(plan.executive, state) && validGoals(plan.executive.directives.goals,plan)));
}
function initApproval(state, kind = 'launch', plan = null) {
  const defaults=defaultDirectives(state,kind,plan);
  const managerDraft=managerPlanningDraft(state,defaults,plan);
  return { version: 1, status: 'draft', revision: 0,
    directives: managerDraft?.directives || defaults,
    managerPlan: managerDraft?.proposal || null,
    approvedDay: null, approvedRevision: null, approvedReport: null };
}
function initializeNewExecutivePlanning(state) {
  if (!state?.g || state.ph !== 0 || state.executivePlanning !== undefined) return false;
  state.executivePlanning = { version: 1, launch: initApproval(state) };
  return true;
}
function migrateExecutivePlanning(state) {
  if (!object(state)) return state;
  if (state.executivePlanning === undefined) {
    const old = initApproval(state);
    old.status = 'legacy'; // Do not block historic in-progress / pre-launch saves.
    state.executivePlanning = { version: 1, launch: old };
  }
  // Prior release plans lack an executive field: they are grandfathered.
  // Do not backfill an approval and pretend the CEO chose a strategy.
  return state;
}
function initialLiveApproval(state, plan) {
  const approval=initApproval(state,'live',plan);
  proposeFourStar(state,plan,approval);
  // New manager-led projects arrive with proposals already submitted. Zero-
  // manager studios keep the same founder-driven planning workflow.
  return approval;
}
function authorizationFor(state, plan = null) {
  return plan ? plan.executive || null : state?.executivePlanning?.launch || null;
}
function isExecutiveAuthorized(state, plan = null) {
  const auth = authorizationFor(state, plan);
  return !auth || auth.status === 'legacy' || auth.status === 'approved';
}
function needsExecutiveApproval(state) {
  if (state?.ph !== 3) return null;
  return (state.releasePlans || []).find(plan =>
    active(plan) && plan.executive && !isExecutiveAuthorized(state, plan)) || null;
}
function investmentForLaunch(state) {
  const quote=launchQuote(state);
  return quote.count ? quote.cost : null;
}
function workforceForecast(state) {
  const staff = state?.staff?.employees || [];
  const wellbeing = state?.employeeWellbeing?.employees || {};
  const mean = field => staff.length ?
    round(staff.reduce((sum, employee) => sum +
      (Number.isFinite(wellbeing[employee.id]?.[field]) ? wellbeing[employee.id][field] :
        field === 'fatigue' ? 10 : 70), 0) / staff.length) : 0;
  return { staff: staff.length, happiness: mean('happiness'), fatigue: mean('fatigue'),
    weeklyPayroll: staffPayroll(state) + weeklyBenefitsCost(state) };
}
function manualPlanningReport(state, plan = null) {
  const week = weekOf(state), auth = authorizationFor(state, plan);
  const directives = auth?.directives || defaultDirectives(state, plan ? 'live' : 'launch', plan);
  const workforce = workforceForecast(state);
  const management = managerPlanningAdvice(state, directives, plan);
  management.proposal=auth?.managerPlan ? clone(auth.managerPlan) : null;
  const managers = management.sections.filter(section => section.owner === 'manager').length;
  const mode = managers ? 'mixed' : 'manual';
  if (plan) {
    const included = (plan.contentKeys || []).map(key => {
      const content = state?.releaseContent?.[key] || (key.startsWith('u:') ?
        state.updates?.find(row=>'u:'+row.id===key) : null);
      return { key, name: content?.name || content?.job?.lb || key,
        kind: content?.type || 'unknown' };
    });
    const leadWeeks = positive(plan.targetWeek) ? Math.max(0, plan.targetWeek - week) : null;
    return { version: 1, mode, kind: 'live', planId: plan.id,
      name: plan.name || 'Update', createdWeek: plan.createdWeek || week,
      targetWeek: plan.targetWeek || null, proposedBy: 'ceo', management, directives: clone(directives),
      workforce, financial: { cash: round(projectCash(state)), budget: directives.budget,
        weeklyPayroll: workforce.weeklyPayroll, leadWeeks,
        illustrativePayroll: leadWeeks === null ? null : workforce.weeklyPayroll * leadWeeks },
      sections: { development: included, bugFixIds: [...(plan.bugFixIds || [])],
        marketing: [], qa: [], operations: [], hr: [], finance: [] },
      approvals: { status: auth?.status || 'legacy', revision: auth?.revision || 0 },
      readyToApprove: !!auth && !isExecutiveAuthorized(state, plan) &&
        (plan.status === 'draft' || auth.status === 'revision'),
      status: 'planning-preview' };
  }
  const quote=launchQuote(state);
  const cost=quote.count ? quote.cost : null;
  const marketingCost=launchMarketingCost(directives);
  const total=cost+marketingCost;
  const scope=clone(directives);
  scope.targets={...scope.targets,features:quote.count,patches:0,improvements:0};
  if(management.proposal)
    management.proposal.entries=management.proposal.entries.filter(row=>launchTarget(row.key));
  const ready = !!state?.g && state.ph === 0 && cost !== null &&
    !(directives.launchBanners?.weapon>directives.targets.weapons) &&
    gameConceptStatus(state).ready && validLaunchFeatures(state) && projectCash(state) >= total &&
    total <= directives.budget;
  return { version: 1, mode, kind: 'launch', planId: null,
    name: state?.g?.n || 'Original game', createdWeek: week,
    targetWeek: state?.lw || null, proposedBy: 'ceo', management, directives: scope,
    workforce, financial: { cash: round(projectCash(state)), budget: directives.budget,
      plannedInvestment: cost, marketingCost, workPoints:quote.work, launchPoints:quote.points,
      withinBudget: cost === null ? null : total <= directives.budget,
      weeklyPayroll: workforce.weeklyPayroll },
    sections: { features:[...selectedLaunchFeatures(state)], technology:[...(state.launchTechnology||[])], development: Object.entries(state?.inv || {}).map(([key, value]) =>
      ({ key, level: value })), bugFixIds: [],
      marketing: scope.launchMarketing ? [scope.launchMarketing] : [], qa: [], operations: [], hr: [], finance: [] },
    approvals: { status: auth?.status || 'legacy', revision: auth?.revision || 0 },
    readyToApprove: ready && !!auth && !isExecutiveAuthorized(state),
    status: 'planning-preview' };
}
function collectManagerProposals(state, planId = null) {
  const plan=planId===null?null:(state?.releasePlans||[])
    .find(item=>item.id===planId && active(item));
  if (planId!==null && !plan) return {ok:false,error:'This update is no longer available.'};
  if (plan && (state.ph!==3 || plan.status!=='draft') ||
      !plan && (state.ph!==0 || !state.g))
    return {ok:false,error:'Manager proposals can only be requested during planning.'};
  const approval=authorizationFor(state,plan);
  if (!approval || approval.status==='legacy' || approval.status==='approved')
    return {ok:false,error:'This brief is not open for manager proposals.'};
  if (approval.managerPlan)
    return {ok:false,error:'The managers already submitted this planning proposal.'};
  const draft=managerPlanningDraft(state,approval.directives,plan);
  if (!draft) return {ok:false,error:'No available department manager has a proposal.'};
  // This explicit action is for older in-progress drafts without an initial
  // manager snapshot; it is not a repeatable additive recommendation.
  approval.managerPlan=draft.proposal;
  if(!approval.pitch)approval.directives=clone(draft.directives);
  approval.revision+=1;
  return {ok:true,proposal:draft.proposal,plan};
}
// If the CEO hires a first manager while a project is still in planning,
// manager-authored parameters become available automatically. Never replace
// an already submitted or approved CEO brief.
function primeManagerPlanningAfterAppointment(state) {
  const plans=(state?.releasePlans||[]).filter(plan=>plan.status==='draft');
  const candidates=[];
  if (state?.ph===0 && state?.executivePlanning?.launch)
    candidates.push({auth:state.executivePlanning.launch,plan:null});
  if (state?.ph===3)
    candidates.push(...plans.map(plan=>({auth:plan.executive,plan})));
  for (const {auth,plan} of candidates) {
    if (!auth || auth.status==='approved' || auth.status==='legacy' || auth.managerPlan) continue;
    const draft=managerPlanningDraft(state,auth.directives,plan);
    if (!draft) continue;
    auth.managerPlan=draft.proposal;
    if(!auth.pitch)auth.directives=clone(draft.directives);
    auth.revision+=1;
  }
}
function decideManagerProposal(state,planId,department,key,decision) {
  if (!['accepted','kept'].includes(decision))
    return {ok:false,error:'Choose to use the proposal or keep the current plan.'};
  const plan=planId===null?null:(state?.releasePlans||[])
    .find(item=>item.id===planId && active(item));
  if (planId!==null && !plan) return {ok:false,error:'This update is no longer available.'};
  if (plan && (state.ph!==3 || plan.status!=='draft') ||
      !plan && (state.ph!==0 || !state.g))
    return {ok:false,error:'Manager proposals are locked outside planning.'};
  const approval=authorizationFor(state,plan);
  if (!approval || approval.status==='legacy' || approval.status==='approved')
    return {ok:false,error:'The production brief is not open for changes.'};
  const entry=approval.managerPlan?.entries?.find(item=>
    item.department===department && item.key===key);
  if (!entry) return {ok:false,error:'This manager did not submit that proposal.'};
  if (entry.decision!=='pending')
    return {ok:false,error:'This proposal has already been reviewed; it cannot be applied again.'};
  const before=approval.directives.targets[key];
  const chosen = decision==='accepted' ? entry.recommended : entry.baseline;
  // Signature weapons are derived from the limited-character count. A manager
  // recommendation for a new update may change the pair count, not one side.
  if (pairedRelease(plan) && key==='weapons')
    return {ok:false,error:'Signature weapon quantity follows the limited-character target.'};
  if (before!==chosen) {
    const directives={...approval.directives,targets:{...approval.directives.targets,
      [key]:chosen, ...(pairedRelease(plan)&&key==='characters'?{weapons:chosen}:{})}};
    const changed=saveExecutiveDirectives(state,directives,planId);
    if (!changed.ok) return changed;
  }
  // The decision is tied to the original submitted value, not a freshly
  // recalculated "current + 1". Replays are rejected before any mutation.
  entry.decision=decision;
  recordManagementDecision(state,{kind:'manager-feedback',planId:plan?.id||null,
    summary:(decision==='accepted'?'Accepted ':'Declined ')+entry.managerName+
      ' proposal for '+key,
    details:{department,target:key,value:entry.recommended,
      baseline:entry.baseline,decision:decision==='accepted'?'accept':'reject',
      managerId:entry.managerId,strategy:approval.directives.strategy}});
  return {ok:true,entry,changed:before!==chosen,
    plan,approval};
}
// The pitch date can be corrected until the first commitment. A revision
// cannot move a production deadline, evade a delay or detach a booking.
export function draftWeekRange(state,plan) {
  if(!plan?.minimumReleaseWeek || plan.status!=='draft' || plan.executive?.status!=='draft' ||
    plan.executive.approvedReport || plan.delayCount || plan.contentKeys.length || plan.bugFixIds?.length ||
    plan.endgameRotationId || plan.livestream || plan.bannerIds?.length)return null;
  return {min:Math.max(plan.minimumReleaseWeek,weekOf(state)),max:plan.createdWeek+MAX_UPDATE_LEAD_WEEKS};
}

export function updateTargetError(plan,targets) {
  if(plan?.executive?.pitch && plan.versionBump==='major' && (targets.features<5 || targets.events<7))
    return 'Major updates need at least 5 features and 7 events, including one flagship.';
  return '';
}

function saveExecutiveDirectives(state, data, planId = null, versionName, releaseWeek) {
  const plan = planId === null ? null :
    (state?.releasePlans || []).find(row => row.id === planId && active(row));
  if (planId !== null && !plan) return { ok: false, error: 'This update is not available.' };
  if (planId === null && (!state?.g || state.ph !== 0))
    return { ok: false, error: 'Launch directives are locked after production begins.' };
  const auth = authorizationFor(state, plan);
  if (!auth || auth.status === 'legacy')
    return { ok: false, error: 'This older plan follows its original production workflow.' };
  if (plan && plan.status !== 'draft')
    return { ok: false, error: 'Production directives are locked after release QA begins.' };
  if (versionName!==undefined && (!plan || typeof versionName!=='string' ||
      !versionName.trim() || versionName.trim().length>80))
    return {ok:false,error:'Enter a version name of 1–80 characters.'};
  if (!validDirectives(data,!plan) || !validGoals(data.goals,plan)) return { ok: false, error: 'Review the strategy, budget and targets.' };
  // Preserve the saved directive shape without generating new standalone jobs.
  if(data.targets.improvements)data={...data,targets:{...data.targets,improvements:0}};
  const targetError=updateTargetError(plan,data.targets);
  if(targetError)return {ok:false,error:targetError};
  const reschedule=releaseWeek!==undefined && releaseWeek!==plan?.targetWeek;
  if(reschedule){
    const range=draftWeekRange(state,plan);
    if(!range)return {ok:false,error:'The release week is locked after approval.'};
    if(!positive(releaseWeek) || releaseWeek<range.min || releaseWeek>range.max)
      return {ok:false,error:'Choose week '+range.min+' through '+range.max+'.'};
  }
  if(plan?.featurePicks?.length && data.targets.features < plan.featurePicks.length+packagedFeatures(state,plan).length)
    return {ok:false,error:'Remove selected items in Features before reducing this target.'};
  if (!validPairTargets(plan,data.targets))
    return {ok:false,error:pairTargetError};
  if (requiresFlagshipEvent(plan) && data.targets.events < 1)
    return {ok:false,error:'Every feature or major update needs one flagship event. Include at least one event.'};
  if (plan?.flagshipRequired===true &&
      (data.targets.characters<1||data.targets.weapons<1))
    return {ok:false,error:'Every update needs at least one 5★ character and one 5★ weapon (the character\'s signature counts).'};
  if (plan?.updateKind === 'hotfix' &&
      (data.targets.features || data.targets.characters || data.targets.weapons ||
       data.targets.events))
    return { ok: false, error: 'Bug-fix-only plans cannot request features, roster or events.' };
  if (plan?.updateKind==='hotfix' && (data.rosterExtras?.characters4 ||
      data.rosterExtras?.weapons4))
    return {ok:false,error:'Hotfixes cannot add characters or weapons.'};
  const renamed=versionName!==undefined && plan.name!==versionName.trim();
  const changed = reschedule || renamed || JSON.stringify(data) !== JSON.stringify(auth.directives);
  if (!changed) return { ok: true, changed: false, plan, approval: auth };
  if(reschedule){
    plan.targetWeek=releaseWeek;
    plan.initialPolishScore=releasePolish(state,plan).baseScore;
  }
  if(renamed)plan.name=versionName.trim();
  auth.directives = clone(data);
  auth.revision += 1;
  if (auth.status === 'approved') auth.status = 'revision';
  return { ok: true, changed: true, plan, approval: auth };
}
function requestExecutiveRevision(state, planId = null) {
  const plan = planId == null ? null :
    (state?.releasePlans || []).find(row => row.id === planId && active(row));
  const auth = authorizationFor(state, plan);
  if (!auth || auth.status === 'legacy' || plan && plan.status !== 'draft')
    return { ok: false, error: 'This production proposal is not available for revision.' };
  if (planId !== null && !plan) return { ok: false, error: 'Unknown production proposal.' };
  if (planId === null && state.ph !== 0)
    return { ok: false, error: 'Launch production has already begun.' };
  if (auth.status === 'approved') {
    auth.status = 'revision';
    auth.revision += 1;
  }
  return { ok: true, approval: auth };
}
// Reopen the CEO Brief without cancelling the release shell, deleting jobs,
// changing its date or touching cash. This is only possible during planning;
// once QA begins the release has progressed beyond the approval hand-off.
function returnReleaseToCEOBrief(state, planId) {
  const plan=(state?.releasePlans || []).find(row=>row.id===planId);
  if (state?.ph!==3 || !plan || plan.status!=='draft')
    return {ok:false,error:'Only a draft update can return to CEO Brief before release QA begins.'};
  const auth=authorizationFor(state,plan);
  if (!auth || auth.status==='legacy')
    return {ok:false,error:'This update uses the original planning workflow.'};
  if (auth.status==='approved') {
    const reopened=requestExecutiveRevision(state,planId);
    if (!reopened.ok) return reopened;
  } else if (!['draft','revision'].includes(auth.status)) {
    return {ok:false,error:'This update is not available for CEO planning.'};
  }
  return {ok:true,plan,approval:auth};
}
function markExecutiveScopeAmendment(state, plan) {
  const auth = authorizationFor(state, plan);
  if (!auth || auth.status === 'legacy') return false;
  if (auth.status === 'approved') auth.status = 'revision';
  auth.revision += 1;
  return true;
}
function approvalSummary(report) {
  return { version: 1, mode: report.mode, kind: report.kind,
    planId: report.planId, name: report.name.slice(0, 80),
    targetWeek: report.targetWeek, directives: clone(report.directives),
    management: clone(report.management),
    workforce: clone(report.workforce), financial: clone(report.financial),
    sections: clone(report.sections), recordedWeek: report.createdWeek };
}
function approveExecutivePlan(state, planId = null) {
  const plan = planId == null ? null : (state?.releasePlans || []).find(row => row.id === planId);
  if (planId !== null && (!plan || !active(plan)))
    return { ok: false, error: 'This release is no longer in planning.' };
  const auth = authorizationFor(state, plan);
  if (!auth || auth.status === 'legacy' || auth.status === 'approved')
    return { ok: false, error: 'This proposal does not need another executive approval.' };
  if (plan ? state.ph !== 3 || plan.status !== 'draft' :
      state.ph !== 0 || !state.g)
    return { ok: false, error: 'This proposal is locked by its production phase.' };
  const report = manualPlanningReport(state, plan);
  if (!plan) {
    if (auth.directives.launchBanners?.weapon>auth.directives.targets.weapons)
      return {ok:false,error:'Include one 5★ weapon for each Limited weapon banner.'};
    if (!report.readyToApprove)
      return { ok: false, error: 'Choose a game concept and launch features within the CEO budget and available cash.' };
  } else {
    if(plan.featurePicks?.length) {
      const quote=featureSelectionQuote(state,plan);
      if(quote.error)return {ok:false,error:quote.error};
    }
    if (!positive(plan.targetWeek) || plan.targetWeek < weekOf(state) ||
        !validDirectives(auth.directives))
      return { ok: false, error: 'Set a valid release date and CEO directives before approval.' };
    const targetError=updateTargetError(plan,auth.directives.targets);
    if(targetError)return {ok:false,error:targetError};
    if (!validPairTargets(plan,auth.directives.targets))
      return {ok:false,error:pairTargetError};
    if (!Object.values(auth.directives.targets).some(n => n > 0) &&
        !(plan.bugFixIds || []).length && !(plan.contentKeys || []).length)
      return { ok: false, error: 'Choose at least one intended content priority.' };
    if (requiresFlagshipEvent(plan) && auth.directives.targets.events<1)
      return {ok:false,error:'Every feature or major update needs a flagship event.'};
    if (plan.flagshipRequired===true &&
        (auth.directives.targets.characters<1||auth.directives.targets.weapons<1))
      return {ok:false,error:'Add at least one 5★ character and its 5★ signature weapon.'};
    if (plan.updateKind === 'hotfix' &&
        (auth.directives.targets.features || auth.directives.targets.characters ||
          auth.directives.targets.weapons || auth.directives.targets.events ||
          auth.directives.targets.improvements ||
          auth.directives.rosterExtras?.characters4 ||
          auth.directives.rosterExtras?.weapons4))
      return { ok: false, error: 'Bug-fix plans can target quality patches and bug fixes only.' };
    if (auth.directives.rosterExtras?.characters4 &&
        auth.directives.targets.characters<1 ||
        auth.directives.rosterExtras?.weapons4 &&
        auth.directives.targets.weapons<1)
      return {ok:false,error:'Optional 4★ characters and weapons require their 5★ counterparts.'};
  }
  if(!plan)auth.directives.targets={...report.directives.targets};
  // Approval resolves the consolidated proposal once, including any values
  // the CEO saved in the proposal table.
  for (const entry of auth.managerPlan?.entries || []) {
    if (entry.decision === 'pending')
      entry.decision = auth.directives.targets[entry.key] === entry.recommended ?
        'accepted' : 'kept';
  }
  // Commit the CEO decision first, then commission only manager-owned
  // departments with explicit permission. The handoff is staged on a private
  // clone and cannot leave partially spent funds or an invalid package.
  const previousStatus=auth.status;
  auth.status='approved';
  const delegated=plan ? commissionApprovedScope(state,plan) : {ok:true,spent:0,gaps:[]};
  if(!delegated.ok){
    auth.status=previousStatus;
    return {ok:false,error:'Department production could not be prepared: '+delegated.error};
  }
  const snapshot = approvalSummary(manualPlanningReport(state,plan));
  auth.approvedRevision = auth.revision;
  auth.approvedDay = dayOf(state);
  auth.approvedReport = snapshot;
  recordManagementDecision(state, { kind: plan ? 'update-approval' : 'launch-approval',
    planId: plan?.id || null,
    summary: (plan ? 'Approved production brief for ' : 'Approved original production plan for ') + report.name,
    details: { strategy: auth.directives.strategy, quality: auth.directives.quality,
      workforce: auth.directives.workforce, budget: auth.directives.budget,
      targets: Object.entries(auth.directives.targets).map(([key, value]) => key + ':' + value),
      revision: auth.revision } });
  return { ok: true, plan, approval: auth, report: snapshot, delegated };
}
export { STRATEGIES, QUALITY_POLICIES, WORKFORCE_POLICIES, TARGETS,
  defaultDirectives, validDirectives, initApproval, initializeNewExecutivePlanning,
  migrateExecutivePlanning, validExecutivePlanningState, validApproval,
  initialLiveApproval, authorizationFor, isExecutiveAuthorized,
  needsExecutiveApproval, investmentForLaunch, manualPlanningReport,
  collectManagerProposals, decideManagerProposal, primeManagerPlanningAfterAppointment,
  saveExecutiveDirectives, requestExecutiveRevision, returnReleaseToCEOBrief, markExecutiveScopeAmendment,
  approveExecutivePlan };
