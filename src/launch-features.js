// Stable IDs are saved with the studio. Prices use the same development-year
// adjustment as other production costs. Work uses the existing category stages.
import { ASP, ASPECT_STAGES, INV } from './config.js';
import { developmentCost } from './development-costs.js';

const CATALOG = {
  gameplay: [
    ['tutorial', 'Combat tutorial'],
    ['loadouts', 'Team presets'],
    ['bosses', 'Boss encounters']
  ],
  story: [
    ['journal', 'Quest journal'],
    ['prologue', 'Opening chapter'],
    ['bond-stories', 'Character stories']
  ],
  art: [
    ['portraits', 'Character portraits'],
    ['battle-effects', 'Battle effects'],
    ['ultimates', 'Ultimate animations']
  ],
  audio: [
    ['sound-effects', 'Interface sounds'],
    ['battle-music', 'Battle soundtrack'],
    ['voices', 'Character voice lines']
  ],
  tech: [
    ['graphics', 'Graphics settings'],
    ['cloud-sync', 'Cross-device saves'],
    ['offline', 'Offline play']
  ],
  comm: [
    ['notices', 'Notice board'],
    ['help', 'In-game help center'],
    ['friends', 'Friends list']
  ]
};
const ids = new Set(Object.values(CATALOG).flat().map(([id])=>id));
const launchTarget = key => key !== 'patches' && key !== 'improvements';
const maxLaunchFeatures=ids.size;

// Tier indexes in older saves already correspond to 0, 1, 2 or 3 features.
// Keep these counts for the existing quality, staff and production systems.
function selectedLaunchFeatures(state) {
  return state.launchFeatures ?? ASP.flatMap(([key])=>
    CATALOG[key].slice(0,state.inv?.[key] || 0).map(([id])=>id));
}
function validLaunchFeatures(state) {
  const list=state.launchFeatures;
  if(list===undefined)return true;
  if(!Array.isArray(list) || list.length>ids.size || new Set(list).size!==list.length ||
     !list.every(id=>ids.has(id)))return false;
  return ASP.every(([key])=>(state.inv?.[key]??0)===
    CATALOG[key].filter(([id])=>list.includes(id)).length);
}
function setLaunchSelection(state,list) {
  if(!state?.g || state.ph!==0 || !Array.isArray(list) || list.length>ids.size ||
     !list.every(id=>ids.has(id)))return false;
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
  state.inv=Object.fromEntries(ASP.map(([key])=>[key,
    CATALOG[key].filter(([id])=>chosen.has(id)).length]));
  return true;
}
function launchQuote(state) {
  const chosen=new Set(selectedLaunchFeatures(state));
  let rawCost=0,work=0;
  const areas=ASP.map(([key,name,icon,role])=>{
    const options=CATALOG[key].map(([id,label])=>({id,label,selected:chosen.has(id)}));
    const selected=options.filter(option=>option.selected);
    const [,base,need,quality]=INV[selected.length];
    const next=INV[selected.length+1];
    rawCost+=base;
    work+=need;
    return {key,name,icon,role,options,selected,need,quality,cost:developmentCost(state,base),
      next:next && {cost:developmentCost(state,next[1]-base),work:next[2]-need}};
  });
  return {areas,count:chosen.size,cost:developmentCost(state,rawCost),work};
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

export { launchQuote, launchWork, validLaunchFeatures, selectedLaunchFeatures, setLaunchSelection, launchTarget, maxLaunchFeatures };
