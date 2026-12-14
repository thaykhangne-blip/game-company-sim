// Deterministic, side-effect-free planning advice. Only verified player decisions
// count as preferences; forced deadline choices and absent old-save history do not.
import { DEPARTMENTS, managerHeadFor } from './organization-model.js';
import { managementCoverage } from './department-managers.js';
import { recordManagementDecision } from './management-legacy.js';

const TARGET_OWNERS = Object.freeze({
  features: 'development', patches: 'qa', characters: 'development',
  weapons: 'development', events: 'operations', improvements: 'development'
});
const MAX_TARGET = {features:16,patches:12,characters:8,weapons:8,events:18,improvements:8};
const adviceFor = (state, departmentId, directives, plan) => {
  const head = managerHeadFor(state,departmentId);
  const cover = managementCoverage(state,departmentId);
  const targets = Object.keys(MAX_TARGET).filter(key => TARGET_OWNERS[key] === departmentId);
  const history = (state?.managementLegacy?.entries || []).filter(entry =>
    entry.actor === 'ceo' && ['update-approval','launch-approval','manager-feedback'].includes(entry.kind));
  const completed = (state?.releasePlans || []).filter(item =>
    item.status === 'published' && Number.isFinite(item.satisfactionGain) &&
    item.executive?.approvedReport?.directives?.targets);
  const weighted = {};
  for (const key of targets) {
    const current = directives.targets[key] || 0;
    let confidence = 0, sum = 0, total = 0;
    for (const entry of history.slice(-40)) {
      if (entry.kind === 'manager-feedback' && entry.details?.department !== departmentId) continue;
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
      if (plan?.id === result.id || result.satisfactionGain <= 0) continue;
      const value = result.executive.approvedReport.directives.targets[key];
      if (!Number.isSafeInteger(value)) continue;
      const weight = result.satisfactionGain >= 5 ? 2 : 1;
      sum += value * weight; total += weight; confidence++;
    }
    const historical = total ? Math.round(sum/total) : null;
    // Direct CEO scope is authoritative: advice must never quietly increase
    // an explicit zero or replace a nonzero directive with a learned preference.
    const recommendation = current;
    weighted[key] = {key, current, suggested:recommendation, alternative:historical === null ?
      null : Math.min(MAX_TARGET[key],historical), confidence:
      confidence >= 4 ? 'supported' : confidence ? 'limited' : 'low',
      evidence:confidence, explanation:historical === null ?
        'No relevant explicit decisions or successful releases are recorded.' :
        'Historical pattern: ' + historical + '. Current CEO directive takes precedence.'};
  }
  const dept = DEPARTMENTS.find(dept => dept.id === departmentId);
  const p = head?.profile;
  return {id:departmentId,name:dept?.name || departmentId,
    owner:cover.available ? 'manager' : 'ceo',
    managerId:cover.available ? head.employee.id : null,
    managerName:cover.available ? head.employee.name : null,
    available:cover.available,reason:cover.reason,
    capabilities:p ? {leadership:p.leadership,management:p.management,expertise:p.expertise} : null,
    targets:weighted};
};
function managerPlanningAdvice(state,directives,plan=null) {
  return {version:1,sections:DEPARTMENTS.map(dept =>
    adviceFor(state,dept.id,directives,plan))};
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
  if (value !== null && value !== quote.alternative && value !== quote.suggested)
    return {ok:false,error:'Recommendation has changed. Review the current report.'};
  if (!quote) return {ok:false,error:'Recommendation no longer available.'};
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
export { TARGET_OWNERS, managerPlanningAdvice, managerTargetFeedback };
