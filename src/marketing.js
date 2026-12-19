import { projectCash } from './company-resources.js';
import { ASP, MK } from './config.js';
import { rosterComposition } from './quality.js';
import { recordFinance } from './finance-model.js';

// Campaign reach and audience fit are fictional game-balance presets.
const MARKETING_CAMPAIGNS = [
  { id: 'none', name: 'Organic launch', tier: 0, cost: MK[0][1], baseReach: MK[0][2],
    audience: 'Players finding the game naturally', creative: 'Store page and release notes', channel: 'Organic discovery',
    genres: [], aspects: [] },
  { id: 'community', name: 'Community preview', tier: 1, cost: MK[1][1], baseReach: MK[1][2],
    audience: 'Players who follow the game and discuss team building', creative: 'Developer diary and hands-on gameplay preview',
    channel: 'Community channels', genres: ['fantasy', 'dark-fantasy', 'urban', 'Fantasy RPG', 'Mythology', 'School life'], aspects: ['gameplay', 'comm', 'tech'] },
  { id: 'creators', name: 'Creator showcase', tier: 2, cost: MK[2][1], baseReach: MK[2][2],
    audience: 'Players looking for memorable characters and stories', creative: 'Character showcase and story preview',
    channel: 'Creator preview sessions', genres: ['fantasy', 'urban', 'Fantasy RPG', 'Idol', 'School life'], aspects: ['art', 'story', 'audio'] },
  { id: 'showcase', name: 'Launch spotlight', tier: 3, cost: MK[3][1], baseReach: MK[3][2],
    audience: 'A broad audience drawn to a polished launch presentation', creative: 'Launch trailer with a playable feature showcase',
    channel: 'Launch placements', genres: ['space', 'urban', 'dark-fantasy', 'Sci-fi', 'Cyberpunk', 'Mythology'], aspects: ['art', 'gameplay', 'tech'] }
];
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const round = value => Number(value.toFixed(4));
const campaignById = id => typeof id === 'string' ? MARKETING_CAMPAIGNS.find(campaign => campaign.id === id) : null;

function quoteMarketingCampaign(state, id) {
  const campaign = campaignById(id);
  if (!campaign) return { ok: false, error: 'Choose a predefined launch campaign.' };
  if (!state?.g) return { ok: false, error: 'Create a game before planning a campaign.' };
  const composition = rosterComposition(state);
  const aspects = campaign.aspects.length ? campaign.aspects : ASP.map(([key]) => key);
  const quality = aspects.reduce((sum, key) => sum + clamp(finite(state.q?.[key]) ? state.q[key] : 0, 0, 5), 0) / aspects.length;
  const coverage = composition.coverage === null ? .5 : composition.coverage;
  const genreMatch = campaign.genres.includes(state.g.theme || state.g.genre);
  const fit = campaign.id === 'none' ? 1 : round(clamp(.75 + .30 * quality / 5 + .15 * coverage + (genreMatch ? .10 : 0), .75, 1.25));
  const reach = Math.round(campaign.baseReach * fit);
  return { ok: true, campaign: { ...campaign, genres: [...campaign.genres], aspects: [...campaign.aspects] },
    cost: campaign.cost, baseReach: campaign.baseReach, fit, reach, quality: round(quality),
    composition: composition.coverage, genreMatch,
    reason: campaign.id === 'none' ? 'No paid campaign reach is added; the game still receives its normal launch audience.' :
      'Campaign fit uses the saved game theme, completed ' + campaign.aspects.join(', ') + ' quality, and available roster breadth.',
    formula: 'Fictional fit = 0.75 + 0.30 × relevant quality / 5 + 0.15 × roster coverage + 0.10 for a matching genre, capped from 0.75× to 1.25×. Missing framework coverage uses a neutral 50%. Launch reach is rounded base reach × fit.' };
}

function validCampaign(saved) {
  const preset = campaignById(saved?.id);
  return !!preset && record(saved) && saved.version === 1 && saved.tier === preset.tier && saved.cost === preset.cost &&
    saved.baseReach === preset.baseReach && finite(saved.fit) && saved.fit >= .75 && saved.fit <= 1.25 &&
    integer(saved.reach) && saved.reach === Math.round(saved.baseReach * saved.fit) &&
    (saved.id !== 'none' || saved.fit === 1 && saved.reach === 0) &&
    finite(saved.quality) && saved.quality >= 0 && saved.quality <= 5 &&
    (saved.composition === null || finite(saved.composition) && saved.composition >= 0 && saved.composition <= 1) &&
    typeof saved.genre === 'string' && typeof saved.genreMatch === 'boolean' && integer(saved.committedDay);
}

function commitMarketingCampaign(state, id) {
  if (!state?.g || state.ph !== 2) return { ok: false, error: 'Launch campaigns are committed during post-production.' };
  if (state.mk != null || state.marketingCampaign != null) return { ok: false, error: 'The launch campaign is already committed and cannot be charged or changed again.' };
  const quote = quoteMarketingCampaign(state, id);
  if (!quote.ok) return quote;
  if (!finite(state.cash) || quote.cost > 0 && projectCash(state) < quote.cost) return { ok: false, error: 'The studio cannot afford this campaign. Choose a smaller package or the organic launch.' };
  const saved = { version: 1, id: quote.campaign.id, tier: quote.campaign.tier, cost: quote.cost,
    baseReach: quote.baseReach, fit: quote.fit, reach: quote.reach, quality: quote.quality,
    composition: quote.composition, genre: state.g.theme || state.g.genre || '', genreMatch: quote.genreMatch,
    committedDay: integer(state.d) ? state.d : 0 };
  state.cash -= quote.cost;
  recordFinance(state,-quote.cost,'expense','Launch marketing','Launch marketing campaign');
  state.mk = saved.tier;
  state.marketingCampaign = saved;
  return { ok: true, campaign: saved };
}

function marketingLaunchPlayers(state) {
  if (validCampaign(state?.marketingCampaign)) return state.marketingCampaign.reach;
  return Number.isSafeInteger(state?.mk) && MK[state.mk] ? MK[state.mk][2] : 0;
}

function marketingSummary(state) {
  const saved = state?.marketingCampaign;
  if (validCampaign(saved)) return { committed: true, legacy: false, ...saved,
    preset: { ...campaignById(saved.id) }, launchPlayers: saved.reach };
  if (Number.isSafeInteger(state?.mk) && MK[state.mk]) return { committed: true, legacy: true, id: 'legacy',
    name: MK[state.mk][0] + ' marketing', tier: state.mk, cost: MK[state.mk][1], baseReach: MK[state.mk][2],
    fit: 1, reach: MK[state.mk][2], launchPlayers: MK[state.mk][2] };
  return { committed: false, legacy: false, launchPlayers: 0 };
}

function validateMarketingState(state) {
  return record(state) && (state.marketingCampaign == null || validCampaign(state.marketingCampaign) && state.mk === state.marketingCampaign.tier);
}

function migrateMarketingState(state) {
  if (state.marketingCampaign != null && !validCampaign(state.marketingCampaign)) delete state.marketingCampaign;
  // A retained old MK tier is never recharged or replaced with an invented fit.
  if (validCampaign(state.marketingCampaign)) state.mk = state.marketingCampaign.tier;
  return marketingSummary(state);
}

export { MARKETING_CAMPAIGNS, quoteMarketingCampaign, commitMarketingCampaign,
  marketingLaunchPlayers, marketingSummary, validateMarketingState, migrateMarketingState };
