import { technologyPanel } from './game-technology-ui.js';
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
    'onclick="toggleLaunchFeature(\''+option.id+'\')">'+esc(option.label)+
    '<span aria-hidden="true">'+(option.selected?'✓':'+')+'</span></button>').join('');
}
function category(area) {
  const next=area.next;
  return '<section class="c launch-feature-category" data-feature-area="'+area.key+'">'+
    '<div class="launch-feature-heading"><h3><span aria-hidden="true">'+area.icon+'</span> '+
    esc(area.name)+'</h3><span>'+area.selected.length+' / '+area.options.length+'</span></div>'+
    '<div class="launch-feature-options" role="group" aria-label="'+esc(area.name)+'">'+featureList(area)+'</div>'+
    '<div class="launch-feature-foot"><span>'+ (next?'Next +'+$f(next.cost)+' · +'+next.work+' WP':'All selected')+
    '</span>'+inlineAdvisor('investment',area.key)+'</div></section>';
}
function productionCatalog(state,areas) {
  const {tiles}=readinessSnapshot(state);
  return '<section class="c"><div class="workspace-header"><h3>Feature catalog</h3>'+
    '<button class="bt" onclick="selectDevelopmentTab(\'overview\')">Release Planner</button></div>'+
    '<div class="launch-feature-grid">'+areas.map(area=>{
      const tile=tiles.find(t=>t.id===area.key);
      const names=state.launchFeatures ? areaNames(area) : '';
      return '<button class="aspect-summary-card" data-feature-area="'+area.key+
        '" onclick="selectDevelopmentTab(\''+area.key+'\')"><span>'+area.icon+' '+esc(area.name)+
        (tile.pending?'<span class="pending-design-mark">!</span>':'')+'</span>'+
        (names?'<small>'+esc(names)+'</small>':'')+
        '<small>'+esc(tile.status)+(area.need||state.jobs?.['a:'+area.key]?' · '+tile.percent+'%':'')+'</small></button>';
    }).join('')+'</div></section>';
}
function featureCatalog(state) {
  const {areas,count,cost,work}=launchQuote(state);
  if(state.ph!==0)return technologyPanel(state)+productionCatalog(state,areas);
  const auth=state.executivePlanning?.launch;
  const limit=auth && auth.status!=='legacy'?Math.min(auth.directives.budget,state.cash):state.cash;
  return '<section class="c launch-catalog-header"><div class="workspace-header"><h3>Feature catalog</h3>'+
    '<div class="workspace-actions"><button class="bt" onclick="selectDevelopmentTab(\'overview\')">Release Planner</button>'+
    '<button class="bt on" onclick="selectDevelopmentTab(\'brief\')">Review CEO Brief</button></div></div>'+
    '<div class="launch-quote" role="status" aria-live="polite"><span>Selected <b>'+count+'</b></span>'+
    '<span>Production cost <b'+(cost>limit?' class="bad"':'')+'>'+$f(cost)+'</b></span>'+
    '<span>Workload <b>'+work+' WP</b></span>'+
    '<span title="One starting specialist produces 4 work points per week">Person-weeks <b>'+work/C.pts+'</b></span></div>'+
    (cost>limit?'<p class="bad" role="alert">'+(limit===state.cash?'Available funds':'CEO budget')+
      ' exceeded by '+$f(cost-limit)+'.</p>':'')+
    '</section>'+technologyPanel(state,null,{areas})+'<div class="launch-feature-grid">'+areas.map(category).join('')+'</div>';
}
function launchFeatureBreakdown(state) {
  if(state.ph>0 && !state.launchFeatures)return '';
  const quote=launchQuote(state);
  if(!quote.count)return '';
  const rows=quote.areas.filter(area=>area.selected.length).map(area=>{
    const job=state.jobs?.['a:'+area.key];
    const status=state.ph===0?$f(area.cost)+' · '+area.need+' WP':
      job?Math.floor(job.prog)+' / '+Math.ceil(job.need)+' WP':'Complete';
    return '<button type="button" class="launch-scope-row" onclick="selectDevelopmentTab(\''+
      (state.ph===0?'features':area.key)+'\')"><strong>'+esc(area.name)+'</strong><span>'+
      esc(areaNames(area))+'</span><b>'+status+'</b></button>';
  }).join('');
  return '<details class="c dashboard-drawer launch-scope" data-detail-key="launch:features">'+
    '<summary><strong>Launch features · '+quote.count+'</strong><span>'+
    (state.ph===0?$f(quote.cost)+' · '+quote.work+' WP':'View production')+'</span></summary>'+rows+'</details>';
}
export { featureCatalog, launchFeatureBreakdown };
