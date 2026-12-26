// Options describe the studio's game. Each set is part of a normal feature
// job, so a language or a frame-rate step is never its own release checkpoint.
const technologyGroups=[
  {id:'graphics',label:'Graphics',area:'tech',branch:'graphics',icon:'display'},
  {id:'sound-effects',label:'Sound',area:'audio',branch:'sound',icon:'sound'},
  {id:'voices',label:'Languages',area:'comm',branch:'languages',icon:'globe'}
];
const languages=[
  ['ja','Japanese'],['ko','Korean'],['zh','Mandarin Chinese'],['vi','Vietnamese'],
  ['th','Thai'],['id','Indonesian'],['es','Spanish'],['fr','French'],
  ['de','German'],['pt','Brazilian Portuguese'],['it','Italian']
];
// Tiers store cumulative production costs. Later releases only pay the
// difference from the best shipped tier. All figures are simulation values.
const options=[
  ['hd','720p','resolution',0,0,0],
  ['full-hd','1080p','resolution',5000,6,.25],
  ['qhd','1440p','resolution',14000,14,.45],
  ['uhd','4K','resolution',29000,26,.7],
  ['fps30','30 FPS','fps',0,0,0],
  ['fps60','60 FPS','fps',7000,8,.35],
  ['fps90','90 FPS','fps',13000,14,.5],
  ['fps120','120 FPS','fps',21000,22,.65],
  ['fps144','144 FPS','fps',27000,28,.75],
  ['fps240','240 FPS','fps',42000,40,.9],
  ['dlss','NVIDIA DLSS Super Resolution','gpu',16000,16,.35],
  ['frame-gen','NVIDIA DLSS Frame Generation','gpu',18000,18,.4,'dlss'],
  ['reflex','NVIDIA Reflex','gpu',9000,10,.25],
  ['fsr','AMD FSR','gpu',12000,14,.3],
  ['xess','Intel XeSS','gpu',11000,12,.25],
  ['rt','Ray-traced reflections','gpu',28000,28,.5],
  ['hdr','HDR','gpu',8000,10,.2],
  ['wide','Ultrawide support','gpu',7000,8,.2],
  ['stereo','Stereo','mix',0,0,0],
  ['surround','5.1 surround','mix',10000,12,.25],
  ['surround-7','7.1 surround','mix',18000,20,.45],
  ['spatial','Spatial headphone audio','audio',14000,16,.35],
  ['night','Night mode','audio',4500,5,.15],
  ['sliders','Separate volume controls','audio',3500,4,.15],
  ['dialogue','Dialogue enhancement','audio',6000,8,.2],
  ['bass','Bass management','audio',6500,7,.15],
  ['reverb','Room simulation','audio',16000,18,.3],
  ['head-tracking','Head tracking','audio',19000,20,.4],
  ['lip-sync','Localized lip sync','localization',16000,18,.3],
  ['dual-subtitles','Dual subtitles','localization',10500,12,.2],
  ['speaker-labels','Translated speaker labels','localization',12000,14,.2],
  ['regional-fonts','Regional typefaces','localization',17500,19,.3],
  ['local-idioms','Adapted idioms','localization',19000,21,.35],
  ['local-songs','Localized theme songs','localization',28000,29,.45],
  ['voice-matching','Regional voice direction','localization',30000,32,.5],
  ['localized-art','Translated artwork','localization',18000,20,.35],
  ['localized-cinematics','Localized cinematics','localization',26000,28,.5],
  ...languages.flatMap(([code,label])=>[
    ['text-'+code,label,'text',6000,7,0],
    ['voice-'+code,label,'voice',22000,24,.12]
  ])
].map(([id,label,section,cost,work,satisfaction,requires])=>({
  id,label,section,cost,work,satisfaction,requires,
  group:['text','voice','localization'].includes(section)?'voices':
    ['mix','audio'].includes(section)?'sound-effects':'graphics'
}));
const byId=new Map(options.map(item=>[item.id,item]));
const baseTier={resolution:'hd',fps:'fps30',mix:'stereo'};
const tier=(ids,section)=>byId.get(ids.find(id=>byId.get(id)?.section===section)||baseTier[section]);
const forGroup=(ids,group)=>ids.filter(id=>byId.get(id)?.group===group);
const optionById=id=>byId.get(id);

// Read the launch specification plus completed releases. QA-ready jobs and
// cancelled packages do not unlock options. Newer tiers supersede lower ones.
function mergeTechnology(previous,added){
  const result=new Set(previous);
  for(const id of added){
    const item=byId.get(id);
    if(!item)continue;
    if(baseTier[item.section]){
      const current=tier([...result],item.section);
      if(current.cost>=item.cost)continue;
      result.delete(current.id);
    }
    result.add(id);
  }
  return [...result];
}
function shippedTechnology(state){
  const shipped=(state.updates||[]).filter(row=>row.done && row.technology?.length);
  return mergeTechnology(state.launchTechnology||[],shipped.flatMap(row=>row.technology));
}

function validTechnology(ids,parents,previous=null){
  if(ids===undefined)return true;
  if(!Array.isArray(ids)||ids.length>options.length||new Set(ids).size!==ids.length)return false;
  const tiers=new Set();
  for(const id of ids){
    const item=byId.get(id);
    if(!item?.cost||!Array.isArray(parents)||!parents.includes(item.group))return false;
    if(baseTier[item.section]){
      if(tiers.has(item.section))return false;
      tiers.add(item.section);
    }
    if(previous && (previous.includes(id) ||
        (baseTier[item.section] && item.cost<=tier(previous,item.section).cost) ||
        (item.requires && !previous.includes(item.requires) && !ids.includes(item.requires))))return false;
  }
  return true;
}

function technologyChange(ids,previous,id){
  const item=byId.get(id);
  if(!item || (!baseTier[item.section] && previous.includes(id)))return null;
  if(baseTier[item.section]){
    const floor=tier(previous,item.section);
    if(item.cost<floor.cost || tier(mergeTechnology(previous,ids),item.section).id===id)return null;
    const next=ids.filter(key=>byId.get(key).section!==item.section);
    if(item.cost>floor.cost)next.push(id);
    return next;
  }
  if(ids.includes(id))
    return ids.filter(key=>key!==id && byId.get(key).requires!==id);
  if(item.requires && !previous.includes(item.requires) && !ids.includes(item.requires))return null;
  return [...ids,id];
}

function technologyCost(ids,previous=[]){
  let cost=0,work=0;
  for(const id of ids){
    const item=byId.get(id);
    const old=baseTier[item.section] && tier(previous,item.section);
    cost+=item.cost-(old?.cost||0);
    work+=item.work-(old?.work||0);
  }
  return {cost,work};
}

function technologySummary(ids){
  if(!ids.length)return '';
  const parts=[];
  const items=ids.map(optionById);
  for(const section of ['resolution','fps','gpu','mix','audio','localization','text','voice']){
    const labels=items.filter(item=>item?.section===section).map(item=>item.label);
    if(labels.length)parts.push((section==='text'?'Text · ':section==='voice'?'Voices · ':'')+labels.join(', '));
  }
  return parts.join(' · ');
}

// Diminishing returns keep the simulator's audience and reception bounded.
// Count each localization once, irrespective of the number of update cycles.
function technologyImpact(ids) {
  const items=ids.map(optionById);
  const reach=items.reduce((n,item)=>n+(item.section==='text'?1:item.section==='voice' ? .5 : 0),0);
  const satisfaction=items.reduce((n,item)=>n+item.satisfaction,0);
  return {reach:Math.min(15,reach),satisfaction:Math.min(4,Number(satisfaction.toFixed(2)))};
}
function incrementalImpact(before,after){
  const old=technologyImpact(before),next=technologyImpact(after);
  return {reach:Math.max(0,next.reach-old.reach),
    satisfaction:Math.max(0,Number((next.satisfaction-old.satisfaction).toFixed(2)))};
}
function technologyAudience(players,before,after){
  const old=technologyImpact(before).reach,next=technologyImpact(after).reach;
  return next>old ? players+Math.round(players*(next-old)/(100+old)) : players;
}
export { mergeTechnology, technologyGroups, languages, options, baseTier, tier, forGroup, optionById,
  shippedTechnology, validTechnology, technologyChange, technologyCost, technologySummary,
  technologyImpact, incrementalImpact, technologyAudience };
