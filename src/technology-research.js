// These are studio capabilities. Research grants permission to build an
// option, while the feature plan records what the player actually ships.
const technologyTiers=[
  {id:'game-tech-1',name:'Game technology I',tier:1,cost:15,
    description:'1440p, 90 FPS, HDR, AMD FSR, 5.1 surround and localized lip sync.',
    options:['qhd','fps90','hdr','fsr','surround','lip-sync'],
    features:['adaptive-music','ticket-alerts']},
  {id:'game-tech-2',name:'Game technology II',tier:2,cost:30,
    description:'4K, 120 FPS, NVIDIA DLSS Super Resolution, Reflex, Intel XeSS, 7.1 surround and dialogue enhancement.',
    options:['uhd','fps120','dlss','reflex','xess','surround-7','dialogue'],
    features:['boss-rush','scene-choices','cinematic-finishers','boss-themes']},
  {id:'game-tech-3',name:'Game technology III',tier:3,cost:50,
    description:'144–240 FPS, DLSS Frame Generation, ray-traced reflections and spatial headphone audio.',
    options:['fps144','fps240','frame-gen','rt','spatial'],
    features:['duo-finishers','frame-pacing']}
].map((topic,index,all)=>({...topic,branch:'game-systems',
  requires:index?[all[index-1].id]:[],unlocks:topic.features}));

const featureTopics=new Map(technologyTiers.flatMap(topic=>topic.features.map(id=>[id,topic])));
const optionTopics=new Map(technologyTiers.flatMap(topic=>topic.options.map(id=>[id,topic])));
const featureTopic=id=>featureTopics.get(id);
const optionTopic=id=>optionTopics.get(id);
const tierName=topic=>'Tier '+['','I','II','III'][topic.tier];

function hasTechnology(state,topic){
  return !topic || state?.ph===3 && technologyTiers.slice(0,topic.tier).every(entry=>state?.research?.unlocked?.[entry.id]===true);
}
function lockedTechnology(state,ids=[]){
  for(const id of ids){
    const topic=optionTopic(id);
    if(!hasTechnology(state,topic))return topic;
  }
  return null;
}
export { technologyTiers, featureTopic, optionTopic, tierName, hasTechnology, lockedTechnology };
