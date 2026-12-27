import { aspectGroups, aspectFeature } from './aspect-features.js';
import { optionById, options as technologyOptions, technologyGroups } from './game-technology.js';

const numerals = ['', 'I', 'II', 'III'];
const paths=new Map();
const studies=new Map();
const tierName=topic=>'Tier '+numerals[topic.tier];
const tiersFor=track=>paths.get(track)||[];

// Each study is one normal RP purchase. Finishing a tier opens the next
// set without a second fee or any requirement to produce the learned work.
function path(track,label,levels,branch=track,prerequisites=[]) {
  const tiers=[];
  paths.set(track,tiers);
  for(const [cost,options,features=[]] of levels){
    const tier=tiers.length+1;
    const id=(track==='game-systems'?'systems':track)+'-'+tier;
    const requires=tiers.at(-1)?.studies.map(topic=>topic.id)??prerequisites;
    const items=[...options,...features].map(key=>{
      const option=options.includes(key);
      const topic={id:'learn-'+key,track,branch,tier,groupName:label,tierId:id,cost,requires,
        name:option?optionById(key).label:aspectFeature(key)?.name??key,options:option?[key]:[],features:option?[]:[key],
        unlocks:[key]};
      studies.set(key,topic);
      return topic;
    });
    tiers.push({id,track,branch,tier,options,features,studies:items,starters:[]});
  }
  return tiers;
}
const technologyTiers=[
  ...path('graphics','Graphics',[
    [6,['qhd','fps90','hdr','fsr']],
    [12,['uhd','fps120','dlss','reflex','xess']],
    [20,['fps144','fps240','frame-gen','rt'],['frame-pacing']]
  ]),
  ...path('sound','Sound',[
    [3,['surround','bass'],['adaptive-music']],
    [6,['surround-7','dialogue'],['boss-themes']],
    [10,['spatial','reverb','head-tracking']]
  ]),
  ...path('languages','Languages',[
    [3,['lip-sync','dual-subtitles','speaker-labels']],
    [6,['localized-art','regional-fonts','local-idioms']],
    [10,['localized-cinematics','local-songs','voice-matching']]
  ]),
  ...path('game-systems','Game systems',[
    [3,[],['ticket-alerts','battle-log','quest-hints']],
    [6,[],['boss-rush','scene-choices','cinematic-finishers']],
    [10,[],['duo-finishers','linked-phases','scene-outcomes']]
  ])
];

const aspectTiers=aspectGroups.flatMap(group=>{
  const levels=[3,6,10].map((cost,i)=>[cost,[],
    group.features.filter(item=>item.researchTier===i+1).map(item=>item.id)]);
  return path(group.path,group.title,levels,'area-'+group.group,['feature-lab']);
});

// These are already learned at launch. They contribute to Tier I progress,
// but never enter the paid study list, pricing curve or saved unlock ledger.
const starters=[];
for(const [track,tiers] of paths){
  const first=tiers[0];
  const group=technologyGroups.find(group=>group.branch===track);
  const add=(id,name,option=false)=>({
    id:'starter-'+id,track,name,tier:1,groupName:first.studies[0].groupName,
    options:option?[id]:[],features:option?[]:[id]
  });
  first.starters=group?technologyOptions.filter(o=>o.group===group.id && !studies.has(o.id))
    .map(o=>add(o.id,o.label+(['text','voice'].includes(o.section)?' '+o.section:''),true)):
    (aspectGroups.find(g=>g.path===track)?.features||[]).filter(f=>!f.researchTier).map(f=>add(f.id,f.name));
  starters.push(...first.starters);
}

const tierStudies=[...studies.values()];
const featureTopic=id=>studies.get(id)?.features.length?studies.get(id):undefined;
const optionTopic=id=>studies.get(id)?.options.length?studies.get(id):undefined;

// Old saves used one ID per paid tier, and even older saves shared one
// purchase across the four technology tracks. Read both before validation.
const legacyIds=new Set([...aspectTiers,...technologyTiers].map(tier=>tier.id));
function ownsTier(unlocked,tier){
  return unlocked?.[tier.id]===true ||
    !tier.branch.startsWith('area-') && unlocked?.['game-tech-'+tier.tier]===true;
}
function migrateTechnologyTiers(unlocked) {
  for(const tiers of paths.values())for(const tier of tiers){
    if(ownsTier(unlocked,tier))for(const topic of tier.studies)unlocked[topic.id]=true;
    delete unlocked[tier.id];
  }
  for(const tier of [1,2,3])delete unlocked['game-tech-'+tier];
}
function hasTechnology(state,topic) {
  if(!topic)return true;
  if(state?.ph!==3)return false;
  const unlocked=state.research?.unlocked;
  return tiersFor(topic.track).every(entry=>entry.tier>topic.tier || ownsTier(unlocked,entry) ||
    (entry.tier===topic.tier && !topic.studies?unlocked?.[topic.id]===true:
      entry.studies.every(study=>unlocked?.[study.id]===true)));
}
function tierProgress(state,track) {
  return tiersFor(track).map(tier=>{
    const count=tier.starters.length+tier.studies.filter(topic=>hasTechnology(state,topic)).length;
    const total=tier.starters.length+tier.studies.length;
    return {...tier,count,total,complete:count===total};
  });
}
function lockedTechnology(state,ids=[]) {
  for (const id of ids) {
    const topic = optionTopic(id);
    if (!hasTechnology(state,topic)) return topic;
  }
  return null;
}
export { technologyTiers, aspectTiers, tierStudies, starters, tiersFor, tierProgress, featureTopic, optionTopic, tierName,
  hasTechnology, lockedTechnology, migrateTechnologyTiers, legacyIds };
