import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { itemArt } from './gacha-art.js';
import { frameworkIconLabel } from './roster-framework-icons.js';
import { liveRosterSnapshot, gapTargets } from './live-roster-snapshot.js';
import { postProduction } from './production-phase.js';
import { canCommissionForRelease } from './release-planning.js';
import { canDevelopLive } from './research.js';
import { quoteRosterScope } from './roster-commission-plan.js';
import { projectCash } from './company-resources.js';
import { addItem } from './roster.js';

// Per-title view state survives simulation redraws without changing saves.
const views = new WeakMap();
const names = {
  'character-roles':'Combat roles', 'character-elements':'Elements',
  'character-types':'Hero weapons', 'weapon-functions':'Weapon effects', 'weapon-types':'Weapon types'
};
const groups = {character:'Characters',weapon:'Weapons'};
const filters = {
  all: ['All', () => true],
  gap: ['Gaps', entry => entry.status === 'gap'],
  upcoming: ['Upcoming', entry => entry.queued > 0],
  covered: ['Covered', entry => entry.released > 0]
};
const order = {gap:0,planned:1,covered:2};
const percent = value => value == null ? '—' : Math.round(value * 100) + '%';
const viewFor = state => views.get(state.g) || {kind:'character',filter:'all',focus:null};
const action = key => ' type="button" data-composition-action="' + key + '" onclick="rosterCompositionAction(this)"';
const pressed = active => ' aria-pressed="' + active + '"';
const countLabel = (entry,live) => entry.released + (live ? ' released' : ' ready') +
  (entry.queued ? ' · +' + entry.queued + ' upcoming' : '');

function currentSelection(snapshot,view) {
  const {kind,focus,filter} = view;
  if (!focus) return null;
  if (focus.rarity) return snapshot.rarities.find(row => row.id === focus.rarity && row.kind === kind);
  const row = snapshot.dimensions.find(row => row.id === focus.id && row.kind === kind);
  return row?.counts.find(entry => entry.name === focus.name && filters[filter][1](entry));
}

function countBadge(entry) {
  return '<span class="live-roster-count-circle" data-live-roster-count="' + entry.released + '">' +
    entry.released + '</span>' + (entry.queued ? '<span class="live-roster-count-queued">+' +
      entry.queued + ' upcoming</span>' : '');
}

function categoryRow(state,row,view,selected,live) {
  const entries = row.counts.filter(filters[view.filter][1]).sort((a,b) =>
    order[a.status] - order[b.status] || a.released - b.released || a.queued - b.queued);
  if (!entries.length && (row.total || view.filter !== 'all')) return '';
  const current = row.total ? row.covered / row.total * 100 : 0;
  const future = row.total ? (row.projected - row.covered) / row.total * 100 : 0;
  return '<section class="roster-coverage-row" data-coverage-group="' + row.id +
    '" data-live-roster-dimension="' + row.id + '"><h4>' + names[row.id] +
    '<small>' + row.covered + ' / ' + row.total + '</small></h4>' +
    (row.total ? '<div class="roster-coverage-bar" aria-hidden="true"><i style="width:' + current +
      '%"></i><span style="width:' + future + '%"></span></div><div class="composition-values">' +
      entries.map(entry => {
        const gap = entry.status === 'gap';
        return '<button' + action('entry:'+row.id+':'+entry.index) + pressed(selected === entry) +
          ' data-live-roster-category="' + row.id + '" data-live-roster-value="' + esc(entry.name) +
          '" data-coverage-state="' + entry.status + '"' +
          (gap ? ' data-missing-category="' + esc(entry.name) + '"' : '') +
          ' aria-label="' + esc(entry.name + ', ' + (gap ? 'gap' : countLabel(entry,live))) + '">' +
          '<span>' + esc(frameworkIconLabel(state.framework,row.group,entry.name)) + '</span>' +
          '<span class="composition-numbers">' + countBadge(entry) +
          (gap ? '<small>Gap</small>' : '') + '</span></button>';
      }).join('') + '</div>' : '<p class="mu">No categories defined in the combat framework.</p>') +
    '</section>';
}

function draftCost(state,type) {
  return quoteRosterScope(state,type).cost +
    (state.ph === 3 && type === '5c' ? quoteRosterScope(state,'5w').cost : 0);
}

function canPlan(state,kind) {
  return !postProduction(state) && canCommissionForRelease(state,'roster') && canDevelopLive(state,kind);
}

function suggestion(state,snapshot,view,selected) {
  const {kind,focus} = view;
  const target = gapTargets(snapshot,kind,selected ? focus : null);
  if (!target) return '';
  if (target.needsUser) {
    return '<div class="composition-insight"><span>No characters use ' + esc(target.needsUser) +
      ' yet.</span><button class="bt"' + action('user') + '>View character gap</button></div>';
  }
  const rows = snapshot.dimensions.filter(row => row.kind === kind && target.fields[row.field]);
  const labels = rows.map(row => esc(frameworkIconLabel(state.framework,row.group,target.fields[row.field])));
  const controls = canPlan(state,kind) ? [4,5].map(rarity => {
    const type = rarity + (kind === 'character' ? 'c' : 'w');
    const cost = draftCost(state,type);
    const paired = state.ph === 3 && type === '5c';
    return '<button class="bt"' + action('draft:'+type) +
      (paired && !canDevelopLive(state,'signature') || projectCash(state) < cost ? ' disabled' : '') + ' aria-label="Review ' + rarity + '★ ' + kind +
      (paired ? ' and signature weapon' : '') + ' from ' + esc($f(cost)) + '">' +
      'Plan ' + rarity + '★ · ' + esc($f(cost)) + '+</button>';
  }).join('') : '';
  return '<div class="composition-insight"><div><small>' + (selected ? 'Suggested ' + kind : 'Next ' + kind) +
    (rows.length > 1 ? ' · ' + rows.length + ' gaps' : '') + '</small><b>' + labels.join(' · ') +
    '</b></div>' + (controls ? '<div class="composition-actions">' + controls + '</div>' : '') + '</div>';
}

function members(entry,live) {
  const stage = item => !item.done ? 0 : item.releasePending ? 1 : 2;
  const labels = ['In production','Awaiting release',live ? 'Released' : 'Ready'];
  const sorted = entry.members.slice().sort((a,b) => stage(a)-stage(b) || b.id-a.id);
  return '<div class="composition-members">' + sorted.map(item =>
    '<button type="button" onclick="rosterDetails(' + item.id + ')">' + itemArt(runtime.S,item) +
    '<span><strong>' + esc(item.n || 'Unnamed') + '</strong><small>' + item.t[0] + '★ · ' +
    labels[stage(item)] + '</small></span></button>').join('') + '</div>';
}

function inspector(state,snapshot,view,selected,live) {
  if (!selected) {
    if (view.filter === 'upcoming' || view.filter === 'covered') return '';
    return suggestion(state,snapshot,view,null);
  }
  const heading = view.focus.rarity ? selected.name : names[view.focus.id] + ' · ' + selected.name;
  return '<div class="composition-selection"><div><strong>' + esc(heading) +
    '</strong><button class="bt"' + action('close') + '>Close</button></div>' +
    (selected.members.length ? members(selected,live) : suggestion(state,snapshot,view,selected) ||
      '<span class="mu">No members yet.</span>') + '</div>';
}

function render(state,live) {
  const snapshot = liveRosterSnapshot(state), view = viewFor(state);
  const selected = currentSelection(snapshot,view);
  const dims = snapshot.dimensions.filter(row => row.kind === view.kind);
  const values = dims.flatMap(row => row.counts);
  const rows = values.length ? dims.map(row => categoryRow(state,row,view,selected,live)).join('') :
    '<p class="mu">No categories defined in the combat framework.</p>';
  const heading = '<div class="workspace-header"><h3>Roster composition</h3>' +
    '<div class="composition-forecast"><b>' + percent(snapshot.coverage) + ' coverage</b>' +
    (snapshot.projectedCoverage > snapshot.coverage ?
      '<span>→ ' + percent(snapshot.projectedCoverage) + ' with upcoming</span>' : '') + '</div></div>';
  const tabs = Object.entries(groups).map(([key,label]) => {
    const released = key === 'character' ? snapshot.releasedCharacters : snapshot.releasedWeapons;
    const queued = key === 'character' ? snapshot.queuedCharacters : snapshot.queuedWeapons;
    return '<button' + action('kind:'+key) + pressed(key === view.kind) +
      '><strong>' + label + '</strong><span>' + countLabel({released,queued},live) + '</span></button>';
  }).join('');
  const rarity = snapshot.rarities.filter(row => row.kind === view.kind).map(row =>
    '<button' + action('rarity:'+row.id) + pressed(row === selected) +
    ' data-live-roster-rarity="' + row.id + '" aria-label="' + row.name + ', ' + countLabel(row,live) +
    '"' + (!row.members.length ? ' disabled' : '') + '><b>' + row.rarity + '★</b>' + countBadge(row) + '</button>'
  ).join('');
  const filter = Object.entries(filters).map(([key,[label,match]]) =>
    '<button' + action('filter:'+key) + pressed(key === view.filter) +
    '>' + label + ' <b>' + values.filter(match).length + '</b></button>').join('');
  const empty = {gap:'All gaps are covered or already planned.',upcoming:'No upcoming work in this group.',
    covered:live ? 'No released categories yet.' : 'No categories ready yet.'};
  return heading + '<div class="composition-switches"><div class="roster-composition-stats" role="group" aria-label="Roster group">' + tabs +
    '</div><div class="composition-rarities" role="group" aria-label="Members by rarity">' + rarity + '</div></div>' +
    '<div class="composition-filters" role="group" aria-label="Filter categories">' + filter + '</div>' +
    '<div class="composition-inspector" aria-live="polite">' + inspector(state,snapshot,view,selected,live) +
    '</div><div class="composition-dimensions">' + (rows || '<p class="mu" role="status">' + empty[view.filter] + '</p>') +
    '</div><details class="roster-composition-details" data-detail-key="composition:' + (state.gameId || 1) + '">' +
    '<summary>Coverage effects</summary><div class="roster-composition-impact">' +
    '<span>Satisfaction <b>' + (snapshot.satisfactionDelta >= 0 ? '+' : '') + snapshot.satisfactionDelta.toFixed(2) +
    ' pts</b></span><span>Purchase interest <b>' + snapshot.demandMultiplier.toFixed(3) + '×</b></span></div>' +
    '<p class="mu">' + (live ? 'Released' : 'Ready') + ' characters and weapons count toward coverage. ' +
    'Each category group has equal weight. At 50% coverage the effect is neutral. ' +
    'The limits are ±3 satisfaction points and ±5% purchase interest. Upcoming work only affects the forecast.</p></details>';
}

function compositionCard(live) {
  const state = runtime.S;
  if (!state?.g) return '';
  const attributes = live ? 'class="c live-roster-composition" data-live-roster-composition="current" data-composition="live"' :
    'class="c roster-composition-card" data-composition="launch"';
  return '<section ' + attributes + '>' +
    render(state,live) + '</section>';
}

export const rosterCompositionCard = () => compositionCard(false);
export const liveRosterCompositionCard = () => compositionCard(true);

export function rosterCompositionAction(button) {
  const root = button.closest('[data-composition]'), state = runtime.S;
  if (!root?.isConnected || !state?.g || button.disabled) return;
  const live = root.dataset.composition === 'live';
  const [actionName,key,index] = button.dataset.compositionAction.split(':');
  const view = {...viewFor(state)};
  const snapshot = liveRosterSnapshot(state);
  const selected = currentSelection(snapshot,view);
  let focus = button.dataset.compositionAction;
  if (actionName === 'kind' && Object.hasOwn(groups,key)) {
    view.kind = key;
    view.filter = 'all';
    view.focus = null;
  } else if (actionName === 'filter' && Object.hasOwn(filters,key)) {
    view.filter = key;
    view.focus = null;
  } else if (actionName === 'entry' || actionName === 'rarity') {
    const entry = actionName === 'rarity' ?
      snapshot.rarities.find(row => row.kind === view.kind && row.id === key) :
      snapshot.dimensions.find(row => row.kind === view.kind && row.id === key)?.counts[Number(index)];
    if (!entry) return;
    view.focus = selected === entry ? null : actionName === 'rarity' ? {rarity:key} : {id:key,name:entry.name};
  } else if (actionName === 'close') {
    focus = view.focus?.rarity ? 'rarity:'+view.focus.rarity : 'entry:'+view.focus?.id+':'+selected?.index;
    view.focus = null;
  } else if (actionName === 'user' || actionName === 'draft') {
    const target = gapTargets(snapshot,view.kind,selected ? view.focus : null);
    if (actionName === 'user' && target?.needsUser) {
      view.kind = 'character';
      view.filter = 'gap';
      view.focus = {id:'character-types',name:target.needsUser};
      focus = 'kind:character';
    } else if (actionName === 'draft' && target?.fields &&
        snapshot.rarities.some(row => row.kind === view.kind && row.id === key) &&
        canPlan(state,view.kind) && projectCash(state) >= draftCost(state,key)) {
      return addItem(key,null,target.fields);
    } else return;
  } else return;
  views.set(state.g,view);
  const expanded = root.querySelector('details').open;
  root.innerHTML = render(state,live);
  root.querySelector('details').open = expanded;
  const next = Array.from(root.querySelectorAll('[data-composition-action]'))
    .find(node => node.dataset.compositionAction === focus);
  next?.focus({preventScroll:true});
  if (view.focus) root.querySelector('.composition-selection')?.scrollIntoView({block:'nearest'});
  else if (actionName === 'close') next?.scrollIntoView({block:'nearest'});
}
