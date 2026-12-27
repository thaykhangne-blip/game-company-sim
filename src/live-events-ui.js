import { uiIcon } from './ui-icons.js';
import { schedulePage, scheduleWindow } from './schedule-calendar.js';
import { runtime } from './state.js';
import { R, hud, modal, mclose } from './ui.js';
import { $, esc } from './utils.js';
import { advisorStatus } from './advisor-engine.js';
import { bindStudioDialog } from './studio-dialog.js';
import { guidedStudio } from './tutorial-model.js';
import { CALENDAR_WEEKS, eventCalendarLimit, currentWeek, eventPlanningPlan, eventRows, eventTiming, eventSchedule,
  setEventWeek, clearEventWeek, eventSchedulingPermission, proposeAdvisorEventSchedule, applyAdvisorEventSchedule } from './live-event-calendar.js';

let sessionMode = 'version';
let schedule = null;
function eventPage(state, mode = sessionMode) {
  const active = mode === 'overview' ? null : eventPlanningPlan(state);
  const page = schedulePage(state, 'events:' + mode, active);
  const range = scheduleWindow(currentWeek(state), active, page.week);
  return { page, active, ...range,
    hasNext: range.startWeek + CALENDAR_WEEKS - 1 < eventCalendarLimit(state) };
}

function calendarRows(state) {
  return eventRows(state).map(row => eventTiming(state, row));
}
const published = row => row.update.done && row.plan.status === 'published' && Number.isSafeInteger(row.start);
const categoryLabel = row => row.category === 'flagship' ? '★ Flagship' : 'General';
const dates = row => 'Weeks ' + row.start + '–' + (row.start + row.duration - 1);

export function eventWorkspace(state) {
  const rows = calendarRows(state), active = eventPlanningPlan(state);
  const count = rows.filter(row => row.plan.id === active?.id && !row.start).length;
  const past = rows.filter(row => published(row) && row.start + row.duration <= currentWeek(state))
    .sort((a,b) => (b.start + b.duration) - (a.start + a.duration) || b.update.id - a.update.id);
  return '<section data-live-category="events"' + (state.ph === 3 ? '' : ' data-development-events="launch"') + '>' +
    '<header class="banner-studio-header" id="event-studio"><h2>Events</h2>' +
    '<nav class="banner-studio-steps" aria-label="Event actions">' +
    '<button type="button" class="banner-studio-step" aria-haspopup="dialog" onclick="openEventCreate()">' +
    uiIcon('plus') + '<span>Create</span></button>' +
    '<button type="button" class="banner-studio-step" aria-haspopup="dialog" onclick="openEventSchedule()">' +
    uiIcon('planner') + '<span>Schedule</span>' + (count ? '<em aria-label="' + count + ' unscheduled">' + count + '</em>' : '') +
    '</button></nav></header>' + eventCalendarScreen(state,'version',rows) +
    '<details class="c banner-history event-history" data-detail-key="events:history"><summary><b>Past events</b>' +
    '<span class="mu">' + past.length + ' finished</span></summary>' +
    (past.length ? '<div class="event-history-list">' + past.map(row =>
      '<article data-event-history-id="' + row.update.id + '"><div><b>' + esc(row.update.name) +
      '</b><small>' + categoryLabel(row) + ' · ' + esc(row.plan.name) + '</small></div>' +
      '<span>' + dates(row) + '</span></article>').join('') + '</div>' :
      '<p class="mu">No events have ended yet.</p>') + '</details></section>';
}

function eventCalendarScreen(state, mode = 'version', all = calendarRows(state)) {
  const editing = mode === 'schedule';
  sessionMode = editing ? 'version' : mode;
  const now = currentWeek(state);
  const { active, startWeek: start, hasPrevious, hasNext, isInitial, releaseWeek } = eventPage(state);
  const firstLabel = !releaseWeek ? 'Current week' : state.ph === 3 ? 'Release week' : 'Launch week';
  const rows = active || editing ? all.filter(row => row.plan.id === active?.id) :
    all.filter(row => published(row) && row.start + row.duration > now);
  const gate = eventSchedulingPermission(state, active);
  const canSchedule = editing && gate.ok;
  const selected = canSchedule && schedule?.state === state && rows.find(row => row.update === schedule.selected);
  const scheduled = rows.filter(row => Number.isSafeInteger(row.start));
  const weeks = Array.from({ length: CALENDAR_WEEKS }, (_, i) => start + i);
  const tile = (row, compact) => {
    const {update} = row;
    const movable = canSchedule && !row.locked;
    const tag = movable ? 'button' : 'div';
    return '<' + tag + ' class="event-calendar-item ' + (row.category === 'flagship' ? 'is-flagship' : '') +
      '" data-event-calendar-id="' + update.id + '"' +
      (movable ? ' type="button" draggable="true" ondragstart="startLiveEventDrag(event,' + update.id +
        ')" onclick="selectLiveEvent(' + update.id + ')" aria-pressed="' + (selected === row) + '"' +
        (selected === row ? ' data-event-selected="true"' : '') : '') + '>' +
      '<b>' + esc(update.name) + '</b><small>' + categoryLabel(row) +
      (compact ? '' : ' · ' + (row.start ? dates(row) : row.duration + '-week run')) +
      '</small></' + tag + '>';
  };
  const backlog = (title, entries) => '<section class="event-calendar-backlog"><h4>' + title + ' · ' + entries.length + '</h4>' +
    (entries.length ? '<div class="event-calendar-backlog-list">' + entries.map(row =>
      '<div class="event-backlog-row">' + tile(row,false) + (row.start && canSchedule && !row.locked ?
        '<button type="button" class="bt event-unschedule" onclick="clearLiveEvent(' + row.update.id +
        ')" aria-label="Unschedule ' + esc(row.update.name) + '">Unschedule</button>' : '') + '</div>').join('') + '</div>' :
      '<p class="mu">' + (rows.length ? 'All events have dates.' : 'No events to schedule yet.') + '</p>') + '</section>';
  const message = editing && schedule?.state === state ? schedule.message : '';
  const panel = editing ? '' : '<div class="workspace-header"><h3>' + (mode === 'overview' ? 'Live events' : 'Event calendar') +
    '</h3>' + (releaseWeek ? '<span class="mu">' + firstLabel + ' ' + releaseWeek + '</span>' : '') + '</div>';
  return '<section class="event-planner' + (editing ? '' : ' c workspace-panel') + '" aria-label="' +
    (editing ? 'Schedule events' : 'Event calendar') + '">' + panel +
    (editing ? '<div class="workspace-header">' +
      (!canSchedule ? '<p class="workspace-notice event-scheduling-lock" role="status">' + esc(gate.error) + '</p>' :
        '<p class="mu">Drag an event onto a week, or select it and tap a week.</p>' +
        '<button type="button" class="bt advisor-call" onclick="advisorArrangeLiveEvents()"' +
        (!advisorStatus(state).hired || !rows.length ? ' disabled' : '') + '>✦ Ask advisor to arrange</button>') +
      '</div>' + (selected ? '<p class="banner-placement" role="status">Placing <b>' + esc(selected.update.name) + '</b></p>' :
        message ? '<p class="' + (schedule.error ? 'bad' : 'ok') + '" role="status">' + esc(message) + '</p>' : '') : '') +
    '<div class="event-calendar-toolbar"><strong>Weeks ' + start + '–' + (start + CALENDAR_WEEKS - 1) + '</strong>' +
    '<div><button type="button" class="bt" onclick="moveLiveEventCalendar(-1)"' +
    (hasPrevious ? '' : ' disabled') + ' aria-label="Previous week">' + uiIcon('left') + 'Previous week</button>' +
    (!isInitial ? '<button type="button" class="bt" onclick="moveLiveEventCalendar(0)">' + firstLabel + '</button>' : '') +
    '<button type="button" class="bt" onclick="moveLiveEventCalendar(1)"' +
    (hasNext ? '' : ' disabled') + ' aria-label="Next week">Next week' + uiIcon('right') + '</button></div></div>' +
    '<div class="event-calendar-scroll" tabindex="0" aria-label="Event weeks"><div class="event-calendar-grid">' +
    weeks.map(week => {
      const target = canSchedule && week >= Math.max(releaseWeek,now) && week <= eventCalendarLimit(state);
      return '<div class="event-calendar-week" data-event-calendar-week="' + week + '"' +
        (target ? ' ondragover="allowLiveEventDrop(event)" ondrop="dropLiveEvent(event,' + week + ')"' : '') +
        (target && selected ? ' tabindex="0" aria-label="Schedule selected event in week ' + week +
          '" onclick="if(!event.target.closest(\'.event-calendar-item\'))placeLiveEvent(' + week + ')"' +
          ' onkeydown="if(event.target===event.currentTarget&&(event.keyCode===13||event.keyCode===32)){event.preventDefault();placeLiveEvent(' +
          week + ')}"' : '') + '>' +
        '<div class="event-calendar-week-heading"><b>Week ' + week + '</b>' +
        (week === releaseWeek ? '<small class="is-release">' + firstLabel + '</small>' :
          week === now ? '<small>Current</small>' : '') + '</div>' +
        '<div class="event-calendar-week-items">' +
        scheduled.filter(row => week >= row.start && week < row.start + row.duration).map(row => tile(row,true)).join('') +
        '</div>' + (target && selected ? '<small class="event-place-hint">+ Place</small>' : '') + '</div>';
    }).join('') + '</div></div>' +
    (editing ? backlog('Unscheduled events',rows.filter(row => !row.start)) +
      (scheduled.length ? backlog('Scheduled events',scheduled) : '') : '') + '</section>';
}

function closeEventSchedule() {
  schedule = null;
  $('#event-schedule-content')?.replaceChildren?.();
  $('#event-studio [onclick="openEventSchedule()"]')?.focus?.();
}
function inSchedule() {
  return runtime.modalOpen && runtime.MB[0] === closeEventSchedule && schedule?.state === runtime.S &&
    schedule.planId === eventPlanningPlan(runtime.S)?.id;
}
function showSchedule() {
  modal('Schedule events','<div id="event-schedule-content">' + eventCalendarScreen(runtime.S,'schedule') + '</div>',
    [['Done',closeEventSchedule]],'studio-dialog event-schedule-dialog');
  bindStudioDialog();
}
export function openEventSchedule() {
  schedule = {state:runtime.S, planId:eventPlanningPlan(runtime.S)?.id, selected:null};
  showSchedule();
}
function refreshSchedule(keepOffset = true) {
  const body = $('#event-schedule-content');
  if (!body) return showSchedule();
  const offset = $('#event-schedule-content .event-calendar-scroll')?.scrollLeft;
  body.innerHTML = eventCalendarScreen(runtime.S,'schedule');
  if (keepOffset && offset) $('#event-schedule-content .event-calendar-scroll').scrollLeft = offset;
}
function report(result, success) {
  schedule.selected = null;
  schedule.error = !result.ok;
  schedule.message = result.ok ? success : result.error;
  if (result.ok && guidedStudio(runtime.S)) {
    mclose();
    closeEventSchedule();
  }
  R(); hud();
  if (inSchedule()) refreshSchedule();
  return result.ok;
}
function editableRow(id) {
  if (!inSchedule()) return null;
  const row = eventSchedule(runtime.S,id);
  return row.ok && row.plan.id === schedule.planId && !row.locked &&
    eventSchedulingPermission(runtime.S,row.plan).ok ? row : null;
}
function selectLiveEvent(id) {
  const row = editableRow(id);
  if (!row) return false;
  schedule.selected = row.update;
  schedule.message = '';
  refreshSchedule();
  const cell = $('#event-schedule-content .event-calendar-week[tabindex]');
  cell?.focus?.({preventScroll:true});
  cell?.scrollIntoView?.({block:'nearest',inline:'nearest'});
  return true;
}
function moveLiveEventCalendar(offset) {
  if (![-1, 0, 1].includes(offset)) return false;
  const { page, startWeek, hasPrevious, hasNext } = eventPage(runtime.S);
  if (offset < 0 && !hasPrevious || offset > 0 && !hasNext) return false;
  page.week = offset === 0 ? null : startWeek + offset;
  R();
  if (inSchedule()) refreshSchedule(false);
  return true;
}
function placeLiveEvent(week) {
  const row = editableRow(schedule?.selected?.id);
  if (!row || row.update !== schedule.selected) return false;
  return report(setEventWeek(runtime.S,row.update.id,week), 'Event scheduled for week ' + week + '.');
}
function clearLiveEvent(id) {
  if (!editableRow(id)) return false;
  return report(clearEventWeek(runtime.S,id), 'Event returned to the unscheduled list.');
}
function startLiveEventDrag(event,id) {
  const row = editableRow(id);
  if (!row) { event?.preventDefault?.(); return false; }
  schedule.selected = row.update;
  event?.dataTransfer?.setData('text/plain', String(id));
  if (event?.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  return true;
}
function allowLiveEventDrop(event) {
  if (!editableRow(schedule?.selected?.id)) return false;
  event?.preventDefault?.();
  if (event?.dataTransfer) event.dataTransfer.dropEffect = 'move';
  return true;
}
function dropLiveEvent(event, week) {
  event?.preventDefault?.();
  const raw = event?.dataTransfer?.getData('text/plain');
  if (raw && Number(raw) !== schedule?.selected?.id) return false;
  return placeLiveEvent(week);
}
function advisorArrangeLiveEvents() {
  if (!inSchedule()) return false;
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
