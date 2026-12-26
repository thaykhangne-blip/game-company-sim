// Stable IDs are saved with the studio. Prices use the same development-year
// adjustment as other production costs. Work uses the existing category stages.
import { aspectFeature, aspectFeatures, aspectSelections, aspectTotals, aspectScore } from './aspect-features.js';
import { ASP, ASPECT_STAGES, INV } from './config.js';
import { developmentCost } from './development-costs.js';
import { validTechnology, technologyGroups, technologyCost, technologySummary, forGroup, optionById } from './game-technology.js';
import { lockedTechnology } from './technology-research.js';
import { CATALOG, originalCatalog } from './feature-areas.js';

const ids = new Set([...Object.values(CATALOG).flat().map(([id])=>id),...aspectFeatures.map(item=>item.id)]);
function areaCount(catalog,key,list) {
  return catalog[key].filter(([id])=>list.includes(id)).length+aspectSelections(list,key).length;
}
const launchTarget = key => key !== 'patches' && key !== 'improvements';
const maxLaunchFeatures=ids.size;

// Older studios booked localization to Audio. Preserve that allocation for
// paid jobs, including the original stage weights, quality and designer choices.
const oldCatalog={...originalCatalog, audio:[...originalCatalog.audio,...originalCatalog.comm.filter(([id])=>id==='voices')],
  comm:originalCatalog.comm.filter(([id])=>id!=='voices')};
function launchCatalog(state) {
  if(!Array.isArray(state.launchFeatures))return state.inv?.audio===3?oldCatalog:CATALOG;
  const list=state.launchFeatures;
  return !list.some(aspectFeature) && list.includes('voices') && oldCatalog.comm.filter(([id])=>list.includes(id)).length===(state.inv?.comm??0) &&
    oldCatalog.audio.filter(([id])=>list.includes(id)).length===state.inv?.audio ?
    oldCatalog : CATALOG;
}
function migrateLaunchCategories(state) {
  if(state.ph!==0 || launchCatalog(state)!==oldCatalog)return;
  const list=selectedLaunchFeatures(state);
  if(!list.includes('voices'))return;
  const oldCost=launchQuote(state).cost;
  setLaunchSelection(state,list);
  const approval=state.executivePlanning?.launch;
  if(approval?.status==='approved' && launchQuote(state).cost!==oldCost){
    approval.status='revision';
    approval.revision++;
  }
}
function selectedLaunchFeatures(state) {
  return state.launchFeatures ?? ASP.flatMap(([key])=>
    oldCatalog[key].slice(0,state.inv?.[key] || 0).map(([id])=>id));
}
function validLaunchFeatures(state) {
  const list=state.launchFeatures;
  if(list===undefined)return state.launchTechnology===undefined;
  if(!Array.isArray(list)||!validTechnology(state.launchTechnology,list,[]))return false;
  if(state.ph!==3 && lockedTechnology(state,state.launchTechnology))return false;
  if(list.length>ids.size || new Set(list).size!==list.length ||
     !list.every(id=>ids.has(id)))return false;
  const catalog=launchCatalog(state);
  return ASP.every(([key])=>(state.inv?.[key]??0)===
    areaCount(catalog,key,list));
}
function setLaunchSelection(state,list) {
  if(!state?.g || state.ph!==0 || !Array.isArray(list) || list.length>ids.size ||
     !list.every(id=>ids.has(id)))return false;
  // Older studios may already have budgeted an advanced option. Preserve
  // that scope until removed, without allowing a new pre-launch purchase.
  if(list.some(id=>aspectFeature(id)?.researchTier && !state.launchFeatures?.includes(id)))return false;
  const chosen=new Set(list);
  if(chosen.size!==list.length)return false;
  const auth=state.executivePlanning?.launch;
  if(auth && auth.status!=='legacy'){
    const previous=selectedLaunchFeatures(state);
    if(auth.status==='approved' &&
       (chosen.size!==previous.length || previous.some(id=>!chosen.has(id)))){
      auth.status='revision';
      auth.revision++;
    }
    auth.directives.targets.features=chosen.size;
    auth.directives.targets.patches=0;
    auth.directives.targets.improvements=0;
  }
  state.launchFeatures=[...chosen];
  if(state.launchTechnology)
    state.launchTechnology=state.launchTechnology.filter(id=>chosen.has(optionById(id).group));
  state.inv=Object.fromEntries(ASP.map(([key])=>[key,
    areaCount(CATALOG,key,list)]));
  return true;
}
function launchTechnologyFor(state,area){
  if(!state?.launchTechnology?.length)return [];
  const catalog=launchCatalog(state);
  return technologyGroups.filter(group=>catalog[area]?.some(([id])=>id===group.id))
    .flatMap(group=>forGroup(state.launchTechnology||[],group.id));
}
// Honor approvals issued before the diminishing-returns curve. Already paid
// work also keeps its original quality even if the save predates CEO briefs.
const originalTiers=[INV[0],INV[1],['Medium',40e3,40,3],['High',80e3,70,4.5],['Full',120e3,100,5]];
export function completedLaunchQuality(state,key,job) {
  return job.launchQuality ?? originalTiers[state.inv[key]]?.[3] ?? launchQuote(state).areas.find(area=>area.key===key).quality;
}
function launchQuote(state) {
  const auth=state.executivePlanning?.launch;
  const tiers=auth?.status==='approved' && auth.approvedReport && auth.approvedRevision===auth.revision &&
    auth.approvedReport.financial?.launchPoints==null ?
    originalTiers : INV;
  const chosen=new Set(selectedLaunchFeatures(state));
  const catalog=launchCatalog(state);
  let rawCost=0,work=0;
  const areas=ASP.map(([key,name,icon,role])=>{
    const options=catalog[key].map(([id,label])=>({id,label,selected:chosen.has(id)}));
    const core=options.filter(option=>option.selected);
    const features=aspectSelections([...chosen],key);
    const selected=[...core,...features.map(({id,name})=>({id,label:name,selected:true}))];
    const extraFeatures=aspectTotals(features);
    const [,base,baseNeed,baseQuality]=tiers[core.length];
    const quality=aspectScore(baseQuality,features);
    const technology=launchTechnologyFor(state,key);
    const extra=technologyCost(technology);
    const need=baseNeed+extra.work+extraFeatures.work;
    const next=core.length<options.length && tiers[core.length+1];
    const price=base+extra.cost+extraFeatures.cost;
    rawCost+=price;
    work+=need;
    return {key,name,icon,role,options,core,features,selected,need,baseQuality,quality,cost:developmentCost(state,price),
      technology:technologySummary(technology),
      next:next && {cost:developmentCost(state,next[1]-base),work:next[2]-baseNeed,
        points:Number((aspectScore(next[3],features)-quality).toFixed(2))}};
  });
  const points=Number(areas.reduce((sum,area)=>sum+area.quality,0).toFixed(2));
  return {areas,count:chosen.size,cost:developmentCost(state,rawCost),work,points};
}

// Completed jobs leave the queue. Recover their final workload from the
// recorded designs so a finished area keeps its share of the progress ring.
function launchWork(state,areas) {
  let total=0, done=0;
  for (const {key,need} of areas) {
    const job=state.jobs?.['a:'+key];
    const points=job?.need ?? ASPECT_STAGES[key].reduce((sum,stage,i)=>
      sum+(state.designChoices?.['a:'+key+':'+i]?.need ?? need*stage[2]/100),0);
    total+=points;
    done+=job?.prog ?? (state.q?.[key]!=null || state.ph>=2 ? points : 0);
  }
  return {total,done};
}

export { migrateLaunchCategories, launchTechnologyFor, launchQuote, launchWork, validLaunchFeatures, selectedLaunchFeatures, setLaunchSelection, launchTarget, maxLaunchFeatures };
