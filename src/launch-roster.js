// A launch roster requires developed characters, not weapons or unfinished drafts.
const REQUIRED_FIVE_STAR_CHARACTERS = 3;
const REQUIRED_FOUR_STAR_CHARACTERS = 5;

function launchRosterStatus(state) {
  const items = Array.isArray(state?.items) ? state.items : [];
  const finished = type => items.filter(item => item?.t === type && item.done && !item.releasePending).length;
  const fiveStar = finished('5c'), fourStar = finished('4c');
  const remainingFiveStar = Math.max(0, REQUIRED_FIVE_STAR_CHARACTERS - fiveStar);
  const remainingFourStar = Math.max(0, REQUIRED_FOUR_STAR_CHARACTERS - fourStar);
  return {
    fiveStar, fourStar, remainingFiveStar, remainingFourStar,
    requiredFiveStar: REQUIRED_FIVE_STAR_CHARACTERS,
    requiredFourStar: REQUIRED_FOUR_STAR_CHARACTERS,
    ready: remainingFiveStar === 0 && remainingFourStar === 0
  };
}
function launchRosterNeedsAttention(state) {
  return !!state?.g && (state.ph === 1 || state.ph === 2) && !launchRosterStatus(state).ready;
}
function launchRosterSummary(status) {
  return '5★ characters ' + status.fiveStar + '/' + status.requiredFiveStar +
    ' · 4★ characters ' + status.fourStar + '/' + status.requiredFourStar;
}

export { REQUIRED_FIVE_STAR_CHARACTERS, REQUIRED_FOUR_STAR_CHARACTERS,
  launchRosterStatus, launchRosterSummary, launchRosterNeedsAttention };
