import { runtime } from './state.js';
import { esc, $f, $ } from './utils.js';
import { modal, R, hud } from './ui.js';
import { beginProd, missing, invSet, planCost } from './development.js';
import { gameConceptStatus } from './game-concept.js';
import { recordManagementDecision } from './management-legacy.js';
import { majorScopeStatus } from './release-scope.js';
import { managerPlanningAdvice, managerTargetFeedback } from './manager-proposals.js';
import {
  STRATEGIES, QUALITY_POLICIES, WORKFORCE_POLICIES, TARGETS,
  manualPlanningReport, authorizationFor, isExecutiveAuthorized,
  saveExecutiveDirectives, requestExecutiveRevision, approveExecutivePlan
} from './executive-planning.js';

const currentPlan = state => (state?.releasePlans || []).find(plan =>
  ['draft','qa','ready'].includes(plan.status)) || null;
const planId = plan => plan?.id ?? null;
const detail = (label, text) => '<div><span class="mu">' + esc(label) +
  '</span><strong>' + esc(String(text)) + '</strong></div>';
const money = number => $f(Math.round(number || 0));
const planCall = (fn, plan) => fn + '(' + (plan ? plan.id : 'null') + ')';
function selectField(id, label, choices, value) {
  return '<label class="config-field" for="' + id + '"><span>' + esc(label) +
    '</span><select id="' + id + '">' +
    Object.entries(choices).map(([key, name]) =>
      '<option value="' + esc(key) + '"' + (value === key ? ' selected' : '') +
      '>' + esc(name) + '</option>').join('') + '</select></label>';
}
function field(id, label, value, min = 0, max = 12) {
  return '<label class="config-field" for="' + id + '"><span>' + esc(label) +
    '</span><input type="number" id="' + id + '" value="' + value +
    '" min="' + min + '" max="' + max + '" step="1"></label>';
}
function executiveReportView(report, { compact = false } = {}) {
  const target = report.targetWeek ? 'Week ' + report.targetWeek : 'No date';
  const budget = money(report.financial.budget);
  const spend = report.kind === 'launch' ?
    'Initial investment ' + (report.financial.plannedInvestment === null ?
      'not finalized' : money(report.financial.plannedInvestment)) :
    report.financial.leadWeeks == null ? 'Target release date required' :
      report.financial.leadWeeks + ' weeks of production · Estimated payroll ' +
      money(report.financial.illustrativePayroll);
  const content = report.sections.development || [];
  const cap = compact ? 8 : 20;
  const targets = Object.entries(report.directives.targets)
    .filter(([, count]) => count > 0).map(([key, count]) => key + ': ' + count).join(' · ') || 'None selected';
  const flags = report.kind === 'launch' && report.financial.withinBudget === false ?
    '<p class="bad" role="status">The launch investment exceeds the CEO planning budget. Increase the budget or reduce investments.</p>' : '';
  return '<section class="executive-report" data-executive-report="' + report.kind +
    '"><div class="workspace-header"><h4>Executive Planning Report</h4>' +
    '<span class="research-status">' + esc(report.approvals.status) + '</span></div>' +
    '<div class="m workspace-stats">' + detail('Project', report.name) +
    detail('Release target', target) + detail('CEO budget', budget) +
    detail('Available cash', money(report.financial.cash)) + '</div>' +
    '<p class="mu">' + esc(spend) + '</p>' +
    '<p><b>Strategic direction:</b> ' + esc(STRATEGIES[report.directives.strategy]) +
    ' · ' + esc(QUALITY_POLICIES[report.directives.quality]) +
    ' · ' + esc(WORKFORCE_POLICIES[report.directives.workforce]) + '</p>' +
    '<p><b>Planned content:</b> ' + esc(targets) + '</p>' +
    (report.directives.notes ? '<p><b>CEO instructions:</b> ' +
      esc(report.directives.notes) + '</p>' : '') +
    '<p><b>Staffing:</b> ' + report.workforce.staff + ' employees · Average happiness ' +
    report.workforce.happiness + '/100 · Fatigue ' + report.workforce.fatigue +
    '/100 · Weekly payroll and benefits ' + money(report.workforce.weeklyPayroll) + '</p>' +
    (compact ? '<p class="mu">Department ownership and manager recommendations are available in the project CEO Brief.</p>' : '<div class="workspace-grid executive-manager-grid">' +
    (report.management?.sections || []).map(section => {
      const owned = Object.values(section.targets || {});
      return '<article class="config-frame"><div class="workspace-header"><h4>' +
        esc(section.name) + '</h4><span class="research-status">' +
        esc(section.owner === 'manager' ? section.managerName : 'CEO') +
        '</span></div><p class="mu">' + esc(section.reason) + '</p>' +
        (section.owner === 'manager' ? '<p class="mu">Leadership ' +
          section.capabilities.leadership + '/5 · Management ' +
          section.capabilities.management + '/5 · Domain expertise ' +
          section.capabilities.expertise + '/5</p>' : '') +
        '<p class="mu">Available staff ' + section.workforce.available + '/' + section.workforce.assigned + '</p>' +
        owned.map(item => '<div class="manager-target-review">'<b>' + esc(item.key) +
          ': ' + item.current + '</b><small>' + esc(item.confidence) +
          ' confidence · ' + esc(item.source) + ' · ' + esc(item.explanation) + '</small>' +
          (section.owner === 'manager' && report.approvals.status !== 'approved' ?
            '<div class="workspace-actions">' +
            '<button type="button" class="bt" onclick="respondManagerAdvice(' +
            (report.planId ?? 'null') + ',\'' + section.id + '\',\'' +
            item.key + '\',\'accept\')">Keep CEO target</button>' +
            (item.alternative != null && item.alternative !== item.current ?
              '<button type="button" class="bt" onclick="applyManagerAlternative(' +
              (report.planId ?? 'null') + ',\'' + section.id + '\',\'' +
              item.key + '\')">Consider proposal ' + item.alternative +
              '</button>' : '') +
            '<button type="button" class="bt" onclick="respondManagerAdvice(' +
            (report.planId ?? 'null') + ',\'' + section.id + '\',\'' +
            item.key + '\',\'reject\')">Reject</button></div>' : '') +
          '</div>').join('') + '</article>';
    }).join('') + '</div>') +
    (content.length ? '<details class="config-frame" data-detail-key="executive:scope"><summary>Current production decisions (' +
      content.length + ')</summary><ul>' + content.slice(0, cap).map(item =>
        '<li>' + esc(item.name || item.key) + (item.level !== undefined ?
          ' · investment level ' + item.level : '') + '</li>').join('') +
      (content.length > cap ? '<li>+' + (content.length - cap) +
        ' more decisions in the department plan</li>' : '') + '</ul></details>' : '') +
    (report.sections.bugFixIds.length ?
      '<p class="mu">Bug fixes in package: ' + report.sections.bugFixIds.length + '</p>' : '') +
    flags + '</section>';
}
function directivesForm(state, plan = null) {
  const authorization = authorizationFor(state, plan);
  if (!authorization || authorization.status === 'legacy') return '';
  const directives = authorization.directives;
  const locked = plan ? plan.status !== 'draft' : state.ph !== 0;
  const tag = plan ? 'live' : 'launch';
  return '<section class="c workspace-panel" data-ceo-directives="' + tag +
    '"><div class="workspace-header"><h3>1. CEO Directives</h3><span class="research-status">' +
    (locked ? 'Locked during production/QA' :
      authorization.status === 'approved' ? 'Approved' : 'Planning') +
    '</span></div>' +
    '<p class="mu">Set priorities for this update. Future department managers will use these directives when recommending smaller choices.</p>' +
    (locked ? '<p>Strategy: ' + esc(STRATEGIES[directives.strategy]) +
      ' · Budget ' + money(directives.budget) + '</p>' : '<div class="workspace-grid">' +
      selectField('ceo-strategy','Strategy', STRATEGIES,directives.strategy) +
      selectField('ceo-quality','Quality priority',QUALITY_POLICIES,directives.quality) +
      selectField('ceo-workforce','Workforce policy',WORKFORCE_POLICIES,directives.workforce) +
      field('ceo-budget','Planning budget ($)',directives.budget,1,1000000000) +
      '</div><h4>Target production scope</h4><div class="workspace-grid">' +
      Object.entries(TARGETS).map(([key,definition]) =>
        field('ceo-target-'+key, definition.label,
          directives.targets[key],0,definition.max)).join('') + '</div>' +
      '<label class="config-field" for="ceo-notes"><span>Instructions to departments</span>' +
      '<textarea id="ceo-notes" maxlength="240" rows="3">' +
      esc(directives.notes) + '</textarea></label>' +
      '<div class="workspace-actions"><button type="button" class="bt on" onclick="' +
      planCall('saveCEODirectives',plan) + '">Save directives</button></div>') +
    '</section>';
}
function executiveReviewControls(state, plan = null) {
  const authorization = authorizationFor(state, plan);
  const report = manualPlanningReport(state, plan);
  if (!authorization || authorization.status === 'legacy') return '';
  const reviewable = plan ? plan.status === 'draft' : state.ph === 0;
  const approved = isExecutiveAuthorized(state, plan);
  const major = plan?.versionBump === 'major' ?
    majorScopeStatus(state,plan) : null;
  return '<section class="c workspace-panel" data-ceo-approval="' +
    (plan ? plan.id : 'launch') + '">' +
    '<div class="workspace-header"><h3>2. Executive Review & Approval</h3><span class="research-status">' +
    (approved ? 'Approved' : authorization.status === 'revision' ?
      'Amendment required' : 'Awaiting CEO') + '</span></div>' +
    (major?.required ? '<p class="mu">Major-version content must also satisfy ' +
      major.requirements.length + ' existing release requirements before QA. ' +
      'Executive approval does not bypass those rules.</p>' : '') +
    executiveReportView(report) +
    (approved ? '<p class="ok">The CEO has approved this production brief. ' +
      'Existing QA and release milestones remain required.</p>' +
      (reviewable ? '<button type="button" class="bt" onclick="' +
        planCall('requestCEORevision', plan) + '">Request revision</button>' : '') :
      '<div class="workspace-actions"><button type="button" class="bt on" onclick="' +
        planCall('approveCEOReport', plan) + '"' +
      (report.readyToApprove && reviewable ? '' : ' disabled') +
      '>Approve ' + (plan ? 'production brief' : 'launch plan') +
      '</button><button type="button" class="bt" onclick="' +
        planCall('requestCEORevision', plan) +
      '">Review details</button></div>') +
    '<p class="mu">Authorization does not spend money or commission work. ' +
      'A revised production package must be reviewed again. QA, banner, event and release setup follow their existing steps.</p></section>';
}
function executiveWorkspace(state) {
  const plan = currentPlan(state);
  const auth = authorizationFor(state,plan);
  const out = (state?.ui?.executiveError ?
    '<p class="bad" role="alert" data-executive-error>' +
      esc(state.ui.executiveError) + '</p>' : '') +
    (state?.ui?.executiveMessage ? '<p class="ok" role="status">' +
      esc(state.ui.executiveMessage) + '</p>' : '');
  if (state.ph === 3 && !plan)
    return '<section class="c workspace-panel"><h3>Executive Planning</h3>' +
      '<p class="mu">There is no active update. Create one from CEO Office to open its dedicated project tab.</p>' +
      '<button class="bt" onclick="selectTab(\'ceo\')">Go to CEO Office</button></section>' + out;
  if (!auth || auth.status === 'legacy')
    return '<section class="c workspace-panel"><h3>Executive Planning</h3>' +
      '<p class="mu">This project uses the original manual workflow. New updates created from v0.16 onward use CEO approvals.</p></section>' + out;
  return out + directivesForm(state,plan) + executiveReviewControls(state,plan);
}
function status(result, success) {
  runtime.S.ui ||= {};
  runtime.S.ui.executiveError = result?.ok ? '' : result?.error || 'Unable to save executive decision.';
  runtime.S.ui.executiveMessage = result?.ok ? success : '';
  R();hud();
  return result?.ok === true;
}
function readDirectives() {
  const auth = authorizationFor(runtime.S, currentPlan(runtime.S));
  if (!auth) return null;
  return {
    strategy: $('#ceo-strategy')?.value, quality: $('#ceo-quality')?.value,
    workforce: $('#ceo-workforce')?.value, budget: Number($('#ceo-budget')?.value),
    notes: $('#ceo-notes')?.value || '',
    targets: Object.fromEntries(Object.keys(TARGETS).map(key =>
      [key, Number($('#ceo-target-'+key)?.value)]))
  };
}
function saveCEODirectives(id = null) {
  const state = runtime.S, data = readDirectives();
  const result = saveExecutiveDirectives(state, data, id);
  return status(result,result.changed ?
    'CEO directives saved. Review the consolidated report for authorization.' :
    'Directives are unchanged.');
}
function requestCEORevision(id = null) {
  const result = requestExecutiveRevision(runtime.S,id);
  return status(result,'Executive revision opened. Update the directives and approve the report.');
}
function approveCEOReport(id = null) {
  const result = approveExecutivePlan(runtime.S,id);
  return status(result,id === null ?
    'Launch plan approved. Continue to your Launch-a-Game Overview to begin production.' :
    'Production brief approved. Department work may begin within the existing game rules.');
}
function respondManagerAdvice(id, department, key, decision) {
  const result = managerTargetFeedback(runtime.S,id,department,key,decision);
  return status(result,result.ok ? 'CEO feedback recorded for future manager advice.' : '');
}
function applyManagerAlternative(id, department, key) {
  const state=runtime.S;
  const plan=id === null ? null : (state.releasePlans || []).find(row => row.id === id && row.status === 'draft');
  const auth=authorizationFor(state,plan);
  if (!auth || (id !== null && !plan))
    return status({ok:false,error:'Planning report is no longer available.'},'');
  const suggestion=managerPlanningAdvice(state,auth.directives,plan).sections
    .find(section => section.id === department)?.targets?.[key];
  if (suggestion?.alternative == null)
    return status({ok:false,error:'No alternative scope proposal is currently available.'},'');
  const proposal={...auth.directives,targets:{...auth.directives.targets,
    [key]:suggestion.alternative}};
  const update=saveExecutiveDirectives(state,proposal,id);
  if (!update.ok) return status(update,'');
  const feedback=managerTargetFeedback(state,id,department,key,'accept',suggestion.alternative);
  return status(feedback,feedback.ok ?
    'CEO adopted the manager scope proposal. Review and reapprove the amended production brief.' : '');
}
function openLaunchExecutiveReview() {
  const state = runtime.S;
  if (state.ph !== 0 || !state.g || !gameConceptStatus(state).ready ||
      missing().length || !invSet() || state.cash < planCost())
    return false;
  const authorization = authorizationFor(state);
  if (authorization?.status !== 'legacy' && authorization?.status !== 'approved') {
    const report = manualPlanningReport(state);
    if (!report.readyToApprove) {
      state.ui ||= {};
      state.ui.executiveError = 'Review the CEO budget and investment plan before authorizing launch production.';
      if (typeof window !== 'undefined') window.selectDevelopmentTab('brief');
      return status({ok:false,error:state.ui.executiveError},'');
    }
    modal('Confirm launch production', executiveReportView(report, {compact:true}) +
      '<p class="mu">Approving starts the original production jobs and charges the current investment once.</p>',
      [['Approve & Begin Production', () => {
        // Both steps are validated before the real budget/production functions
        // are called. beginProd prevents any second commission.
        const approved = approveExecutivePlan(state);
        if (!approved.ok) return status(approved,'');
        return beginProd();
      }],['Review CEO directives',()=>{
        if (typeof window !== 'undefined') window.selectDevelopmentTab('brief');
      }]], 'design-dialog config-dialog');
    return true;
  }
  return beginProd();
}
export { executiveWorkspace, executiveReportView, directivesForm,
  saveCEODirectives, requestCEORevision, approveCEOReport, openLaunchExecutiveReview,
  respondManagerAdvice, applyManagerAlternative };
