import { projectResearch } from './company-resources.js';
// Research is still purchased by research.js. This module only describes the
// additional branches and the bounded effects captured when new work starts.
import { ASP } from './feature-areas.js';
import { tierStudies, featureTopic } from './technology-research.js';
import { completedResearchUpgrades, RESEARCH_COST_STEP, researchBaseCost } from './research-pricing.js';
// Each study unlocks one production job. Research never ships the feature.
const studies = [
  { group:'gameplay', id:'tag-combos', name:'Tag-team combos', research:'combo-timing',
    title:'Combo timing', prerequisite:'roster-expansion', rp:45, cost:36000, need:44,
    description:'Switch heroes mid-attack to trigger a coordinated follow-up.',
    steps:['Combo windows','Paired attacks','Swap controls','Timing tests'] },
  { group:'story', id:'changing-towns', name:'Evolving towns', research:'world-memory',
    title:'Persistent world state', prerequisite:'world-expansion', rp:55, cost:42000, need:52,
    description:'Let completed quests change a town’s buildings, shops and residents.',
    steps:['Town outcomes','Location variants','Quest state','Continuity checks'] },
  { group:'art', id:'dynamic-weather', name:'Dynamic weather', research:'weather-rendering',
    title:'Weather rendering', prerequisite:'learn-hdr', rp:50, cost:38000, need:48,
    description:'Bring moving storms, rain puddles and clearing skies to the open world.',
    steps:['Weather direction','Sky and rain effects','Weather transitions','Scene review'] },
  { group:'audio', id:'music-player', name:'Soundtrack jukebox', research:'music-library',
    title:'Music collection systems', prerequisite:'learn-adaptive-music', rp:35, cost:24000, need:30,
    description:'Collect tracks from cleared stages and choose a new home screen theme.',
    steps:['Track selection','Loop editing','Player controls','Playback tests'] },
  { group:'tech', id:'battle-replays', name:'Battle replays', research:'input-recording',
    title:'Input recording', prerequisite:'production-tooling', rp:60, cost:40000, need:50,
    description:'Replay a battle in slow motion and inspect damage at each turn.',
    steps:['Playback controls','Replay timeline','Input capture','Replay accuracy'] },
  { group:'comm', id:'guild-halls', name:'Guild halls', research:'social-spaces',
    title:'Shared social spaces', prerequisite:'event-operations', rp:50, cost:37000, need:46,
    description:'Build a shared guild room and display trophies from community events.',
    steps:['Guild permissions','Room decorations','Shared placement','Multiplayer checks'] }
];

const branchStudies=id=>tierStudies.filter(study=>study.branch===id).map(study=>study.id);
const RESEARCH_BRANCHES = [
  { id:'feature-design', name:'Feature design', description:'Specialized systems for the six feature categories.',
    topics:studies.map(study=>study.research) },
  { id: 'production', name: 'Production methods',
    description: 'Improve the workload of future production and release testing.',
    topics: ['production-tooling', 'qa-automation', 'adaptive-toolchains', 'qa-observability', 'release-polish-methods'] },
  { id: 'roster', name: 'Roster development',
    description: 'Expand the roster, streamline individual production and develop character relationships.',
    topics: ['roster-expansion', 'signature-weapons', 'cosmetic-design', 'roster-tooling', 'asset-library', 'roster-simulation', 'character-bonds'] },
  { id: 'live-operations', name: 'Live operations',
    description: 'Build repeatable events and progress toward cooperative content.',
    topics: ['events', 'endgame-operations', 'event-operations', 'event-orchestration', 'event-forecasting', 'cooperative-operations'] },
  { id: 'game-systems', name: 'Game systems and stories',
    description: 'Expand the world, add features and unlock more involved quest and encounter systems.',
    topics: ['world-expansion', 'feature-lab', ...branchStudies('game-systems'), 'narrative-toolchain', 'feature-prototyping', 'branching-narratives', 'endless-content'] },
  ...[['graphics','Graphics','Game Technology'],['sound','Sound','Audio & Music'],
    ['languages','Languages','Community & Support']].map(([id,name,description])=>({
      id,name,description,topics:branchStudies(id)
    })),
  ...ASP.map(([area,name,icon])=>({
    id:'area-'+area,name,icon,description:'Research feature groups in '+name+'.',
    topics:branchStudies('area-'+area)
  }))
];

const ADVANCED_RESEARCH = [
  { id: 'production-tooling', name: 'Production tooling', branch: 'production', cost: 35, requires: [],
    description: 'Reduce the workload of newly commissioned live updates, characters and weapons by 5%. Existing projects keep their saved workload.',
    effectDescription: 'New live production: 5% less work. Release QA is handled separately.',
    unlocks: ['production-efficiency'], effects: { workMultiplier: .95 } },
  { id: 'roster-tooling', name: 'Roster production tools', branch: 'roster', cost: 45,
    requires: ['roster-expansion', 'production-tooling'],
    description: 'Reduce the workload of newly commissioned characters and weapons by another 8%. Combined with production tooling, new roster work uses 12.6% fewer work points.',
    effectDescription: 'New character and weapon production: an additional 8% less work; 12.6% less with production tooling.',
    unlocks: ['roster-efficiency'], effects: { rosterWorkMultiplier: .92 } },
  { id: 'event-operations', name: 'Event production methods', branch: 'live-operations', cost: 45,
    requires: ['events'],
    description: 'Reduce the base commission price of new seasonal events by 10%. Stage approach and revision prices stay separate.',
    effectDescription: 'New seasonal events: 10% lower base commission cost.',
    unlocks: ['event-efficiency'], effects: { eventCostMultiplier: .9 } },
  { id: 'qa-automation', name: 'Release QA automation', branch: 'production', cost: 55,
    requires: ['production-tooling'],
    description: 'Release QA started after this research needs 10% fewer engineer work points. Running and completed QA keep their saved workload and progress.',
    effectDescription: 'New release QA: 10% less engineer work.',
    unlocks: ['release-qa-efficiency'], effects: { qaWorkMultiplier: .9 } },
  { id: 'character-bonds', name: 'Character relationship systems', branch: 'roster', cost: 50,
    requires: ['roster-tooling', 'feature-lab'],
    description: 'Unlock Bond stories: a feature pipeline for relationship progression and character story episodes.',
    effectDescription: 'Unlocks the Bond stories feature pipeline.',
    unlocks: ['bond-stories'], featureId: 'bond-stories' },
  { id: 'branching-narratives', name: 'Branching narrative systems', branch: 'game-systems', cost: 60,
    requires: ['world-expansion', 'feature-lab'],
    description: 'Unlock Branching quests: a feature pipeline for player choices, alternate objectives and persistent story consequences.',
    effectDescription: 'Unlocks the Branching quests feature pipeline.',
    unlocks: ['branching-quests'], featureId: 'branching-quests' },
  { id: 'cooperative-operations', name: 'Cooperative live content', branch: 'live-operations', cost: 65,
    requires: ['event-operations', 'feature-lab'],
    description: 'Unlock Cooperative raids: a feature pipeline for shared encounters, team objectives and cooperative rewards.',
    effectDescription: 'Unlocks the Cooperative raids feature pipeline.',
    unlocks: ['cooperative-raids'], featureId: 'cooperative-raids' },
  { id: 'adaptive-toolchains', name: 'Adaptive build pipeline', branch: 'production', cost: 80,
    requires: ['production-tooling', 'qa-automation'], tier: 3,
    description: 'Standardize reusable release builds, asset imports and integration jobs. New live content costs 7% less to commission.',
    effectDescription: 'New live content commission costs: 7% less. Existing jobs and costs stay locked.',
    unlocks: ['production-budget-efficiency'], effects: { costMultiplier: .93 } },
  { id: 'qa-observability', name: 'Continuous QA telemetry', branch: 'production', cost: 75,
    requires: ['qa-automation'], tier: 3,
    description: 'Instrument automated regression suites and QA dashboards to reduce the engineer effort of future release verification by another 8%.',
    effectDescription: 'New Release QA: another 8% less engineer work (stacks multiplicatively).',
    unlocks: ['qa-telemetry'], effects: { qaWorkMultiplier: .92 } },
  { id: 'asset-library', name: 'Reusable asset library', branch: 'roster', cost: 70,
    requires: ['roster-tooling'], tier: 3,
    description: 'Build reusable weapon and character assets to lower the cash cost of new roster commissions.',
    effectDescription: 'New characters and weapons: 10% lower base commission cost.',
    unlocks: ['roster-budget-efficiency'], effects: { rosterCostMultiplier: .9 } },
  { id: 'roster-simulation', name: 'Combat simulation suite', branch: 'roster', cost: 90,
    requires: ['asset-library'], tier: 4,
    description: 'Prototype character kits and weapon behavior against automated combat encounters before building final assets.',
    effectDescription: 'New characters and weapons: another 6% less production work.',
    unlocks: ['roster-simulation-efficiency'], effects: { rosterWorkMultiplier: .94 } },
  { id: 'event-orchestration', name: 'Event orchestration', branch: 'live-operations', cost: 70,
    requires: ['event-operations'], tier: 3,
    description: 'Reuse event staging pipelines, QA schedules and reward logic across future general and flagship events.',
    effectDescription: 'New event production: 10% less work.',
    unlocks: ['event-work-efficiency'], effects: { eventWorkMultiplier: .9 } },
  { id: 'event-forecasting', name: 'Live event forecasting', branch: 'live-operations', cost: 90,
    requires: ['event-orchestration'], tier: 4,
    description: 'Plan event budgets from previous event formats and projected audience response.',
    effectDescription: 'New event commissions: another 7% lower base cost.',
    unlocks: ['event-budget-forecasting'], effects: { eventCostMultiplier: .93 } },
  { id: 'narrative-toolchain', name: 'Narrative authoring suite', branch: 'game-systems', cost: 65,
    requires: ['world-expansion', 'production-tooling'], tier: 3,
    description: 'Use reusable dialogue tools and story versioning for post-launch story chapters.',
    effectDescription: 'New story chapters: 10% less production work.',
    unlocks: ['chapter-work-efficiency'], effects: { chapterWorkMultiplier: .9 } },
  { id: 'feature-prototyping', name: 'Rapid feature prototyping', branch: 'game-systems', cost: 80,
    requires: ['feature-lab', 'production-tooling'], tier: 3,
    description: 'Build reusable feature prototypes, test harnesses and implementation templates.',
    effectDescription: 'New game features: 10% less production work.',
    unlocks: ['feature-work-efficiency'], effects: { featureWorkMultiplier: .9 } },
  { id: 'endless-content', name: 'Repeatable encounter systems', branch: 'game-systems', cost: 75,
    requires: ['production-tooling', 'feature-lab'],
    description: 'Unlock Endless expeditions: a feature pipeline for repeatable encounter routes, modifiers and escalating challenges.',
    effectDescription: 'Unlocks the Endless expeditions feature pipeline.',
    unlocks: ['endless-expeditions'], featureId: 'endless-expeditions' },
  ...studies.map(study=>({
    id:study.research, name:study.title, branch:'feature-design', cost:study.rp,
    requires:['feature-lab',study.prerequisite], description:study.description,
    effectDescription:'Unlocks '+study.name+'. '+study.description,
    unlocks:[study.id], featureId:study.id
  }))
];

const ADVANCED_FEATURES = [
  { id: 'bond-stories', name: 'Bond stories', research: 'character-bonds',
    requires: ['feature-lab', 'character-bonds'],
    description: 'Develop character relationships through bond objectives and personal story episodes.',
    stages: [['Relationship design', 'des', 20], ['Bond quest prototype', 'eng', 25],
      ['Character episode implementation', 'eng', 35], ['Relationship verification', 'eng', 20]] },
  { id: 'branching-quests', name: 'Branching quests', research: 'branching-narratives',
    requires: ['feature-lab', 'branching-narratives'],
    description: 'Add quest choices with alternate objectives and persistent story consequences.',
    stages: [['Branch and consequence design', 'des', 20], ['Choice prototype', 'eng', 25],
      ['Quest branch implementation', 'eng', 35], ['Consequence verification', 'eng', 20]] },
  { id: 'cooperative-raids', name: 'Cooperative raids', research: 'cooperative-operations',
    requires: ['feature-lab', 'cooperative-operations'],
    description: 'Create cooperative encounters with team objectives and shared reward goals.',
    stages: [['Cooperative encounter design', 'des', 20], ['Teamplay prototype', 'eng', 25],
      ['Raid implementation', 'eng', 35], ['Cooperation verification', 'eng', 20]] },
  { id: 'endless-expeditions', name: 'Endless expeditions', research: 'endless-content',
    requires: ['feature-lab', 'endless-content'],
    description: 'Build repeatable routes with encounter modifiers and escalating challenges.',
    stages: [['Encounter rule design', 'des', 20], ['Expedition prototype', 'eng', 25],
      ['Repeatable route implementation', 'eng', 35], ['Repeatability verification', 'eng', 20]] },
  ...studies.map(({id,group,name,description,cost,need,research,steps})=>({
    id,group,name,description,cost,need,research,requires:['feature-lab',research],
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
    const topic = ADVANCED_RESEARCH.find(topic => topic.id === id);
    result[field] = rounded(result[field] * topic.effects[effect]);
    result.sources.push(id);
    result.descriptions.push(topic.effectDescription);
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
  return typeof featureId === 'string' ? ADVANCED_FEATURES.find(feature => feature.id === featureId)?.research ?? featureTopic(featureId)?.id ?? null : null;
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
  const levelOf = entry => {
    const level = state?.research?.levels?.[entry.id];
    return state?.research?.unlocked?.[entry.id] === true ? entry.levelCosts?.length || 1 :
      Number.isSafeInteger(level) ? Math.max(0,Math.min(entry.levelCosts?.length || 1,level)) : 0;
  };
  const completedTopic = entry => !!entry && (unlocked(state,entry.id) ||
    Array.isArray(entry.levelCosts) && levelOf(entry) >= entry.levelCosts.length);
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
    const cost = researchBaseCost(catalog.get(key), state) + projected * RESEARCH_COST_STEP;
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

export { RESEARCH_BRANCHES, ADVANCED_RESEARCH, ADVANCED_FEATURES, researchProductionModifiers,
  researchProductionQuote, validResearchProductionSnapshot, requiredFeatureResearch, researchBranch, researchUnlockBudget };
