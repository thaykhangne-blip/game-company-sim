import { isFeatureUpdate } from './feature-production.js';
import { liveFeatureById } from './live-feature-plan.js';
import { projectTile } from './live-project-readiness.js';
import { stageView } from './ui.js';
import { esc } from './utils.js';

// Older commissions can predate permanent feature IDs. Keep them reachable
// from the planner, with the same category as the catalog shortcut.
export function orderFeature(update) {
  const id=update.type==='patch'?'quality-patch':update.type==='chapter'?'story-chapter':update.featureId;
  return liveFeatureById(id) || {id:'order-'+update.id,name:update.name,group:'gameplay'};
}

export function featureOrders(state) {
  const orders=new Map(),legacy=[];
  for(const update of state.updates||[]){
    if(update.done || !isFeatureUpdate(update.type))continue;
    const feature=orderFeature(update);
    if(!liveFeatureById(feature.id))legacy.push(feature);
    if(!orders.has(feature.id))orders.set(feature.id,[]);
    orders.get(feature.id).push(update);
  }
  return {orders,legacy};
}

export function shippedCard(history,feature) {
  const {id,name,description}=feature;
  const released=history.releases.get(id);
  const source=released?.completed?'Week '+released.completed:history.launch.has(id)?'Launch':'Released';
  return '<article data-live-feature="'+id+'" data-feature-state="shipped" class="feature-choice">'+
    '<strong>'+esc(name)+'</strong><small>'+esc(description)+'</small>'+
    '<span class="ok">✓ In game · '+esc(source)+'</span></article>';
}

// Keep each commission addressable, including multiple patches or chapters
// in one release. Show the repeat action and next quote only once.
export function orderCards(context,feature,repeatAction='',nextPrice='') {
  const {state,plan,orders,history}=context;
  const {id,recurring,updateType}=feature;
  const entries=orders.get(id);
  return entries.map((update,index)=>{
    const key='u:'+update.id,job=state.jobs?.[key];
    const ready=!!update.ready || !!update.releasePending;
    const {percent,status,pending}=projectTile(job,ready);
    const packaged=plan?.contentKeys.includes(key);
    const name=update.name||feature.name;
    const label=entries.length>1?name+' · '+(index+1):name;
    const repeat=index===0 && repeatAction;
    const info=job?stageView(job,'update:'+update.id):
      '<p class="mu">'+(ready?'Production complete.':'No active work.')+'</p>';
    const source=!recurring && history.shipped.has(id)?'Upgrade · ':feature.aspectTrack?feature.description+' · ':'';
    const booking=packaged?'In package':recurring?entries.length+' commissioned':'Commissioned';
    return '<article '+(index===0?'data-live-feature="'+id+'"'+
      (recurring?' data-recurring-feature="'+updateType+'"':''):'data-repeat-of="'+id+'"')+
      ' data-feature-state="'+(ready?'ready':'production')+'" data-live-work-key="update:'+update.id+'"'+
      (feature.aspectTrack?' data-aspect-option="'+id+'"':'')+' class="feature-choice feature-order">'+
      '<strong>'+esc(label)+'</strong><small>'+esc(source)+booking+'</small>'+
      '<details class="feature-job" data-live-project-detail="'+update.id+
      '" data-detail-key="live:update:'+update.id+'"'+(pending?' open':'')+'><summary>'+
      (pending?'Review work':'Details')+'</summary>'+info+'</details>'+
      '<span class="order-status'+(pending?' bad':ready?' ok':'')+'">'+esc(status)+' · '+percent+'%</span>'+
      '<span class="live-work-bar" role="progressbar" aria-label="'+esc(label)+
      '" aria-valuenow="'+percent+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+percent+'%"></i></span>'+
      (repeat?repeat+'<small>'+nextPrice+'</small>':'<button class="bt" type="button" onclick="selectLiveTab(\'releases\')">Release Planner</button>')+
      '</article>';
  }).join('');
}
