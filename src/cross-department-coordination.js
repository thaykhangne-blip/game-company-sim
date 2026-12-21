// v0.19: one shared, read-only capacity forecast for manager/CEO negotiation.
// Jobs still run through the original simulation work() allocator, not this model.
import { liveUpdateRoleCapacity, companyStaff } from './studio-staff.js';
import { ROSTER_PIPELINES } from './roster-catalog.js';
import { departmentForRole } from './organization-model.js';
import { managementCoverage } from './department-managers.js';
import { currentProfile } from './employee-wellbeing.js';

const ROLES=Object.freeze(['des','art','eng','cm']);
const LABELS=Object.freeze({des:'Design',art:'Art',eng:'Engineering',cm:'Community'});
const roleValues=()=>Object.fromEntries(ROLES.map(role=>[role,0]));
const number=x=>typeof x==='number'&&Number.isFinite(x)?x:0;
const weekOf=state=>Math.floor(Math.max(0,number(state?.d))/7)+1;
const allJobs=state=>Object.entries(state?.jobs||{});
const planActive=plan=>['draft','qa','ready'].includes(plan?.status);
const publishedPlan=state=>state?.releasePlans?.find(plan=>planActive(plan))||null;

// Approximate work for yet-to-be-commissioned CEO targets; never claim that
// the hypothetical work already exists. Real jobs replace this forecast.
const PLANNED_UNITS=Object.freeze({
  features:[40,{des:.3,eng:.7}],
  patches:[16,{cm:.15,eng:.85}],
  characters:[16,{des:.3,art:.4,eng:.3}],
  weapons:[10,{des:.2,art:.5,eng:.3}],
  events:[24,{des:.25,art:.35,eng:.4}],
  improvements:[30,{des:.25,art:.2,eng:.55}]
});
function planningDemand(plan){
  const demand=roleValues(),targets=plan?.executive?.directives?.targets||{};
  for(const [key,[unit,shares]] of Object.entries(PLANNED_UNITS)){
    const count=Number.isSafeInteger(targets[key])?Math.max(0,targets[key]):0;
    for(const [role,share] of Object.entries(shares))demand[role]+=count*unit*share;
  }
  return demand;
}
// A job is counted once across its remaining stages, not again for each
// department, even when design/art/engineering share the same project.
function remainingByRole(key,job){
  const result=roleValues();
  if(!job||!Number.isFinite(job.need)||!Number.isFinite(job.prog)||
     job.need<=job.prog)return result;
  if(Array.isArray(job.stages)&&job.stages.length){
    let offset=0;
    for(const stage of job.stages){
      const start=offset,end=Math.min(job.need,start+number(stage.need));
      offset=end;
      const remaining=Math.max(0,end-Math.max(start,job.prog));
      if(Object.hasOwn(result,stage.role))result[stage.role]+=remaining;
    }
  }else if(Array.isArray(job.roles)){
    const roles=[...new Set(job.roles)].filter(role=>Object.hasOwn(result,role));
    if(roles.length)for(const role of roles)
      result[role]+=(job.need-job.prog)/roles.length;
  }
  return result;
}
function currentWorkDemand(state,plan){
  const result=roleValues();
  let activeJobs=0;
  for(const [key,job] of allJobs(state)){
    if(!job||!Number.isFinite(job.need)||job.need<=job.prog)continue;
    const linked=job.releaseManaged===true || key==='releaseqa:'+plan.id ||
      key.startsWith('bugfix:') &&
      (plan.bugFixIds||[]).includes(Number(key.slice('bugfix:'.length)));
    if(!linked)continue;
    activeJobs++;
    const parts=remainingByRole(key,job);
    for(const role of ROLES)result[role]+=parts[role];
  }
  return {demand:result,activeJobs};
}
// Shared weekly capacity is allocated once in simulation.work(). A time-sensitive
// approved release can receive a larger *share*, never additional capacity.
function workPriorityWeight(state,plan,key){
  if(!plan||!planActive(plan)||plan.executive?.status!=='approved')return 1;
  const job=state.jobs?.[key];
  if(!job||job.releaseManaged!==true && key!=='releaseqa:'+plan.id)return 1;
  const linked=key==='releaseqa:'+plan.id ||
    (plan.contentKeys||[]).includes(key) ||
    key.startsWith('u:') && (state.updates||[]).some(row=>
      row.id===Number(key.slice(2))&&row.commissionPlanId===plan.id) ||
    key.startsWith('r:') && (state.items||[]).some(row=>
      row.id===Number(key.slice(2))&&row.commissionPlanId===plan.id) ||
    key.startsWith('i:') && job.commissionPlanId===plan.id;
  if(!linked)return 1;
  const lead=Number.isSafeInteger(plan.targetWeek)?plan.targetWeek-weekOf(state):Infinity;
  return lead<=3?1.7:lead<=6?1.3:1.08;
}
function averageFatigue(state,role){
  const employees=(state.staff?.employees||[]).filter(e=>e.role===role);
  if(!employees.length)return 0;
  return Math.round(employees.reduce((sum,e)=>sum+currentProfile(state,e).fatigue,0)/employees.length);
}
function makeNegotiation(state,plan) {
  if(!plan||!planActive(plan))return null;
  const now=weekOf(state);
  const weeksLeft=Number.isSafeInteger(plan.targetWeek)?
    Math.max(0,plan.targetWeek-now):null;
  // Reserve at least one QA/release preparation week, and show the difference
  // from the player's explicit deadline without moving the date.
  const productionWeeks=weeksLeft===null?null:Math.max(1,weeksLeft-1);
  const {demand:committed,activeJobs}=currentWorkDemand(state,plan);
  const forecast=planningDemand(plan);
  const draftForecast=activeJobs===0 && plan.status==='draft';
  const source=draftForecast?'Proposed scope (estimate)':'Commissioned work (remaining)';
  const load=draftForecast?forecast:committed;
  const rows=ROLES.map(role=>{
    const staff=(state.staff?.employees||[]).filter(e=>e.role===role);
    const capacity=Math.max(0,number(liveUpdateRoleCapacity(state,role)));
    const backlog=Math.round(load[role]*10)/10;
    const requiredWeeks=backlog===0?0:capacity>0?backlog/capacity:null;
    const utilization=productionWeeks===null?null:
      backlog===0?0:capacity>0?backlog/(capacity*productionWeeks):Infinity;
    const fatigue=averageFatigue(state,role);
    const dept=departmentForRole(role);
    const managed=managementCoverage(state,dept);
    const severity=backlog===0?'clear':capacity<=0?'uncovered':
      utilization!==null && utilization>1.2?'critical':
      utilization!==null && utilization>0.85?'tight':
      fatigue>=70?'fatigued':'covered';
    return {role,label:LABELS[role],department:dept,
      manager:managed.available?managed.head?.employee?.name||null:null,
      headcount:staff.length,capacity,backlog,requiredWeeks,utilization,
      fatigue,severity};
  });
  const bottlenecks=rows.filter(r=>['critical','tight','uncovered'].includes(r.severity));
  const fatigued=rows.filter(r=>r.headcount && r.fatigue>=60);
  // Payroll draws from the shared bank. Capacity stays local to the project.
  const payroll=Math.max(0,number(companyStaff(state).payroll));
  // work() advances a job by at most one stage per weekly tick. Even a
  // fully staffed team needs these sequential steps, final QA and the
  // pre-release deadline check. Independent pipelines can run in parallel.
  const targets=plan.executive?.directives?.targets;
  const stages=draftForecast && !plan.contentKeys?.length ?
    Math.max(targets?.characters ? ROSTER_PIPELINES.character.length : 0,
      targets?.weapons ? ROSTER_PIPELINES.weapon.length : 0) : 0;
  const minimumLead=stages ? stages+2 : 0;
  const scheduleRisk=weeksLeft!==null && weeksLeft<minimumLead;
  const weeksInBudget=payroll>0?Math.max(0,number(state.cash))/payroll:Infinity;
  const runwayPressure=weeksLeft!==null && payroll>0 &&
    weeksInBudget<weeksLeft+4;
  const recommendations=[];
  const add=(department,title,detail,route)=>{
    const coverage=managementCoverage(state,department);
    recommendations.push({department,owner:coverage.available?'manager':'ceo',
      managerName:coverage.available?coverage.head.employee.name:null,
      title,detail,route});
  };
  if(scheduleRisk)
    add('qa','Allow time for roster production',
      'At least '+minimumLead+' weeks are needed for '+stages+
      ' roster stages, QA and release preparation. Review the date before approval.','brief');
  if(bottlenecks.length)
    add('development','Resolve production bottleneck',
      bottlenecks.map(x=>x.label).join(', ')+
      ' exceeds its shared role capacity. Rebalance scope before approval; the same employees cannot work in two departments at once.',
      'brief');
  if(fatigued.length)
    add('hr','Protect workforce recovery',
      fatigued.map(x=>x.label+' '+x.fatigue+'% fatigue').join(' · ')+
      '. Review functional-team rotation, interns and leave before committing overtime.',
      'teams');
  if(runwayPressure)
    add('finance','Protect cash runway',
      'Current cash covers about '+Math.floor(weeksInBudget)+
      ' weeks of studio payroll before other expenses. Review staffing and outsourcing.',
      'finance');
  if(bottlenecks.length && weeksLeft!==null && weeksLeft<=3)
    add('qa','Protect release testing',
      'The current target leaves limited time for QA and bug fixing. Final QA remains mandatory; extensions follow existing release rules.',
      'releases');
  if(!recommendations.length)
    add('development','Maintain the approved schedule',
      'No measured team-capacity conflict is visible. Keep the planned scope and QA gate under review.',
      'releases');
  return {planId:plan.id,week:now,leadWeeks:weeksLeft,productionWeeks,
    source,activeJobs,rows,bottlenecks:bottlenecks.map(row=>row.role),
    payroll,runwayPressure,minimumLead,scheduleRisk,recommendations,
    state:bottlenecks.length || scheduleRisk || runwayPressure?'at-risk':fatigued.length?'fatigued':'on-track'};
}
export { ROLES, planningDemand, remainingByRole, currentWorkDemand, makeNegotiation,
  workPriorityWeight };
