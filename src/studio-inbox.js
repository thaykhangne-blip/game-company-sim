import { ceoChannelEntries, pendingCEOEvent, resolveCEOEvent } from './ceo-events.js';
import { otherTitle, visitOther } from './portfolio-state.js';

// Keep each game's original event log and local IDs. Sorting by game ID on a
// tie keeps the same request first even when the player changes workspaces.
const byDate = (a, b) => a.entry.day - b.entry.day ||
  (a.game.gameId || 1) - (b.game.gameId || 1) || a.entry.id - b.entry.id;

export function studioRequests(state) {
  const requests = [];
  const current = pendingCEOEvent(state);
  const other = pendingCEOEvent(state.otherGame);
  if (current) requests.push({game: state, entry: current});
  if (other) requests.push({game: otherTitle(state), entry: other});
  return requests.sort(byDate);
}

export function studioChannelEntries(state, channel) {
  const games = state.otherGame ? [state, otherTitle(state)] : [state];
  return games.flatMap(game => ceoChannelEntries(game, channel).map(entry => ({game, entry})))
    .sort((a, b) => (a.entry.status === 'pending') - (b.entry.status === 'pending') || byDate(a, b));
}

export function replyToStudioRequest(state, gameId, id, choiceId) {
  if (gameId === (state.gameId || 1)) return resolveCEOEvent(state, id, choiceId);
  if (state.otherGame && gameId === state.otherGame.gameId) {
    // The inactive game needs the studio clock, ledger and current reservations.
    return visitOther(state, game => resolveCEOEvent(game, id, choiceId));
  }
  return {ok: false, error: 'This request is no longer available.'};
}
