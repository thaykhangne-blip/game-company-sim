// These are base prices. Completed research purchases add a shared RP increase
// through research-pricing.js. Production still pays for settings that ship.
import { aspectGroups } from './aspect-features.js';
const numerals = ['', 'I', 'II', 'III'];
function path(id, label, levels, branch = id) {
  return levels.map(([cost, description, options, features = []], index) => ({
    id: id + '-' + (index + 1), name: label + ' ' + numerals[index + 1],
    branch, tier: index + 1, cost, description, options, features,
    unlocks: features, requires: index ? [id + '-' + index] : []
  }));
}

const technologyTiers = [
  ...path('graphics', 'Graphics', [
    [6, '1440p, 90 FPS, HDR and AMD FSR.', ['qhd','fps90','hdr','fsr']],
    [12, '4K, 120 FPS, NVIDIA DLSS Super Resolution, Reflex and Intel XeSS.', ['uhd','fps120','dlss','reflex','xess']],
    [20, '144–240 FPS, DLSS Frame Generation and ray-traced reflections.', ['fps144','fps240','frame-gen','rt'], ['frame-pacing']]
  ]),
  ...path('sound', 'Sound', [
    [3, '5.1 surround.', ['surround'], ['adaptive-music']],
    [6, '7.1 surround and dialogue enhancement.', ['surround-7','dialogue'], ['boss-themes']],
    [10, 'Spatial headphone audio.', ['spatial']]
  ]),
  ...path('languages', 'Languages', [
    [3, 'Localized lip sync.', ['lip-sync']],
    [6, 'Translated artwork for menus, signs and maps.', ['localized-art']],
    [10, 'Localized cinematics with retimed dialogue and subtitles.', ['localized-cinematics']]
  ]),
  ...path('systems', 'Game systems', [
    [3, 'Send players updates on their support tickets.', [], ['ticket-alerts']],
    [6, 'Expand battles, story choices and finishing moves.', [], ['boss-rush','scene-choices','cinematic-finishers']],
    [10, 'Coordinate finishing moves between two heroes.', [], ['duo-finishers']]
  ], 'game-systems')
];

// Each group has an independent path. The six area branches only organize
// these studies in the lab, so one group's tier never grants another's.
const aspectTiers=aspectGroups.flatMap(group=>{
  const upgrades=group.features.filter(item=>item.researchTier);
  const levels=upgrades.map(item=>[[3,6,10][item.researchTier-1],'Unlock '+item.name+'.',[],[item.id]]);
  return path(group.path,group.title,levels,'area-'+group.group).map(topic=>({
    ...topic,track:group.path,requires:topic.tier===1?['feature-lab']:topic.requires,
    effectDescription:topic.description
  }));
});
const tierPaths=new Map();
for(const topic of [...technologyTiers,...aspectTiers]){
  const key=topic.track||topic.branch;
  if(!tierPaths.has(key))tierPaths.set(key,[]);
  tierPaths.get(key).push(topic);
}
const featureTopics = new Map([...technologyTiers,...aspectTiers].flatMap(topic => topic.features.map(id => [id,topic])));
const optionTopics = new Map(technologyTiers.flatMap(topic => topic.options.map(id => [id,topic])));
const featureTopic = id => featureTopics.get(id);
const optionTopic = id => optionTopics.get(id);
const tierName = topic => 'Tier ' + numerals[topic.tier];
const tiersFor = branch => tierPaths.get(branch)||[];

// Old saves are checked before migration, including any pending feature picks.
function ownsTier(unlocked, topic) {
  return unlocked?.[topic.id] === true || !topic.track && unlocked?.['game-tech-' + topic.tier] === true;
}
function migrateTechnologyTiers(unlocked) {
  for (const topic of technologyTiers) {
    if (unlocked['game-tech-' + topic.tier] === true) unlocked[topic.id] = true;
  }
  for (const tier of [1,2,3]) delete unlocked['game-tech-' + tier];
}
function hasTechnology(state,topic) {
  return !topic || state?.ph === 3 && tiersFor(topic.track||topic.branch).every(entry =>
    entry.tier > topic.tier || ownsTier(state.research?.unlocked, entry));
}
function lockedTechnology(state,ids=[]) {
  for (const id of ids) {
    const topic = optionTopic(id);
    if (!hasTechnology(state,topic)) return topic;
  }
  return null;
}
export { technologyTiers, aspectTiers, tiersFor, featureTopic, optionTopic, tierName, hasTechnology,
  lockedTechnology, migrateTechnologyTiers };
