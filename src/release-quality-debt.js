// Saved quality debt from deliberately releasing unfinished content.
// Player frustration and lost sales grow for four weeks; later updates may repair it.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const round=v=>Number(v.toFixed(3));
const valid=r=>r&&Number.isSafeInteger(r.releaseId)&&r.releaseId>0&&
  Number.isSafeInteger(r.day)&&r.day>=0&&Number.isFinite(r.severity)&&
  r.severity>=0&&r.severity<=8&&Number.isSafeInteger(r.unfinished)&&r.unfinished>=0;
function recordRushedQuality(state,releaseId,unfinished,qaPassed=false){
 if(!state||!Number.isSafeInteger(releaseId)||releaseId<=0)return null;
 const severity=clamp(1+unfinished*.65+(qaPassed?0:1.5),1,7);
 state.rushedReleases??=[];
 if(!Array.isArray(state.rushedReleases)||state.rushedReleases.some(r=>r.releaseId===releaseId))return null;
 const row={releaseId,day:Math.floor(state.d),severity:round(severity),unfinished};
 state.rushedReleases.push(row);
 state.rushedReleases=state.rushedReleases.slice(-20);
 return row;
}
function rushedQualityPressure(state){
 const day=Math.max(0,Math.floor(Number.isFinite(state?.d)?state.d:0));
 const impact=(state?.rushedReleases||[]).filter(valid).reduce((n,r)=>{
   const weeks=Math.max(0,(day-r.day)/7);
   return n+r.severity*clamp(.35+weeks*.12,.35,1);
 },0);
 return {severity:round(impact),dailySatisfactionLoss:round(clamp(impact*.023,0,.18)),
   revenueMultiplier:round(clamp(1-impact*.035,.55,1)),
   demandMultiplier:round(clamp(1-impact*.03,.56,1))};
}
function repairRushedQuality(state,amount){
 if(!Array.isArray(state?.rushedReleases)||!Number.isFinite(amount)||amount<=0)return 0;
 let left=amount,repaired=0;
 for(const r of state.rushedReleases){
   if(!valid(r)||left<=0)continue;
   const fixed=Math.min(r.severity,left);
   r.severity=round(r.severity-fixed);left-=fixed;repaired+=fixed;
 }
 state.rushedReleases=state.rushedReleases.filter(r=>valid(r)&&r.severity>0);
 return round(repaired);
}
function validRushedQuality(state){
 return state?.rushedReleases===undefined||Array.isArray(state.rushedReleases)&&
 state.rushedReleases.length<=20&&state.rushedReleases.every(valid)&&
 new Set(state.rushedReleases.map(r=>r.releaseId)).size===state.rushedReleases.length&&
 state.rushedReleases.every(r=>r.day<=state.d);
}
export {recordRushedQuality,rushedQualityPressure,repairRushedQuality,validRushedQuality};
