import { ASP } from './feature-areas.js';
import { liveFeatureQuote, liveFeatureLimit, packagedFeatures } from './live-feature-plan.js';
import { forGroup, technologySummary } from './game-technology.js';
import { esc, $f } from './utils.js';

const wp=amount=>Number(amount.toFixed(2))+' WP';

// Group charges exactly as they are booked. Launch core choices share a
// curve, while live picks use individual quotes in their order of selection.
export function selectionReview(state,plan,quote,limit){
  const live=!!plan;
  const rows=ASP.map(([key,name])=>{
    const area=quote.areas?.find(row=>row.key===key);
    const items=live?quote.selected.filter(item=>item.group===key):area.selected;
    if(!items.length)return '';
    let cost=live?0:area.cost,work=live?0:area.need;
    let prior=0;
    const pills=items.map(item=>{
      const label=item.name||item.label;
      if(live){
        const price=liveFeatureQuote(state,item,prior);
        if(item.aspectTrack)prior++;
        cost+=price.cost;
        work+=price.need;
      }
      const extras=forGroup((live?plan.technologyPicks:state.launchTechnology)||[],item.id);
      const destination=extras.length?'option:'+extras[0]:item.id;
      const remove=live?"toggleLiveFeature("+plan.id+",'"+item.id+"')":"toggleLaunchFeature('"+item.id+"')";
      return '<span class="review-choice"><button type="button" onclick="showFeature(\''+destination+'\')">'+
        esc(label)+(extras.length?'<small>'+esc(technologySummary(extras))+'</small>':'')+'</button>'+
        '<button type="button" aria-label="Remove '+esc(label)+'" onclick="'+remove+'">×</button></span>';
    }).join('');
    return '<div class="review-area"><div><strong>'+esc(name)+'</strong><small>'+$f(cost)+' · '+wp(work)+
      '</small></div><div>'+pills+'</div></div>';
  }).join('');
  const assigned=live?packagedFeatures(state,plan).length:0;
  const count=live?quote.selected.length:quote.count;
  const total=count+assigned;
  const slots=live?total+'/'+liveFeatureLimit+' slots':'';
  const left=limit-quote.cost;
  const line='<span'+(left<0?' class="bad"':'')+'>'+$f(Math.abs(left))+(left<0?' over budget':' remaining')+'</span>';
  const note=live && plan.versionBump==='major' && total<5?
    ' · '+(5-total)+' more for a major update':'';
  const summary='<span>'+(live?slots:rows?quote.areas.filter(area=>area.selected.length).length+' of '+ASP.length+' areas':'Choose a feature to begin')+note+'</span>'+line;
  if(!rows)return '<div class="review-empty">'+summary+'</div>';
  return '<details class="catalog-review" data-detail-key="feature-review:'+(plan?.id||'launch')+'">'+
    '<summary><strong>Review selections</strong>'+summary+'</summary>'+rows+'</details>';
}
