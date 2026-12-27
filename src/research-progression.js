import { projectResearch } from './company-resources.js';
import { ASP } from './feature-areas.js';
import { tierStudies, featureTopic } from './technology-research.js';
import { completedResearchUpgrades, RESEARCH_COST_STEP, researchBaseCost } from './research-pricing.js';
// These live features are available for production as soon as a game launches.
const studies = [
  { group:'gameplay', id:'tag-combos', name:'Tag-team combos',
    cost:36000, need:44,
    description:'Switch heroes mid-attack to trigger a coordinated follow-up.',
    steps:['Combo windows','Paired attacks','Swap controls','Timing tests'] },
  { group:'story', id:'changing-towns', name:'Evolving towns',
    cost:42000, need:52,
    description:'Let completed quests change a town’s buildings, shops and residents.',
    steps:['Town outcomes','Location variants','Quest state','Continuity checks'] },
  { group:'art', id:'dynamic-weather', name:'Dynamic weather',
    cost:38000, need:48,
    description:'Bring moving storms, rain puddles and clearing skies to the open world.',
    steps:['Weather direction','Sky and rain effects','Weather transitions','Scene review'] },
  { group:'audio', id:'music-player', name:'Soundtrack jukebox',
    cost:24000, need:30,
    description:'Collect tracks from cleared stages and choose a new home screen theme.',
    steps:['Track selection','Loop editing','Player controls','Playback tests'] },
  { group:'tech', id:'battle-replays', name:'Battle replays',
    cost:40000, need:50,
    description:'Replay a battle in slow motion and inspect damage at each turn.',
    steps:['Playback controls','Replay timeline','Input capture','Replay accuracy'] },
  { group:'comm', id:'guild-halls', name:'Guild halls',
    cost:37000, need:46,
    description:'Build a shared guild room and display trophies from community events.',
    steps:['Guild permissions','Room decorations','Shared placement','Multiplayer checks'] }
];

const branchStudies=id=>tierStudies.filter(study=>study.branch===id).map(study=>study.id);
const RESEARCH_BRANCHES = [
  { id:'game-systems', name:'Game systems', topics:branchStudies('game-systems') },
  ...[['graphics','Graphics','Game Technology'],['sound','Sound','Audio & Music'],
    ['languages','Languages','Community & Support']].map(([id,name,description])=>({
      id,name,description,topics:branchStudies(id)
    })),
  ...ASP.map(([area,name,icon])=>({
    id:'area-'+area,name,icon,description:'Research feature groups in '+name+'.',
    topics:branchStudies('area-'+area)
  }))
];

// Older saves retain their purchased discounts and frozen production quotes.
const legacyEffects = {
  'production-tooling': { workMultiplier: .95, description: 'New live production: 5% less work. Release QA is handled separately.' },
  'roster-tooling': { rosterWorkMultiplier: .92, description: 'New character and weapon production: an additional 8% less work; 12.6% less with production tooling.' },
  'event-operations': { eventCostMultiplier: .9, description: 'New seasonal events: 10% lower base commission cost.' },
  'qa-automation': { qaWorkMultiplier: .9, description: 'New release QA: 10% less engineer work.' },
  'adaptive-toolchains': { costMultiplier: .93, description: 'New live content commission costs: 7% less. Existing jobs and costs stay locked.' },
  'qa-observability': { qaWorkMultiplier: .92, description: 'New Release QA: another 8% less engineer work (stacks multiplicatively).' },
  'asset-library': { rosterCostMultiplier: .9, description: 'New characters and weapons: 10% lower base commission cost.' },
  'roster-simulation': { rosterWorkMultiplier: .94, description: 'New characters and weapons: another 6% less production work.' },
  'event-orchestration': { eventWorkMultiplier: .9, description: 'New event production: 10% less work.' },
  'event-forecasting': { eventCostMultiplier: .93, description: 'New event commissions: another 7% lower base cost.' },
  'narrative-toolchain': { chapterWorkMultiplier: .9, description: 'New story chapters: 10% less production work.' },
  'feature-prototyping': { featureWorkMultiplier: .9, description: 'New game features: 10% less production work.' },
};

const ADVANCED_FEATURES = [
  { id: 'bond-stories', name: 'Bond stories',
    description: 'Develop character relationships through bond objectives and personal story episodes.',
    stages: [['Relationship design', 'des', 20], ['Bond quest prototype', 'eng', 25],
      ['Character episode implementation', 'eng', 35], ['Relationship verification', 'eng', 20]] },
  { id: 'branching-quests', name: 'Branching quests',
    description: 'Add quest choices with alternate objectives and persistent story consequences.',
    stages: [['Branch and consequence design', 'des', 20], ['Choice prototype', 'eng', 25],
      ['Quest branch implementation', 'eng', 35], ['Consequence verification', 'eng', 20]] },
  { id: 'cooperative-raids', name: 'Cooperative raids',
    description: 'Create cooperative encounters with team objectives and shared reward goals.',
    stages: [['Cooperative encounter design', 'des', 20], ['Teamplay prototype', 'eng', 25],
      ['Raid implementation', 'eng', 35], ['Cooperation verification', 'eng', 20]] },
  { id: 'endless-expeditions', name: 'Endless expeditions',
    description: 'Build repeatable routes with encounter modifiers and escalating challenges.',
    stages: [['Encounter rule design', 'des', 20], ['Expedition prototype', 'eng', 25],
      ['Repeatable route implementation', 'eng', 35], ['Repeatability verification', 'eng', 20]] },
  ...studies.map(({id,group,name,description,cost,need,steps})=>({
    id,group,name,description,cost,need,
    stages:[[steps[0],group==='comm'?'cm':'des',20],[steps[1],'art',25],
      [steps[2],'eng',35],[steps[3],'eng',20]]
  }))
];

const productionKinds = ['character', 'weapon', 'roster', 'event', 'chapter', 'feature', 'patch', 'improvement', 'cosmetic'];
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const unlocked = (state, id) => record(state?.research?.unlocked) && state.research.unlocked[id] === true;
const pointsOf = state => Number.isFinite(state?.research?.points) ? projectResearch(state) : 0;
const rounded = value => Number(value.toFixed(6));

function researchProductionModifiers(state, kind) {
  const result = { workMultiplier: 1, costMultiplier: 1, sources: [], descriptions: [] };
  if (state?.ph !== 3 || typeof kind !== 'string' || ![...productionKinds, 'release-qa'].includes(kind)) return result;
  const apply = (id, effect, field) => {
    if (!unlocked(state, id)) return;
    const topic = legacyEffects[id];
    result[field] = rounded(result[field] * topic[effect]);
    result.sources.push(id);
    result.descriptions.push(topic.description);
  };
  if (productionKinds.includes(kind)) {
    apply('production-tooling', 'workMultiplier', 'workMultiplier');
    apply('adaptive-toolchains', 'costMultiplier', 'costMultiplier');
  }
  if (['character', 'weapon', 'roster'].includes(kind)) {
    apply('roster-tooling', 'rosterWorkMultiplier', 'workMultiplier');
    apply('asset-library', 'rosterCostMultiplier', 'costMultiplier');
    apply('roster-simulation', 'rosterWorkMultiplier', 'workMultiplier');
  }
  if (kind === 'event') {
    apply('event-operations', 'eventCostMultiplier', 'costMultiplier');
    apply('event-orchestration', 'eventWorkMultiplier', 'workMultiplier');
    apply('event-forecasting', 'eventCostMultiplier', 'costMultiplier');
  }
  if (kind === 'chapter') apply('narrative-toolchain', 'chapterWorkMultiplier', 'workMultiplier');
  if (kind === 'feature') apply('feature-prototyping', 'featureWorkMultiplier', 'workMultiplier');
  if (kind === 'release-qa') {
    apply('qa-automation', 'qaWorkMultiplier', 'workMultiplier');
    apply('qa-observability', 'qaWorkMultiplier', 'workMultiplier');
  }
  return result;
}

function researchProductionQuote(state, kind, baseCost, baseNeed) {
  if (typeof kind !== 'string' || ![...productionKinds, 'release-qa'].includes(kind) ||
      !Number.isFinite(baseCost) || baseCost < 0 || !Number.isFinite(baseNeed) || baseNeed <= 0) return null;
  const modifiers = researchProductionModifiers(state, kind);
  return { version: 1, kind, baseCost, baseNeed, cost: rounded(baseCost * modifiers.costMultiplier),
    need: rounded(baseNeed * modifiers.workMultiplier), workMultiplier: modifiers.workMultiplier,
    costMultiplier: modifiers.costMultiplier, sources: [...modifiers.sources] };
}

function validResearchProductionSnapshot(snapshot) {
  if (!record(snapshot) || snapshot.version !== 1 || !Array.isArray(snapshot.sources) ||
      !snapshot.sources.every(id => typeof id === 'string') || new Set(snapshot.sources).size !== snapshot.sources.length) return false;
  const state = { ph: 3, research: { unlocked: Object.fromEntries(snapshot.sources.map(id => [id, true])) } };
  const expected = researchProductionQuote(state, snapshot.kind, snapshot.baseCost, snapshot.baseNeed);
  return !!expected && ['cost', 'need', 'workMultiplier', 'costMultiplier'].every(key => snapshot[key] === expected[key]) &&
    snapshot.sources.length === expected.sources.length && snapshot.sources.every(id => expected.sources.includes(id));
}

function requiredFeatureResearch(featureId) {
  return typeof featureId === 'string' ? featureTopic(featureId)?.id ?? null : null;
}

function researchBranch(topicId) {
  return typeof topicId === 'string' ? RESEARCH_BRANCHES.find(branch => branch.topics.includes(topicId)) ?? null : null;
}

// The production catalog is static. Avoid rebuilding and validating the
// same index for every card. Mutable custom catalogs are always rechecked.
const indexes=new WeakMap();
function catalogIndex(topics) {
  if(indexes.has(topics))return indexes.get(topics);
  if(!Array.isArray(topics) || !topics.every(topic=>record(topic) &&
      typeof topic.id==='string' && topic.id.length>0 && Number.isSafeInteger(topic.cost) && topic.cost>=0 &&
      Array.isArray(topic.requires) && topic.requires.every(id=>typeof id==='string')))return null;
  const index=new Map(topics.map(topic=>[topic.id,topic]));
  if(index.size!==topics.length)return null;
  if(Object.isFrozen(topics))indexes.set(topics,index);
  return index;
}

// Pass the combined RESEARCH catalog from research.js. This avoids maintaining a
// second purchase implementation or duplicating the costs of existing topics.
function researchUnlockBudget(state, id, topics) {
  const points = pointsOf(state);
  const invalid = reason => ({ ok: false, id, points, unlocked: false, cost: 0, prerequisiteCost: 0,
    totalCost: 0, shortfall: 0, path: [], pathCosts: [], missing: [], affordable: false, reason });
  const catalog=catalogIndex(topics);
  if(!catalog || typeof id!=='string')return invalid('The research catalog is invalid.');
  const topic=catalog.get(id);
  if (!topic) return invalid('Unknown research topic.');
  const completedTopic = entry => !!entry && unlocked(state,entry.id);
  const path = [], visiting = new Set(), visited = new Set();
  const visit = key => {
    if (completedTopic(catalog.get(key)) || visited.has(key)) return true;
    const entry = catalog.get(key);
    if (!entry || visiting.has(key)) return false;
    visiting.add(key);
    for (const required of entry.requires) if (!visit(required)) return false;
    visiting.delete(key); visited.add(key); path.push(key);
    return true;
  };
  if (!visit(id)) return invalid('A research prerequisite is missing or circular.');
  const completed = completedTopic(topic);
  let projected = completedResearchUpgrades(state, topics), totalCost = 0;
  const pathCosts = path.map(key => {
    const cost = researchBaseCost(catalog.get(key)) + projected * RESEARCH_COST_STEP;
    totalCost += cost;
    projected++;
    return { id: key, cost };
  });
  const cost = pathCosts.find(entry => entry.id === id)?.cost || 0;
  if (!Number.isSafeInteger(totalCost)) return invalid('The research budget is too large.');
  const shortfall = Math.max(0, totalCost - points), missing = path.filter(key => key !== id);
  const affordable = state?.ph === 3 && !completed && shortfall === 0;
  const reason = completed ? 'Research completed.' : state?.ph !== 3 ? 'Research unlocks after the game goes live.' :
    shortfall > 0 ? 'Earn ' + shortfall + ' more RP to fund this topic and its remaining prerequisites.' :
      missing.length ? 'You can afford this path. Complete its prerequisites in order.' : 'This research is affordable now.';
  return { ok: true, id, points, unlocked: completed, cost, prerequisiteCost: totalCost - cost,
    totalCost, shortfall, path, pathCosts, missing, affordable, reason };
}

export { RESEARCH_BRANCHES, ADVANCED_FEATURES, researchProductionModifiers,
  researchProductionQuote, validResearchProductionSnapshot, requiredFeatureResearch, researchBranch, researchUnlockBudget };
