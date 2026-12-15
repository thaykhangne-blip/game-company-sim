// Post-production attention reflects outstanding launch setup, not all
// optional work. Commissioned launch events require dates; uncommissioned
// events are optional and never cause a warning.
import { launchRosterNeedsAttention, launchRosterStatus, launchRosterSummary } from './launch-roster.js';
import { launchStandardBannerNeedsAttention, launchStandardBannerStatus, launchStandardBannerSummary } from './banners.js';
import { eventRows, eventSchedule } from './live-event-calendar.js';

function postProductionAttention(state) {
  if (state?.ph !== 2) return {};
  const events = eventRows(state).filter(row => row.plan.id === 0);
  const unscheduled = events.filter(row => !Number.isSafeInteger(row.update.eventStartWeek) ||
    !Number.isSafeInteger(eventSchedule(state, row.update.id).start));
  const roster = launchRosterStatus(state), standard = launchStandardBannerStatus(state);
  return {
    qa: !state.qa ? 'Final launch QA must pass before launch' : '',
    roster: launchRosterNeedsAttention(state) ? 'Launch roster incomplete: ' + launchRosterSummary(roster) : '',
    banners: launchStandardBannerNeedsAttention(state) ? 'Standard launch banner required: ' + launchStandardBannerSummary(standard) : '',
    events: unscheduled.length ? unscheduled.length + ' commissioned launch event' +
      (unscheduled.length === 1 ? '' : 's') + ' still need a calendar date' : '',
    overview: [state.mk == null ? 'Choose a launch campaign in Launch-a-Game → Marketing' : '',
      !Number.isSafeInteger(state.lw) || state.lw < 1 ?
        'Set the launch date in Launch-a-Game → Overview' : ''].filter(Boolean).join(' · ')
  };
}

export { postProductionAttention };
