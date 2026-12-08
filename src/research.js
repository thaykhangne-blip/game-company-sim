import { LIVE_FEATURES } from './config.js';
import { ADVANCED_RESEARCH } from './research-progression.js';

// One-time research unlocks. The balance values belong to the simulation.
const RESEARCH = [
  { id: 'roster-expansion', name: 'Roster expansion', cost: 20, requires: [],
    description: 'Develop new characters and weapons after launch, using their individual production pipelines.',
    unlocks: ['character', 'weapon', 'roster'] },
  { id: 'events', name: 'Live event development', cost: 20, requires: [],
    description: 'Commission flagship and general events with design, assets, implementation and testing.',
    unlocks: ['event'] },
  { id: 'world-expansion', name: 'World expansion', cost: 30, requires: [],
    description: 'Add story chapters and expand the released game through a narrative production pipeline.',
    unlocks: ['chapter'] },
  { id: 'feature-lab', name: 'Feature laboratory', cost: 35, requires: ['events'],
    description: 'Develop new game features through specification, prototyping, implementation and verification.',
    unlocks: ['feature'] },
  { id: 'endgame-operations', name: 'End-game operations', cost: 55, requires: ['events'],
    description: 'Design seasonal high-difficulty challenges, tune enemies and objectives and learn from player clear-rate feedback.',
    unlocks: ['endgame'] },
  ...ADVANCED_RESEARCH
];

const nonnegative = value => Number.isFinite(value) ? Math.max(0, value) : 0;
const unlockedTopics = state => {
  const unlocked = state?.research?.unlocked;
  return unlocked && typeof unlocked === 'object' && !Array.isArray(unlocked) ? unlocked : {};
};

function migrateResearchState(state) {
  if (!state.research || typeof state.research !== 'object' || Array.isArray(state.research)) state.research = {};
  const research = state.research;
  research.points = nonnegative(research.points);
  research.earned = Math.max(research.points, nonnegative(research.earned));
  if (!research.unlocked || typeof research.unlocked !== 'object' || Array.isArray(research.unlocked)) research.unlocked = {};
  for (const topic of RESEARCH) if (Object.hasOwn(research.unlocked, topic.id)) {
    research.unlocked[topic.id] = research.unlocked[topic.id] === true;
  }
  return research;
}

function requiredResearch(kind) {
  return RESEARCH.find(topic => topic.unlocks.includes(kind))?.id ?? null;
}

function researchStatus(state, id) {
  const topic = RESEARCH.find(topic => topic.id === id);
  const points = nonnegative(state?.research?.points);
  if (!topic) return { id, topic: null, unlocked: false, available: false, cost: 0, missing: [], points, reason: 'Unknown research topic.' };
  const unlocked = unlockedTopics(state)[id] === true;
  const missing = topic.requires.filter(required => unlockedTopics(state)[required] !== true);
  const available = state?.ph === 3 && !unlocked && !missing.length && points >= topic.cost;
  const reason = unlocked ? 'Research completed.' : state?.ph !== 3 ? 'Research unlocks after the game goes live.' :
    missing.length ? 'Complete prerequisite research first.' : points < topic.cost ? 'More research points are needed.' : '';
  return { id, topic, unlocked, available, cost: topic.cost, missing, points, reason };
}

function unlockResearch(state, id) {
  const status = researchStatus(state, id);
  if (!status.available) return { ok: false, error: status.reason };
  // Validation is complete before spending. Retrying an unlocked topic cannot charge twice.
  const research = migrateResearchState(state);
  research.points -= status.cost;
  research.unlocked[id] = true;
  return { ok: true, topic: status.topic };
}

function canDevelopLive(state, kind) {
  if (state?.ph !== 3) return [1, 2].includes(state?.ph) && ['character', 'weapon', 'roster'].includes(kind);
  if (kind === 'patch' || kind === 'improvement' || kind === 'cosmetic') return true;
  const required = requiredResearch(kind);
  return !!required && unlockedTopics(state)[required] === true;
}

function canDevelopFeature(state, featureId) {
  const feature = typeof featureId === 'string' ? LIVE_FEATURES.find(feature => feature.id === featureId) : null;
  // Recurring catalog rows inherit the original patch/chapter research gates,
  // not the one-time Feature laboratory requirement.
  return !!feature && (feature.recurring ? canDevelopLive(state, feature.updateType) :
    canDevelopLive(state, 'feature') &&
      (feature.requires || []).every(id => unlockedTopics(state)[id] === true));
}

export { RESEARCH, migrateResearchState, researchStatus, unlockResearch, requiredResearch, canDevelopLive, canDevelopFeature };
