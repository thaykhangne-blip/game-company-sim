// Read-only estimates for the planner, package editor and approval preview.
// Work advances one stage per job per week. Assume timely decisions, no future
// hires or rework, and a shared queue for each specialist role.
import { ASPECT_STAGES, GACHA_STAGES } from './config.js';
import { roleCapacity, liveUpdateRoleCapacity, qaWorkRate } from './studio-staff.js';
import { gameWeek, releasePolish } from './update-timing.js';
import { launchWork } from './launch-features.js';
import { releaseReadiness, hasPackagedScope } from './release-planning.js';
import { isExecutiveAuthorized } from './executive-planning.js';
import { managerForRing, previewCommission } from './manager-release-commission.js';

const round=n=>Number(n.toFixed(1));
const remaining=job=>Math.max(0,(job?.need||0)-(job?.prog||0));

function segments(job) {
  if(!job?.stages?.length)
    return [{role:job.roles?.[0]||'eng',left:remaining(job)}];
  let done=job.prog||0;
  const parts=[];
  for(const stage of job.stages){
    const used=Math.min(done,stage.need);
    done-=used;
    if(stage.need-used>1e-8)parts.push({role:stage.role,left:stage.need-used});
  }
  return parts;
}
function schedule(state,jobs,testing,target) {
  const capacity=state.ph===3?liveUpdateRoleCapacity:roleCapacity;
  const rates=new Map();
  const rate=role=>{
    if(!rates.has(role))rates.set(role,capacity(state,role));
    return rates.get(role);
  };
  const queue=jobs.filter(job=>remaining(job)>1e-8).map(segments).filter(row=>row.length);
  const missing=new Set();
  for(const row of queue)for(const {role} of row)if(!rate(role))missing.add(role);
  if(testing && !rate('eng'))missing.add('eng');
  if(missing.size)return {missing:[...missing]};
  let weeks=0;
  while(queue.length){
    if(weeks>=520)return {long:true};
    const workers={};
    for(const [part] of queue)workers[part.role]=(workers[part.role]||0)+1;
    for(let i=queue.length-1;i>=0;i--){
      const row=queue[i],part=row[0];
      part.left-=rate(part.role)/workers[part.role];
      if(part.left<=1e-8)row.shift();
      if(!row.length)queue.splice(i,1);
    }
    weeks++;
  }
  const finish=gameWeek(state)+weeks+(testing ? Math.ceil(testing/(rate('eng') * qaWorkRate(state))) : 0);
  return {finish,buffer:target?target-finish:null};
}

function launchForecast(state,quote) {
  const auth=state.executivePlanning?.launch;
  const budget=auth?.status==='legacy'?null:auth?.directives?.budget;
  const design=state.ph===0;
  const features=design ? quote.areas.filter(area=>area.need).map(({key,need})=>({
    need,stages:ASPECT_STAGES[key].map(([,role,pct])=>({role,need:need*pct/100}))
  })) : Object.entries(state.jobs||{}).filter(([key])=>key.startsWith('a:')).map(([,job])=>job);
  // Events may run past launch. Include only pipelines that hold up QA.
  const other=Object.entries(state.jobs||{}).filter(([key])=>
    key==='gacha'||key.startsWith('r:')).map(([,job])=>job);
  if(!state.gacha && !state.jobs?.gacha && state.ph<2)
    other.push({need:30,stages:GACHA_STAGES.map(([,role,pct])=>({role,need:30*pct/100}))});
  const work=design ? quote.work : launchWork(state,quote.areas).total;
  const jobs=[...features,...other];
  const testing=state.qa ? 0 : state.jobs?.qa ? remaining(state.jobs.qa) : 30;
  const left=jobs.reduce((total,job)=>total+remaining(job),0);
  const booked=auth?.approvedReport?.financial?.plannedInvestment;
  return {budget,cost:!design && booked!=null?booked:quote.cost,launch:true,
    partial:state.ph<2 && !state.items?.length,
    work:round(work+other.reduce((sum,job)=>sum+job.need,0)),left:round(left),testing:round(testing),
    ...(quote.count||!design ? schedule(state,jobs,testing,state.lw) : {})};
}

// Rehearse the actual approval on a private copy. Never post simulated charges,
// assign jobs or change project ownership when rendering the workspace.
function packagePreview(state,plan) {
  if(!plan || plan.status!=='draft' || isExecutiveAuthorized(state,plan))return null;
  const managed=['features','events','marketing','qa'].some(key=>managerForRing(state,key));
  if(!managed&&!plan.featurePicks?.length)return null;
  const prepared=previewCommission(state,plan);
  if(!prepared.ok)return {error:prepared.error};
  const {preview,draft,result}=prepared;
  const ready=releaseReadiness(preview,draft);
  const prior=new Set(plan.contentKeys);
  const additions=ready.content.filter(item=>!prior.has(item.key));
  const extras=Object.entries(draft.delegatedScope?.optional||{}).filter(([key,value])=>
    value==='planned' && value!==plan.delegatedScope?.optional?.[key] && key!=='cosmetics').map(([key])=>key);
  return {managed,preview,draft,ready,additions,extras,charge:result.spent,gaps:result.gaps};
}
function packageJobs(state,r) {
  return [...r.content.map(item=>state.jobs?.[item.jobKey]||state.releaseContent?.[item.key]?.job||item),
    ...r.bugIds.map(id=>state.jobs?.['bugfix:'+id]||r.bugEstimates?.get(id)),r.endgame?.job].filter(Boolean);
}

function updateForecast(state,plan,ready,proposal=null,polish=null) {
  const proposed=proposal?.ready;
  const scope=proposed||ready,model=proposed?proposal.preview:state;
  const actual=packageJobs(state,ready);
  const known=actual.reduce((sum,job)=>sum+(job.researchSnapshot?.cost||0),0);
  // Manager spending already includes the production jobs it commissioned.
  const committed=Math.max(known,plan.delegatedScope?.spent||0);
  const testing=scope.qaPassed?0:remaining(scope.qa);
  const hasWork=hasPackagedScope(proposed?proposal.draft:plan);
  return {cost:committed+(proposal?.charge||0),budget:plan.executive?.directives?.budget,
    charge:proposal?.charge,work:round(scope.need),left:round(scope.remaining),
    testing:hasWork?round(testing):null,
    polish:hasPackagedScope(plan)?(polish||releasePolish(state,plan)).score:null,
    ...(hasWork&&!scope.missing.length ? schedule(model,packageJobs(model,scope),testing,plan.targetWeek) : {})};
}
export { launchForecast, updateForecast, packagePreview };
