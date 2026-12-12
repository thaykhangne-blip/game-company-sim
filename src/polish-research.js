// Four permanent R&D levels increase the quality of each planned live update.
// Kept separate from production-work modifiers: research never auto-approves QA
// or bypasses penalties for rushed, underfilled and oversized releases.
const POLISH_RESEARCH_ID = 'release-polish-methods';
const POLISH_RESEARCH_COSTS = Object.freeze([40, 65, 90, 120]);
const POLISH_BONUS_PER_LEVEL = 2;
const MAX_POLISH_RESEARCH_LEVEL = POLISH_RESEARCH_COSTS.length;

function polishResearchLevel(state) {
  const value = state?.research?.levels?.[POLISH_RESEARCH_ID];
  const level = Number.isSafeInteger(value) ? value : 0;
  return state?.research?.unlocked?.[POLISH_RESEARCH_ID] === true ?
    MAX_POLISH_RESEARCH_LEVEL : Math.max(0, Math.min(MAX_POLISH_RESEARCH_LEVEL,level));
}
function polishResearchBonus(state) {
  return polishResearchLevel(state)*POLISH_BONUS_PER_LEVEL;
}
export { POLISH_RESEARCH_ID, POLISH_RESEARCH_COSTS,
  MAX_POLISH_RESEARCH_LEVEL, POLISH_BONUS_PER_LEVEL,
  polishResearchLevel, polishResearchBonus };
