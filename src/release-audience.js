// A shipped version can reach new players and win back former players.
// Only the publication transaction creates an opening. A save without one
// keeps its original audience, even if its last release was yesterday.
import { liveOperationsPressure, releaseDepth } from './live-operations-balance.js';
import { livePressure } from './live-pressure.js';
import { marketingHype, releaseMarketingStatus } from './marketing-activities.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const WINDOW_DAYS = 21;

export function releaseAudience(state, plan, release) {
  const {scope, major} = releaseDepth(release);
  // Both feature-series and major-version plans use updateKind "major".
  // Hotfixes and standalone legacy upgrades retain their own direct effects.
  if (!scope || release.updateKind !== 'major' || release.legacy || release.type === 'launch')
    return { discovery:0, returningPlayers:0 };

  const market = liveOperationsPressure(state);
  const pressure = livePressure(state);
  const campaigns = releaseMarketingStatus(state, plan);
  // A campaign earns reach as it runs. Starting one on publication day
  // cannot deliver a full campaign's audience immediately.
  const coverage = campaigns.completed.length + campaigns.active.reduce((sum, row) =>
    sum + clamp((state.d - row.day) / Math.max(1, row.endDay - row.day), 0, 1), 0);
  const visibility = 1 + marketingHype(state) * .004 + Math.min(.24, coverage * .08);
  const polish = clamp(((release.polishScore ?? 75) - 55) / 35, 0, 1.1);
  const depth = Math.min(1.5, Math.sqrt(scope / 3));
  const appeal = polish * depth * (major ? 1.7 : 1) * (.6 + state.sat / 200) *
    (1 - market.releaseFatigue) * visibility;
  const reach = appeal * pressure.acquisitionMultiplier * market.acquisitionMultiplier;
  const space = Math.max(0, market.addressable - state.mau);

  // Subtract previous returns before adding that version's losses. This
  // remains conservative when older periods roll out of the analytics log.
  const inactive = (state.liveAnalytics?.eras || []).reduce((pool, era) =>
    Math.max(0, pool - (era.opening?.returningPlayers || 0)) + era.lostPlayers, 0);
  const returningPlayers = Math.floor(Math.min(inactive, space,
    Math.min(inactive * .12, state.mau * .09 + market.addressable * .001) *
      appeal / pressure.churnMultiplier));
  const discovery = Math.floor(Math.min(space - returningPlayers,
    (state.mau * .045 + market.addressable * .00075) * reach));
  return { discovery, returningPlayers };
}

export function openReleaseAudience(state, plan, release, beforePlayers) {
  const era = state.liveAnalytics?.eras.at(-1);
  if (!era || era.key !== release.key || era.opening || era.days || release.day !== state.d) return;
  const { discovery, returningPlayers } = releaseAudience(state, plan, release);
  // Technology may have opened a new region already. Count it exactly once,
  // but only the update's own discovery generates follow-up interest.
  const newPlayers = discovery + Math.max(0, state.mau - beforePlayers);
  state.mau += discovery + returningPlayers;
  era.opening = { discovery, newPlayers, returningPlayers, lostPlayers:0 };
  era.startPlayers = beforePlayers;
  era.endPlayers = state.mau;
  era.acquiredPlayers = newPlayers + returningPlayers;
  release.players = Math.floor(state.mau);
}

// Once per simulated day, inside live()'s existing economy guard. A newer
// version replaces the previous one. No compounding on the growing audience.
export function releaseDiscovery(state, market) {
  const era = state.liveAnalytics?.eras.at(-1);
  if (!era?.opening?.discovery) return 0;
  const age = state.d - era.releaseDay;
  if (age < 1 || age >= WINDOW_DAYS) return 0;
  return Math.min(Math.max(0, market.addressable - state.mau),
    era.opening.discovery * .22 * Math.exp(-age / 6));
}
