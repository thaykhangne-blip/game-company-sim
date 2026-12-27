import { appendAdvisorChat } from './advisor-chat.js';
import { advisorStatus } from './advisor-profile.js';
import { consumeReserve, projectResearch, reservedElsewhere } from './company-resources.js';
import { migrateTechnologyTiers, tierStudies, tierName, tiersFor, featureTopic, hasTechnology } from './technology-research.js';
import { LIVE_FEATURES } from './config.js';
import { ADVANCED_RESEARCH } from './research-progression.js';
import { POLISH_RESEARCH_ID, POLISH_RESEARCH_COSTS, MAX_POLISH_RESEARCH_LEVEL,
  polishResearchLevel, polishResearchBonus } from './polish-research.js';
import { completedResearchUpgrades, researchPrice } from './research-pricing.js';

const featuresById=new Map(LIVE_FEATURES.map(feature=>[feature.id,feature]));

// One-time research unlocks. The balance values belong to the simulation.
const RESEARCH = Object.freeze([
  { id: 'roster-expansion', name: 'Roster expansion', cost: 5, requires: [],
    description: 'Develop new characters and weapons after launch, using their individual production pipelines.',
    unlocks: ['character', 'weapon', 'roster'] },
  { id:'signature-weapons', name:'Signature weapons', cost:5, requires:['roster-expansion'],
    description:'Pair heroes with signature weapons in live updates. Each new 5★ character requires a matching signature.',
    unlocks:['signature'] },
  { id:'cosmetic-design', name:'Cosmetic design', cost:15, requires:['roster-expansion'],
    description:'Produce character outfits, weapon appearances and profile cards for updates.',
    unlocks:['cosmetic'] },
  { id: 'events', name: 'Live event development', cost: 5, requires: [],
    description: 'Commission flagship and general events with design, assets, implementation and testing.',
    unlocks: ['event'] },
  { id: 'world-expansion', name: 'World expansion', cost: 30, requires: [],
    description: 'Add story chapters and expand the released game through a narrative production pipeline.',
    unlocks: ['chapter'] },
  { id: 'feature-lab', name: 'Feature laboratory', cost: 35, requires: ['events'],
    description: 'Develop new game features through specification, prototyping, implementation and verification.',
    unlocks: ['feature'] },
  { id: POLISH_RESEARCH_ID, name: 'Release polish methods', cost: POLISH_RESEARCH_COSTS[0],
    levelCosts: POLISH_RESEARCH_COSTS, maxLevel: MAX_POLISH_RESEARCH_LEVEL, requires: [],
    description: 'Improve coordination and final finishing across all live updates. Research up to four levels for a permanent cumulative Polish increase.',
    effectDescription: 'Each level adds +2 Polish to every update (up to +8 at Level 4). Release deadlines, scope penalties and QA requirements still apply.',
    unlocks: ['release-polish'] },
  { id: 'endgame-operations', name: 'End-game operations', cost: 55, requires: ['events'],
    description: 'Design seasonal high-difficulty challenges, tune enemies and objectives and learn from player clear-rate feedback.',
    unlocks: ['endgame'] },
  ...ADVANCED_RESEARCH,
  ...tierStudies.map(topic=>{
    const name=featuresById.get(topic.features[0])?.name??topic.name;
    const description=topic.groupName+' · '+tierName(topic);
    return {...topic,name,description,effectDescription:description};
  })
]);

const researchById=new Map(RESEARCH.map(topic=>[topic.id,topic]));
export const researchByKey=id=>researchById.get(id);
const requiredByKind=new Map(RESEARCH.flatMap(topic=>topic.unlocks.map(key=>[key,topic.id])));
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
  if (!Number.isSafeInteger(research.upgradesCompleted) || research.upgradesCompleted < 0)
    research.upgradesCompleted = completedResearchUpgrades(state, RESEARCH);
  migrateTechnologyTiers(research.unlocked);
  // Old saves did not store research levels. Leave them untouched until the
  // first level is purchased; reading or migrating a legacy save is idempotent.
  if (research.levels !== undefined) {
    if (!research.levels || typeof research.levels !== 'object' || Array.isArray(research.levels))
      research.levels = {};
    research.levels[POLISH_RESEARCH_ID] = polishResearchLevel(state);
  }
  if (polishResearchLevel(state) === MAX_POLISH_RESEARCH_LEVEL)
    research.unlocked[POLISH_RESEARCH_ID] = true;
  for (const topic of RESEARCH) if (Object.hasOwn(research.unlocked, topic.id)) {
    research.unlocked[topic.id] = research.unlocked[topic.id] === true;
  }
  return research;
}

function requiredResearch(kind) {
  return requiredByKind.get(kind)??null;
}

function researchStatus(state, id) {
  const topic = researchById.get(id);
  const points = nonnegative(projectResearch(state));
  if (!topic) return { id, topic: null, unlocked: false, available: false, cost: 0, missing: [], points, reason: 'Unknown research topic.' };
  const level = topic.maxLevel ? polishResearchLevel(state) : 0;
  const owned=unlockedTopics(state);
  const unlocked = topic.maxLevel ? level >= topic.maxLevel : owned[id] === true ||
    !!topic.track && (owned[topic.tierId]===true || owned['game-tech-'+topic.tier]===true) && hasTechnology(state,topic);
  const cost = researchPrice(state, topic, 0, RESEARCH);
  const missing = topic.requires.filter(required => owned[required] !== true);
  const available = state?.ph === 3 && !unlocked && !missing.length && points >= cost;
  const reason = unlocked ? 'Research completed.' : state?.ph !== 3 ? 'Research unlocks after the game goes live.' :
    missing.length ? 'Complete prerequisite research first.' : points < cost ? (reservedElsewhere(state,'research') ? 'Check the other project’s RP reservation.' : 'More research points are needed.') : '';
  return { id, topic, unlocked, available, cost, missing, points, reason,
    level, maxLevel: topic.maxLevel || 1, nextLevel: topic.maxLevel ? Math.min(level+1,topic.maxLevel) : 1 };
}

// Only the last successful purchase posts a message. Loading a save,
// computing a quote or rendering the lab never replays a notification.
function reportTier(state,topic) {
  const tiers=tiersFor(topic.track);
  const current=tiers[topic.tier-1];
  if(!current.studies.every(study=>state.research.unlocked[study.id]))return;
  const next=tiers[topic.tier];
  const {advisor,skill}=advisorStatus(state);
  const names=next?.studies.map(study=>researchById.get(study.id).name);
  appendAdvisorChat(state,{
    role:'advisor',name:advisor?.name||'Game advisor',skill:skill||undefined,
    context:'research-tier',title:topic.groupName+' · '+tierName(topic)+' complete',
    text:'We’ve learned all '+(current.studies.length+current.starters.length)+' features for '+state.g?.n+'. '+
      (next?tierName(next)+' is open. Which feature should we learn next?':
        'This group is complete. Choose another group to research.'),
    details:names?.join(' · '),actionTab:'research',researchId:next?.studies[0].id||topic.id
  });
}

function unlockResearch(state, id) {
  const status = researchStatus(state, id);
  if (!status.available) return { ok: false, error: status.reason };
  // Validation is complete before spending. Retrying an unlocked topic cannot charge twice.
  const research = migrateResearchState(state);
  research.points -= status.cost;
  consumeReserve(state,'research',status.cost);
  research.upgradesCompleted++;
  if (status.topic.maxLevel) {
    research.levels ||= {};
    research.levels[id] = status.nextLevel;
    if (status.nextLevel >= status.maxLevel) research.unlocked[id] = true;
  } else research.unlocked[id] = true;
  if(status.topic.track)reportTier(state,status.topic);
  return { ok: true, topic: status.topic, level: status.nextLevel,
    maxLevel: status.maxLevel, bonus: id === POLISH_RESEARCH_ID ? polishResearchBonus(state) : undefined };
}

function canDevelopLive(state, kind) {
  if (state?.ph !== 3) return [1, 2].includes(state?.ph) && ['character', 'weapon', 'roster', 'signature'].includes(kind);
  if (kind === 'patch') return true;
  const required = requiredResearch(kind);
  return !!required && unlockedTopics(state)[required] === true;
}

function canDevelopFeature(state, featureId) {
  const feature = featuresById.get(featureId);
  // Recurring catalog rows inherit the original patch/chapter research gates,
  // not the one-time Feature laboratory requirement.
  return !!feature && (feature.recurring ? canDevelopLive(state, feature.updateType) &&
    (!feature.research || unlockedTopics(state)[feature.research]===true) :
    canDevelopLive(state, 'feature') && hasTechnology(state,featureTopic(featureId)) &&
      (feature.requires || []).every(id => unlockedTopics(state)[id] === true));
}

export { RESEARCH, migrateResearchState, researchStatus, unlockResearch, requiredResearch, canDevelopLive, canDevelopFeature };
