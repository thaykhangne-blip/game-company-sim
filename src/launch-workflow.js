import { isLaunchEvent } from './live-event-calendar.js';
import { launchRosterStatus } from './launch-roster.js';

// Commissioning closes when QA starts. Already paid events may finish after
// launch, but every one needs a date before the game can go live.
export function launchEvents(state) {
  const rows=(state.updates||[]).filter(isLaunchEvent);
  const target=state.executivePlanning?.launch?.directives?.targets?.events||0;
  const scheduled=rows.filter(row=>Number.isSafeInteger(row.eventStartWeek) && row.eventStartWeek>0).length;
  return {rows,target,scheduled,missing:Math.max(0,target-rows.length),undated:rows.length-scheduled};
}

// The clock, planner and QA transition must agree even when no one has
// commissioned a character yet or when optional weapons are still building.
export function launchProduction(state) {
  const items=state.items||[];
  const features=!Object.keys(state.jobs||{}).some(key=>key.startsWith('a:'));
  const economy=!!state.gacha && !state.jobs?.gacha;
  const finished=items.filter(row=>row.done).length;
  const roster=launchRosterStatus(state);
  const pipelines=features && economy && finished===items.length;
  const complete=pipelines && items.length>0;
  return {features,economy,roster,finished,pipelines,complete,ready:complete && roster.ready};
}
