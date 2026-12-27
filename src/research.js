import { appendAdvisorChat } from './advisor-chat.js';
import { advisorStatus } from './advisor-profile.js';
import { consumeReserve, projectResearch, reservedElsewhere } from './company-resources.js';
import { migrateTechnologyTiers, tierStudies, tierName, tiersFor, featureTopic, hasTechnology } from './technology-research.js';
import { LIVE_FEATURES } from './config.js';
import { POLISH_RESEARCH_ID, MAX_POLISH_RESEARCH_LEVEL, polishResearchLevel } from './polish-research.js';
import { completedResearchUpgrades, researchPrice } from './research-pricing.js';

const featuresById=new Map(LIVE_FEATURES.map(feature=>[feature.id,feature]));

// One-time research unlocks. The balance values belong to the simulation.
const RESEARCH = Object.freeze([
  ...tierStudies.map(topic=>{
    const name=featuresById.get(topic.features[0])?.name??topic.name;
    const description=topic.groupName+' · '+tierName(topic);
    return {...topic,name,description,effectDescription:description};
  })
]);

const researchById=new Map(RESEARCH.map(topic=>[topic.id,topic]));
export const researchByKey=id=>researchById.get(id);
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
  // Retire the former pairing study without changing saved RP or the purchase counter.
  delete research.unlocked['signature-weapons'];
  if (!Number.isSafeInteger(research.upgradesCompleted) || research.upgradesCompleted < 0)
    research.upgradesCompleted = completedResearchUpgrades(state, RESEARCH);
  migrateTechnologyTiers(research.unlocked);
  // Preserve previously earned polish levels without offering new purchases.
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

function researchStatus(state, id) {
  const topic = researchById.get(id);
  const points = nonnegative(projectResearch(state));
  if (!topic) return { id, topic: null, unlocked: false, available: false, cost: 0, missing: [], points, reason: 'Unknown research topic.' };
  const owned=unlockedTopics(state);
  const unlocked = owned[id] === true ||
    !!topic.track && (owned[topic.tierId]===true || owned['game-tech-'+topic.tier]===true) && hasTechnology(state,topic);
  const cost = researchPrice(state, topic, 0, RESEARCH);
  const missing = topic.requires.filter(required => owned[required] !== true);
  const available = state?.ph === 3 && !unlocked && !missing.length && points >= cost;
  const reason = unlocked ? 'Research completed.' : state?.ph !== 3 ? 'Research unlocks after the game goes live.' :
    missing.length ? 'Complete prerequisite research first.' : points < cost ? (reservedElsewhere(state,'research') ? 'Check the other project’s RP reservation.' : 'More research points are needed.') : '';
  return { id, topic, unlocked, available, cost, missing, points, reason };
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
  research.unlocked[id] = true;
  reportTier(state,status.topic);
  return { ok: true, topic: status.topic };
}

function canDevelopLive(state, kind) {
  if (kind === 'signature') return [0, 1, 2, 3].includes(state?.ph);
  if (state?.ph !== 3) return [1, 2].includes(state?.ph) && ['character', 'weapon', 'roster'].includes(kind);
  return ['character','weapon','roster','event','chapter','feature','cosmetic','endgame','patch'].includes(kind);
}

function canDevelopFeature(state, featureId) {
  const feature = featuresById.get(featureId);
  return !!feature && canDevelopLive(state,feature.recurring ? feature.updateType : 'feature') &&
    hasTechnology(state,featureTopic(featureId));
}

export { RESEARCH, migrateResearchState, researchStatus, unlockResearch, canDevelopLive, canDevelopFeature };
