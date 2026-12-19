import { validResources } from './company-resources.js';
// One save envelope. Only the selected game is expanded at the root, so all
// existing project systems can keep operating on a single game. The other
// record never owns another copy of the studio bank, calendar or preferences.
const common = new Set(['studio','d','cash','finance','settings','over','salesReports','research','studioResources']);
export const studioKey = key => common.has(key);

export function gameFields(state) {
  return Object.fromEntries(Object.entries(state).filter(([key]) =>
    key !== 'otherGame' && !studioKey(key)));
}

export function otherTitle(state) {
  if (!state?.otherGame) return null;
  const other = {...state.otherGame};
  for (const key of common) if (Object.hasOwn(state,key)) other[key] = state[key];
  return other;
}

// Synchronous only. Commit reassigned properties as well as in-place mutations.
export function visitOther(state, action) {
  const other = otherTitle(state);
  if (!other) return;
  const result = action(other);
  for (const key of common) if (Object.hasOwn(other,key)) state[key] = other[key];
  state.otherGame = gameFields(other);
  return result;
}

export function swapTitles(state) {
  if (!state?.otherGame) return false;
  const previous = gameFields(state);
  for (const key of Object.keys(previous)) delete state[key];
  Object.assign(state,state.otherGame);
  state.otherGame = previous;
  return true;
}

export function validPortfolio(state, validateGame) {
  if (!state || typeof state !== 'object' || !validResources(state)) return false;
  if (!Object.hasOwn(state,'otherGame')) return state.gameId === undefined && validateGame(state);
  const second = state.otherGame;
  if (!state.g || !second?.g || ![1,2].includes(state.gameId) || second.gameId !== 3-state.gameId ||
      'otherGame' in second || Object.keys(second).some(studioKey) ||
      (state.gameId===1 ? state : second).ph !== 3 || state.firstGameGuide || second.firstGameGuide)
    return false;
  const other = otherTitle(state);
  if (!validateGame(state) || !validateGame(other)) return false;
  const employees = [state,other].flatMap(game=>game.staff?.employees||[]);
  return new Set(employees.map(e=>e.id)).size===employees.length &&
    employees.filter(e=>e.role==='advisor').length<=1 && [state,other].every(game =>
      game.pendingResultId === undefined || game.releases?.some(r=>r.id===game.pendingResultId &&
        (r.type==='launch' || game.releasePlans?.some(p=>p.releaseId===r.id))));
}
