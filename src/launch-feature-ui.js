import { catalogFinder } from './catalog-finder.js';
import { selectionReview } from './feature-review-ui.js';
import { foundations } from './feature-areas.js';
import { aspectPanels, qualityText } from './aspect-feature-ui.js';
import { launchMarketingCost } from './launch-marketing.js';
import { launchFeatureProposal } from './manager-launch-features.js';
import { projectCash } from './company-resources.js';
import { areaButton, catalogArea } from './feature-area-ui.js';
import { technologyPanels } from './game-technology-ui.js';
import { C } from './config.js';
import { launchQuote } from './launch-features.js';
import { readinessSnapshot } from './readiness-dashboard.js';
import { inlineAdvisor } from './advisor-ui.js';
import { esc, $f } from './utils.js';

function areaNames(area) {
  return [...area.selected.map(item=>item.label),area.technology].filter(Boolean).join(' · ');
}
function featureList(area) {
  return area.options.map(option=>'<button type="button" class="bt launch-feature-option" '+
    'data-feature="'+option.id+'" aria-pressed="'+option.selected+'" '+
    'onclick="toggleLaunchFeature(\''+option.id+'\')"><span><strong>'+esc(option.label)+
    '</strong><small>'+esc(foundations.find(item=>item.launchId===option.id).description)+'</small></span>'+
    '<span aria-hidden="true">'+(option.selected?'✓':'+')+'</span></button>').join('');
}
function launchArea(area,tile) {
  if(tile){
    const names=areaNames(area);
    return '<button class="aspect-summary-card" onclick="selectDevelopmentTab(\''+area.key+'\')">'+
      '<span>'+area.icon+' '+esc(area.name)+(tile.pending?'<span class="pending-design-mark">!</span>':'')+'</span>'+
      (names?'<small>'+esc(names)+'</small>':'')+'<small>'+esc(tile.status)+(area.need?' · '+tile.percent+'%':'')+
      '</small></button>';
  }
  const next=area.next;
  return '<div class="launch-feature-options" role="group" aria-label="'+esc(area.name)+'">'+featureList(area)+'</div>'+
    '<div class="launch-feature-foot"><span data-launch-quality="'+area.key+'">'+
      (next?'Next core feature · +'+qualityText(next.points)+' pts · +'+$f(next.cost)+' · +'+next.work+' WP':'All core features selected')+
    '</span>'+inlineAdvisor('investment',area.key)+'</div>';
}
function launchGroups(state,areas,remaining) {
  const selected=catalogArea(state);
  const panels=technologyPanels(state,null,{areas});
  const tiles=new Map(state.ph===0?[]:readinessSnapshot(state).tiles.map(tile=>[tile.id,tile]));
  return '<div class="live-feature-areas" role="group" aria-label="Feature category">'+
    areas.map(area=>{
      const tile=tiles.get(area.key);
      const detail=tile ? (tile.pending?'Action required':area.need?tile.percent+'% complete':tile.status) :
        area.selected.length+' selected · '+qualityText(area.quality)+'/5';
      return areaButton(area.key,area.name,area.icon,area.key===selected,detail,tile?.pending);
    }).join('')+'</div>'+
    areas.map(area=>{
      const tile=tiles.get(area.key);
      return '<section class="feature-group launch-feature-category" data-feature-area="'+area.key+
        '" data-feature-group="'+area.key+'" id="catalog-'+area.key+'" aria-label="'+esc(area.name)+'"'+
        (area.key===selected?'':' hidden')+'>'+launchArea(area,tile)+
          aspectPanels(state,area.key,{area,editing:state.ph===0,panels,remaining})+'</section>';
    }).join('');
}
export function launchManagerPicks(state) {
  const proposal=launchFeatureProposal(state);
  if(!proposal)return '';
  return '<div class="ceo-feature-summary"><strong>'+esc(proposal.manager)+' · Manager picks</strong>'+
    '<span>'+esc(proposal.additions.join(' · '))+'</span>'+
    '<span>Launch total · '+$f(proposal.cost)+' · '+proposal.work+' WP</span>'+
    '<button class="bt" type="button" onclick="useLaunchFeatureProposal()">Add manager picks</button></div>';
}
function featureCatalog(state) {
  const quote=launchQuote(state);
  const {areas,count,cost,work,points}=quote;
  if(state.ph!==0)return '<section class="c live-feature-catalog"><div class="workspace-header"><h3>Feature catalog</h3>'+
    '<button class="bt" onclick="selectDevelopmentTab(\'overview\')">Release Planner</button></div>'+launchGroups(state,areas)+'</section>';
  const auth=state.executivePlanning?.launch;
  const available=projectCash(state);
  const budget=auth && auth.status!=='legacy'?Math.min(auth.directives.budget,available):available;
  const limit=Math.max(0,budget-launchMarketingCost(auth?.directives));
  return '<section class="c launch-catalog-header live-feature-catalog"><div class="workspace-header"><h3>Feature catalog</h3>'+
    '<div class="workspace-actions"><button class="bt" onclick="selectDevelopmentTab(\'overview\')">Release Planner</button>'+
    '<button type="button" class="bt on" onclick="selectDevelopmentTab(\'brief\')">Review CEO Brief</button></div></div>'+
    '<div class="launch-quote" role="status" aria-live="polite"><span>Selected <b>'+count+'</b></span>'+
    '<span>Production cost <b'+(cost>limit?' class="bad"':'')+'>'+$f(cost)+'</b></span>'+
    '<span title="'+(work/C.pts)+' person-weeks at starting capacity">Workload <b>'+work+' WP</b></span>'+
    '<span>Live Improvements <b>'+qualityText(points)+' / '+(areas.length*5)+'</b></span>'+
    '</div>'+selectionReview(state,null,quote,limit)+
    (cost>limit?'<p class="bad" role="alert">'+(budget===available?'Available funds':'CEO budget')+
      ' exceeded by '+$f(cost-limit)+'.</p>':'')+
    launchManagerPicks(state)+catalogFinder('launch')+launchGroups(state,areas,limit-cost)+'</section>';
}
function launchFeatureBreakdown(state,quote=launchQuote(state)) {
  if(state.ph>0 && !state.launchFeatures)return '';
  if(!quote.count)return '';
  const rows=quote.areas.filter(area=>area.selected.length).map(area=>{
    const job=state.jobs?.['a:'+area.key];
    const status=state.ph===0?$f(area.cost)+' · '+area.need+' WP · '+qualityText(area.quality)+'/5':
      job?Math.floor(job.prog)+' / '+Math.ceil(job.need)+' WP':'Complete';
    const choose=state.ph===0?"chooseFeatureArea('"+area.key+"');":"";
    return '<button type="button" class="launch-scope-row" onclick="'+choose+'selectDevelopmentTab(\''+
      (state.ph===0?'features':area.key)+'\')"><strong>'+esc(area.name)+'</strong><span>'+
      esc(areaNames(area))+'</span><b>'+status+'</b></button>';
  }).join('');
  return '<details class="c dashboard-drawer launch-scope" data-detail-key="launch:features">'+
    '<summary><strong>Launch features · '+quote.count+'</strong><span>'+
    (state.ph===0?$f(quote.cost)+' · '+quote.work+' WP':'View production')+'</span></summary>'+rows+'</details>';
}
export { featureCatalog, launchFeatureBreakdown };
