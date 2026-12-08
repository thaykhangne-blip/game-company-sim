import { runtime } from './state.js';
import { R, hud } from './ui.js';
import { esc } from './utils.js';
import { advisorStatus } from './advisor-engine.js';
import { CALENDAR_WEEKS, currentWeek, eventPlanningPlan, eventRows, eventSchedule,
  setEventWeek, clearEventWeek, eventSchedulingPermission, proposeAdvisorEventSchedule, applyAdvisorEventSchedule } from './live-event-calendar.js';

let selection = null;
let viewWeek = null;
let sessionState = null, sessionMode = null;
function scope(state, mode) {
  if (sessionState !== state || sessionMode !== mode) {
    sessionState = state; sessionMode = mode; selection = null; viewWeek = null;
  }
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
function calendarWeekStart(state) {
  const first = currentWeek(state);
  return Number.isSafeInteger(viewWeek) && viewWeek >= first ? viewWeek : first;
}
function eventCalendarScreen(state, mode = 'version') {
  scope(state, mode);
  const readOnly = mode === 'overview';
  const now = currentWeek(state), start = calendarWeekStart(state);
  const rows = calendarEventRows(state, mode);
  const active = readOnly ? null : eventPlanningPlan(state);
  const advisor = advisorStatus(state), prelaunch = state.ph !== 3;
  const gate = eventSchedulingPermission(state, active), canSchedule = !readOnly && gate.ok;
  const activeRows = rows.filter(row => row.plan.id === active?.id);
  const notice = typeof state.ui?.eventCalendarMessage === 'string' ? state.ui.eventCalendarMessage : '';
  const activeSelection = rows.some(row => row.update.id === selection) ? selection : activeRows[0]?.update.id || null;
  const scheduled = rows.filter(row => Number.isSafeInteger(eventSchedule(state,row.update.id).start));
  const weeks = Array.from({ length: CALENDAR_WEEKS }, (_, i) => start + i);
  const tile = (row, compact) => {
    const { update, category } = row, info = eventSchedule(state, update.id);
    const movable = !readOnly && !info.locked && eventSchedulingPermission(state,row.plan).ok;
    return '<div class="event-calendar-item ' + (category === 'flagship' ? 'is-flagship' : '') +
      '" draggable="' + movable + '" data-event-calendar-id="' + update.id +
      '" ondragstart="startLiveEventDrag(event,' + update.id + ')" role="listitem">' +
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
      'Schedule launch events from the launch week onward.' :
      'Arrange this version’s events from its release week onward.') + '</p>') +
    '</div>' + (readOnly ? '' : '<div class="workspace-actions">' +
    '<button type="button" class="bt advisor-call" onclick="advisorArrangeLiveEvents()"' +
      (!advisor.hired || !activeRows.length || !canSchedule ? ' disabled' : '') +
    '>✦ Ask advisor to arrange</button></div>') + '</div>' +
    (readOnly ? '' : active ? '<p class="mu">Planning for <b>' + esc(active.name) + '</b>' +
      (active.targetWeek ? (prelaunch ? ' · Launch week ' : ' · Release week ') + active.targetWeek :
        prelaunch ? ' · Choose a launch week in Development → Overview' :
          ' · Set release week in Release Planner after QA') + '</p>' :
      '<p class="mu">Create a new update in Overview to commission and plan new events.</p>') +
    (!readOnly && !canSchedule ? '<p class="workspace-notice event-scheduling-lock" role="status">' +
       esc(gate.error) + '</p>' : '') +
     (!readOnly && !advisor.hired ? '<p class="mu">Hire a Game advisor in Recruitment for automatic scheduling.</p>' : '') +
    (readOnly ? '' : '<div class="event-calendar-picker"><label>Event to place <select id="event-calendar-selection" onchange="selectLiveEvent(Number(this.value))">' +
    (activeRows.length ? activeRows.map(row => '<option value="' + row.update.id + '"' +
      (row.update.id === activeSelection ? ' selected' : '') + '>' + esc(row.update.name) + '</option>').join('') :
      '<option value="">' + (prelaunch ? 'No commissioned launch events' :
        'No commissioned events in this update') + '</option>') +
    '</select></label></div>') +
    (!readOnly && notice ? '<p class="' + (state.ui.eventCalendarError ? 'bad' : 'ok') +
      '" role="status">' + esc(notice) + '</p>' : '') +
    '<div class="event-calendar-toolbar"><strong>Weeks ' + start + '–' + (start + CALENDAR_WEEKS - 1) + '</strong>' +
    '<div><button type="button" class="bt" onclick="moveLiveEventCalendar(-8)"' +
    (start <= now ? ' disabled' : '') + '>Previous</button>' +
    '<button type="button" class="bt" onclick="moveLiveEventCalendar(8)">Next 8 weeks</button></div></div>' +
    '<div class="event-calendar-scroll"><div class="event-calendar-grid" role="grid" aria-label="Drag and drop event calendar">' +
    weeks.map(week => '<div class="event-calendar-week" data-event-calendar-week="' + week +
      (readOnly ? '" role="gridcell">' :
        '" ondragover="allowLiveEventDrop(event)" ondrop="dropLiveEvent(event,' + week + ')" role="gridcell">') +
      '<div class="event-calendar-week-heading"><b>Week ' + week + '</b>' +
      (week === now ? '<small>Current</small>' : '') + '</div>' +
      '<div class="event-calendar-week-items" role="list">' +
      scheduled.filter(row => {
        const startWeek = eventSchedule(state,row.update.id).start;
        return week >= startWeek && week < startWeek + row.duration;
      }).map(row => tile(row, true)).join('') +
      '</div>' + (readOnly ? '' : '<button type="button" class="bt event-calendar-place" onclick="placeLiveEvent(' + week +
      ')"' + (!activeRows.length || !canSchedule ? ' disabled' : '') + '>+ Place</button>') + '</div>').join('') +
    '</div></div>' +
    (readOnly ? '' : '<div class="event-calendar-backlog"><h4>Event commissions</h4>' +
    (rows.length ? '<div class="event-calendar-backlog-list" role="list">' + rows.map(row => {
      const info = eventSchedule(state, row.update.id);
      return '<div class="event-backlog-row">' + tile(row, false) +
        '<small class="mu">' + (info.start ? 'Scheduled week ' + info.start :
          (eventSchedulingPermission(state,row.plan).ok ? 'Unscheduled · drag into calendar' :
             'Unscheduled · release date required')) + (row.plan.status === 'published' ? ' · Published' : '') + '</small></div>';
    }).join('') + '</div>' : '<p class="mu">Commission an event below to place it on the calendar.</p>') +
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
  if (![-8,8].includes(offset)) return false;
  viewWeek = Math.max(currentWeek(runtime.S), calendarWeekStart(runtime.S) + offset);
  R(); return true;
}
function placeLiveEvent(week) {
  const id = selection || calendarEventRows(runtime.S).find(row =>
    row.plan.id === eventPlanningPlan(runtime.S)?.id)?.update.id;
  return report(setEventWeek(runtime.S, id, week), 'Event moved to week ' + week + '.');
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
