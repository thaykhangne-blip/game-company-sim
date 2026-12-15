// v0.19: frozen CEO after-action reviews for releases. No extra simulation
// or fabricated approvals for old saves. Optional snapshot on published plans.
const TARGETS=['features','patches','characters','weapons','events','improvements'];
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>integer(n)&&n>0;
const number=n=>typeof n==='number'&&Number.isFinite(n);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fromContents=(state,plan)=>{
  const counts=Object.fromEntries(TARGETS.map(t=>[t,0]));
  for(const row of plan?.contents||[]){
    if(row.type==='feature')counts.features++;
    if(row.type==='patch')counts.patches++;
    if(row.type==='event')counts.events++;
    if(row.type==='improvement')counts.improvements++;
    if(row.type==='character'||row.type==='weapon'){
      const itemId=Number(String(row.key||'').split(':').at(-1));
      const item=(state.items||[]).find(item=>item.id===itemId);
      if(item?.r===5)counts[row.type==='character'?'characters':'weapons']++;
    }
  }
  return counts;
};
function compileExecutiveReleaseReview(state,plan,atPublication=false){
  if(!plan||plan.status!=='published'||!positive(plan.id)||
     !integer(plan.publishedDay)||!positive(plan.publishedWeek))return null;
  const approved=plan.executive?.approvedReport||null;
  const targets=approved?.directives?.targets;
  const objectives=object(targets) &&
    TARGETS.every(k=>integer(targets[k])) ?
    Object.fromEntries(TARGETS.map(k=>[k,targets[k]])):null;
  const actual=fromContents(state,plan);
  const approvedWeek=positive(approved?.targetWeek)?approved.targetWeek:null;
  const originalWeek=positive(plan.originalTargetWeek)?
    plan.originalTargetWeek:approvedWeek;
  const cash=atPublication && number(state.cash)?Math.round(state.cash):null;
  return {version:1,planId:plan.id,
    publishedDay:plan.publishedDay,publishedWeek:plan.publishedWeek,
    originalWeek:originalWeek||null,approvedWeek,
    approvedBudget:number(approved?.financial?.budget)?
      Math.round(approved.financial.budget):null,
    cashAtPublication:cash,approvedCash:number(approved?.financial?.cash)?
      Math.round(approved.financial.cash):null,
    approvedQuality:typeof approved?.directives?.quality==='string'?
      approved.directives.quality:null,
    approvedWorkforce:typeof approved?.directives?.workforce==='string'?
      approved.directives.workforce:null,
    objectives,actual,deliveredCount:(plan.contents||[]).length,
    qaPassed:plan.qa?.status==='passed',
    polishScore:integer(plan.polishScore)?plan.polishScore:null,
    satisfactionGain:number(plan.satisfactionGain)?plan.satisfactionGain:null,
    delayCount:integer(plan.delayCount)?plan.delayCount:0,
    forcedDelayPenalty:number(plan.delayPenaltyTotal)?
      plan.delayPenaltyTotal:0,
    managerDepartments:Math.min(6,(approved?.management?.sections||[])
      .filter(row=>row.owner==='manager').length),
    bannerCount:(plan.bannerIds||[]).length,
    fixedBugs:(plan.fixedIssueIds||[]).length};
}
function validExecutiveReleaseReview(review,plan,state){
  if(review===undefined)return true;
  if(!object(review)||review.version!==1||review.planId!==plan.id||
     plan.status!=='published'||JSON.stringify(review).length>3200||
     !integer(review.publishedDay)||review.publishedDay>(state.d||0)||
     review.publishedDay!==plan.publishedDay||
     !positive(review.publishedWeek)||review.publishedWeek!==plan.publishedWeek||
     review.publishedWeek!==Math.floor(review.publishedDay/7)+1||
     ![review.originalWeek,review.approvedWeek].every(x=>x===null||positive(x))||
     ![review.approvedBudget,review.approvedCash,review.cashAtPublication].every(x=>
       x===null||number(x)&&x>=-1e12&&x<=1e12)||
     ![review.approvedQuality,review.approvedWorkforce].every(x=>x===null||
       typeof x==='string'&&x.length<=30)||
     !object(review.actual)||Object.keys(review.actual).length!==TARGETS.length||
     !TARGETS.every(key=>integer(review.actual[key])&&review.actual[key]<=200)||
     review.objectives!==null&&(!object(review.objectives)||
       Object.keys(review.objectives).length!==TARGETS.length||
       !TARGETS.every(key=>integer(review.objectives[key])&&review.objectives[key]<=30))||
     !integer(review.deliveredCount)||review.deliveredCount>300||
     typeof review.qaPassed!=='boolean'||
     review.polishScore!==null&&(!integer(review.polishScore)||review.polishScore>100)||
     review.satisfactionGain!==null&&(!number(review.satisfactionGain)||
       Math.abs(review.satisfactionGain)>100)||
     !integer(review.delayCount)||review.delayCount>10000||
     !number(review.forcedDelayPenalty)||review.forcedDelayPenalty<0||
     review.forcedDelayPenalty>2e8||
     !integer(review.managerDepartments)||review.managerDepartments>6||
     !integer(review.bannerCount)||review.bannerCount>100||
     !integer(review.fixedBugs)||review.fixedBugs>300)return false;
  return true;
}
function executiveReleaseReview(state,plan){
  if(!plan||plan.status!=='published')return null;
  return plan.executiveReview||compileExecutiveReleaseReview(state,plan);
}
function executiveReleaseHistory(state,limit=4){
  return (state?.releasePlans||[]).filter(plan=>plan.status==='published')
    .slice().sort((a,b)=>b.publishedDay-a.publishedDay||b.id-a.id)
    .slice(0,Math.max(0,Math.min(12,limit)))
    .map(plan=>({plan,review:executiveReleaseReview(state,plan)}))
    .filter(row=>!!row.review);
}
function reviewLesson(review){
  const missing=review.objectives?TARGETS.some(key=>
    review.actual[key]<review.objectives[key]):false;
  if(review.delayCount>0)
    return 'Build more time for production and QA into the next release plan.';
  if(review.satisfactionGain!==null&&review.satisfactionGain<0)
    return 'Prioritize polish and player reception in the next CEO brief.';
  if(missing)return 'Compare unfinished targets with the next production budget.';
  return 'Preserve the successful production and release cadence.';
}
export {TARGETS,fromContents,compileExecutiveReleaseReview,
  validExecutiveReleaseReview,executiveReleaseReview,executiveReleaseHistory,
  reviewLesson};
