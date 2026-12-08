// Research is still purchased by research.js. This module only describes the
// additional branches and the bounded effects captured when new work starts.
const RESEARCH_BRANCHES = [
  { id: 'production', name: 'Production methods',
    description: 'Improve the workload of future production and release testing.',
    topics: ['production-tooling', 'qa-automation'] },
  { id: 'roster', name: 'Roster development',
    description: 'Expand the roster, streamline individual production and develop character relationships.',
    topics: ['roster-expansion', 'roster-tooling', 'character-bonds'] },
  { id: 'live-operations', name: 'Live operations',
    description: 'Build repeatable events and progress toward cooperative content.',
    topics: ['events', 'endgame-operations', 'event-operations', 'cooperative-operations'] },
  { id: 'game-systems', name: 'Game systems and stories',
    description: 'Expand the world, add features and unlock more involved quest and encounter systems.',
    topics: ['world-expansion', 'feature-lab', 'branching-narratives', 'endless-content'] }
];

const ADVANCED_RESEARCH = [
  { id: 'production-tooling', name: 'Production tooling', branch: 'production', cost: 35, requires: [],
    description: 'Reduce the workload of newly commissioned live updates, aspect improvements, characters and weapons by 5%. Existing projects keep their saved workload.',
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
  { id: 'endless-content', name: 'Repeatable encounter systems', branch: 'game-systems', cost: 75,
    requires: ['production-tooling', 'feature-lab'],
    description: 'Unlock Endless expeditions: a feature pipeline for repeatable encounter routes, modifiers and escalating challenges.',
    effectDescription: 'Unlocks the Endless expeditions feature pipeline.',
    unlocks: ['endless-expeditions'], featureId: 'endless-expeditions' }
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
      ['Repeatable route implementation', 'eng', 35], ['Repeatability verification', 'eng', 20]] }
];

const productionKinds = ['character', 'weapon', 'roster', 'event', 'chapter', 'feature', 'patch', 'improvement', 'cosmetic'];
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const unlocked = (state, id) => record(state?.research?.unlocked) && state.research.unlocked[id] === true;
const pointsOf = state => Number.isFinite(state?.research?.points) ? Math.max(0, state.research.points) : 0;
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
  if (productionKinds.includes(kind)) apply('production-tooling', 'workMultiplier', 'workMultiplier');
  if (['character', 'weapon', 'roster'].includes(kind)) apply('roster-tooling', 'rosterWorkMultiplier', 'workMultiplier');
  if (kind === 'event') apply('event-operations', 'eventCostMultiplier', 'costMultiplier');
  if (kind === 'release-qa') apply('qa-automation', 'qaWorkMultiplier', 'workMultiplier');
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
  return typeof featureId === 'string' ? ADVANCED_FEATURES.find(feature => feature.id === featureId)?.research ?? null : null;
}

function researchBranch(topicId) {
  return typeof topicId === 'string' ? RESEARCH_BRANCHES.find(branch => branch.topics.includes(topicId)) ?? null : null;
}

// Pass the combined RESEARCH catalog from research.js. This avoids maintaining a
// second purchase implementation or duplicating the costs of existing topics.
function researchUnlockBudget(state, id, topics) {
  const points = pointsOf(state);
  const invalid = reason => ({ ok: false, id, points, unlocked: false, cost: 0, prerequisiteCost: 0,
    totalCost: 0, shortfall: 0, path: [], missing: [], affordable: false, reason });
  if (typeof id !== 'string' || !Array.isArray(topics) || !topics.every(topic => record(topic) &&
      typeof topic.id === 'string' && topic.id.length > 0 && Number.isSafeInteger(topic.cost) && topic.cost >= 0 &&
      Array.isArray(topic.requires) && topic.requires.every(required => typeof required === 'string')) ||
      new Set(topics.map(topic => topic.id)).size !== topics.length) return invalid('The research catalog is invalid.');
  const catalog = new Map(topics.map(topic => [topic.id, topic])), topic = catalog.get(id);
  if (!topic) return invalid('Unknown research topic.');
  const path = [], visiting = new Set(), visited = new Set();
  const visit = key => {
    if (unlocked(state, key) || visited.has(key)) return true;
    const entry = catalog.get(key);
    if (!entry || visiting.has(key)) return false;
    visiting.add(key);
    for (const required of entry.requires) if (!visit(required)) return false;
    visiting.delete(key); visited.add(key); path.push(key);
    return true;
  };
  if (!visit(id)) return invalid('A research prerequisite is missing or circular.');
  const completed = unlocked(state, id), cost = completed ? 0 : topic.cost;
  const totalCost = path.reduce((sum, key) => sum + catalog.get(key).cost, 0);
  if (!Number.isSafeInteger(totalCost)) return invalid('The research budget is too large.');
  const shortfall = Math.max(0, totalCost - points), missing = path.filter(key => key !== id);
  const affordable = state?.ph === 3 && !completed && shortfall === 0;
  const reason = completed ? 'Research completed.' : state?.ph !== 3 ? 'Research unlocks after the game goes live.' :
    shortfall > 0 ? 'Earn ' + shortfall + ' more RP to fund this topic and its remaining prerequisites.' :
      missing.length ? 'You can afford this path. Complete its prerequisites in order.' : 'This research is affordable now.';
  return { ok: true, id, points, unlocked: completed, cost, prerequisiteCost: totalCost - cost,
    totalCost, shortfall, path, missing, affordable, reason };
}

export { RESEARCH_BRANCHES, ADVANCED_RESEARCH, ADVANCED_FEATURES, researchProductionModifiers,
  researchProductionQuote, validResearchProductionSnapshot, requiredFeatureResearch, researchBranch, researchUnlockBudget };
