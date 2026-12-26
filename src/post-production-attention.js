// Post-production attention reflects outstanding launch setup, not all
// optional work. Commissioned launch events require dates; uncommissioned
// events are optional and never cause a warning.
import { launchRosterNeedsAttention, launchRosterStatus, launchRosterSummary } from './launch-roster.js';
import { launchEvents } from './launch-workflow.js';
import { launchStandardBannerNeedsAttention, launchStandardBannerStatus, launchStandardBannerSummary } from './banners.js';

function postProductionAttention(state) {
  if (state?.ph !== 2) return {};
  const {undated}=launchEvents(state);
  const roster = launchRosterStatus(state), standard = launchStandardBannerStatus(state);
  return {
    qa: !state.qa ? 'Final launch QA must pass before launch' : '',
    roster: launchRosterNeedsAttention(state) ? 'Launch roster incomplete: ' + launchRosterSummary(roster) : '',
    banners: launchStandardBannerNeedsAttention(state) ?
      (standard.count?'Schedule the remaining Limited banners · ':'Standard launch banner required: ') +
      launchStandardBannerSummary(standard) : '',
    events: undated ? undated + ' commissioned launch event' +
      (undated === 1 ? ' needs' : 's need') + ' a calendar date' : '',
    marketing: state.mk == null ? 'Choose a launch campaign in Launch-a-Game → Marketing' : '',
    overview: !Number.isSafeInteger(state.lw) || state.lw < 1 ?
      'Set the launch date in Launch-a-Game → Release Planner' : ''
  };
}

export { postProductionAttention };
