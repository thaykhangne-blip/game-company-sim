import { characterBannerTier } from './character-banner-tier.js';

// The base character quota is independent of optional Limited headliners.
export function launchBannerOrder(state) {
  const approval=state?.executivePlanning?.launch;
  return state?.ph!==3 && approval?.status==='approved' ? approval.directives?.launchBanners : null;
}
function featuredCount(items,type) {
  return items.filter(item=>item.t===type && (type==='5c' ?
    characterBannerTier(item)!=='standard' : item.weaponTier==='limited')).length;
}
export function launchRosterTier(state,type) {
  const order=state.ph===1 && launchBannerOrder(state);
  const required=type==='5c'?order?.limited:type==='5w'?order?.weapon:0;
  return required && featuredCount(state.items,type)<required ? 'limited' : 'standard';
}
const REQUIRED_FIVE_STAR_CHARACTERS = 3;
const REQUIRED_FOUR_STAR_CHARACTERS = 5;

function launchRosterStatus(state,{includeQueued=false}={}) {
  const items = Array.isArray(state?.items) ? state.items : [];
  const order=launchBannerOrder(state);
  const finishedItems=items.filter(item=>item && !item.releasePending && (item.done || includeQueued && state.jobs?.['r:'+item.id]));
  const finished = type => finishedItems.filter(item => item.t === type).length;
  const limited=featuredCount(finishedItems,'5c'), weapons=featuredCount(finishedItems,'5w');
  const fiveStar = finished('5c'), fourStar = finished('4c');
  const remainingFiveStar = Math.max(0, REQUIRED_FIVE_STAR_CHARACTERS - fiveStar);
  const remainingFourStar = Math.max(0, REQUIRED_FOUR_STAR_CHARACTERS - fourStar);
  return {
    fiveStar, fourStar, remainingFiveStar, remainingFourStar,
    requiredFiveStar: REQUIRED_FIVE_STAR_CHARACTERS,
    requiredFourStar: REQUIRED_FOUR_STAR_CHARACTERS,
    limited,weapons,requiredLimited:order?.limited||0,requiredWeapons:order?.weapon||0,
    ready: remainingFiveStar === 0 && remainingFourStar === 0 &&
      limited>=(order?.limited||0) && weapons>=(order?.weapon||0)
  };
}
function launchRosterNeedsAttention(state) {
  return !!state?.g && (state.ph === 1 || state.ph === 2) &&
    !launchRosterStatus(state,{includeQueued:state.ph===1}).ready;
}
export function launchHeadliners(status) {
  const rows=[];
  if(status.requiredLimited)rows.push('Limited 5★ characters '+status.limited+'/'+status.requiredLimited);
  if(status.requiredWeapons)rows.push('Limited 5★ weapons '+status.weapons+'/'+status.requiredWeapons);
  return rows.join(' · ');
}
function launchRosterSummary(status) {
  const headliners=launchHeadliners(status);
  return '5★ characters ' + status.fiveStar + '/' + status.requiredFiveStar +
    ' · 4★ characters ' + status.fourStar + '/' + status.requiredFourStar +
    (headliners?' · '+headliners:'');
}

export { REQUIRED_FIVE_STAR_CHARACTERS, REQUIRED_FOUR_STAR_CHARACTERS,
  launchRosterStatus, launchRosterSummary, launchRosterNeedsAttention };
