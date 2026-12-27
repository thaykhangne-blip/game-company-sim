import { legacyIds } from './technology-research.js';
// Each completed research purchase raises every outstanding price by a fixed
// five RP. Historic purchase counts are preserved across migrations.
const RESEARCH_COST_STEP = 5;

function completedResearchUpgrades(state, topics = []) {
  const research = state?.research || {};
  if (Number.isSafeInteger(research.upgradesCompleted) && research.upgradesCompleted >= 0)
    return research.upgradesCompleted;
  const unlocked = research.unlocked && typeof research.unlocked === 'object' ? research.unlocked : {};
  if(!Object.keys(unlocked).length)return 0;
  let count = 0;
  for (const topic of topics) if (unlocked[topic.id] === true) count++;
  for(const id of legacyIds)if(unlocked[id]===true)count++;
  // Older saves used three shared technology unlock IDs. Count each once
  // before the migration maps them into the newer independent research tracks.
  for (const id of ['game-tech-1','game-tech-2','game-tech-3'])
    if (unlocked[id] === true) count++;
  return count;
}

function researchBaseCost(topic) {
  return topic?.cost || 0;
}

function researchPrice(state, topic, additionalCompleted = 0, topics = []) {
  return researchBaseCost(topic) +
    (completedResearchUpgrades(state, topics) + additionalCompleted) * RESEARCH_COST_STEP;
}

export { RESEARCH_COST_STEP, completedResearchUpgrades, researchBaseCost, researchPrice };
