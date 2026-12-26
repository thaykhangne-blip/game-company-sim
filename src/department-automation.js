import { recommendStudy, learnManagerFeature, studyName } from './manager-feature-research.js';
import { productionShortfalls } from './update-workflow.js';
import { launchBannerOrder } from './launch-roster.js';
import { prepareManagerBanners } from './manager-banners.js';
import { launchRosterOrder, commissionLaunchRoster } from './manager-launch-roster.js';
import { commissionLaunchEvents } from './manager-launch-events.js';
import { ALLOCATION, controlsAllocation, forecastReservations } from './finance-allocation.js';
import { configureLaunchDesigns } from './manager-launch-stages.js';
import { guidedStudio } from './tutorial-model.js';
import { otherTitle, swapTitles, visitOther } from './portfolio-state.js';
import { projectCash, setReservations } from './company-resources.js';
// v0.18: explicit, persisted manager policies and one validated execution path.
// This module never creates release scope, skips QA, schedules banners, or publishes games.
import { DEPARTMENTS } from './organization-model.js';
import { managementCoverage } from './department-managers.js';
import { recordManagementDecision } from './management-legacy.js';
import { currentProfile, setDepartmentWorkMode, scheduleEmployeeLeave,
  resolveEmployeeCase } from './employee-wellbeing.js';
import { coachEmployeeCareer } from './employee-wellbeing.js';
import { recruitEmployee, trainEmployee, liveUpdateRoleCapacity } from './studio-staff.js';
import { TEAM_ROLES, PRODUCTION_ROLES, roleBacklog, hireIntern,
  setTeamRotation, setOutsourcing, validWorkforce } from './workforce-teams.js';
import { startReleaseQA, hasPackagedScope, releaseReadiness } from './release-planning.js';
import { startMarketingActivity, marketingHype, marketingActivitiesStatus } from './marketing-activities.js';

const AUTOMATION_MODES = Object.freeze(['manual', 'assisted', 'supervised', 'autonomous']);
const DEPARTMENT_PERMISSIONS = Object.freeze({
  development: ['work-recovery', 'commission-content', 'learn-feature'],
  qa: ['work-recovery', 'commission-content', 'start-qa'],
  operations: ['work-recovery', 'commission-content'],
  marketing: ['work-recovery', 'campaign'],
  hr: ['work-recovery', 'burnout-case', 'resolve-cases', 'leave', 'coaching',
    'training', 'hiring', 'team-rotation', 'internship', 'outsourcing'],
  finance: ['work-recovery', ALLOCATION]
});
const HR_CASE_ACTIONS = Object.freeze({
  burnout:['recovery','rebalance'],
  morale:['coaching','bonus','rebalance'],
  retention:['retention','bonus','coaching','rebalance'],
  resignation:['retention'],
  career:['promotion','coaching']
});
const MAX_REQUESTS = 90, MAX_AUDIT = 180;
const safeCost = n => typeof n === 'number' && Number.isFinite(n) &&
  n >= 0 && n <= Number.MAX_SAFE_INTEGER;
const object = v => !!v && typeof v === 'object' && !Array.isArray(v);
const int = n => Number.isSafeInteger(n) && n >= 0;
const positive = n => int(n) && n > 0;
const weekOf = state => Math.floor(Math.max(0, state?.d || 0) / 7) + 1;
const clone = data => JSON.parse(JSON.stringify(data));
const fail = error => ({ok:false,error});
const policyDefault = () => ({mode:'manual',permissions:[]});
function initialDepartmentAutomation() {
  return {version:1,
    policies:Object.fromEntries(DEPARTMENTS.map(d => [d.id,policyDefault()])),
    nextRequestId:1,nextAuditId:1,requests:[],audit:[],lastAutoWeek:null};
}
function policyFor(state,id) {
  return DEPARTMENT_PERMISSIONS[id] ?
    state?.departmentAutomation?.policies?.[id] || policyDefault() : null;
}
function validDepartmentAutomationState(state) {
  if (state?.departmentAutomation === undefined) return true;
  const a=state.departmentAutomation, now=weekOf(state);
  if (!object(a) || a.version!==1 || !object(a.policies) ||
      Object.keys(a.policies).length!==DEPARTMENTS.length ||
      !positive(a.nextRequestId) || !positive(a.nextAuditId) ||
      !Array.isArray(a.requests) || a.requests.length>MAX_REQUESTS ||
      !Array.isArray(a.audit) || a.audit.length>MAX_AUDIT ||
      (a.lastAutoWeek!==null && (!positive(a.lastAutoWeek) || a.lastAutoWeek>now))) return false;
  // v0.18 saves may carry deprecated limits and weekly spending counters.
  // Validate them before migration, but never use them to authorize actions.
  if (a.spent !== undefined &&
      (!object(a.spent) || !int(a.spent.week) || a.spent.week>now ||
        !object(a.spent.departments) ||
        Object.keys(a.spent.departments).length!==DEPARTMENTS.length)) return false;
  for (const d of DEPARTMENTS) {
    const p=a.policies[d.id];
    if (!object(p) || !AUTOMATION_MODES.includes(p.mode) ||
        !Array.isArray(p.permissions) || p.permissions.length>DEPARTMENT_PERMISSIONS[d.id].length ||
        new Set(p.permissions).size!==p.permissions.length ||
        !p.permissions.every(key => DEPARTMENT_PERMISSIONS[d.id].includes(key)) ||
        (p.weeklyLimit !== undefined && (!int(p.weeklyLimit) || p.weeklyLimit>1000000)) ||
        (p.actionLimit !== undefined && (!int(p.actionLimit) || p.actionLimit>1000000)) ||
        (a.spent !== undefined &&
          (!int(a.spent.departments[d.id]) || a.spent.departments[d.id]>1000000)))
      return false;
  }
  const ids=new Set(), keys=new Set();
  for (const r of a.requests) {
    if (!object(r) || !positive(r.id) || r.id>=a.nextRequestId || ids.has(r.id) ||
        !DEPARTMENT_PERMISSIONS[r.department]?.includes(r.action) ||
        !['suggested','pending','approved','rejected','expired'].includes(r.status) ||
        !positive(r.managerId) || !int(r.day) || r.day>(state.d || 0) ||
        !safeCost(r.cost) ||
        typeof r.key!=='string' || r.key.length>160 || !r.key ||
        keys.has(r.key) || typeof r.label!=='string' || r.label.length>150 ||
        !object(r.payload) || JSON.stringify(r.payload).length>300 ||
        (r.finishedDay!==undefined && (!int(r.finishedDay) || r.finishedDay<r.day ||
          r.finishedDay>(state.d || 0))) ||
        (r.reason!==undefined && (typeof r.reason!=='string' || r.reason.length>150)))
      return false;
    ids.add(r.id);keys.add(r.key);
  }
  const auditIds=new Set();
  for (const entry of a.audit) {
    if (!object(entry) || !positive(entry.id) || entry.id>=a.nextAuditId ||
        auditIds.has(entry.id) || !DEPARTMENT_PERMISSIONS[entry.department] ||
        !['configured','executed','approved','rejected','expired'].includes(entry.outcome) ||
        !int(entry.day) || entry.day>(state.d || 0) ||
        !safeCost(entry.cost) ||
        typeof entry.key!=='string' || entry.key.length>160 ||
        typeof entry.action!=='string' || entry.action.length>35 ||
        (entry.requestId!==null && (!positive(entry.requestId) ||
          entry.requestId>=a.nextRequestId))) return false;
    auditIds.add(entry.id);
  }
  return true;
}
function migrateDepartmentAutomation(state) {
  if (!object(state)) return state;
  if (state.departmentAutomation === undefined)
    state.departmentAutomation = initialDepartmentAutomation();
  else if (object(state.departmentAutomation) &&
      object(state.departmentAutomation.policies)) {
    for (const dept of DEPARTMENTS) {
      const policy=state.departmentAutomation.policies[dept.id];
      if (!object(policy)) continue;
      delete policy.weeklyLimit;
      delete policy.actionLimit;
    }
    delete state.departmentAutomation.spent;
  }
  return state;
}
function writeAudit(state,department,action,outcome,cost,key,requestId=null) {
  const a=state.departmentAutomation;
  a.audit.push({id:a.nextAuditId++,day:state.d || 0,department,action,outcome,cost,key,requestId});
  if (a.audit.length>MAX_AUDIT) a.audit.splice(0,a.audit.length-MAX_AUDIT);
}
// Read-only projection for the brief and the framework card. A priced CEO
// brief is required for paid roster work, even for an autonomous manager.
export function managerLaunchRosterStatus(state) {
  const auth=state?.executivePlanning?.launch;
  if (!auth || auth.status==='legacy' || ![0,1].includes(state.ph) ||
      (state.ph===1 && auth.status!=='approved') || state.over || guidedStudio(state)) return null;
  const policy=policyFor(state,'development');
  if (!policy.permissions.includes('commission-content') ||
      !['supervised','autonomous'].includes(policy.mode) ||
      !managementCoverage(state,'development').available) return null;
  return launchRosterOrder(state,auth);
}

// Run at the handoff, before an unconfigured stage can pause the clock.
// A supervised head can carry out a CEO-approved launch brief. Legacy saves
// without that approval need autonomous authority and a no-cost plan.
export function configureManagerLaunchStages(state, department) {
  // Like an approved update, an explicit CEO event order authorizes this
  // batch only. It does not change the manager's recurring permissions.
  if (state?.ph===2 && state.qa && !state.over && !guidedStudio(state) && launchBannerOrder(state)) {
    const drafts=prepareManagerBanners(state).created;
    return drafts.length ? {banners:drafts.length} : null;
  }
  let events=0;
  if (state?.ph===1 && (!department || department==='operations' || department==='development') &&
      state.executivePlanning?.launch?.directives?.targets?.events) {
    const order=commissionLaunchEvents(state,managerLaunchRosterStatus(state)?.cost);
    if (order) {
      events=order.lines.length;
      migrateDepartmentAutomation(state);
      writeAudit(state,order.manager.department,'launch-events','executed',order.cost,
        'launch-events:'+state.departmentAutomation.nextAuditId);
    }
  }
  const result=configureLaunchProduction(state,department);
  return events ? {...result,events} : result;
}

function configureLaunchProduction(state,department) {
  const owner=state?.ph===1 ? 'development' : state?.ph===2 ? 'qa' : null;
  if (!owner || !state.g || (department && department!==owner) || state.over || guidedStudio(state)) return null;
  const policy=policyFor(state,owner), approval=state.executivePlanning?.launch;
  if (!policy.permissions.includes('commission-content') ||
      (policy.mode!=='autonomous' && !(policy.mode==='supervised' && approval?.status==='approved')) ||
      (approval && !['approved','legacy'].includes(approval.status))) return null;
  const keys=Object.keys(state.jobs || {}).filter(key=>
    (owner==='development' ? key.startsWith('a:') || key==='gacha' : key==='qa') &&
    state.jobs[key]?.stages?.some(stage=>!stage.approved));
  if (!managementCoverage(state,owner).available) return null;
  const order=owner==='development' && approval?.status==='approved' ?
    launchRosterOrder(state,approval) : null;
  // Cover the requested roster before spending on optional polish, including
  // when the CEO will choose the framework later in production.
  const roster=order ? commissionLaunchRoster(state,order) : 0;
  if (roster) writeAudit(state,owner,'launch-roster','executed',order.cost,
    'launch-roster:'+state.departmentAutomation.nextAuditId);
  const reserve=roster ? 0 : order?.cost || 0;
  const {count,cost}=configureLaunchDesigns(state,approval,keys,reserve);
  if (count) writeAudit(state,owner,'launch-stages','executed',cost,
    'launch-stages:'+state.departmentAutomation.nextAuditId);
  return count || roster ? {stages:count,roster} : null;
}

export function resumeLaunchStages(state) {
  const active=configureManagerLaunchStages(state);
  const other=(state.otherGame?.ph===1 || state.otherGame?.ph===2) &&
    visitOther(state,game=>configureManagerLaunchStages(game));
  return !!(active || other);
}

function setDepartmentAutomationPolicy(state,id,settings) {
  if (!DEPARTMENT_PERMISSIONS[id] || !object(settings) ||
      !AUTOMATION_MODES.includes(settings.mode) || !Array.isArray(settings.permissions) ||
      settings.permissions.length>DEPARTMENT_PERMISSIONS[id].length ||
      new Set(settings.permissions).size!==settings.permissions.length ||
      !settings.permissions.every(x => DEPARTMENT_PERMISSIONS[id].includes(x)) ||
      Object.keys(settings).some(key => !['mode','permissions'].includes(key)))
    return fail('Choose an authorization mode and permitted actions.');
  if (!validDepartmentAutomationState(state)) return fail('Management settings need recovery.');
  migrateDepartmentAutomation(state);
  if (id==='finance' && settings.permissions.includes(ALLOCATION) && !state.otherGame)
    return fail('Resource allocation requires two projects.');
  const old=state.departmentAutomation.policies[id];
  const next={mode:settings.mode,permissions:[...settings.permissions]};
  if (JSON.stringify(old)===JSON.stringify(next)) {
    const launch=configureManagerLaunchStages(state,id);
    return {ok:true,changed:!!launch,...launch};
  }
  if (id==='finance') {
    expireAllocationRequests(state);
    // There is only one studio pool. Changing its owner must not affect
    // workload permissions or the other game's remaining manager settings.
    if (next.mode!=='manual' && next.permissions.includes(ALLOCATION))
      stopFinanceAllocation(otherTitle(state));
  }
  state.departmentAutomation.policies[id]=next;
  writeAudit(state,id,'policy','configured',0,'policy:'+state.departmentAutomation.nextAuditId);
  recordManagementDecision(state,{kind:'manager-policy',summary:'CEO updated '+id+' automation policy',
    details:{department:id,mode:next.mode,permissions:next.permissions}});
  const handled=id==='hr'&&next.permissions.includes('resolve-cases') ?
    processHRCaseBacklog(state) : 0;
  const workforceActions=id==='hr'&&next.mode!=='manual' ? processHRWorkforce(state) : 0;
  if (id==='finance' && controlsAllocation(state)) processFinanceAllocation(state);
  const launch=configureManagerLaunchStages(state,id);
  return {ok:true,changed:true,handled,workforceActions,...launch};
}
function expireAllocationRequests(state) {
  for (const req of state.departmentAutomation?.requests || []) {
    if (req.action!==ALLOCATION || !['suggested','pending'].includes(req.status)) continue;
    req.status='expired';req.finishedDay=state.d;
    req.reason='Allocation authority changed.';
    writeAudit(state,'finance',ALLOCATION,'expired',0,req.key,req.id);
  }
}

export function stopFinanceAllocation(state) {
  if (!state) return;
  const p=policyFor(state,'finance');
  if (!p.permissions.includes(ALLOCATION)) return;
  const permissions=p.permissions.filter(k=>k!==ALLOCATION);
  setDepartmentAutomationPolicy(state,'finance',{mode:permissions.length?p.mode:'manual',permissions});
}

// The CEO may select the other project's manager without navigating away.
export function delegateFinanceAllocation(state,gameId) {
  if (!state?.otherGame || state.over || ![1,2].includes(gameId)) return fail('Choose an active project.');
  const swap=state.gameId!==gameId;
  if (swap) swapTitles(state);
  try {
    if (!managementCoverage(state,'finance').available) return fail('Choose an available Finance manager.');
    const p=policyFor(state,'finance');
    return setDepartmentAutomationPolicy(state,'finance',{mode:'autonomous',
      permissions:[...new Set([...p.permissions,ALLOCATION])]});
  } finally {
    if (swap) swapTitles(state);
  }
}

function processFinanceAllocation(state) {
  if (!state.otherGame || state.over || !controlsAllocation(state) ||
      !managementCoverage(state,'finance').available) return 0;
  // Keep at most one proposal in the CEO inbox. Recompute on approval
  // against the current balances and actual seat occupancy.
  const waiting=state.departmentAutomation.requests.find(req=>req.action===ALLOCATION &&
    ['suggested','pending'].includes(req.status));
  if (waiting && waiting.managerId===state.organization.managerIds.finance) return 0;
  if (waiting) expireAllocationRequests(state);
  const result=submitManagerAction(state,'finance',ALLOCATION,{});
  return result.ok && !result.duplicate ? 1 : 0;
}

function actionArgsValid(action,p) {
  if (!object(p) || Object.keys(p).length>4 ||
      JSON.stringify(p).length>300) return false;
  if (action==='learn-feature')return Object.keys(p).length===2 && typeof p.topic==='string' &&
    p.topic.length<=90 && positive(p.rp);
  if (action===ALLOCATION) return !Object.keys(p).length;
  if (action==='work-recovery') return ['recovery','balanced'].includes(p.mode) &&
    Object.keys(p).length===1;
  if (action==='burnout-case') return positive(p.caseId) && Object.keys(p).length===1;
  if (action==='resolve-cases') return positive(p.caseId) &&
    Object.keys(p).length===2 &&
    typeof p.intervention==='string' &&
    Object.values(HR_CASE_ACTIONS).some(options=>options.includes(p.intervention));
  if (action==='leave') return positive(p.employeeId) &&
    ['recovery','annual','family','sick'].includes(p.type) &&
    positive(p.startWeek) && positive(p.weeks) && p.weeks<=4 &&
    Object.keys(p).length===4;
  if (['coaching','training'].includes(action)) return positive(p.employeeId) &&
    Object.keys(p).length===1;
  if (action==='hiring') return positive(p.candidateId) && Object.keys(p).length===1;
  if (action==='team-rotation') return ['automatic','all-hands'].includes(p.rotation) &&
    Object.keys(p).length===1;
  if (action==='internship') return TEAM_ROLES.includes(p.role) &&
    Object.keys(p).length===1;
  if (action==='outsourcing') return ['auto','off'].includes(p.outsourcing) &&
    Object.keys(p).length===1;
  if (action==='start-qa') return positive(p.planId) && Object.keys(p).length===1;
  if (action==='campaign') return typeof p.activityId==='string' &&
    /^[a-z-]{3,40}$/.test(p.activityId) && Object.keys(p).length===1;
  return false;
}
function applyCanonical(state,dept,action,payload) {
  switch(action) {
    case 'learn-feature': return learnManagerFeature(state,payload);
    case ALLOCATION: {
      const plan=forecastReservations(state);
      if (!plan) return fail('Resource allocation requires two active games.');
      const error=setReservations(state,plan);
      return error ? fail(error) : {ok:true};
    }
    case 'work-recovery':
      if (state.employeeWellbeing?.workModes?.[dept]===payload.mode)
        return fail('This work mode is already active.');
      return setDepartmentWorkMode(state,dept,payload.mode);
    case 'burnout-case': {
      const item=state.employeeWellbeing?.cases?.find(c=>c.id===payload.caseId && c.status==='open');
      if (item?.type!=='burnout') return fail('Only a documented burnout case qualifies for routine recovery.');
      const result=resolveEmployeeCase(state,payload.caseId,'recovery');
      if(result.ok){
        item.resolvedBy='manager';
        item.resolvedManagerId=state.organization?.managerIds?.hr || undefined;
      }
      return result;
    }
    case 'resolve-cases': {
      const item=state.employeeWellbeing?.cases?.find(c=>
        c.id===payload.caseId&&c.status==='open');
      if(!item || !HR_CASE_ACTIONS[item.type]?.includes(payload.intervention))
        return fail('This HR intervention is not permitted for the case.');
      const result=resolveEmployeeCase(state,payload.caseId,payload.intervention);
      if(result.ok){
        item.resolvedBy='manager';
        item.resolvedManagerId=state.organization?.managerIds?.hr || undefined;
      }
      return result;
    }
    case 'leave':
      return scheduleEmployeeLeave(state,payload.employeeId,payload.type,
        payload.startWeek,payload.weeks);
    case 'coaching': return coachEmployeeCareer(state,payload.employeeId);
    case 'training': return trainEmployee(state,payload.employeeId);
    case 'hiring': return recruitEmployee(state,payload.candidateId);
    case 'team-rotation':
      if (state.workforce?.rotation===payload.rotation)
        return fail('This team rotation is already active.');
      return setTeamRotation(state,payload.rotation);
    case 'internship': return hireIntern(state,payload.role);
    case 'outsourcing':
      if (state.workforce?.outsourcing===payload.outsourcing)
        return fail('This outsourcing policy is already active.');
      return setOutsourcing(state,payload.outsourcing);
    case 'start-qa': {
      const plan=(state.releasePlans||[]).find(p=>p.id===payload.planId);
      if (state.ph!==3 || !plan || plan.status!=='draft' ||
          plan.executive?.status!=='approved' || !hasPackagedScope(plan))
        return fail('QA delegation requires a real package and an approved, active production brief.');
      if(plan.executive.pitch && productionShortfalls(state,plan).length)
        return fail('Review the missing CEO targets before locking production.');
      return startReleaseQA(state,plan.id);
    }
    case 'campaign': {
      const current=state.ph===3 ?
        (state.releasePlans||[]).find(p=>['draft','qa','ready'].includes(p.status)) : null;
      const approval=state.ph===3 ? current?.executive : state.executivePlanning?.launch;
      if (!approval || approval.status!=='approved')
        return fail('Marketing delegation requires a current CEO-approved production brief.');
      return startMarketingActivity(state,payload.activityId);
    }
    default:return fail('Unsupported manager action.');
  }
}
function actionQuote(state,department,action,payload) {
  if (!DEPARTMENT_PERMISSIONS[department]?.includes(action) ||
      !actionArgsValid(action,payload)) return fail('Action is outside this department or has invalid options.');
  try {
    // Allocation replaces one top-level field. Forecasting never mutates nested state.
    const preview=action===ALLOCATION ? {...state} : clone(state);
    const result=applyCanonical(preview,department,action,payload);
    if (!result?.ok) return fail(result?.error || 'This action is not available.');
    const cost=Math.max(0,Math.round((state.cash-preview.cash)*100)/100);
    if (!safeCost(cost)) return fail('Action cost is not safe for delegation.');
    return {ok:true,cost,label:action==='learn-feature'?studyName(result.topic):action.replaceAll('-',' ')};
  } catch { return fail('The current game state cannot validate this proposed action.'); }
}
function uniqueKey(state,department,action,payload) {
  if (action===ALLOCATION) {
    const change=state.departmentAutomation.audit.findLast(entry=>entry.department==='finance' && entry.action==='policy');
    return 'w'+weekOf(state)+':finance:'+ALLOCATION+':policy'+(change?.id||0);
  }
  return 'w'+weekOf(state)+':'+department+':'+action+':'+
    Object.entries(payload).sort(([a],[b])=>a.localeCompare(b))
      .map(([k,v])=>k+'='+String(v)).join(':');
}
function executeAction(state,req) {
  const quote=actionQuote(state,req.department,req.action,req.payload);
  if (!quote.ok) return quote;
  // The canonical function is called once against the actual state, after a
  // successful dry-run against a private snapshot. No duplicate finance path.
  const result=applyCanonical(state,req.department,req.action,req.payload);
  if (!result.ok) return fail(result.error || 'The action became unavailable.');
  const actualCost=Math.max(0,Math.round((req.beforeCash-state.cash)*100)/100);
  // In this synchronous pipeline, quoted and actual costs must match.
  if (actualCost!==quote.cost)
    return fail('Action cost changed during execution. Inspect the finance ledger.');
  return {ok:true,cost:quote.cost,result};
}
function submitManagerAction(state,department,action,payload,options={}) {
  if (!DEPARTMENT_PERMISSIONS[department]?.includes(action)) return fail('Department action is not recognized.');
  if (!validDepartmentAutomationState(state)) return fail('Management settings need recovery.');
  migrateDepartmentAutomation(state);
  if (!actionArgsValid(action,payload)) return fail('The proposed action has invalid options.');
  // Check deduplication before current availability: a completed training or
  // campaign is no longer quotable, but replay still must remain a no-op.
  const key=uniqueKey(state,department,action,payload);
  const a=state.departmentAutomation, existing=a.requests.find(req=>req.key===key);
  if (existing) return {ok:true,duplicate:true,request:existing};
  if (a.audit.some(x=>x.key===key && ['executed','approved'].includes(x.outcome)))
    return {ok:true,duplicate:true,completed:true};
  const cover=managementCoverage(state,department), policy=policyFor(state,department);
  if (!cover.available) return fail('An available manager is required; use the existing CEO manual controls instead.');
  if (policy.mode==='manual' || !policy.permissions.includes(action))
    return fail('Enable this manager permission before requesting delegation.');
  const quote=actionQuote(state,department,action,payload);
  if (!quote.ok) return quote;
  if (!positive(a.nextRequestId+1)) return fail('No remaining management request IDs.');
  // Permission and authorization mode control delegation. Real action APIs
  // still enforce affordability and the unchanged production/QA gates.
  const status=policy.mode==='assisted' ? 'suggested' :
    policy.mode==='supervised' ? 'pending' : 'approved';
  const req={id:a.nextRequestId++,key,department,action,payload:clone(payload),
    managerId:cover.head.employee.id,day:state.d || 0,status,cost:quote.cost,
    label:quote.label,reason:status==='approved' ?
      'Authorized by CEO policy' : 'Review under CEO delegation policy'};
  a.requests.push(req);
  if (a.requests.length>MAX_REQUESTS) {
    const finished=a.requests.findIndex(x=>!['pending','suggested'].includes(x.status));
    if (finished<0) {a.requests.pop();a.nextRequestId--;return fail('Review outstanding manager requests before creating more.');}
    a.requests.splice(finished,1);
  }
  if(status==='approved'){
    req.beforeCash=state.cash;
    const executed=executeAction(state,req);
    delete req.beforeCash;
    if (!executed.ok){
      req.status='expired';req.finishedDay=state.d || 0;req.reason=executed.error.slice(0,150);
      writeAudit(state,department,action,'expired',0,key,req.id);
      return executed;
    }
    req.finishedDay=state.d || 0;
    writeAudit(state,department,action,'executed',executed.cost,key,req.id);
    return {ok:true,executed:true,request:req};
  }
  return {ok:true,request:req,requiresApproval:status==='pending'};
}
function pendingManagerRequests(state) {
  return (state?.departmentAutomation?.requests||[]).filter(req=>req.status==='pending')
    .sort((a,b)=>a.id-b.id);
}
function reviewManagerRequest(state,id,decision) {
  if (!positive(id) || !['approve','reject'].includes(decision) ||
      !validDepartmentAutomationState(state)) return fail('Select an active manager request and decision.');
  const a=state?.departmentAutomation, req=a?.requests.find(r=>r.id===id);
  if (!req || !['pending','suggested'].includes(req.status))
    return fail('This request has already been handled or is unavailable.');
  // Recheck authority before applying proposals to the current studio.
  if (decision==='approve' && req.action===ALLOCATION &&
      (!controlsAllocation(state) || !managementCoverage(state,'finance').available ||
       state.organization.managerIds.finance!==req.managerId)) {
    expireAllocationRequests(state);
    return fail('Finance delegation is no longer available.');
  }
  if(decision==='approve' && req.action==='learn-feature'){
    const policy=policyFor(state,'development'),cover=managementCoverage(state,'development');
    if(policy.mode==='manual' || !policy.permissions.includes(req.action) ||
       !cover.available || cover.head.employee.id!==req.managerId){
      req.status='expired';req.finishedDay=state.d||0;
      req.reason='Research delegation is no longer authorized.';
      writeAudit(state,req.department,req.action,'expired',0,req.key,req.id);
      return fail(req.reason);
    }
  }
  if(decision==='approve' && req.department==='hr' &&
      ['team-rotation','internship','outsourcing'].includes(req.action)){
    const policy=policyFor(state,'hr'),coverage=managementCoverage(state,'hr');
    if(policy?.mode==='manual' || !policy?.permissions.includes(req.action) ||
       !coverage.available || coverage.head.employee.id!==req.managerId){
      req.status='expired';req.finishedDay=state.d||0;
      req.reason='HR delegation is no longer authorized.';
      writeAudit(state,'hr',req.action,'expired',0,req.key,req.id);
      return fail(req.reason);
    }
  }
  if (decision==='reject'){
    req.status='rejected';req.finishedDay=state.d||0;
    writeAudit(state,req.department,req.action,'rejected',0,req.key,req.id);
  } else {
    const quote=actionQuote(state,req.department,req.action,req.payload);
    if (!quote.ok) {
      req.status='expired';req.reason=quote.error.slice(0,150);req.finishedDay=state.d||0;
      writeAudit(state,req.department,req.action,'expired',0,req.key,req.id);
      return quote;
    }
    req.beforeCash=state.cash;
    const exec=executeAction(state,req);
    delete req.beforeCash;
    if (!exec.ok){
      req.status='expired';req.reason=exec.error.slice(0,150);req.finishedDay=state.d||0;
      writeAudit(state,req.department,req.action,'expired',0,req.key,req.id);
      return exec;
    }
    req.status='approved';req.cost=exec.cost;req.finishedDay=state.d||0;
    writeAudit(state,req.department,req.action,'approved',exec.cost,req.key,req.id);
  }
  recordManagementDecision(state,{kind:'manager-action-review',
    summary:'CEO '+(decision==='approve'?'approved ':'rejected ')+req.department+' '+req.action,
    details:{department:req.department,action:req.action,managerId:req.managerId,
      requestId:req.id,decision,cost:req.status==='approved'?req.cost:0}});
  return {ok:true,request:req};
}

function hrCaseCandidate(state) {
  const cases=(state.employeeWellbeing?.cases||[])
    .filter(item=>item.status==='open')
    .sort((a,b)=>{
      const priority={resignation:0,burnout:1,retention:2,morale:3,career:4};
      return (priority[a.type]??5)-(priority[b.type]??5)||
        a.week-b.week||a.id-b.id;
    });
  const queued=new Set((state.departmentAutomation?.requests||[])
    .filter(req=>req.department==='hr'&&req.action==='resolve-cases'&&
      ['pending','suggested'].includes(req.status))
    .map(req=>req.payload.caseId));
  for(const item of cases){
    if(queued.has(item.id))continue;
    for(const intervention of HR_CASE_ACTIONS[item.type]||[]){
      const payload={caseId:item.id,intervention};
      if(actionQuote(state,'hr','resolve-cases',payload).ok)
        return {action:'resolve-cases',payload};
    }
  }
  return null;
}
// A newly appointed autonomous HR manager may clear an existing backlog
// immediately. A weekly batch uses the same validated delegation path.
function processHRCaseBacklog(state) {
  const policy=policyFor(state,'hr');
  const canResolve=policy?.permissions.includes('resolve-cases');
  const canHandleBurnout=policy?.permissions.includes('burnout-case');
  if((!canResolve && !canHandleBurnout) ||
     !managementCoverage(state,'hr').available ||
     policy.mode==='manual')return 0;
  const limit=Math.min(240,(state.employeeWellbeing?.cases||[])
    .filter(item=>item.status==='open').length);
  let count=0;
  for(let i=0;i<limit;i++){
    // The narrower burnout permission must work without broad case authority.
    // In autonomous mode actions execute immediately; supervised requests still
    // require CEO approval and assisted actions remain suggestions.
    const choice=canResolve ? hrCaseCandidate(state) :
      (state.employeeWellbeing?.cases||[])
        .filter(item=>item.status==='open' && item.type==='burnout')
        .map(item=>({action:'burnout-case',payload:{caseId:item.id}}))
        .find(candidate=>actionQuote(state,'hr',candidate.action,candidate.payload).ok &&
          !(state.departmentAutomation?.requests||[]).some(req=>
            req.department==='hr' && req.action==='burnout-case' &&
            req.payload.caseId===candidate.payload.caseId &&
            ['pending','suggested'].includes(req.status)));
    if(!choice)break;
    const result=submitManagerAction(state,'hr',choice.action,choice.payload);
    if(!result.ok||result.duplicate)break;
    count++;
  }
  return count;
}
// HR team delegation only proposes measured changes to the existing workforce.
// The manager cannot create release scope or hire an endless pool of interns.
function hrWorkforceCandidates(state) {
  const policy=policyFor(state,'hr');
  if (!policy || policy.mode==='manual' || !validWorkforce(state))return [];
  const actions=policy.permissions;
  const w=state.workforce;
  if (!w)return [];
  const currentWeek=weekOf(state);
  const activePlan=state.ph===3 ? (state.releasePlans||[])
    .find(p=>['draft','qa','ready'].includes(p.status) &&
      p.executive?.status==='approved') : null;
  const weeksLeft=activePlan?.targetWeek ?
    Math.max(1,activePlan.targetWeek-currentWeek) : 4;
  const horizon=Math.max(1,Math.min(4,weeksLeft));
  const candidates=[];
  if (actions.includes('team-rotation') && w.rotation==='all-hands') {
    const staff=state.staff?.employees||[];
    const tired=PRODUCTION_ROLES.some(role=>{
      const people=staff.filter(e=>e.role===role);
      return people.length>=2 && people.some(e=>
        currentProfile(state,e).fatigue>=55);
    });
    if(tired)candidates.push({action:'team-rotation',
      payload:{rotation:'automatic'}});
  }
  const overloaded=PRODUCTION_ROLES.map(role=>{
    const permanent=(state.staff?.employees||[]).filter(e=>e.role===role);
    const backlog=roleBacklog(state,role);
    const capacity=liveUpdateRoleCapacity(state,role);
    return {role,backlog,capacity,
      pressure:capacity>0 ? backlog/(horizon*capacity) : 0,
      permanent:permanent.length};
  }).filter(row=>row.permanent>0 && row.pressure>1.2)
    .sort((a,b)=>b.pressure-a.pressure||a.role.localeCompare(b.role));
  if(activePlan && actions.includes('internship') && projectCash(state)>=50000 &&
      (w.interns||[]).length<Math.min(4,4+2*(state.staff?.facilities?.office||0))) {
    const queued=new Set((state.departmentAutomation?.requests||[])
      .filter(req=>req.department==='hr'&&req.action==='internship'&&
        ['pending','suggested'].includes(req.status))
      .map(req=>req.payload.role));
    const target=overloaded.find(row=>!queued.has(row.role) &&
      !(w.interns||[]).some(i=>i.role===row.role));
    if(target)candidates.push({action:'internship',payload:{role:target.role}});
  }
  // Turning on bounded coverage is a policy decision. Once approved,
  // the workforce engine continues enforcing its liquidity and workload checks.
  if(activePlan && actions.includes('outsourcing') &&
      w.outsourcing==='off' && overloaded.some(row=>row.pressure>1.5) &&
      projectCash(state)>=50000)
    candidates.push({action:'outsourcing',payload:{outsourcing:'auto'}});
  return candidates;
}
function processHRWorkforce(state) {
  if(!managementCoverage(state,'hr').available)return 0;
  let count=0;
  for(const candidate of hrWorkforceCandidates(state)){
    const result=submitManagerAction(state,'hr',candidate.action,candidate.payload);
    if(result.ok&&!result.duplicate)count++;
  }
  return count;
}
function routineCandidate(state,dept) {
  const actions=policyFor(state,dept.id)?.permissions||[];
  if (dept.id==='hr') {
    if (actions.includes('burnout-case') && !actions.includes('resolve-cases')) {
      const caseItem=(state.employeeWellbeing?.cases||[]).find(c=>c.status==='open' && c.type==='burnout');
      if (caseItem) return {action:'burnout-case',payload:{caseId:caseItem.id}};
    }
    if (actions.includes('leave')) {
      const employee=(state.staff?.employees||[]).find(e=>{
        const p=currentProfile(state,e);
        return p.fatigue>=85 && !p.leave && !e.training;
      });
      if (employee) return {action:'leave',payload:{employeeId:employee.id,
        type:'recovery',startWeek:weekOf(state)+1,weeks:1}};
    }
    if (actions.includes('coaching')) {
      const employee=(state.staff?.employees||[]).find(e=>{
        const p=currentProfile(state,e);
        return p.happiness<=45 && !e.training &&
          (p.lastCoachingWeek==null || weekOf(state)-p.lastCoachingWeek>=8);
      });
      if (employee) return {action:'coaching',payload:{employeeId:employee.id}};
    }
  }
  if(dept.id==='qa' && actions.includes('start-qa') && state.ph===3){
    const plan=(state.releasePlans||[]).find(p=>p.status==='draft' &&
      p.executive?.status==='approved' && hasPackagedScope(p) &&
      releaseReadiness(state,p.id).contentReady &&
      p.qa?.status==='idle' && !(p.executive.pitch && productionShortfalls(state,p).length));
    if (plan) return {action:'start-qa',payload:{planId:plan.id}};
  }
  // CEO-approved live updates now use daily, budget-capped marketing
  // continuity. Avoid a second weekly campaign that bypasses that scope.
  if(dept.id==='marketing' && state.ph!==3 && actions.includes('campaign') &&
      marketingHype(state)<35 && !marketingActivitiesStatus(state).active.length)
    return {action:'campaign',payload:{activityId:'dev-diary'}};
  if(actions.includes('work-recovery')){
    const assigned=(state.staff?.employees||[]).filter(e=>
      state.organization?.assignments?.[e.id]===dept.id);
    const mean=assigned.length?assigned.reduce((s,e)=>s+currentProfile(state,e).fatigue,0)/assigned.length:0;
    if(mean>=72 && ['overtime','crunch'].includes(
      state.employeeWellbeing?.workModes?.[dept.id]))
      return {action:'work-recovery',payload:{mode:'recovery'}};
  }
  if(dept.id==='development' && actions.includes('learn-feature') &&
      !state.departmentAutomation.requests.some(req=>req.action==='learn-feature' &&
        ['pending','suggested'].includes(req.status)))return recommendStudy(state);
  return null;
}
function advanceDepartmentAutomationWeek(state) {
  if (!state?.departmentAutomation || !validDepartmentAutomationState(state))
    return {ok:false,changed:false,count:0};
  const a=state.departmentAutomation, week=weekOf(state);
  if (a.lastAutoWeek===week) return {ok:true,changed:false,count:0};
  if (!DEPARTMENTS.some(d=>policyFor(state,d.id).mode!=='manual'))
    return {ok:true,changed:false,count:0};
  a.lastAutoWeek=week;
  let count=configureManagerLaunchStages(state) ? 1 : 0;
  for (const dept of DEPARTMENTS) {
    if (policyFor(state,dept.id).mode==='manual' ||
        !managementCoverage(state,dept.id).available) continue;
    if (dept.id==='finance') count+=processFinanceAllocation(state);
    if(dept.id==='hr') {
      count+=processHRCaseBacklog(state);
      count+=processHRWorkforce(state);
    }
    const picked=routineCandidate(state,dept);
    if (!picked) continue;
    const result=submitManagerAction(state,dept.id,picked.action,picked.payload);
    if(result.ok && !result.duplicate) count++;
  }
  return {ok:true,changed:true,count};
}
export { AUTOMATION_MODES, DEPARTMENT_PERMISSIONS, initialDepartmentAutomation,
  migrateDepartmentAutomation, validDepartmentAutomationState, policyFor,
  setDepartmentAutomationPolicy, actionQuote, submitManagerAction,
  pendingManagerRequests, reviewManagerRequest, advanceDepartmentAutomationWeek,
  processHRCaseBacklog, processHRWorkforce };
