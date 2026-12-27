// Staff-aware and commercially balanced scheduling for Live Operations.
// Recommendations are forecasts. Actual development and Release QA must
// finish; an unfinished update triggers compulsory two-week deadline extensions.
import { liveUpdateRoleCapacity, staffSummary, qaWorkRate } from './studio-staff.js';
import { marketCompetition } from './market-competition.js';
import { polishResearchBonus, polishResearchLevel } from './polish-research.js';

const MIN_UPDATE_LEAD_WEEKS = 6;
const MAX_UPDATE_LEAD_WEEKS = 52;
// Eight new features fit the normal major-version Polish budget. Additional
// features make coordination, integration and final QA progressively riskier.
const FEATURE_POLISH_THRESHOLD = 8;
const MAX_FEATURE_POLISH_PENALTY = 36;
// Feature-series updates (1.2, 1.3, etc.) need a meaningful package, but
// a huge backlog reduces integration and QA quality even before publication.
const FEATURE_SERIES_SCOPE_MIN = 3;
const FEATURE_SERIES_SCOPE_MAX = 8;
const ROLES = ['des','art','eng','cm'];
const ROLE_WORK = {
  hotfix: { des: 24, art: 14, eng: 75, cm: 15 },
  major: { des: 150, art: 135, eng: 160, cm: 72 }
};
const round = n => Number(n.toFixed(2));
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const gameWeek = state => Math.floor(Math.max(0, Number.isFinite(state?.d) ? state.d : 0) / 7) + 1;
const minimumUpdateWeek = state => gameWeek(state) + MIN_UPDATE_LEAD_WEEKS;
const validNumber = value => Number.isFinite(value) && value >= 0;
function assignWork(workload,job,remainingOnly=false) {
  if (!job || !validNumber(job.need) || job.need <= 0) return;
  const ratio = remainingOnly ? clamp((job.need - Math.max(0, Number(job.prog)||0)) / job.need,0,1) : 1;
  if (Array.isArray(job.stages) && job.stages.length) {
    for (const stage of job.stages) if (ROLES.includes(stage.role)) {
      workload[stage.role] += Math.max(0,Number(stage.need)||0) * ratio;
    }
  } else {
    const roles = [...new Set(job.roles || [])].filter(role => ROLES.includes(role));
    for (const role of roles) workload[role] += job.need * ratio / roles.length;
  }
}
function jobForKey(state,key) {
  const entry=state?.releaseContent?.[key];
  if (entry?.job) return entry.job;
  if (key.startsWith('improvement:')) return Object.values(state?.jobs || {})
    .find(job => job?.releaseKey === key) || null;
  return state?.jobs?.[key] || null;
}
function contentWorkload(state,plan) {
  if (!Array.isArray(plan?.contentKeys) || !plan.contentKeys.length && !plan?.bugFixIds?.length) return null;
  const workload=Object.fromEntries(ROLES.map(role=>[role,0]));
  let matched=0;
  for(const key of plan.contentKeys){
    const job=jobForKey(state,key);
    if(!job)continue;
    matched++;
    assignWork(workload,job);
  }
  for(const id of plan.bugFixIds||[]){
    const job=state.jobs?.['bugfix:'+id];
    if(!job)continue;
    matched++;
    assignWork(workload,job);
  }
  return matched===plan.contentKeys.length+(plan.bugFixIds?.length||0)?workload:null;
}
function currentWorkload(state,plan) {
  const backlog=Object.fromEntries(ROLES.map(role=>[role,0]));
  const selected=new Set([...(plan?.bugFixIds||[]).map(id=>'bugfix:'+id),
    ...(plan?.contentKeys || []).flatMap(key=>{
    const keys=[key];if(key.startsWith('improvement:'))for(const [id,job] of Object.entries(state?.jobs||{})){
      if(job?.releaseKey===key)keys.push(id);
    }return keys;
  })]);
  for(const [id,job] of Object.entries(state?.jobs || {})){
    if(selected.has(id)||id.startsWith('releaseqa:') && job.planId===plan?.id)continue;
    assignWork(backlog,job,true);
  }
  return backlog;
}
// Production reserve, queued studio tasks, specialized roles, QA and team
// training all affect this reference estimate. No mutation or invented hires.
function productionWindow(state,kind='major',plan=null,projection=null) {
  const workload=projection ? Object.fromEntries(ROLES.map(role=>[role,0])) :
    contentWorkload(state,plan) || ROLE_WORK[kind==='hotfix'?'hotfix':'major'];
  if(projection)for(const job of projection.jobs)assignWork(workload,job);
  const backlog=currentWorkload(state,plan);
  const capacity=Object.fromEntries(ROLES.map(role=>[role,liveUpdateRoleCapacity(state,role)]));
  const effective=Object.fromEntries(ROLES.map(role=>[role,Math.max(3,capacity[role]*.82)]));
  const byRole=Object.fromEntries(ROLES.map(role=>[role,
    round(((workload[role]||0) + .6 * backlog[role]) / effective[role])]));
  const missing=ROLES.filter(role=>workload[role]>0&&capacity[role]<=0).length;
  const testing=(8+2*Math.max(1,projection?.jobs.length || (plan?.contentKeys?.length||0)+(plan?.bugFixIds?.length||0)||2))/(effective.eng * qaWorkRate(state));
  const weeks=clamp(Math.ceil(Math.max(...Object.values(byRole)) +
    testing*1.1 + 1.5 + missing*1.4),MIN_UPDATE_LEAD_WEEKS,MAX_UPDATE_LEAD_WEEKS);
  return { weeks, byRole, backlog, capacity, workload, missingRoles:missing, testingWeeks:round(testing) };
}
function polishForLead(lead,reference) {
  const score=lead<reference ? 74-8.5*(reference-lead) :
    74+19*(1-Math.exp(-(lead-reference)/3));
  return clamp(Math.round(score),8,97);
}
function releasePolishSalesMultiplier(score){
  return Number(clamp(.68+score*.005,.65,1.17).toFixed(3));
}
function polishResult(lead,reference) {
  const score=polishForLead(lead,reference);
  return {score, satisfaction:round(clamp((score-65)*.13,-7,4)),
    salesMultiplier:releasePolishSalesMultiplier(score)};
}
// Count selected *new feature* pipelines, not roster, seasonal events, bug
// fixes or cosmetics. Only work packaged into this release consumes its budget.
function featurePolishPressure(state,plan,keys=plan?.contentKeys) {
  const selected=Array.isArray(keys)?[...new Set(keys)]:[];
  const count=plan?.updateKind==='hotfix'?0:selected.filter(key=>{
    if(!/^u:[1-9]\d*$/.test(key))return false;
    const update=(state?.updates||[]).find(item=>item.id===Number(key.slice(2)));
    return (update?.type || state?.releaseContent?.[key]?.type)==='feature';
  }).length;
  return featurePressure(plan,count);
}
function featurePressure(plan,count) {
  // During major-version planning, a promised feature target already costs
  // coordination effort, even before the first commission is assigned.
  const planned=plan?.planningRequired===true ? plan.majorCheckpointPlan?.targets?.features : null;
  const projectedCount=Number.isSafeInteger(planned)&&planned>=5?Math.max(count,planned):count;
  const excess=Math.max(0,projectedCount-FEATURE_POLISH_THRESHOLD);
  // First excess feature costs 4 points, second 10 cumulatively; the cap
  // prevents an oversized package from producing an invalid score.
  const penalty=Math.min(MAX_FEATURE_POLISH_PENALTY,excess*(excess+3));
  return {count:projectedCount,threshold:FEATURE_POLISH_THRESHOLD,excess,penalty,
    atThreshold:count===FEATURE_POLISH_THRESHOLD};
}
// Apply size pressure only to Feature updates. A pitch counts its proposed
// jobs, while a production plan counts distinct commissions in the package.
function packagePolishPressure(plan,keys=plan?.contentKeys) {
  const applies=plan?.updateKind==='major' && (plan.versionBump||'minor')==='minor' &&
    Array.isArray(keys);
  const count=applies ? [...new Set(keys)].length+
    (plan.endgameRotationId ? 1 : 0) : 0;
  return packagePressure(applies,count);
}
function packagePressure(applies,count) {
  const shortfall=applies?Math.max(0,FEATURE_SERIES_SCOPE_MIN-count):0;
  const excess=applies?Math.max(0,count-FEATURE_SERIES_SCOPE_MAX):0;
  return {applies,count,minimum:FEATURE_SERIES_SCOPE_MIN,maximum:FEATURE_SERIES_SCOPE_MAX,
    shortfall,excess,underfillPenalty:shortfall*(shortfall+6),
    overloadPenalty:Math.min(MAX_FEATURE_POLISH_PENALTY,excess*(excess+3))};
}
// Tested releases benefit from dedicated QA skill, without allowing
// headcount alone to erase penalties for rushed or oversized production.
function testerPolishBonus(state,plan) {
  const team = staffSummary(state).employees.filter(person => person.role === 'tester');
  const effective = team.reduce((sum, person) => sum +
    person.skill * (person.training ? .5 : 1), 0);
  const trained = plan?.qa?.status === 'passed' ? 1 : .5;
  return Math.min(9, Math.round(Math.sqrt(effective) * 2.5 * trained));
}
function scopedPolish(state,plan,lead,reference,projection=null) {
  const result=polishResult(lead,reference);
  const pressure=projection?featurePressure(plan,projection.features):featurePolishPressure(state,plan);
  const scope=projection?packagePressure(plan.versionBump==='minor',projection.jobs.length):packagePolishPressure(plan);
  const initialScore=Number.isSafeInteger(plan?.initialPolishScore) &&
    plan.initialPolishScore>=8 && plan.initialPolishScore<=97 ? plan.initialPolishScore : null;
  // Once the original release date is committed, an overloaded update must
  // not appear more polished than the score promised at creation.
  const capped=(pressure.excess||scope.shortfall||scope.excess)&&initialScore!==null ?
    Math.min(result.score,initialScore) : result.score;
  // The two overload calculations describe the same integration workload.
  // Take the larger, not their sum, to avoid double charging nine features.
  const overloadPenalty=Math.max(pressure.penalty,scope.overloadPenalty);
  const qaBonus=testerPolishBonus(state,plan);
  const researchBonus=polishResearchBonus(state);
  const score=clamp(capped-overloadPenalty-scope.underfillPenalty+qaBonus+researchBonus,8,97);
  return { ...result,score,satisfaction:round(clamp((score-65)*.13,-7,4)),
    salesMultiplier:releasePolishSalesMultiplier(score),baseScore:result.score,
    initialScore,qaBonus,researchBonus,researchLevel:polishResearchLevel(state),
    featureCount:pressure.count,featureThreshold:pressure.threshold,
    excessFeatures:pressure.excess,overloadPenalty,
    featureOverloadPenalty:pressure.penalty,
    scopeRangeApplies:scope.applies,scopeCount:scope.count,
    scopeMinimum:scope.minimum,scopeMaximum:scope.maximum,
    scopeShortfall:scope.shortfall,scopeExcess:scope.excess,
    underfillPenalty:scope.underfillPenalty,
    scopeOverloadPenalty:scope.overloadPenalty,
    atFeatureThreshold:pressure.atThreshold };
}
// Quality is displayed in tenths out of five. Even a perfectly polished
// update opens one tenth for maintenance. Every 20 missing polish points
// adds another tenth, rounded to the nearest display step.
export function maintainedQuality(quality,loss) {
  return Math.max(0,Number((quality-loss).toFixed(2)));
}
export function aspectQualityLoss(score) {
  if (!Number.isFinite(score)) return 0;
  return (1+Math.round((100-clamp(score,0,100))/20))/10;
}
function releasePolish(state,plan,releaseWeek=plan?.targetWeek){
  const created=Number.isSafeInteger(plan?.createdWeek)?plan.createdWeek:gameWeek(state);
  const reference=Number.isInteger(plan?.polishWorkWeeks)&&plan.polishWorkWeeks>=6?
    plan.polishWorkWeeks:productionWindow(state,plan?.updateKind,plan).weeks;
  const scheduled=Number.isSafeInteger(releaseWeek)?releaseWeek:created+reference;
  const leadWeeks=Math.max(0,scheduled-created);
  return {...scopedPolish(state,plan,leadWeeks,reference),
    leadWeeks,productionWeeks:reference,
    recommendedWeeks:recommendedUpdateWeeks(state,plan?.updateKind,plan)};
}
function economicContext(state){
  const sat=clamp(Number.isFinite(state?.sat)?state.sat:65,0,100);
  const market=state?.ph===3?marketCompetition(state):{level:0};
  const latest=(state?.releases||[]).filter(r=>Number.isInteger(r.day)&&r.day<=state.d)
    .reduce((day,r)=>Math.max(day,r.day),Math.max(0,Number(state?.lw||1)-1)*7);
  const staleWeeks=Math.max(0,(Math.max(0,state?.d||0)-latest-42)/7);
  const staff=staffSummary(state);
  const grossWeekly=(Number.isFinite(state?.drev)&&state.drev>0?state.drev :
    Math.max(0,(state?.mau||0)*.12))*7;
  const burn=Math.max(0,staff.weeklyCost-grossWeekly);
  const runway=burn>0?Math.max(0,Number(state?.cash||0))/burn:52;
  const cashPressure=clamp((16-runway)/16,0,1);
  const urgency=clamp((100-sat)/100*.75+clamp(market.level/8,0,1)*.5+
    Math.min(1,staleWeeks/12)*.45+cashPressure*.65,0,2.3);
  return {satisfaction:sat,competition:round(market.level),staleWeeks:round(staleWeeks),
    runwayWeeks:round(Math.min(52,runway)),cashPressure:round(cashPressure),urgency:round(urgency)};
}
// Search every permissible completion week. Maximize forecast reception and
// first-eight-week sales while charging a real opportunity cost for waiting.
// The team estimate is a reference for polish, NOT a rule that extends dates.
function assessUpdateDeadline(state,kind='major',plan=null,projection=null){
  const production=productionWindow(state,kind,plan,projection);
  const reference=!projection && Number.isInteger(plan?.polishWorkWeeks)&&plan.polishWorkWeeks>=6?
    plan.polishWorkWeeks:production.weeks;
  const economy=economicContext(state);
  let best=null;
  for(let weeks=MIN_UPDATE_LEAD_WEEKS;weeks<=MAX_UPDATE_LEAD_WEEKS;weeks++){
    const effect=scopedPolish(state,plan,weeks,reference,projection);
    const salesGain=(effect.salesMultiplier-1)*10;
    const opportunityCost=(weeks-MIN_UPDATE_LEAD_WEEKS)*
      (.10+.085*economy.urgency+(kind==='hotfix'?.025:0));
    const risky=weeks<reference?.08*(reference-weeks):0;
    const utility=effect.satisfaction*.85+salesGain+
      (effect.score-65)*.015-opportunityCost-risky;
    if(!best||utility>best.utility+1e-6){
      best={weeks,score:effect.score,satisfaction:effect.satisfaction,
        salesMultiplier:effect.salesMultiplier,utility:round(utility),
        opportunityCost:round(opportunityCost)};
    }
  }
  return {...best,releaseWeek:gameWeek(state)+best.weeks,
    ...(projection?{projected:scopedPolish(state,plan,plan.targetWeek ?
      plan.targetWeek-(plan.createdWeek||gameWeek(state)) : best.weeks,reference,projection)}:{}),
    productionWeeks:reference,roleWeeks:production.byRole,
    backlog:production.backlog,capacity:production.capacity,
    missingRoles:production.missingRoles,qaWeeks:production.testingWeeks,
    economy};
}
function recommendedUpdateWeeks(state,kind='major',plan=null){
  return assessUpdateDeadline(state,kind,plan).weeks;
}
// Later releases replace the previous sales uplift and the effect fades
// smoothly over eight weeks; no paid currency or banner revenue is duplicated.
function polishSalesEffect(state){
  const day=Number.isSafeInteger(state?.d)&&state.d>=0?state.d:0;
  // Never reward a planned or future-dated publication. Clamping a negative
  // age to zero used to give tomorrow's polished release its full revenue
  // bonus *today*, even though releaseSalesMomentum correctly waited.
  const last=(Array.isArray(state?.releases)?state.releases:[])
    .filter(r=>Number.isSafeInteger(r?.polishScore)&&
      r.polishScore>=0&&r.polishScore<=100&&
      Number.isSafeInteger(r.day)&&r.day>=0&&r.day<=day)
    .reduce((recent,r)=>!recent||r.day>=recent.day?r:recent,null);
  if(!last)return 1;
  const age=day-last.day;
  return round(1+(releasePolishSalesMultiplier(last.polishScore)-1)*
    clamp(1-age/56,0,1));
}
export {MIN_UPDATE_LEAD_WEEKS,MAX_UPDATE_LEAD_WEEKS,gameWeek,
  minimumUpdateWeek,productionWindow,assessUpdateDeadline,
  recommendedUpdateWeeks,releasePolish,polishSalesEffect,
  releasePolishSalesMultiplier,FEATURE_POLISH_THRESHOLD,featurePolishPressure,
  FEATURE_SERIES_SCOPE_MIN,FEATURE_SERIES_SCOPE_MAX,packagePolishPressure};
