import { ASP } from './config.js';
import { aspectScore } from './aspect-features.js';
import { qualityFeatures } from './live-feature-plan.js';
import { launchQuote, completedLaunchQuality } from './launch-features.js';
import { aspectQualityLoss, releasePolish, maintainedQuality } from './update-timing.js';
import { esc } from './utils.js';

// Read from the same proposed package as the approval quote. Uncommissioned
// draft picks and paid work on older saves also contribute before maintenance.
export function featureScorePreview(state,plan,polish) {
  const launch=state.ph!==3;
  const quote=launch?launchQuote(state):null;
  const dated=Number.isSafeInteger(plan?.createdWeek)&&Number.isSafeInteger(plan?.minimumReleaseWeek);
  const loss=dated?aspectQualityLoss((polish||releasePolish(state,plan)).score):0;
  const features=plan?qualityFeatures(state,plan,true):[];
  const rows=ASP.map(([key,name])=>{
    const current=state.q?.[key]??0;
    let projected=current;
    if(launch){
      const job=state.jobs?.['a:'+key];
      projected=job?completedLaunchQuality(state,key,job):
        state.ph===0?quote.areas.find(area=>area.key===key).quality:current;
    }else if(plan){
      const legacy=plan.contentKeys?.some(id=>id.startsWith('improvement:'+key+':'));
      const items=features.filter(item=>item.group===key);
      projected=maintainedQuality(aspectScore(Math.min(5,current+Number(!!legacy)),items),loss);
    }
    return {key,name,current,projected,delta:Number((projected-current).toFixed(2))};
  });
  return {rows,loss};
}

export function featureScoreView(state,plan,polish) {
  const {rows,loss}=featureScorePreview(state,plan,polish);
  const launch=state.ph!==3;
  return '<section class="brief-scores" data-feature-scores><header><h4>Quality scores</h4>'+
    '<small class="mu">'+(launch?'At launch':plan?'Current → Projected':'Current')+' · out of 5</small></header>'+
    '<div class="brief-score-grid">'+rows.map(({key,name,current,projected,delta})=>{
      const change=delta>0?'gain':delta<0?'loss':'steady';
      const label=(delta<0?'−':delta>0?'+':'')+Math.abs(delta).toFixed(2);
      const values=(plan?current.toFixed(2)+' → ':'')+'<b>'+projected.toFixed(2)+'</b>';
      return '<div class="brief-score '+change+'" data-feature-score="'+key+'"><div>'+
        '<strong>'+esc(name)+'</strong><span>'+values+'</span>'+
        (plan?'<b class="score-change">'+label+'</b>':'')+'</div>'+
        '<div class="score-track" aria-hidden="true"><i style="width:'+Math.min(current,projected)*20+'%"></i>'+
        '<i style="width:'+Math.abs(delta)*20+'%"></i></div></div>';
    }).join('')+'</div>'+
    (loss?'<small class="mu" data-quality-forecast>Includes −'+loss.toFixed(2)+
      ' per area after release at projected polish.</small>':'')+'</section>';
}
