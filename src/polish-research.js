// Preserve the four levels already purchased in older saves.
const POLISH_RESEARCH_ID = 'release-polish-methods';
const POLISH_BONUS_PER_LEVEL = 2;
const MAX_POLISH_RESEARCH_LEVEL = 4;

function polishResearchLevel(state) {
  const value = state?.research?.levels?.[POLISH_RESEARCH_ID];
  const level = Number.isSafeInteger(value) ? value : 0;
  return state?.research?.unlocked?.[POLISH_RESEARCH_ID] === true ?
    MAX_POLISH_RESEARCH_LEVEL : Math.max(0, Math.min(MAX_POLISH_RESEARCH_LEVEL,level));
}
function polishResearchBonus(state) {
  return polishResearchLevel(state)*POLISH_BONUS_PER_LEVEL;
}
export { POLISH_RESEARCH_ID,
  MAX_POLISH_RESEARCH_LEVEL, POLISH_BONUS_PER_LEVEL,
  polishResearchLevel, polishResearchBonus };
