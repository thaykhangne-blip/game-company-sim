import { characterPoster } from './banner-art.js';
import { itemArt } from './gacha-art.js';
import { managerBannerOptions, prepareManagerBanners } from './manager-banners.js';
import { bannerSynergy } from './character-synergy.js';
import { projectCash } from './company-resources.js';
import { guidedStudio } from './tutorial-model.js';
import { uiIcon } from './ui-icons.js';
import { C, RO } from './config.js';
import { bannerDrafts, createBannerDraft, updateBannerDraft, removeBannerDraft as discardBannerDraft, scheduleBannerDraft } from './banner-drafts.js';
import { runtime, wk } from './state.js';
import { $, esc, $f } from './utils.js';
import { BANNER_TYPES, bannerPlanningStatus, bannerState, bannerPool, saveBanner, removeBanner,
  launchStandardBannerStatus, launchStandardBannerSummary, bannerScheduleConflicts, featuredReservedInVersion } from './banners.js';
import { rosterImpact } from './roster-production.js';
import { news } from './simulation.js';
import { releaseReadiness, setReleaseBannerLinked } from './release-planning.js';
import { selectDevelopmentTab, selectLiveTab } from './navigation.js';
import { modal, mc, mclose, R, hud } from './ui.js';
import { schedulePage } from './schedule-calendar.js';
import { bannerCalendarPlan, bannerTimeline, TIMELINE_WEEKS } from './banner-calendar.js';
import { characterBannerTierBadge, characterBannerTierLabel, characterBannerTier } from './character-banner-tier.js';
import { financeBannerSales } from './finance-live-report.js';
import { featuredBefore, previousFeaturedBanner, rerunForecast, rerunSalesPercent } from './banner-reruns.js';
import { rerunDemandSignals } from './banner-demand.js';
import { bannerItemName, bannerItemMarkup, displayBannerName } from './banner-labels.js';

let editorSession = null;
let editorSequence = 0;
let draftSelection = null;
let draggedDraft = null;
const typeFor = kind => BANNER_TYPES.find(type => type.id === kind);
const statusLabel = { scheduled: 'Scheduled', active: 'Live', ended: 'Ended', invalid: 'Unavailable' };
function featuredItem(kind,pool) {
  if (kind !== 'limited' && kind !== 'weapon') return null;
  return pool.find(item => item.t === (kind === 'limited' ? '5c' : '5w'));
}
const signed = value => (value > 0 ? '+' : '') + value;

function bannerType(state, banner) {
  return typeFor(banner.kind) || typeFor(state.items.find(item => item.id === banner.item)?.t?.[1] === 'w' ? 'weapon' : 'limited');
}

function eligibleItems(state, kind, { rerun = false, start = 0, excludeId, excludeDraftId } = {}) {
  const type = typeFor(kind);
  return type ? state.items.filter(item => item.done && item.r >= 4 && Object.hasOwn(RO, item.t) &&
    (type.itemKind === 'any' || item.t[1] === (type.itemKind === 'weapon' ? 'w' : 'c')) &&
    (kind!=='limited' || item.r===4 || item.r===5 && characterBannerTier(item)!=='standard') &&
    (kind!=='weapon' || item.r===5 && item.weaponTier==='limited') &&
    (item.r!==5 || !featuredReservedInVersion(state,kind,item.id,
      {bannerId:excludeId,draftId:excludeDraftId})) &&
    (state.ph !== 3 || !['limited', 'weapon'].includes(kind) || kind==='limited' && item.r===4 ||
      (rerun ? !!previousFeaturedBanner(state, kind, item.id, start, excludeId) :
        !featuredBefore(state, kind, item.id, excludeId)))) : [];
}

function canEdit(state, banner, planning = bannerPlanningStatus(state)) {
  const status = bannerState(state, banner);
  return planning.editable && (status === 'scheduled' || status === 'active' && bannerType(state, banner).persistent);
}

function scheduleText(banner, type) {
  return type.persistent ? 'From week ' + banner.s + ' · permanent' :
    'Weeks ' + banner.s + '–' + (banner.s + banner.w - 1) + ' · ' + banner.w + ' week' + (banner.w === 1 ? '' : 's');
}

function historyCard(state,banner,lifetime=0) {
  const type=bannerType(state,banner), status=bannerState(state,banner);
  const pool=bannerPool(state,banner), rerun=rerunForecast(state,banner);
  const poster = type.id === 'limited' && pool.every(item => !item.releasePending) ?
    characterPoster(state, { ...banner, name: '' }, pool, { caption: 'Featured character' }) : '';
  const quality = pool.length === 1 ? rosterImpact(pool[0]) : null;
  const revenue = Number.isFinite(banner.dailyRevenue) ? banner.dailyRevenue : 0;
  const revenueLabel = status === 'ended' ? 'Last recorded daily revenue' : 'Banner revenue today';
  return '<article class="c banner-card banner-kind-' + type.id + '"' +
    (rerun ? ' data-banner-rerun="' + banner.id + '"' : '') +
    '><div class="workspace-header"><div><span class="banner-type-label">' +
    esc(type.name) + (rerun ? ' · Rerun' : '') + '</span><h3>' + esc(banner.name || type.name) + '</h3></div><span class="banner-status banner-status-' + status + '">' +
    statusLabel[status] + '</span></div><p class="banner-schedule">' + scheduleText(banner, type) + '</p>' +
    '<div class="banner-card-metrics"><span>Pool <b>' + pool.length + ' member' + (pool.length === 1 ? '' : 's') + '</b></span><span>5★ rate <b>' +
    esc(banner.rate ?? state.gacha?.rate ?? .8) + '%</b></span><span>' + revenueLabel + ' <b>' + $f(revenue) + '</b></span>' +
    '<span>Lifetime sales <b>' + $f(lifetime) + '</b></span></div>' +
    (poster || '<div class="banner-pool-chips">' + (pool.length ? pool.map(item => '<span>' + itemArt(state,item) + esc(item.e || (item.t[1] === 'w' ? '⚔️' : '✦')) + ' ' +
      bannerItemMarkup(state, item) + (item.t[1] === 'c' ? ' ' + characterBannerTierBadge(item) : '') +
      ' <small>' + item.r + '★ · ' + (item.t[1] === 'w' ? 'weapon' : 'character') +
      (item.releasePending ? ' · awaiting publication' : '') + '</small></span>').join('') :
      '<p class="mu">No finished characters or weapons in this banner.</p>') + '</div>') +
    (rerun ? '<p class="mu banner-rerun-impact"><b>↻ ' + esc(rerun.label) + '</b> · ' +
      rerun.gapWeeks + ' weeks since last run · Sales ' + signed(rerunSalesPercent(rerun)) +
      '% · Satisfaction ' + signed(rerun.satisfaction) + ' on start</p>' : '') +
    (banner.releasePlanId ? '<p class="mu">Update #' + banner.releasePlanId + '</p>' : '') +
    (quality ? '<p class="mu">Featured quality: ' + signed(quality.sales) + '% paid sales · ' + signed(quality.satisfaction) +
      ' reception pts after seven live banner days.</p>' : '') +
    '</article>';
}

function bannerCalendarScope(state) {
  return state.ph === 3 && bannerCalendarPlan(state,'version') ? 'version' : 'all';
}
function bannerTimelineView(state, mode = bannerCalendarScope(state)) {
  const plan = bannerCalendarPlan(state, mode);
  const page = schedulePage(state, 'banners:' + mode, plan);
  return { ...bannerTimeline(state, page.week, mode, plan), page };
}

// A transient selection, scoped to the actual banner object. Reused numeric
// IDs in a different title or loaded save must not select another lineup.
const featuredBanners = new WeakSet();
function bannerShowcase(state, view, selectedId) {
  const entries = view.current.filter(({ kind, outsideVersion, banner }) =>
    kind === 'limited' && !outsideVersion && banner.s <= view.endWeek && banner.s + banner.w > view.startWeek &&
    featuredItem(kind, bannerPool(state, banner)));
  if (!entries.length) return '';
  if (selectedId !== undefined) {
    const selected = entries.find(({ banner }) => banner.id === selectedId);
    if (!selected) return '';
    for (const { banner } of view.current) featuredBanners.delete(banner);
    featuredBanners.add(selected.banner);
  }
  const index = Math.max(0, entries.findIndex(({ banner }) => featuredBanners.has(banner)));
  const { banner, status } = entries[index];
  const arrow = (step, direction, label) => {
    const next = entries[(index + step + entries.length) % entries.length].banner;
    return '<button type="button" aria-label="' + label + ' banner" onclick="showBannerFeature(' +
      next.id + ',this)">' + uiIcon(direction) + '</button>';
  };
  const controls = entries.length > 1 ? '<div class="banner-browse">' +
    arrow(-1, 'left', 'Previous') + '<span>' + (index + 1) + ' / ' + entries.length + '</span>' +
    arrow(1, 'right', 'Next') + '</div>' : '';
  const caption = (rerunForecast(state, banner) ? 'Rerun' : statusLabel[status]) + ' · W' + banner.s +
    (banner.w > 1 ? '–' + (banner.s + banner.w - 1) : '');
  const pool = bannerPool(state, banner);
  const overlaps = view.current.map(({banner:other,kind}) => {
    if (other === banner || kind !== 'limited') return '';
    const start = Math.max(banner.s,other.s,view.startWeek);
    const end = Math.min(banner.s + banner.w - 1,other.s + other.w - 1,view.endWeek);
    if (end < start) return '';
    const lead = featuredItem(kind,bannerPool(state,other));
    const link = lead && bannerSynergy(pool,[lead]);
    if (link?.partner !== lead || !lead) return '';
    const weeks = 'W' + start + (start === end ? '' : '–' + end);
    return '<div class="ok">' + esc(weeks + ' · ' + link.name + ' with ' + lead.n +
      ' · +' + link.bonus + '% banner interest') + '</div>';
  }).join('');
  return characterPoster(state, banner, pool, { caption, controls }) + overlaps;
}

function showBannerFeature(id, button) {
  const outlet = document.getElementById?.('banner-showcase');
  if (!outlet) return;
  const poster = bannerShowcase(runtime.S, bannerTimelineView(runtime.S), id);
  if (!poster) return;
  const direction = button?.getAttribute('aria-label');
  outlet.innerHTML = poster;
  if (direction) outlet.querySelector('[aria-label="' + direction + '"]')?.focus({ preventScroll: true });
}

function bannerCalendarGrid(state, view, scheduling = null) {
  const visible = view.current.length;
  const drafts = scheduling?.editable ? bannerDrafts(state) : [];
  const selected = drafts.includes(draftSelection) ? draftSelection : null;
  const selectedName = selected ? displayBannerName(state,selected) : '';
  const headline = selected && bannerItemName(state,featuredItem(selected.kind,bannerPool(state,selected)));
  const { releaseWeek } = view;
  const firstLabel = !releaseWeek ? 'Current week' : state.ph === 2 ? 'Launch week' : 'Release week';
  const header = '<div class="banner-timeline-head">' +
    '<div class="banner-timeline-corner">BANNERS<span>In-game schedule</span></div>' +
    view.weekNumbers.map(week => '<div class="banner-timeline-week' +
      (week === view.currentWeek ? ' is-current' : '') +
      (week === releaseWeek ? ' is-release' : '') +
      '"><b>WEEK ' + week +
      '</b><small>' + (week === releaseWeek ? firstLabel :
        week === view.currentWeek ? 'Current week' :
        week < view.currentWeek + 6 ? 'Upcoming' : 'Future') +
      '</small></div>').join('') + '</div>';
  const lanes = view.rows.map(({ type, entries, slot = 0 }) =>
    '<div class="banner-timeline-lane banner-kind-' + type.id + '" data-banner-lane="' +
      type.id + '" data-banner-slot="' + slot + '"><div class="banner-timeline-label"><strong>' +
      esc(slot === 1 && ['limited', 'weapon'].includes(type.id) ? type.name + ' · 2' : type.name) +
      '</strong><small>' + (['limited', 'weapon'].includes(type.id) && slot === 1 ? 'Optional second banner' :
        entries.length + ' in view') + '</small>' +
      (selected?.kind === type.id && scheduling.editable ?
        '<b class="banner-placement-name">' + esc(headline || selected.name) + '</b>' : '') + '</div>' +
      view.weekNumbers.map((week, index) => {
        if (!scheduling?.editable) return '<span class="banner-timeline-cell'+(week===view.currentWeek?' is-current':'')+
          '" data-banner-week="'+week+'" style="grid-column:'+(index+2)+'" aria-hidden="true"></span>';
        const placing = selected?.kind === type.id;
        const writable = scheduling.editable && week >= scheduling.minWeek &&
          drafts.some(draft => draft.kind === type.id);
        const target = placing && writable && !bannerScheduleConflicts(state,{...selected,s:week,slot});
        const otherRow = placing && writable && !target && ['limited','weapon'].includes(type.id) &&
          !bannerScheduleConflicts(state,{...selected,s:week,slot:1-slot});
        const label = selected && !placing && writable ? 'Select draft' :
          otherRow ? 'Place in row '+(2-slot) : placing && writable && !target ? 'Conflict' : '+ Place';
        return '<button type="button" class="banner-timeline-cell banner-timeline-drop' + (target ? ' is-target' : '') +
          (week === view.currentWeek ? ' is-current' : '') +
          '" style="grid-column:' + (index + 2) +
          '" data-banner-drop-kind="' + type.id + '" data-banner-drop-week="' + week +
          '" aria-label="Place ' + esc(placing ? selectedName : type.name) + ' in week ' + week +
          '" onclick="placeBannerDraft(\'' + type.id + '\',' + week + ',null,' + slot +
          ')" ondragover="allowBannerDraftDrop(event,\'' + type.id + '\',' + week +
          ')" ondrop="dropBannerDraft(event,\'' + type.id + '\',' + week + ',' + slot +
          ')"' + (writable ? '' : ' disabled') + '>' +
          label +
          (writable ? '<span class="banner-placement-week"> · W' + week + '</span>' : '') + '</button>';
      }).join('') +
      entries.map(entry => {
        const { banner, status } = entry;
        const pool = bannerPool(state, banner);
        const portraitCount = type.id === 'limited' ? 4 : 3;
        const mini = type.id === 'limited' ? characterPoster(state, banner, pool, { compact: true }) : '';
        const selectable = scheduling && mini && !entry.outsideVersion;
        const tierItem = (mini && featuredItem(type.id, pool)) || pool.find(item => item.t?.[1] === 'c');
        const itemIcons = mini ? '' : pool.slice(0, portraitCount).map(item => itemArt(state, item, {
          title:(bannerItemName(state, item) || 'Roster member') +
            (item.t?.[1] === 'c' ? ' · ' + characterBannerTierLabel(item) : '')
        })).join('');
        const typeName = banner.name || type.name;
        // Only timed Limited Character and Weapon banners expose their featured
        // member directly in the calendar; Standard/Beginner pool cards stay as-is.
        const featured = featuredItem(type.id,pool);
        const featuredName = bannerItemName(state, featured);
        const range = type.persistent ? 'Permanent from week ' + banner.s :
          banner.w===1 ? 'Week ' + banner.s : 'Weeks ' + banner.s + ' to ' + (banner.s + banner.w - 1);
        const canChange = scheduling?.editable && !entry.outsideVersion && canEdit(state, banner, scheduling);
        const canRemove = !entry.outsideVersion &&
          scheduling?.editable && status === 'scheduled';
        return '<div class="banner-timeline-block' +
          (status === 'active' ? ' is-live' : '') +
          (entry.outsideVersion ? ' is-outside-version' : '') +
          (entry.continuesBefore ? ' continues-before' : '') +
          (entry.continuesAfter ? ' continues-after' : '') +
          (entry.span === 1 ? ' is-narrow' : '') +
          '" style="grid-column:' + entry.startColumn + ' / span ' + entry.span +
          '" data-banner-timeline-id="' + banner.id +
          (selectable ? '" tabindex="0" onkeydown="if(event.target===this &amp;&amp; [\'Enter\',\' \'].includes(event.key)){event.preventDefault();focusBannerCalendar(' + banner.id + ')}' : '" tabindex="-1') +
          '" aria-label="' + esc(typeName + (featuredName ? ', ' + featuredName : '') + ', ' + statusLabel[status] + ', ' +
            range + ', 5-star rate ' + (banner.rate ?? state.gacha?.rate ?? .8) + '%, ' + $f(banner.dailyRevenue || 0) + ' daily revenue') +
          '"' + (selectable ? ' onclick="focusBannerCalendar(' + banner.id + ')"' : '') + '>' +
          '<span class="banner-timeline-copy"><span class="banner-timeline-status">' +
          (status === 'active' ? '● Live' : '◷ Planned') +
          (entry.outsideVersion ? ' · Earlier update' : '') +
          (entry.continuesBefore ? ' · continuing' : '') + '</span>' +
          '<strong class="banner-timeline-title">' +
          (entry.continuesBefore ? '‹ ' : '') + (rerunForecast(state, banner) ? '↻ ' : '') + esc(typeName) +
          (entry.continuesAfter ? ' ›' : '') + '</strong>' +
          (featuredName ? '<span class="banner-timeline-featured" title="' + esc(featuredName) +
            '">' + bannerItemMarkup(state, featured) + '</span>' : '') +
          '<small>' + esc(range) + '</small>' +
          (tierItem ? '<span class="banner-timeline-tier">' + characterBannerTierBadge(tierItem) + '</span>' : '') +
          '</span>' + mini +
          (itemIcons ? '<span class="banner-timeline-portraits" aria-hidden="true">' + itemIcons +
            (pool.length > portraitCount ? '<em>+' + (pool.length - portraitCount) + '</em>' : '') + '</span>' : '') +
          (canChange || canRemove ? '<span class="banner-timeline-card-actions">' +
          '<button type="button" class="banner-timeline-card-action" onclick="event.stopPropagation();openBannerEditor(' + banner.id + ')"' +
          (canChange ? '' : ' disabled title="Banner editing is locked"') + '>Edit</button>' +
          (canRemove ? '<button type="button" class="banner-timeline-card-action is-remove" onclick="event.stopPropagation();deleteBanner(' +
            banner.id + ')" title="Return to the queue and refund '+$f(C.bannerCost)+'">Unschedule</button>' : '') +
          '</span>' : '') + '</div>';
      }).join('') + '</div>').join('');
  const showcase = scheduling && bannerShowcase(state, view);
  return '<div class="banner-timeline-controls">' +
    '<div><b>Weeks ' + view.startWeek + '–' + view.endWeek + '</b>' +
    '<small>' + visible + ' active or planned banner' + (visible === 1 ? '' : 's') +
    '</small></div>' +
    '<div class="banner-timeline-actions">' +
    '<button type="button" class="bt" onclick="moveBannerCalendar(-1)"' +
    (view.hasPrevious ? '' : ' disabled') + ' aria-label="Previous week">' + uiIcon('left') + 'Previous week</button>' +
    (!view.isInitial ? '<button type="button" class="bt" onclick="resetBannerCalendar()">' + firstLabel + '</button>' : '') +
    '<button type="button" class="bt" onclick="moveBannerCalendar(1)"' +
    (view.hasNext ? '' : ' disabled') + ' aria-label="Next week">Next week' + uiIcon('right') + '</button>' +
    (view.nextScheduledWeek !== null && view.nextScheduledWeek > view.endWeek + TIMELINE_WEEKS ?
      '<button type="button" class="bt" onclick="jumpToNextBanner()">Jump to week ' +
      view.nextScheduledWeek + '</button>' : '') + '</div></div>' +
    (selected && scheduling.editable ? '<div class="banner-placement" role="status"><b>Placing</b> ' +
      esc(selectedName) + ' · ' + esc(typeFor(selected.kind).name) + '</div>' : '') +
    '<div class="banner-timeline-scroll" id="' + (scheduling ? 'schedule-' : '') + 'banner-weeks-' + view.startWeek + '" tabindex="0" aria-label="Banner timeline, scroll horizontally to see each week">' +
    '<div class="banner-timeline-board" role="group" aria-label="Banner types by week">' +
    header + lanes + '</div></div>' +
    '<p class="mu banner-timeline-footnote">' +
    (!view.current.length ? ' No banners are currently running or scheduled.' :
      view.rows.every(row => row.entries.length === 0) ? ' Scheduled banners are outside this six-week view.' : '') +
    '</p>' +
    (showcase ? '<div id="banner-showcase" aria-live="polite">' + showcase + '</div>' : '');
}

function bannerCalendarScreen(state = runtime.S, _planning, mode = 'all') {
  const view = bannerTimelineView(state, mode);
  // The planning window belongs to a version. History belongs to the game.
  const archive = mode==='version' ? bannerTimeline(state) : view;
  const history = archive.history.map(item => item.banner);
  const unavailable = archive.unavailable.map(item => item.banner);
  const revenue = history.length ? new Map(financeBannerSales(state).rows.map(row=>[row.id,row.revenue])) : new Map();
  return '<section class="c banner-calendar" aria-label="Banner calendar">' +
    '<div class="workspace-header"><h3>' + (mode === 'version' ? 'Version banner calendar' : 'Banner calendar') + '</h3>' +
    (view.releaseWeek ? '<span class="mu">'+(state.ph===2?'Launch week: ':'Release week: ')+view.releaseWeek+'</span>' : '') +
    '</div><div id="banner-timeline-view">' + bannerCalendarGrid(state, view) + '</div></section>' +
    '<details class="c banner-history" data-detail-key="banner:history">' +
    '<summary><b>Past banner history</b><span class="mu">' +
    history.length + ' finished' + (unavailable.length ? ' · ' + unavailable.length + ' unavailable' : '') +
    '</span></summary>' +
    (history.length ? '<div class="banner-calendar-grid">' +
      history.map(banner => '<div class="banner-history-entry" data-banner-history-id="' + banner.id +
        '">' + historyCard(state,banner,revenue.get(banner.id)) + '</div>').join('') + '</div>' :
      '<p class="mu">No banners have ended yet.</p>') +
    (unavailable.length ? '<h4>Unavailable records</h4><p class="mu">These stored banners have invalid schedule data and are not on the live timeline.</p>' +
      '<div class="banner-calendar-grid">' + unavailable.map(banner =>
        '<div class="banner-history-entry">' + historyCard(state,banner,revenue.get(banner.id)) + '</div>').join('') + '</div>' : '') +
    '</details>';
}

function refreshCalendar(state) {
  const view=bannerTimelineView(state);
  const main=$('#banner-timeline-view');
  const editor=inSchedule() && $('#banner-scheduling-grid');
  if(main)main.innerHTML=bannerCalendarGrid(state,view);
  if(editor)editor.innerHTML=bannerCalendarGrid(state,view,bannerPlanningStatus(state));
  if(!main && !editor)R();
}

function moveBannerCalendar(direction) {
  if (direction !== -1 && direction !== 1) return false;
  const state = runtime.S, view = bannerTimelineView(state);
  if (direction === -1 && !view.hasPrevious || direction === 1 && !view.hasNext) return false;
  view.page.week = view.startWeek + direction;
  refreshCalendar(state);
  return true;
}

function resetBannerCalendar() {
  const state = runtime.S, view = bannerTimelineView(state);
  if (view.isInitial) return false;
  view.page.week = null;
  refreshCalendar(state);
  return true;
}

function jumpToNextBanner() {
  const state = runtime.S, view = bannerTimelineView(state);
  if (view.nextScheduledWeek === null) return false;
  view.page.week = view.nextScheduledWeek;
  refreshCalendar(state);
  return true;
}

function focusBannerCalendar(id) {
  if (!Number.isSafeInteger(id) || id <= 0 ||
      !bannerTimelineView(runtime.S).current.some(item => item.banner.id === id)) return false;
  const selector='[data-banner-timeline-id="'+id+'"]';
  const target = runtime.modalOpen ? $('#banner-scheduling-grid '+selector) : $(selector);
  if (!target) return false;
  showBannerFeature(id);
  target.focus?.({ preventScroll: true });
  target.scrollIntoView?.({
    behavior: runtime.S.settings?.reducedMotion ? 'auto' : 'smooth', block: 'nearest'
  });
  return true;
}

// A release that opted into banners remains blocked until at least one valid
// planned banner is linked. This checklist lives on the Banners page so players
// do not need to return to the release-package editor to select the lineup.
function releaseBannerChecklist(state) {
  if (state.ph !== 3) return '';
  const required = (state.releasePlans || []).filter(plan =>
    ['draft', 'qa', 'ready'].includes(plan.status) &&
    (plan.bannerRequired === true || plan.bannerChoice === true) &&
    releaseReadiness(state, plan).qaPassed);
  if (!required.length) return '';
  const selected = required.find(plan => plan.id === state.ui?.releaseBannerPlanId) || required[0];
  const linked = new Set(selected.bannerIds || []), readiness = releaseReadiness(state, selected);
  const options = (state.bans || []).filter(banner => linked.has(banner.id) ||
    bannerState(state, banner) === 'scheduled' &&
    !(state.releasePlans || []).some(other => other.id !== selected.id &&
      other.status !== 'cancelled' && (other.id === banner.releasePlanId ||
        other.id === banner.planningPlanId ||
        ['draft','qa','ready'].includes(other.status) && (other.bannerIds || []).includes(banner.id))));
  return '<section class="c release-banner-checklist" aria-label="Release banner setup">' +
    '<div class="workspace-header"><div><h3>Release #' + selected.id + ' · Banner setup ' +
    (readiness.bannersReady ? '<span class="ok">✓ Complete</span>' : '<span class="bad">! Required</span>') +
    '</h3><p class="mu">Choose banners for ' + esc(selected.name) + '. Add at least one before release.</p></div>' +
    '<button type="button" class="bt" onclick="selectLiveTab(\'releases\')">Back to Release planner</button></div>' +
    '<div class="release-banner-candidates">' +
    (options.length ? options.map(banner => {
      const attached = linked.has(banner.id);
      return '<div class="release-banner-choice-row"><span><b>' + esc(displayBannerName(state, banner)) +
        '</b><small> · week ' + banner.s + ' · ' + esc(banner.kind) + '</small></span>' +
        '<button type="button" class="bt ' + (attached ? 'on' : '') +
        '" onclick="linkReleaseBanner(' + selected.id + ',' + banner.id + ',' + !attached + ')">' +
        (attached ? 'Remove from release' : 'Link to release') + '</button></div>';
    }).join('') : '<p class="mu">No upcoming banners yet. Create one below.</p>') +
    '</div><p class="' + (readiness.bannersReady ? 'ok' : 'bad') + '">' +
    (readiness.bannersReady ? 'Banners ready.' :
      'Add at least one banner to release this update.') +
    '</p></section>';
}

function linkReleaseBanner(planId, bannerId, linked = true) {
  const result = setReleaseBannerLinked(runtime.S, planId, bannerId, linked);
  runtime.S.ui ||= {};
  runtime.S.ui.bannerError = result.ok ? '' : result.error || 'Cannot change this release banner.';
  if (result.ok) runtime.S.ui.releaseBannerPlanId = planId;
  R(); hud();
  return result.ok;
}

function activeDraft(id) {
  return bannerDrafts(runtime.S).find(draft => draft.id === id) || null;
}

function selectBannerDraft(id) {
  const draft = activeDraft(id);
  if (!draft || !bannerPlanningStatus(runtime.S).editable) return false;
  draftSelection = draft;
  runtime.S.ui.bannerError = '';
  refreshBannerStudio();
  focusDraftLane(draft);
  return true;
}
function focusDraftLane(draft) {
  if (guidedStudio(runtime.S)) return;
  const cell = document.querySelector?.('#banner-scheduling-grid [data-banner-drop-kind="' + draft.kind + '"].is-target');
  const lane = cell?.closest?.('.banner-timeline-lane') ||
    document.querySelector?.('#banner-scheduling-grid [data-banner-lane="' + draft.kind + '"]');
  if (!lane) return;
  cell?.focus?.({preventScroll:true});
  lane.scrollIntoView?.({block:'center',inline:'nearest',behavior:runtime.S.settings?.reducedMotion?'auto':'smooth'});
}
function pickedDraft(kind) {
  if (draftSelection && activeDraft(draftSelection.id) === draftSelection) return draftSelection;
  // A tap must never spend the fee on an arbitrary same-kind draft.
  const matches = bannerDrafts(runtime.S).filter(draft => draft.kind === kind);
  return matches.length === 1 ? matches[0] : null;
}
function placeBannerDraft(kind,week,id=null,slot=0) {
  const draft = id == null ? pickedDraft(kind) : activeDraft(id);
  if (id == null && draft && draft.kind !== kind) {
    const matches = bannerDrafts(runtime.S).filter(row=>row.kind===kind);
    if (matches.length===1) return selectBannerDraft(matches[0].id);
  }
  if (!draft || draft.kind !== kind) {
    runtime.S.ui ||= {}; runtime.S.ui.bannerError = 'Select a banner from the unscheduled queue first.';
    refreshBannerStudio();
    document.querySelector?.('#banner-queue')?.scrollIntoView?.({block:'center'});
    return false;
  }
  const result = scheduleBannerDraft(runtime.S,draft.id,week,slot);
  runtime.S.ui ||= {};
  runtime.S.ui.bannerError = result.ok ? '' : result.error;
  if (result.ok) {
    draftSelection = null;
    // scheduleBannerDraft performs release-link validation atomically.
    news('🗓 Banner scheduled: ' + esc(displayBannerName(runtime.S,result.banner)) + ' · Week ' + week + '.');
  }
  if (result.ok && guidedStudio(runtime.S) && inSchedule()) {
    mclose();
    closeSchedule();
  }
  refreshBannerStudio();
  if (!result.ok) document.querySelector?.('.banner-calendar-feedback')?.scrollIntoView?.({block:'nearest'});
  else if (!guidedStudio(runtime.S)) focusBannerCalendar(result.banner.id);
  return result.ok;
}
function startBannerDraftDrag(event,id) {
  const draft = activeDraft(id);
  if (!draft || !bannerPlanningStatus(runtime.S).editable) {
    event?.preventDefault?.(); return false;
  }
  // Dragging, then cancelling, must not replace the selected tap target.
  draggedDraft = draft;
  event?.currentTarget?.addEventListener?.('dragend',()=>{ draggedDraft=null; },{once:true});
  event?.dataTransfer?.setData('application/x-gacha-banner-draft',String(id));
  event?.dataTransfer?.setData('text/plain',String(id));
  if (event?.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  return true;
}
function allowBannerDraftDrop(event,kind,week) {
  const draft = draggedDraft, planning = bannerPlanningStatus(runtime.S);
  if (!draft || draft.kind !== kind || activeDraft(draft.id)!==draft || !planning.editable || week < planning.minWeek) return false;
  event?.preventDefault?.();
  if (event?.dataTransfer) event.dataTransfer.dropEffect = 'move';
  return true;
}
function dropBannerDraft(event,kind,week,slot=0) {
  event?.preventDefault?.();
  const raw = event?.dataTransfer?.getData('application/x-gacha-banner-draft');
  const draft = draggedDraft;
  draggedDraft = null;
  const id = raw ? Number(raw) : draft?.id;
  if (!id || activeDraft(id)!==draft || draft?.kind!==kind) return false;
  return placeBannerDraft(kind,week,id,slot);
}
function removeBannerDraft(id) {
  const result = discardBannerDraft(runtime.S,id);
  runtime.S.ui ||= {};
  runtime.S.ui.bannerError = result.ok ? '' : result.error;
  if (result.ok && draftSelection === result.draft) draftSelection = null;
  refreshBannerStudio(); return result.ok;
}
function requestManagerBanners() {
  const state=runtime.S;
  const {created,error}=prepareManagerBanners(state);
  state.ui.bannerError=error||'';
  refreshBannerStudio();
  return created.length>0;
}
function lineupNote(state,draft,pool) {
  if(draft.kind!=='limited')return '';
  const leads=state.items.filter(item=>item.t==='5c' && item.done && characterBannerTier(item)!=='standard');
  const link=bannerSynergy(pool,leads);
  if(!link)return '';
  const condition=link.partner.t==='5c'?' if their limited banners overlap':'';
  return '<small class="ok">'+esc(link.name+' with '+link.partner.n+' · +'+link.bonus+'% banner interest'+condition)+'</small>';
}
function featuredLineup(state, draft, pool, editing = false) {
  if (draft.kind === 'limited') return characterPoster(state, draft, pool, { editing });
  if (draft.kind !== 'weapon') return '';
  const weapon = featuredItem('weapon', pool);
  return '<div class="banner-art-lineup" aria-hidden="true">' +
    (weapon ? itemArt(state,weapon,{ title:bannerItemName(state,weapon) }) :
      '<span class="banner-art-slot">5★</span>') + '</div>';
}

function bannerDraftShelf(state, planning) {
  const drafts = bannerDrafts(state);
  const chosen = drafts.includes(draftSelection) ? draftSelection.id : null;
  return '<section id="banner-queue" class="c banner-draft-shelf" aria-label="Unscheduled banners">' +
    '<div class="workspace-header"><h3>Unscheduled banners</h3><b>' + drafts.length + '</b></div>' +
    '<p class="mu">' + $f(C.bannerCost) + ' per placement. Unschedule to refund.</p>' +
    (planning.editable && managerBannerOptions(state).length ?
      '<button type="button" class="bt" onclick="requestManagerBanners()">Prepare manager drafts</button>':'')+
    (drafts.length && planning.editable ? '<p class="mu">Drag a banner onto a week, or select it and tap a slot.</p>' : '') +
    (drafts.length ? '<div class="banner-draft-list" role="list">' + drafts.map(draft => {
      const pool = bannerPool(state,draft);
      const lineup = featuredLineup(state,draft,pool);
      return '<article class="banner-draft-card' + (draft.id === chosen ? ' is-selected' : '') +
      '" data-banner-draft-id="' + draft.id + '" draggable="' + !!planning.editable +
      '" ondragstart="startBannerDraftDrag(event,' + draft.id + ')" role="listitem">' +
      lineup + (draft.managerId ? '<small>Manager draft</small>' : '') +
      (draft.kind === 'limited' && lineup ? '' : '<strong>' + esc(draft.name) + '</strong>') + lineupNote(state,draft,pool) +
      (draft.kind === 'weapon' ?
        '<div class="banner-draft-featured">' + bannerItemMarkup(state, featuredItem(draft.kind,pool)) + '</div>' : '') +
      '<small>' + esc(typeFor(draft.kind)?.name || draft.kind) +
      ' · ' + (draft.w ? draft.w + ' weeks' : 'Permanent') + ' · ' + draft.pool.length +
      (draft.pool.length === 1 ? ' member' : ' members') + '</small><div class="workspace-actions">' +
      '<button type="button" class="bt ' + (chosen === draft.id ? 'on' : '') +
      '" aria-pressed="' + (chosen === draft.id) + '" onclick="selectBannerDraft(' + draft.id + ')"' +
      (planning.editable ? '' : ' disabled') + '>' + (chosen === draft.id ? 'Selected' : 'Select') + '</button>' +
      '<button type="button" class="bt" onclick="editBannerDraft(' + draft.id + ')"' +
       (planning.editable ? '' : ' disabled') + '>Edit</button>' +
       '<button type="button" class="bt" onclick="removeBannerDraft(' + draft.id + ')"' +
      (planning.editable ? '' : ' disabled') + '>Discard</button></div></article>';
    }).join('') +
    '</div>' : '<p class="mu">Use Create or Rerun to add a banner here.</p>') +
    '</section>';
}

function openBannerDraftEditor(kind='standard',requestedItemId=null) {
  return openBannerEditor(null,kind,requestedItemId,true);
}
function editBannerDraft(id) {
  const draft = activeDraft(id);
  if (!draft) return false;
  return openBannerEditor(null,draft.kind,null,true,draft);
}

function bannerDemandNotice(state, planning) {
  if (state.ph !== 3) return '';
  const requests = rerunDemandSignals(state).slice(0, 4);
  if (!requests.length) return '';
  const compact = value => value >= 1000 ? (value / 1000).toFixed(1).replace(/\.0$/, '') + 'K' : String(value);
  return '<section class="c banner-demand-panel" data-banner-rerun-requests="true" aria-label="Player rerun requests">' +
    '<div class="workspace-header"><div><h3>💬 Players want these reruns</h3>' +
    '<p class="mu">Recent Social posts show which characters and weapons players miss.</p></div>' +
    '<span class="banner-demand-count">' + requests.length + ' requested</span></div>' +
    '<div class="banner-demand-list">' + requests.map(request =>
      '<article class="banner-demand-row" data-rerun-wanted="' + request.itemId + '">' +
      '<div class="banner-demand-details"><strong>' +
      bannerItemMarkup(state, state.items.find(item => item.id === request.itemId)) + '</strong>' +
      '<small>' + esc(request.kind === 'weapon' ? 'Weapon' : 'Character') + ' · ' +
      request.requests + ' request' + (request.requests === 1 ? '' : 's') + ' · ' +
      compact(request.engagement) + ' reactions · ' + esc(request.demand) + ' interest</small>' +
      '<p>“' + esc(request.example) + '”</p></div>' +
      '<button type="button" class="bt" onclick="openBannerDraftEditor(\'rerun-' + request.kind +
      '\',' + request.itemId + ')"' + (planning.editable ? '' : ' disabled') +
      '>Consider rerun</button></article>').join('') +
    '</div>' +
    '</section>';
}

function bannerScreen() {
  const state = runtime.S;
  if (!state.g || state.ph < 2) return '<section class="c empty-state"><h3>Banner planning opens in post-production</h3><p>Set the launch week in Release Planner after production.</p><button class="bt" onclick="selectDevelopmentTab(\'overview\')">Open Release Planner</button></section>';
  const count = bannerDrafts(state).length;
  const action = (handler, icon, label, badge = '') =>
    '<button type="button" aria-haspopup="dialog" class="banner-studio-step" onclick="' + handler + '()">' +
    uiIcon(icon) + '<span>' + label + '</span>' + badge + '</button>';
  return '<header id="banner-studio" class="banner-studio-header"><h2>Banner Studio</h2>' +
    '<nav class="banner-studio-steps" aria-label="Banner studio actions">' +
    action('openBannerCreate', 'plus', 'Create') +
    action('openBannerSchedule', 'planner', 'Schedule', count ? '<em aria-label="' + count + ' unscheduled">' + count + '</em>' : '') +
    action('openBannerReruns', 'reset', 'Rerun') + '</nav></header>' +
    bannerCalendarScreen(state, undefined, bannerCalendarScope(state));
}

function bindBannerDialog(cancelIndex = 0) {
  if (guidedStudio(runtime.S)) return;
  const dialog = $('#md [role="dialog"]');
  if (!dialog?.querySelector) return;
  const title = dialog.querySelector('h2');
  title.tabIndex = -1;
  title.focus({preventScroll:true});
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      mc(cancelIndex);
    }
  });
}

function openBannerCreate() {
  const state = runtime.S, planning = bannerPlanningStatus(state);
  if (planning.editable) return openBannerDraftEditor(state.ph === 2 ? 'standard' : 'limited');
  modal('Create banner', '<p>' + esc(planning.reason) + '</p>', [
    ['Open Release Planner', () => { if (state.ph === 2) selectDevelopmentTab('overview'); else selectLiveTab('releases'); }],
    ['Close', () => {}]
  ]);
  bindBannerDialog(1);
}

function launchBannerCheck(state, planning) {
  const standard = launchStandardBannerStatus(state);
  const waiting = bannerDrafts(state).filter(row => row.kind === 'standard');
  const scheduled = state.bans?.find(row => row.kind === 'standard');
  return '<section class="launch-standard-banner-check" role="status">' +
    '<div><b>' + (standard.limited || standard.weapon ? 'Launch banners' : 'Standard banner for launch') + '</b>' +
    '<span class="' + (standard.ready ? 'ok' : 'bad') + '">' +
    (standard.ready ? '✓ Launch requirement met' : '! Required before launch') + '</span>' +
    '<p class="mu">' + esc(launchStandardBannerSummary(standard)) + '</p></div>' +
    (standard.ready || standard.count || !planning.editable ? '' : scheduled ?
      '<button type="button" class="bt on" onclick="openBannerEditor(' + scheduled.id + ')">Edit Standard banner</button>' :
      waiting.length === 1 ? '<button type="button" class="bt on" onclick="placeBannerDraft(\'standard\',' +
        standard.launchWeek + ',' + waiting[0].id + ')">Place in week ' + standard.launchWeek + ' · ' + $f(C.bannerCost) + '</button>' :
      waiting.length ? '' :
      '<button type="button" class="bt on" onclick="openBannerDraftEditor(\'standard\')">Create Standard banner</button>') + '</section>';
}

export function bannerScheduleContent(state = runtime.S) {
  const planning = bannerPlanningStatus(state);
  return (planning.editable ? '' : '<p class="workspace-notice">' + esc(planning.reason) + '</p>') +
    (state.ph === 2 ? launchBannerCheck(state,planning) : '') +
    (state.ui?.bannerError ? '<p class="bad banner-calendar-feedback" role="alert">' + esc(state.ui.bannerError) + '</p>' : '') +
    '<div class="banner-schedule-layout">' + bannerDraftShelf(state, planning) +
    '<div id="banner-scheduling-grid">' + bannerCalendarGrid(state, bannerTimelineView(state), planning) + '</div></div>';
}

function closeSchedule() {
  $('#banner-schedule-content')?.replaceChildren?.();
  if (runtime.S.ui) runtime.S.ui.bannerError = '';
  $('#banner-studio [onclick="openBannerSchedule()"]')?.focus?.();
}
const inSchedule = () => runtime.modalOpen && runtime.MB[0] === closeSchedule;

function openBannerSchedule() {
  modal('Schedule banners', '<div id="banner-schedule-content">' + bannerScheduleContent() + '</div>',
    [['Done', closeSchedule]], 'banner-schedule-dialog');
  bindBannerDialog();
}

function refreshBannerStudio() {
  R();
  hud();
  if (!inSchedule()) return;
  const body = $('#banner-schedule-content');
  const queue = $('#banner-queue .banner-draft-list');
  const timeline = $('#banner-scheduling-grid .banner-timeline-scroll');
  body.innerHTML = bannerScheduleContent();
  const list = $('#banner-queue .banner-draft-list');
  if (list && queue) list.scrollTo?.(queue.scrollLeft, queue.scrollTop);
  if (timeline) $('#banner-scheduling-grid .banner-timeline-scroll')?.scrollTo?.(timeline.scrollLeft, 0);
}

export function bannerRerunContent(state = runtime.S) {
  if (state.ph !== 3) return '<p>Reruns unlock after launch. Bring back a Limited character or weapon after its first run ends.</p>';
  const planning = bannerPlanningStatus(state);
  const week = Math.max(planning.minWeek, bannerCalendarPlan(state,'version')?.targetWeek || 0);
  const disabled = planning.editable ? '' : ' disabled';
  const rows = ['limited', 'weapon'].flatMap(kind =>
    eligibleItems(state, kind, {rerun:true, start:week}).filter(item => item.r === 5).map(item => {
      const forecast = rerunForecast(state,{kind, item:item.id, s:week});
      const end = forecast.previous.s + forecast.previous.w - 1;
      return '<article class="banner-demand-row"><div class="banner-demand-details"><strong>' +
        bannerItemMarkup(state,item) + '</strong><small>' + (kind === 'limited' ? 'Character' : 'Weapon') +
        ' · Last run ended week ' + end + ' · ' + forecast.gapWeeks + ' weeks between runs</small>' +
        '<div><span class="' + (forecast.satisfaction >= 0 ? 'ok' : 'bad') + '">' + esc(forecast.label) +
        '</span> · Sales ' + signed(rerunSalesPercent(forecast)) + '% · Satisfaction ' + signed(forecast.satisfaction) +
        '</div></div><button type="button" class="bt" onclick="openBannerDraftEditor(\'rerun-' + kind + '\',' +
        item.id + ')"' + disabled + '>Create rerun</button></article>';
    }));
  return '<p>Aim for 8–28 full weeks between runs. Scheduling earlier can lower sales and satisfaction.</p>' +
    (planning.editable ? '' : '<p class="workspace-notice">' + esc(planning.reason) + '</p>') +
    '<div class="banner-rerun-actions"><button type="button" class="bt on" onclick="openBannerDraftEditor(\'rerun-character\')"' +
    disabled + '>Create character rerun</button><button type="button" class="bt on" onclick="openBannerDraftEditor(\'rerun-weapon\')"' +
    disabled + '>Create weapon rerun</button></div>' + bannerDemandNotice(state, planning) +
    '<h3>Rerun forecast · Week ' + week + '</h3>' +
    (rows.length ? '<div class="banner-demand-list">' + rows.join('') + '</div>' :
      '<p class="mu">No past Limited characters or weapons are available for this week.</p>');
}

function closeReruns() {
  $('#banner-studio [onclick="openBannerReruns()"]')?.focus?.();
}
function openBannerReruns() {
  modal('Rerun banners', bannerRerunContent(), [['Close', closeReruns]], 'banner-rerun-dialog');
  bindBannerDialog();
}

function editorError(message) {
  const error = $('#banner-editor-error');
  if (error) error.textContent = message;
  return false;
}

function activeEditor(token, submitting = false) {
  const session = editorSession, state = runtime.S, form = $('#banner-editor');
  if (!session || session.state !== state || runtime.MB[0] !== session.submit ||
      (!runtime.modalOpen && !(submitting && session.submitting)) ||
      (token !== undefined && String(token) !== session.token) || form?.dataset?.bannerSession !== session.token ||
      (session.banner && !state.bans.includes(session.banner)) ||
      (session.draftBeingEdited && !bannerDrafts(state).includes(session.draftBeingEdited))) return null;
  return session;
}

function editorInput(session, id) {
  const form = $('#banner-editor');
  return typeof form?.querySelector === 'function' ? form.querySelector('#' + id) : $('#' + id);
}

function readDraft(session) {
  const kind = editorInput(session, 'banner-kind')?.value, name = editorInput(session, 'banner-name')?.value;
  const start = editorInput(session, 'bs'), weeks = editorInput(session, 'bw');
  if (typeof kind !== 'string' || typeof name !== 'string' || (!session.stageDraft && !start) || !weeks) return null;
  const rendered = typeFor(session.renderedKind);
  const pool = rendered.id==='limited' ?
    [Number(editorInput(session,'bi')?.value),...session.poolItems.filter(item=>item.r===4 &&
      editorInput(session,'banner-pool-'+item.id)?.checked).map(item=>item.id)]
      .filter(id=>Number.isSafeInteger(id)&&id>0) :
    rendered.multiMember ? session.poolItems.filter(item => editorInput(session, 'banner-pool-' + item.id)?.checked).map(item => item.id) :
    [Number(editorInput(session, 'bi')?.value)].filter(id => Number.isSafeInteger(id) && id > 0);
  return { kind, name, pool, s: session.stageDraft ? session.draft.s : Number(start.value), w: Number(weeks.value),
    rerun: session.state.ph === 3 && ['limited', 'weapon'].includes(kind) &&
      editorInput(session, 'banner-run-mode')?.value === 'rerun' };
}

function poolMarkup(session, type, draft) {
  session.poolItems = eligibleItems(session.state, type.id, { rerun: draft.rerun, start: session.stageDraft && draft.rerun ? draft.s + 52 : draft.s,
    excludeId: session.banner?.id, excludeDraftId: session.draftBeingEdited?.id });
  if(type.id==='limited'){
    const five=session.poolItems.filter(item=>item.r===5),four=session.poolItems.filter(item=>item.r===4);
    const choose='<label class="config-field" for="bi"><span>Featured 5★ · Limited / Special</span><select id="bi" onchange="refreshBannerEditor(\''+session.token+'\')">'+
      '<option value="">Select the headline 5★</option>'+
      five.map(item=>'<option value="'+item.id+'"'+(draft.pool[0]===item.id?' selected':'')+'>'+
      esc(item.n)+' · '+esc(characterBannerTierLabel(item))+'</option>').join('')+'</select></label>';
    const fours='<div class="banner-featured-four-heading"><strong>Featured 4★ characters · Choose three</strong>'+
      '<button type="button" class="bt" onclick="autoChooseLimitedFourStars()">Auto-choose 3</button></div>'+
      '<div class="banner-pool-options banner-four-options">'+four.map(item=>
        '<label class="banner-pool-option" for="banner-pool-'+item.id+'"><input type="checkbox" class="banner-featured-four" id="banner-pool-'+item.id+'"'+
        (draft.pool.includes(item.id)?' checked':'')+
        ' onchange="toggleLimitedFourStar(this,\''+session.token+'\')">'+itemArt(session.state,item)+'<span><b>'+
        esc(item.e||'✦')+' '+esc(item.n)+'</b><small>4★ · '+esc(item.role||item.type||'Character')+
        '</small></span></label>').join('')+'</div>';
    return '<div class="banner-limited-featured" data-limited-featured="true">'+choose+
      (!five.length?'<p class="bad">No eligible Limited or Special 5★ characters available.</p>':'')+
      fours+(four.length<3?'<p class="bad">Complete at least three 4★ characters first.</p>':'')+
      '</div>';
  }
  if (!session.poolItems.length) return '<p class="mu">' +
    (draft.rerun ? 'No previous featured ' + type.itemKind + ' is ready for this week. Choose a later start week or another type.' :
      'No new finished ' + (type.itemKind === 'any' ? 'characters or weapons' : type.itemKind + 's') + ' available for this banner.') +
    '</p>' + (type.multiMember ? '' : '<select id="bi" aria-label="Featured roster member" disabled><option value="">No eligible member</option></select>');
  const onchange = 'refreshBannerEditor(\'' + session.token + '\')';
  if (!type.multiMember) return '<label class="config-field" for="bi"><span>' + (type.id==='weapon' ? 'Featured 5★ · Limited weapon' : 'Featured ' + type.itemKind) + '</span><select id="bi" onchange="' + onchange + '">' +
    '<option value="">Choose a finished ' + type.itemKind + '</option>' + session.poolItems.map(item => '<option value="' + item.id + '"' +
      (draft.pool.includes(item.id) ? ' selected' : '') + '>' + esc(bannerItemName(session.state,item)) + ' · ' + item.r + '★' +
      (item.t?.[1] === 'c' ? ' · ' + esc(characterBannerTierLabel(item)) : '') +
      (item.releasePending ? ' · awaiting publication' : '') + '</option>').join('') + '</select></label>';
  const selectAll = type.id === 'standard' && session.state.ph === 2
    ? '<button type="button" class="bt" id="include-launch-roster">Include Standard roster</button>' : '';
  return selectAll + '<div class="banner-pool-options">' + session.poolItems.map(item => '<label class="banner-pool-option" for="banner-pool-' + item.id + '"><input type="checkbox" id="banner-pool-' +
    item.id + '"' + (draft.pool.includes(item.id) ? ' checked' : '') + ' onchange="' + onchange + '">' + itemArt(session.state,item) + '<span><b>' + esc(item.e || '✦') + ' ' + bannerItemMarkup(session.state, item) +
    '</b>' + (item.t?.[1] === 'c' ? characterBannerTierBadge(item) : '') +
    '<small>' + esc(RO[item.t][0]) + ' · ' + esc(item.role || item.type || '') +
    (item.releasePending ? ' · awaiting publication' : '') + '</small></span></label>').join('') + '</div>';
}

function refreshBannerEditor(token) {
  const session = activeEditor(token);
  if (!session) return false;
  const draft = readDraft(session), type = typeFor(draft?.kind);
  if (!draft || !type) return editorError('Choose a valid banner type.');
  if (session.lockedSchedule && type.id !== session.originalKind) return editorError('An active permanent banner keeps its type and schedule.');
  const mayRerun = session.state.ph === 3 && ['limited', 'weapon'].includes(type.id);
  const runModeField = editorInput(session, 'banner-rerun-field');
  const runMode = editorInput(session, 'banner-run-mode');
  if (runModeField) runModeField.hidden = !mayRerun;
  if (runMode) { runMode.disabled = !mayRerun; if (!mayRerun) runMode.value = 'new'; }
  draft.rerun = mayRerun && runMode?.value === 'rerun';
  if (!session.banner && !session.draftBeingEdited) {
    const previous = session.renderedRerun ? 'Rerun' : typeFor(session.renderedKind).name;
    if (draft.name === previous + ' lineup') {
      draft.name = (draft.rerun ? 'Rerun' : type.name) + ' lineup';
      editorInput(session, 'banner-name').value = draft.name;
    }
  }
  if (type.id !== session.renderedKind || draft.rerun !== session.renderedRerun ||
      draft.s !== session.renderedStart) {
    const eligible = eligibleItems(session.state, type.id, { rerun: draft.rerun, start: session.stageDraft && draft.rerun ? draft.s + 52 : draft.s,
      excludeId: session.banner?.id, excludeDraftId: session.draftBeingEdited?.id }).map(item => item.id);
    draft.pool = draft.pool.filter(id => eligible.includes(id));
    if (!type.multiMember) draft.pool = draft.pool.slice(0, 1);
    editorInput(session, 'banner-editor-pool').innerHTML = poolMarkup(session, type, draft);
    session.renderedKind = type.id;
    session.renderedRerun = draft.rerun;
    session.renderedStart = draft.s;
  }
  const duration = editorInput(session, 'banner-duration-field');
  if (duration) duration.hidden = type.persistent;
  const timing = editorInput(session, 'banner-timing');
  if (timing) timing.hidden = session.stageDraft && type.persistent;
  editorInput(session, 'bw').disabled = type.persistent || session.lockedSchedule;
  draft.w = type.persistent ? null : draft.w;
  session.draft = draft;
  const cost = session.banner || session.draftBeingEdited ? 0 : C.bannerCost, affordable = cost === 0 || projectCash(runtime.S) >= cost;
  const preview = editorInput(session, 'banner-editor-art');
  const selected = type.id === 'limited' || type.id === 'weapon' ? bannerPool(session.state,draft) : [];
  if (preview) preview.innerHTML = featuredLineup(session.state,draft,selected,true);
  const quote = editorInput(session, 'banner-editor-quote');
  const rerun = draft.rerun && draft.pool.length > 0 ?
    rerunForecast(session.state, { ...draft, s: session.stageDraft ? draft.s + 52 : draft.s, item: draft.pool[0] }, session.banner?.id) : null;
  if (quote) quote.innerHTML = '<h3>Banner summary</h3><div class="design-quote-metrics"><div><span>' + (session.stageDraft ? 'Pay when scheduled' : 'Pay on save') + '</span><strong>' + $f(cost) +
    '</strong></div><div><span>Pool members</span><strong>' + draft.pool.length + '</strong></div><div><span>5★ rate</span><strong>' +
    (session.banner?.rate ?? runtime.S.gacha?.rate ?? .8) + '%</strong></div></div><p>' +
    (session.stageDraft ? 'Set the start week on the calendar.' : type.persistent ? 'Permanent banner from week ' + draft.s + '.' : 'Timed banner from week ' + draft.s + ' for ' + draft.w + ' week' + (draft.w === 1 ? '' : 's') + '.') +
    '</p><p class="' + (affordable ? 'ok' : 'bad') + '">' + (affordable ? (session.stageDraft ? 'Balance after scheduling: ' : 'Cash after save: ') + $f(projectCash(runtime.S) - cost) : 'Need ' + $f(cost - projectCash(runtime.S)) + ' more to save this banner.') +
    '</p>' +
    lineupNote(session.state,draft,selected)+
    (type.id==='limited' ? '<p class="mu">Featured lineup · '+(featuredItem(type.id,selected) ? '1' : '0')+'/1 five-star · '+selected.filter(item=>item.t==='4c').length+'/3 four-stars</p>' : '') +
    (draft.rerun && session.stageDraft ? '<p class="mu">Rerun impact is checked when scheduled.</p>' :
    draft.rerun ? (rerun ?
      '<p class="banner-rerun-impact"><b>↻ ' + esc(rerun.label) + '</b> · ' +
      rerun.gapWeeks + ' weeks since last run · Expected sales ' + signed(rerunSalesPercent(rerun)) +
      '% · Satisfaction ' + signed(rerun.satisfaction) + ' when it starts.</p>' :
      '<p class="bad">Choose a character or weapon from an earlier banner.</p>') : '') +
    '<p class="mu">Uses your gacha rates. Rerun timing changes real sales and satisfaction.</p>';
  const caption = editorInput(session, 'banner-pool-caption');
  if (caption) caption.textContent = type.id==='limited' ? 'Select one Limited/Special 5★ and three distinct 4★ characters. Standard 5★ characters are excluded.' :
    type.id==='weapon' ? 'Select one finished Limited 5★ weapon; Standard and 4★ weapons are excluded.' :
    type.multiMember ? 'Select one or more completed characters or weapons for this pool.' : 'Select exactly one completed ' + type.itemKind + ' to feature.';
  editorError('');
  return true;
}

function openBannerEditor(id = null, kind = 'standard', requestedItemId = null, stageDraft = false, draftBeingEdited = null) {
  const state = runtime.S, planning = bannerPlanningStatus(state);
  const banner = id === null || id === undefined ? null : Number.isSafeInteger(id) ? state.bans.find(entry => entry.id === id) : null;
  const fail = message => { state.ui ||= {}; state.ui.bannerError = message; if (!runtime.modalOpen) { R(); hud(); } return false; };
  if (!planning.editable) return fail(planning.reason);
  if (id != null && !banner) return fail('This banner is no longer available.');
  if (banner && !canEdit(state, banner, planning)) return fail('Active timed banners and ended banners are locked.');
  const type = banner ? bannerType(state, banner) : typeFor(kind.startsWith('rerun') ? (kind === 'rerun-weapon' ? 'weapon' : 'limited') : kind);
  if (!type) return fail('Choose a valid banner type.');
  const rerunMode = state.ph === 3 && (kind.startsWith('rerun') || !!draftBeingEdited?.rerun || !!banner?.rerun || !!(banner && rerunForecast(state, banner)));
  const back = inSchedule() ? openBannerSchedule :
    runtime.modalOpen && runtime.MB[0] === closeReruns ? openBannerReruns : null;
  const session = { state, back, banner, draftBeingEdited, token: String(++editorSequence), originalKind: type.id, renderedKind: type.id,
    renderedRerun: draftBeingEdited?.rerun ?? rerunMode, renderedStart: banner?.s ?? planning.minWeek, stageDraft,
    lockedSchedule: !!banner && bannerState(state, banner) === 'active', poolItems: [], submitting: false, submit: null };
  const draft = { kind: type.id, name: draftBeingEdited?.name || banner?.name || (rerunMode ? 'Rerun lineup' : type.name + ' lineup'),
    pool: draftBeingEdited ? draftBeingEdited.pool.slice() : banner ? bannerPool(state, banner).map(item => item.id) :
      Number.isSafeInteger(requestedItemId) && requestedItemId > 0 ? [requestedItemId] : [],
    s: banner?.s ?? planning.minWeek, w: type.persistent ? null : draftBeingEdited?.w ?? banner?.w ?? type.defaultWeeks,
    rerun: draftBeingEdited?.rerun ?? rerunMode };
  session.draft = draft;
  session.submit = () => {
    if (editorSession !== session) return;
    session.submitting = true;
    try { return saveBannerEditor(); } finally { session.submitting = false; }
  };
  editorSession = session;
  const refresh = 'refreshBannerEditor(\'' + session.token + '\')';
  const body = '<div id="banner-editor" class="config-form" data-banner-session="' + session.token + '"><p class="design-brief">' +
    (session.lockedSchedule ? 'Edit the name and pool of this active permanent banner. Its start week and approved rate remain fixed.' :
      (stageDraft ? 'Save the lineup, then choose Schedule to set its start week.' : 'Choose the banner type, select its finished roster members and set a schedule. A release may run two Limited character banners and two Weapon banners, using their separate calendar rows.')) + '</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Banner identity</legend><div class="config-fields">' +
    '<label class="config-field" for="banner-kind"><span>Banner type</span><select id="banner-kind" onchange="' + refresh + '"' + (session.lockedSchedule ? ' disabled' : '') + '>' +
    BANNER_TYPES.map(option => '<option value="' + option.id + '"' + (option.id === type.id ? ' selected' : '') + '>' + esc(option.name) + '</option>').join('') +
    '</select></label><label class="config-field" for="banner-name"><span>Banner name</span><input id="banner-name" maxlength="60" value="' + esc(draft.name) +
    '" oninput="' + refresh + '"><small>Up to 60 characters.</small></label></div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Roster pool</legend>' +
    '<label id="banner-rerun-field" class="config-field" for="banner-run-mode"' +
    (state.ph === 3 && ['limited', 'weapon'].includes(type.id) ? '' : ' hidden') +
    '><span>Appearance</span><select id="banner-run-mode" onchange="' + refresh + '"' +
    (state.ph === 3 && ['limited', 'weapon'].includes(type.id) ? '' : ' disabled') + '>' +
    '<option value="new"' + (rerunMode ? '' : ' selected') + '>New featured banner</option>' +
    '<option value="rerun"' + (rerunMode ? ' selected' : '') + '>Rerun a past banner</option>' +
    '</select><small>Only previously featured characters or weapons can rerun.</small></label>' +
    '<p id="banner-pool-caption" class="config-caption"></p>' +
    '<div id="banner-editor-art"></div><div id="banner-editor-pool">' + poolMarkup(session, type, draft) + '</div></fieldset>' +
    '<fieldset id="banner-timing" class="config-frame"><legend><span class="config-step">3</span> ' + (stageDraft ? 'Duration' : 'Schedule') + '</legend><div class="config-fields">' +
    (stageDraft ? '' : '<label class="config-field" for="bs"><span>Start week</span>' +
    '<input id="bs" type="number" min="' + planning.minWeek + '" step="1" value="' + draft.s + '" oninput="' + refresh + '"' + (session.lockedSchedule ? ' disabled' : '') +
    '><small>' + (state.ph === 2 ? 'Launch week ' + state.lw + ' or later.' : 'Current week ' + wk() + ' or later.') + '</small></label>') +
    '<label id="banner-duration-field" class="config-field" for="bw"' + (type.persistent ? ' hidden' : '') + '><span>Duration in weeks</span><input id="bw" type="number" min="1" max="12" step="1" value="' +
    (draft.w ?? 3) + '" oninput="' + refresh + '"' + (type.persistent ? ' disabled' : '') + '><small>Timed banners run for 1–12 weeks.</small></label></div></fieldset>' +
    '<div id="banner-editor-quote" class="design-quote config-summary" aria-live="polite"></div><p id="banner-editor-error" class="bad" role="alert"></p></div>';
  modal(banner || draftBeingEdited ? 'Edit banner' : stageDraft ? 'Create banner' : 'Plan a banner', body, [['Save changes', session.submit], ['Cancel', () => {
    if (editorSession !== session) return;
    editorSession = null;
    if (runtime.S === state) back?.();
  }]], 'design-dialog config-dialog banner-editor-dialog');
  refreshBannerEditor(session.token);
  bindBannerDialog(1);
  // The pool is re-rendered when changing banner type. Keep the handler
  // on the stable parent, and preserve any individually selected extras.
  $('#banner-editor-pool')?.addEventListener?.('click', event => {
    if (event.target.id !== 'include-launch-roster' || activeEditor(session.token) !== session) return;
    const guided=guidedStudio(session.state);
    for (const item of session.poolItems) {
      const tier=characterBannerTier(item) || item.weaponTier || 'standard';
      if (!guided && tier !== 'standard') continue;
      const input = editorInput(session,'banner-pool-'+item.id);
      if (input) input.checked = true;
    }
    refreshBannerEditor(session.token);
  });
  return true;
}

function toggleLimitedFourStar(input,token){
  const session=activeEditor(token);
  if(!session||!input)return false;
  const picked=session.poolItems.filter(item=>item.r===4 &&
    editorInput(session,'banner-pool-'+item.id)?.checked);
  if(picked.length>3){
    input.checked=false;
    editorError('Choose exactly three featured 4★ characters.');
  }
  return refreshBannerEditor(token);
}
function autoChooseLimitedFourStars(){
  const session=activeEditor();
  if(!session||editorInput(session,'banner-kind')?.value!=='limited')return false;
  const inputs=session.poolItems.filter(item=>item.r===4)
    .map(item=>editorInput(session,'banner-pool-'+item.id)).filter(Boolean);
  if(inputs.length<3)return editorError('At least three finished 4★ characters are needed.');
  const shuffled=[...inputs];
  for(let i=shuffled.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
  }
  const chosen=new Set(shuffled.slice(0,3));
  for(const input of inputs)input.checked=chosen.has(input);
  refreshBannerEditor(session.token);
  return true;
}
function saveBannerEditor() {
  const session = activeEditor(undefined, true);
  if (!session) return false;
  const draft = readDraft(session), type = typeFor(draft?.kind);
  if (!draft || !type || draft.kind !== session.renderedKind) return editorError('Choose a valid banner type and pool before saving.');
  draft.w = type.persistent ? null : draft.w;
  const result = session.stageDraft ? (session.draftBeingEdited ? updateBannerDraft(runtime.S,session.draftBeingEdited.id,draft) : createBannerDraft(runtime.S,draft)) :
    saveBanner(runtime.S,draft,session.banner?.id);
  if (!result.ok) return editorError(result.error || 'This banner could not be saved.');
  runtime.S.ui ||= {};
  runtime.S.ui.bannerError = '';
  news('🗓 Banner ' + (session.stageDraft ? (session.draftBeingEdited ? 'draft updated: ' : 'created for scheduling: ') : session.banner ? 'updated: ' : 'scheduled: ') + esc(displayBannerName(runtime.S,result.banner || result.draft)) + '.');
  // Legacy direct-placement path. Drafts placed by calendar are linked
  // atomically by scheduleBannerDraft instead.
  const pendingPlanId = runtime.S.ui?.releaseBannerPlanId;
  if (!session.banner && !session.stageDraft && pendingPlanId) {
    const linked = setReleaseBannerLinked(runtime.S, pendingPlanId, result.banner.id, true);
    if (!linked.ok) runtime.S.ui.bannerError = linked.error;
  }
  editorSession = null;
  if (result.draft) draftSelection = result.draft;
  mclose();
  R(); hud();
  if (session.back === openBannerSchedule) {
    openBannerSchedule();
    if (result.draft) focusDraftLane(result.draft);
  }
  return true;
}

function deleteBanner(id) {
  const result = removeBanner(runtime.S, id);
  runtime.S.ui ||= {};
  runtime.S.ui.bannerError = result.ok ? '' : result.error || 'This banner could not be removed.';
  if (result.ok) news('🗓 Banner unscheduled: ' + esc(result.banner.name) + '. Returned to the unscheduled queue · ' + $f(result.refund) + ' refunded.');
  if (result.ok) draftSelection = result.draft;
  refreshBannerStudio();
  return result.ok;
}

export { openBannerCreate, openBannerSchedule, openBannerReruns, requestManagerBanners, bannerScreen, bannerCalendarScreen, moveBannerCalendar, resetBannerCalendar,
  autoChooseLimitedFourStars, toggleLimitedFourStar,
  jumpToNextBanner, focusBannerCalendar, showBannerFeature, releaseBannerChecklist, linkReleaseBanner,
  openBannerEditor, openBannerDraftEditor, refreshBannerEditor, saveBannerEditor, deleteBanner,
  selectBannerDraft, editBannerDraft, placeBannerDraft, startBannerDraftDrag, allowBannerDraftDrop,
  dropBannerDraft, removeBannerDraft };
