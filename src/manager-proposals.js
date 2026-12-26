import { projectCash } from './company-resources.js';
import { launchTarget } from './launch-features.js';
// Deterministic, side-effect-free planning advice. Only verified player decisions
// count as preferences; forced deadline choices and absent old-save history do not.
import { DEPARTMENTS, managerHeadFor, departmentRoster } from './organization-model.js';
import { managementCoverage } from './department-managers.js';
import { recordManagementDecision } from './management-legacy.js';
import { MAX_LIMITED_PAIRS, pairedRelease } from './release-roster-policy.js';

const TARGET_OWNERS = Object.freeze({
  features: 'development', patches: 'qa', characters: 'development',
  weapons: 'development', events: 'operations', improvements: 'development'
});
const MAX_TARGET = {features:16,patches:12,characters:8,weapons:8,events:18,improvements:8};
const adviceFor = (state, departmentId, directives, plan) => {
  const head = managerHeadFor(state,departmentId);
  const cover = managementCoverage(state,departmentId);
  const team = departmentRoster(state).find(row => row.id === departmentId)?.employees || [];
  const availableStaff = team.filter(employee => {
    const leave = state?.employeeWellbeing?.employees?.[employee.id]?.leave;
    const week = Math.floor(Math.max(0,state?.d || 0)/7)+1;
    return !employee.training && state?.employeeWellbeing?.employees?.[employee.id]?.noticeUntilWeek == null &&
      !(leave && leave.startWeek <= week && week <= leave.endWeek);
  });
  const targets = Object.keys(MAX_TARGET).filter(key => TARGET_OWNERS[key] === departmentId &&
    (plan || state.ph===3 || (launchTarget(key) && key!=='features')));
  // Launch and Major quotas would inflate Feature pitches. Keep feedback
  // without a saved plan for compatibility with older management histories.
  const sameSeries = item => !plan || !item?.versionBump || item.versionBump === plan.versionBump;
  const history = (state?.managementLegacy?.entries || []).filter(entry => {
    if (entry.actor !== 'ceo') return false;
    if (entry.kind === 'launch-approval') return !plan;
    return ['update-approval','manager-feedback'].includes(entry.kind) &&
      sameSeries(state?.releasePlans?.find(row => row.id === entry.planId));
  });
  const completed = (state?.releasePlans || []).filter(item =>
    item.status === 'published' && sameSeries(item) && Number.isFinite(item.satisfactionGain) &&
    item.executive?.approvedReport?.directives?.targets);
  const weighted = {};
  for (const key of targets) {
    const current = directives.targets[key] || 0;
    const max = pairedRelease(plan) && ['characters','weapons'].includes(key) ?
      MAX_LIMITED_PAIRS : MAX_TARGET[key];
    let confidence = 0, sum = 0, total = 0;
    for (const entry of history.slice(-40)) {
      if (entry.kind === 'manager-feedback' && entry.details?.department !== departmentId) continue;
      if (entry.details?.strategy && entry.details.strategy !== directives.strategy) continue;
      let approved = entry.details?.targets;
      if (Array.isArray(approved)) approved = Object.fromEntries(approved
        .map(token => String(token).split(':')).filter(([name,value]) =>
          Object.hasOwn(MAX_TARGET,name) && /^\d+$/.test(value)).map(([name,value]) => [name,Number(value)]));
      if (entry.kind === 'manager-feedback') {
        approved = entry.details?.target === key && Number.isSafeInteger(entry.details?.value) ?
          {[key]:entry.details.value} : null;
      }
      if (!approved || !Number.isSafeInteger(approved[key])) continue;
      const impact = entry.kind === 'manager-feedback' ?
        entry.details?.decision === 'reject' ? 0 : 2 : 1;
      if (!impact) continue;
      sum += approved[key] * impact; total += impact; confidence++;
    }
    for (const result of completed.slice(-16)) {
      if (plan?.id === result.id || result.satisfactionGain <= 0 ||
          result.executive?.approvedReport?.directives?.strategy !== directives.strategy) continue;
      const value = result.executive.approvedReport.directives.targets[key];
      if (!Number.isSafeInteger(value)) continue;
      const weight = result.satisfactionGain >= 5 ? 2 : 1;
      sum += value * weight; total += weight; confidence++;
    }
    const historical = total ? Math.round(sum/total) : null;
    // Alternative options are only suggestions. The current directive stays
    // untouched unless the CEO explicitly adopts an amendment.
    const qualifiedStaff = availableStaff.filter(employee =>
      ({features:['des','eng'],patches:['tester'],characters:['des','art'],
        weapons:['des','art'],events:['ops'],improvements:['des','eng']})[key]?.includes(employee.role));
    const qualified = qualifiedStaff.length > 0;
    const fatigue = qualified ? qualifiedStaff.reduce((sum,employee) =>
      sum + (state?.employeeWellbeing?.employees?.[employee.id]?.fatigue ?? 10),0) / qualifiedStaff.length : 0;
    const strategyFit =
      directives.strategy === 'balanced' && ['features','patches','events'].includes(key) ||
      directives.strategy === 'gameplay' && key === 'features' ||
      directives.strategy === 'roster' && ['characters','weapons'].includes(key) ||
      directives.strategy === 'audience' && key === 'events' ||
      directives.quality === 'polish' && ['patches','improvements'].includes(key);
    const hasBudgetHeadroom = projectCash(state) >= Math.max(20000, (state?.staff?.employees?.length || 0) * 3500);
    const majorMinimums = plan?.updateKind === 'major' ?
      (plan.versionBump === 'major' ?
        {features:5,characters:2,weapons:2,events:7} : {events:1}) : {};
    const forbidden = plan?.updateKind === 'hotfix' && key !== 'patches';
    const minimum = majorMinimums[key] || 0;
    // Do not blindly replay a prosperous update's scope while the project
    // has less runway or its specialists are exhausted/unavailable. Preserve
    // mandatory minimums and the CEO's ability to manually choose more.
    const canExpandScope = qualified && hasBudgetHeadroom && fatigue <= 55;
    const historyCeiling = canExpandScope ? max : Math.min(max,Math.max(minimum,current));
    const historicalValue = historical === null ? null :
      Math.max(minimum,Math.min(historyCeiling,historical));
    const heuristic = strategyFit && canExpandScope && !forbidden ?
      Math.max(minimum,Math.min(max,current + 1)) : null;
    const alternative = forbidden || pairedRelease(plan) && key==='weapons' ? null :
      historicalValue !== null && historicalValue !== current ?
      historicalValue : heuristic !== current ? heuristic : null;
    const source = historicalValue !== null && historicalValue !== current ?
      'Recorded matching-strategy CEO choices and successful releases' :
      alternative !== null ? 'Directive-led staffing estimate' : 'CEO directive';
    weighted[key] = {key, current, suggested:current, alternative,
      source, confidence:confidence >= 4 ? 'supported' : confidence ? 'limited' : 'low',
      evidence:confidence, explanation:!canExpandScope && (historical > current || strategyFit) ?
        (!qualified ? 'No available specialist for additional scope.' :
          !hasBudgetHeadroom ? 'Project cash is tight; retain existing scope and protect available runway.' :
          'Specialists are fatigued; retain existing scope and prioritize recovery.') :
        historical === null ?
        (alternative === null ? 'No relevant prior decisions or suitable workforce evidence.' :
          'Provisional option based on available staff and the current CEO strategy.') :
        'Past matching-strategy choice: ' + historical +
        '. The current CEO directive remains authoritative.'};

  }
  const dept = DEPARTMENTS.find(dept => dept.id === departmentId);
  const p = head?.profile;
  return {id:departmentId,name:dept?.name || departmentId,
    owner:cover.available ? 'manager' : 'ceo',
    managerId:cover.available ? head.employee.id : null,
    managerName:cover.available ? head.employee.name : null,
    available:cover.available,reason:cover.reason,
    workforce:{assigned:team.length,available:availableStaff.length},
    capabilities:p ? {leadership:p.leadership,management:p.management,expertise:p.expertise} : null,
    targets:weighted};
};
function managerPlanningAdvice(state,directives,plan=null) {
  return {version:1,sections:DEPARTMENTS.map(dept =>
    adviceFor(state,dept.id,directives,plan))};
}
// A proposal is created only at explicit planning boundaries. Never recompute
// the "+1" heuristic from a target that was just accepted: this immutable
// baseline is what the CEO reviews and decisions refer to across save/reload.
function managerProposalDraft(state,directives,plan=null) {
  const advice=managerPlanningAdvice(state,directives,plan);
  const entries=advice.sections.filter(section=>section.owner==='manager')
    .flatMap(section=>Object.values(section.targets).filter(item=>
      Number.isSafeInteger(item.alternative) && item.alternative!==item.current &&
      item.alternative>=0 && item.alternative<=MAX_TARGET[item.key]).map(item=>({
      department:section.id,key:item.key,managerId:section.managerId,
      managerName:section.managerName,baseline:item.current,
      recommended:item.alternative,source:item.source,
      confidence:item.confidence,explanation:item.explanation,
      decision:'pending'
    })));
  return entries.length ? {version:1,entries} : null;
}
// Managers submit a complete, fixed planning proposal, not a sequence of
// additive suggestions. Earlier *approved* CEO choices guide policies; each
// scope recommendation is calculated once against the original baseline.
function managerPlanningDraft(state, directives, plan = null) {
  const coverage = managerPlanningAdvice(state, directives, plan).sections;
  if (!coverage.some(section => section.owner === 'manager')) return null;
  const proposed = JSON.parse(JSON.stringify(directives));
  const history = (state?.managementLegacy?.entries || []).filter(entry =>
    entry.actor === 'ceo' && ['update-approval','launch-approval'].includes(entry.kind));
  const last = history.at(-1)?.details;
  if (last) {
    if (['balanced','gameplay','roster','audience'].includes(last.strategy))
      proposed.strategy = last.strategy;
    if (['balanced','polish','speed'].includes(last.quality))
      proposed.quality = last.quality;
    if (['sustainable','flexible','ambitious'].includes(last.workforce))
      proposed.workforce = last.workforce;
    // Keep the historical spending preference proportional to today's cash.
    const previous = (state?.releasePlans || []).slice().reverse().find(row =>
      row.status === 'published' && row.executive?.approvedReport?.directives?.budget);
    const oldBudget = previous?.executive.approvedReport.directives.budget;
    const oldCash = previous?.executive.approvedReport.financial?.cash;
    if (Number.isFinite(oldBudget) && oldBudget > 0 &&
        Number.isFinite(oldCash) && oldCash > 0) {
      const share = Math.max(.35, Math.min(.85, oldBudget / oldCash));
      proposed.budget = Math.max(1, Math.min(1000000000,
        Math.round(projectCash(state) * share)));
    }
  }
  const wellbeing = state?.employeeWellbeing?.employees || {};
  const staff = state?.staff?.employees || [];
  const fatigue = staff.length ? staff.reduce((sum, employee) =>
    sum + (Number.isFinite(wellbeing[employee.id]?.fatigue) ?
      wellbeing[employee.id].fatigue : 10), 0) / staff.length : 0;
  if (fatigue > 55) proposed.workforce = 'sustainable';
  // A manager must not propose spending cash reserved for another game.
  // This is a draft ceiling only; CEO approval still validates actual costs.
  if (state.otherGame || state.studioResources)
    proposed.budget = Math.max(1, Math.min(proposed.budget, Math.floor(projectCash(state))));

  const lastRelease = (state?.releasePlans || []).slice().reverse().find(row =>
    row.status === 'published' && Number.isFinite(row.satisfactionGain));
  if (lastRelease?.satisfactionGain < 0) proposed.quality = 'polish';
  // QA-only updates are never allowed to acquire other content targets.
  const quote = managerProposalDraft(state, proposed, plan);
  for (const entry of quote?.entries || []) proposed.targets[entry.key] = entry.recommended;
  if(pairedRelease(plan))
    proposed.targets.weapons=proposed.targets.characters;
  if(plan?.updateKind==='major')
    proposed.targets.events=Math.max(1,proposed.targets.events||0);
  return {directives:proposed, proposal:quote || {version:1,entries:[]}};
}

function validManagerProposal(value) {
  if (value===null || value===undefined) return true;
  if (!value || value.version!==1 || !Array.isArray(value.entries) ||
      value.entries.length>Object.keys(MAX_TARGET).length)
    return false;
  const keys=new Set();
  return value.entries.every(item=>{
    const name=item?.department+':'+item?.key;
    if (keys.has(name)) return false;
    keys.add(name);
    return TARGET_OWNERS[item?.key]===item?.department &&
      Number.isSafeInteger(item.baseline) && item.baseline>=0 &&
      Number.isSafeInteger(item.recommended) && item.recommended>=0 &&
      item.recommended<=MAX_TARGET[item.key] && item.baseline<=MAX_TARGET[item.key] &&
      item.recommended!==item.baseline &&
      Number.isSafeInteger(item.managerId) && item.managerId>0 &&
      typeof item.managerName==='string' && item.managerName.length<=100 &&
      typeof item.source==='string' && item.source.length<=160 &&
      typeof item.confidence==='string' && item.confidence.length<=30 &&
      typeof item.explanation==='string' && item.explanation.length<=260 &&
      ['pending','accepted','kept'].includes(item.decision);
  });
}
function managerTargetFeedback(state,planId,departmentId,key,decision,value=null) {
  if (!['accept','reject'].includes(decision) || TARGET_OWNERS[key] !== departmentId)
    return {ok:false,error:'Choose a valid planning recommendation.'};
  const plan = planId === null ? null :
    (state?.releasePlans || []).find(item => item.id === planId &&
      item.status === 'draft');
  if (planId !== null && !plan) return {ok:false,error:'This project is no longer in planning.'};
  if (planId === null && state.ph !== 0)
    return {ok:false,error:'Launch planning is closed.'};
  const approval = plan ? plan.executive : state.executivePlanning?.launch;
  if (!approval || approval.status === 'legacy' || !approval.directives)
    return {ok:false,error:'This project uses an older manual approval workflow.'};
  const section = adviceFor(state,departmentId,approval.directives,plan);
  if (!section.available) return {ok:false,error:'No manager is available for this recommendation.'};
  const quote = section.targets[key];
  if (!quote) return {ok:false,error:'Recommendation no longer available.'};
  if (value !== null && value !== quote.alternative && value !== quote.suggested)
    return {ok:false,error:'Recommendation has changed. Review the current report.'};
  // Feedback records only an explicit CEO judgement. It does not spend funds,
  // schedule content, or bypass original production/QA authorization.
  const recorded = recordManagementDecision(state,{kind:'manager-feedback',
    planId:plan?.id || null,
    summary:(decision === 'accept' ? 'Accepted ' : 'Rejected ') +
      section.managerName + ' planning recommendation for ' + key,
    details:{department:departmentId,target:key,value:value ?? quote.suggested,
      decision,managerId:section.managerId,strategy:approval.directives.strategy}});
  return recorded ? {ok:true,decision,section,key} :
    {ok:false,error:'Unable to record executive feedback.'};
}
export { TARGET_OWNERS, managerPlanningAdvice, managerProposalDraft,
  managerPlanningDraft, validManagerProposal, managerTargetFeedback };
