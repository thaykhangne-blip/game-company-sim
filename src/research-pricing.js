import { legacyIds } from './technology-research.js';
// Each completed research purchase raises every outstanding price by a fixed
// five RP. A polish level counts as one purchase, like a research topic.
const RESEARCH_COST_STEP = 5;

function completedResearchUpgrades(state, topics = []) {
  const research = state?.research || {};
  if (Number.isSafeInteger(research.upgradesCompleted) && research.upgradesCompleted >= 0)
    return research.upgradesCompleted;
  const unlocked = research.unlocked && typeof research.unlocked === 'object' ? research.unlocked : {};
  if(!Object.keys(unlocked).length && !Object.keys(research.levels||{}).length)return 0;
  let count = 0;
  for (const topic of topics) {
    if (topic.maxLevel) {
      const level = Number.isSafeInteger(research.levels?.[topic.id]) ?
        Math.max(0, Math.min(topic.maxLevel, research.levels[topic.id])) : 0;
      count += unlocked[topic.id] === true ? topic.maxLevel : level;
    } else if (unlocked[topic.id] === true) count++;
  }
  for(const id of legacyIds)if(unlocked[id]===true)count++;
  // Older saves used three shared technology unlock IDs. Count each once
  // before the migration maps them into the newer independent research tracks.
  for (const id of ['game-tech-1','game-tech-2','game-tech-3'])
    if (unlocked[id] === true) count++;
  return count;
}

function researchBaseCost(topic, state) {
  if (topic?.maxLevel) {
    const level = Number.isSafeInteger(state?.research?.levels?.[topic.id]) ?
      Math.max(0, Math.min(topic.maxLevel, state.research.levels[topic.id])) :
      state?.research?.unlocked?.[topic.id] === true ? topic.maxLevel : 0;
    return topic.levelCosts?.[level] || 0;
  }
  return topic?.cost || 0;
}

function researchPrice(state, topic, additionalCompleted = 0, topics = []) {
  return researchBaseCost(topic, state) +
    (completedResearchUpgrades(state, topics) + additionalCompleted) * RESEARCH_COST_STEP;
}

export { RESEARCH_COST_STEP, completedResearchUpgrades, researchBaseCost, researchPrice };
