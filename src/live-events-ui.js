import { uiIcon } from './ui-icons.js';
import { schedulePage, scheduleWindow } from './schedule-calendar.js';
import { runtime } from './state.js';
import { R, hud } from './ui.js';
import { esc } from './utils.js';
import { advisorStatus } from './advisor-engine.js';
import { CALENDAR_WEEKS, MAX_SCHEDULE_AHEAD, currentWeek, eventPlanningPlan, eventRows, eventSchedule,
  setEventWeek, clearEventWeek, eventSchedulingPermission, proposeAdvisorEventSchedule, applyAdvisorEventSchedule } from './live-event-calendar.js';

let sessionMode = 'version';
let selection = null, activePage = null;
function eventPage(state, mode = sessionMode) {
  const active = mode === 'overview' ? null : eventPlanningPlan(state);
  const page = schedulePage(state, 'events:' + mode, active);
  if (page !== activePage) {
    activePage = page;
    selection = null;
  }
  const range = scheduleWindow(currentWeek(state), active, page.week);
  return { page, active, ...range,
    hasNext: range.startWeek + CALENDAR_WEEKS - 1 < currentWeek(state) + MAX_SCHEDULE_AHEAD };
}
// The editor is scoped strictly to the active package. Published events and
// launch events live on the read-only Overview calendar, not in current work.
function calendarEventRows(state, mode = 'version') {
  const active = eventPlanningPlan(state), now = currentWeek(state);
  if (mode === 'overview') return eventRows(state).filter(({ update, plan, duration }) => {
    if (!update.done || plan.status !== 'published') return false;
    const start = eventSchedule(state, update.id).start;
    return Number.isSafeInteger(start) && start + duration > now;
  });
  return eventRows(state).filter(({ plan }) => plan.id === active?.id);
}
function eventCalendarScreen(state, mode = 'version') {
  sessionMode = mode;
  const readOnly = mode === 'overview';
  const now = currentWeek(state);
  const { active, startWeek: start, hasPrevious, hasNext, isInitial, releaseWeek } = eventPage(state, mode);
  const firstLabel = !releaseWeek ? 'Current week' : state.ph === 3 ? 'Release week' : 'Launch week';
  const rows = calendarEventRows(state, mode);
  const advisor = advisorStatus(state), prelaunch = state.ph !== 3;
  const gate = eventSchedulingPermission(state, active), canSchedule = !readOnly && gate.ok;
  const activeRows = rows.filter(row => row.plan.id === active?.id);
  const notice = typeof state.ui?.eventCalendarMessage === 'string' ? state.ui.eventCalendarMessage : '';
  const scheduled = rows.filter(row => Number.isSafeInteger(eventSchedule(state,row.update.id).start));
  const weeks = Array.from({ length: CALENDAR_WEEKS }, (_, i) => start + i);
  const tile = (row, compact) => {
    const { update, category } = row, info = eventSchedule(state, update.id);
    const movable = !readOnly && !info.locked && eventSchedulingPermission(state,row.plan).ok;
    return '<div class="event-calendar-item ' + (category === 'flagship' ? 'is-flagship' : '') +
      '" draggable="' + movable + '" data-event-calendar-id="' + update.id +
      '" ondragstart="startLiveEventDrag(event,' + update.id + ')" role="listitem"' +
      (movable ? ' tabindex="0" aria-label="Select event ' + esc(update.name) + ' to schedule" ' +
        'onkeydown="if(event.keyCode===13||event.keyCode===32){event.preventDefault();event.stopPropagation();selectLiveEvent(' +
        update.id + ')}" onclick="selectLiveEvent(' + update.id + ')"' : '') +
      (selection === update.id ? ' data-event-selected="true"' : '') + '>' +
      '<b>' + esc(update.name) + '</b><small>' + (category === 'flagship' ? '★ Flagship' : 'General') +
      (compact ? '' : ' · ' + row.duration + '-week run') + '</small>' +
      (!compact && info.start && movable ?
        '<button type="button" class="bt event-unschedule" onclick="clearLiveEvent(' + update.id +
        ')">Remove date</button>' : '') + '</div>';
  };
  return '<section class="c workspace-panel event-planner" aria-label="' +
    (readOnly ? 'Published event calendar' : prelaunch ? 'Launch event calendar' : 'Update event calendar') + '">' +
    '<div class="workspace-header"><div><h3>' +
      (readOnly ? 'Live events' : 'Event calendar') + '</h3>' +
    (readOnly ? '' : '<p class="mu">' + (prelaunch ?
      'Choose event dates starting from launch week.' :
      'Choose event dates starting from release week.') + '</p>') +
    '</div>' + (readOnly ? '' : '<div class="workspace-actions">' +
    '<button type="button" class="bt advisor-call" onclick="advisorArrangeLiveEvents()"' +
      (!advisor.hired || !activeRows.length || !canSchedule ? ' disabled' : '') +
    '>✦ Ask advisor to arrange</button></div>') + '</div>' +
    (readOnly ? '' : active ? '<p class="mu">Planning for <b>' + esc(active.name) + '</b>' +
      (active.targetWeek ? (prelaunch ? ' · Launch week ' : ' · Release week ') + active.targetWeek :
        prelaunch ? ' · Choose a launch week in Release Planner' :
          ' · Set release week in Release Planner after QA') + '</p>' :
      '<p class="mu">Create an update in CEO Office to add events.</p>') +
    (!readOnly && !canSchedule ? '<p class="workspace-notice event-scheduling-lock" role="status">' +
       esc(gate.error) + '</p>' : '') +
    (!readOnly && notice ? '<p class="' + (state.ui.eventCalendarError ? 'bad' : 'ok') +
      '" role="status">' + esc(notice) + '</p>' : '') +
    '<div class="event-calendar-toolbar"><strong>Weeks ' + start + '–' + (start + CALENDAR_WEEKS - 1) + '</strong>' +
    '<div><button type="button" class="bt" onclick="moveLiveEventCalendar(-1)"' +
    (hasPrevious ? '' : ' disabled') + ' aria-label="Previous week">' + uiIcon('left') + 'Previous week</button>' +
    (!isInitial ? '<button type="button" class="bt" onclick="moveLiveEventCalendar(0)">' + firstLabel + '</button>' : '') +
    '<button type="button" class="bt" onclick="moveLiveEventCalendar(1)"' +
    (hasNext ? '' : ' disabled') + ' aria-label="Next week">Next week' + uiIcon('right') + '</button></div></div>' +
    '<div class="event-calendar-scroll" id="event-weeks-' + start + '"><div class="event-calendar-grid" role="grid" aria-label="Drag and drop event calendar">' +
    weeks.map(week => '<div class="event-calendar-week" data-event-calendar-week="' + week +
      (readOnly ? '" role="gridcell">' :
        '" ondragover="allowLiveEventDrop(event)" ondrop="dropLiveEvent(event,' + week +
        ')" role="gridcell"' +
        (canSchedule ? ' tabindex="0" aria-label="Schedule selected event in week ' + week +
          '"' + (selection != null ? ' onclick="if(!event.target.closest(\'.event-calendar-item\'))placeLiveEvent(' + week + ')"' : '') +
          ' onkeydown="if(event.target===event.currentTarget&&(event.keyCode===13||event.keyCode===32)){event.preventDefault();placeLiveEvent(' +
          week + ')}"' : '') + '>') +
      '<div class="event-calendar-week-heading"><b>Week ' + week + '</b>' +
      (week === releaseWeek ? '<small class="is-release">' + firstLabel + '</small>' :
        week === now ? '<small>Current</small>' : '') + '</div>' +
      '<div class="event-calendar-week-items" role="list">' +
      scheduled.filter(row => {
        const startWeek = eventSchedule(state,row.update.id).start;
        return week >= startWeek && week < startWeek + row.duration;
      }).map(row => tile(row, true)).join('') +
      '</div></div>').join('') +
    '</div></div>' +
    (readOnly ? '' : '<div class="event-calendar-backlog"><h4>Event commissions</h4>' +
    (rows.length ? '<div class="event-calendar-backlog-list" role="list">' + rows.map(row => {
      const info = eventSchedule(state, row.update.id);
      return '<div class="event-backlog-row">' + tile(row, false) +
        '<small class="mu">' + (info.start ? 'Scheduled week ' + info.start :
          (eventSchedulingPermission(state,row.plan).ok ? 'Unscheduled · drag into calendar' :
             'Unscheduled · release date required')) + (row.plan.status === 'published' ? ' · Published' : '') + '</small></div>';
    }).join('') + '</div>' : '<p class="mu">No events yet.</p>') +
    '</div>') + '</section>';
}
function report(result, success) {
  runtime.S.ui ||= {};
  runtime.S.ui.eventCalendarError = !result.ok;
  runtime.S.ui.eventCalendarMessage = result.ok ? success : result.error;
  R(); hud();
  return result.ok;
}
function selectLiveEvent(id) {
  if (!calendarEventRows(runtime.S).some(row => row.update.id === id)) return false;
  selection = id;
  R();
  return true;
}
function moveLiveEventCalendar(offset) {
  if (![-1, 0, 1].includes(offset)) return false;
  const { page, startWeek, hasPrevious, hasNext } = eventPage(runtime.S);
  if (offset < 0 && !hasPrevious || offset > 0 && !hasNext) return false;
  page.week = offset === 0 ? null : startWeek + offset;
  R(); return true;
}
function placeLiveEvent(week) {
  const id = selection || calendarEventRows(runtime.S).find(row =>
    row.plan.id === eventPlanningPlan(runtime.S)?.id)?.update.id;
  const result = setEventWeek(runtime.S, id, week);
  if (result.ok) selection = null;
  return report(result, 'Event moved to week ' + week + '.');
}
function clearLiveEvent(id) { return report(clearEventWeek(runtime.S, id), 'Event removed from calendar.'); }
function startLiveEventDrag(event, id) {
  const info = eventSchedule(runtime.S, id);
  if (!info.ok || info.locked || !eventSchedulingPermission(runtime.S,info.plan).ok) {
    event?.preventDefault?.(); return false;
  }
  selection = id;
  event?.dataTransfer?.setData('text/plain', String(id));
  if (event?.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  return true;
}
function allowLiveEventDrop(event) {
  const info = eventSchedule(runtime.S,selection);
  if (!info.ok || info.locked || !eventSchedulingPermission(runtime.S,info.plan).ok) return false;
  event?.preventDefault?.();
  if (event?.dataTransfer) event.dataTransfer.dropEffect = 'move';
  return true;
}
function dropLiveEvent(event, week) {
  event?.preventDefault?.();
  const raw = event?.dataTransfer?.getData('text/plain') || String(selection || '');
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? report(setEventWeek(runtime.S,id,week),
    'Event scheduled for week ' + week + '.') : false;
}
function advisorArrangeLiveEvents() {
  const advisor = advisorStatus(runtime.S), plan = eventPlanningPlan(runtime.S);
  if (!advisor.hired) return report({ ok: false, error: 'Hire a Game advisor before requesting an automatic schedule.' }, '');
  if (!plan) return report({ ok: false, error: 'Create an active update or start pre-launch production first.' }, '');
  const proposal = proposeAdvisorEventSchedule(runtime.S,plan.id,advisor.skill);
  if (!proposal) return report({ ok: false, error: 'No events are available for the advisor to schedule.' }, '');
  return report(applyAdvisorEventSchedule(runtime.S,proposal),
    advisor.advisor.name + ' scheduled ' + proposal.proposal.length + ' events. ' + proposal.note);
}
export { eventCalendarScreen, selectLiveEvent, moveLiveEventCalendar, placeLiveEvent,
  clearLiveEvent, startLiveEventDrag, allowLiveEventDrop, dropLiveEvent, advisorArrangeLiveEvents };
