import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { BANNER_TYPES, bannerKind, bannerPool } from './banners.js';
import { bannerItemMarkup, bannerItemName } from './banner-labels.js';
import { financeBannerSales } from './finance-live-report.js';
import { characterPoster } from './banner-art.js';
import { itemArt } from './gacha-art.js';
import { uiIcon } from './ui-icons.js';

const sessions = new WeakMap();
const pageSize = 12;
const labels = { active:'Live', ended:'Ended', archived:'Archived' };
const tabs = [['all','All'],['active','Live'],['ended','Past']];
const orders = [['smart','Live first'],['recent','Newest'],['sales','Top sales'],['name','A–Z']];
const normalize = text => String(text || '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const recent = (a,b) => (b.banner?.s || 0) - (a.banner?.s || 0) || b.id - a.id;
const sortBy = {
  smart:(a,b) => Number(b.live) - Number(a.live) || recent(a,b),
  recent,
  sales:(a,b) => b.revenue - a.revenue || recent(a,b),
  name:(a,b) => a.name.localeCompare(b.name) || recent(a,b)
};
function sessionFor(state) {
  if (!sessions.has(state.g)) sessions.set(state.g, {
    query:'', status:'all', kind:'', reruns:false, sort:'smart', limit:pageSize, open:null
  });
  return sessions.get(state.g);
}

// Use Finance's recorded totals, including sales-only history. Never substitute
// the current permanent pool for a missing historical lineup.
function releases(state, view) {
  const saved = new Map(state.bans?.map(banner => [banner.id, banner]));
  const query = normalize(view.query);
  return financeBannerSales(state).rows.flatMap(row => {
    if (!Object.hasOwn(labels,row.status)) return [];
    const banner = saved.get(row.id);
    const kind = banner ? bannerKind(state,banner) : row.kind;
    if (view.kind && view.kind !== kind) return [];
    const pool = banner ? bannerPool(state,banner).filter(item => !item.releasePending) : [];
    const name = banner?.name || (banner ? 'Banner #' + row.id : row.name);
    if (query && !normalize(name).includes(query) &&
        !pool.some(item => normalize(bannerItemName(state,item)).includes(query))) return [];
    const lead = kind === 'limited' ? pool.find(item => item.t === '5c') :
      kind === 'weapon' ? pool.find(item => item.t === '5w') : null;
    return [{ ...row, name, kind, banner, pool, lead, live:row.status === 'active' }];
  });
}

function period(row) {
  const {banner} = row;
  if (!banner) return '—';
  if (row.kind === 'standard') return 'Since W' + banner.s;
  return 'W' + banner.s + (banner.w > 1 ? '–' + (banner.s + banner.w - 1) : '');
}

function cover(state,row) {
  const item = row.lead || row.pool[0];
  if (!item) return '<span class="archive-fallback">' + uiIcon('banners') + '</span>';
  if (row.lead && row.kind === 'limited') return '<span class="banner-key-art">' + itemArt(state,item) + '</span>';
  return itemArt(state,item);
}

function lineup(state,row) {
  const {pool,lead} = row;
  if (!pool.length) return '<span class="mu">No recorded lineup</span>';
  const others = lead ? pool.filter(item => item !== lead) : pool;
  const limit = lead ? 3 : 4;
  const icons = others.slice(0,limit).map(item => {
    const name = bannerItemName(state,item);
    return '<span role="img" aria-label="' + esc(name) + '">' + itemArt(state,item,{title:name}) + '</span>';
  }).join('');
  return (lead ? '<span class="archive-featured">' + bannerItemMarkup(state,lead) + '</span>' : '') +
    (icons ? '<div class="archive-faces">' + icons +
      (others.length > limit ? '<span>+' + (others.length - limit) + '</span>' : '') + '</div>' : '');
}

function detail(state,row) {
  const {pool,lead,banner,kind} = row;
  const poster = kind === 'limited' && banner ? characterPoster(state,banner,pool) :
    kind === 'weapon' && lead ? '<div class="archive-weapon">' + itemArt(state,lead) +
      '<div><span class="banner-stars">★★★★★</span><strong>' + esc(lead.n) +
      '</strong><span>' + esc([lead.type,lead.role].filter(Boolean).join(' · ')) + '</span></div></div>' : '';
  return '<tr class="archive-detail"><td colspan="4">' + poster +
    '<div class="archive-members">' + pool.map(item =>
      '<button type="button" data-gallery-key="member:' + item.id + '" onclick="rosterDetails(' + item.id + ',this)">' +
      itemArt(state,item) + '<span><small>' + item.t[0] + '★</small> ' + bannerItemMarkup(state,item) +
      '</span>' + uiIcon('right') + '</button>').join('') + '</div></td></tr>';
}

function tableRow(state,row,view,max) {
  const type = BANNER_TYPES.find(entry => entry.id === row.kind);
  const opened = view.open === row.id && row.pool.length > 0;
  const title = '<span class="archive-cover">' + cover(state,row) + '</span>' +
    '<span class="archive-name"><small>' + esc(type?.name || 'Banner') +
    (row.rerun ? ' <span class="archive-rerun">↻ Rerun</span>' : '') +
    '</small><strong>' + esc(row.name) + '</strong></span>';
  const sales = max ? 100 * row.revenue / max : 0;
  return '<tbody class="archive-banner" data-released-banner="' + row.id + '"><tr class="archive-run">' +
    '<th scope="row">' + (row.pool.length ? '<button class="archive-toggle" type="button" data-gallery-key="run:' +
      row.id + '" onclick="releasedBannerAction(this)" aria-expanded="' + opened + '">' +
      title + uiIcon('right') + '</button>' : '<div class="archive-toggle">' + title + '</div>') + '</th>' +
    '<td class="archive-lineup">' + lineup(state,row) + '</td>' +
    '<td class="archive-period"><span class="banner-status banner-status-' + row.status + '">' +
    labels[row.status] + '</span><span>' + period(row) + '</span></td>' +
    '<td class="archive-sales"><span class="archive-mobile-label">Lifetime sales</span><strong>' + $f(row.revenue) +
    '</strong><span class="archive-track" aria-hidden="true"><i style="width:' + sales.toFixed(2) +
    '%"></i></span>' + (row.live ? '<small>' + $f(row.today) + ' today</small>' : '') +
    '</td></tr>' + (opened ? detail(state,row) : '') + '</tbody>';
}

function results(state,view) {
  const matches = releases(state,view);
  const runs = view.reruns ? matches.filter(row => row.rerun) : matches;
  const live = runs.filter(row => row.live).length;
  const counts = { all:runs.length, active:live, ended:runs.length - live };
  const rows = runs.filter(row => view.status === 'all' || row.live === (view.status === 'active'));
  rows.sort(sortBy[view.sort]);
  const shown = rows.slice(0,view.limit);
  const max = rows.reduce((value,row) => Math.max(value,row.revenue),0);
  const header = '<div class="archive-tabs"><div class="collection-switch" role="tablist" aria-label="Banner runs">' +
    tabs.map(([id,name]) => '<button type="button" role="tab" id="runs-' + id + '" data-gallery-key="tab:' + id +
      '" aria-controls="banner-run-panel" aria-selected="' + (view.status === id) + '" tabindex="' +
      (view.status === id ? 0 : -1) + '" onclick="releasedBannerAction(this)" onkeydown="releasedBannerAction(this,event)">' +
      name + ' <b>' + counts[id] + '</b></button>').join('') + '</div>' +
    '<button type="button" data-gallery-key="reruns" aria-pressed="' + view.reruns +
    '" onclick="releasedBannerAction(this)">↻ Reruns</button></div>';
  const filtered = view.query || view.kind || view.reruns || view.status !== 'all';
  const content = !rows.length ? '<p class="collection-empty">' + (filtered ?
    'No banners match these filters. <button type="button" class="bt" data-gallery-key="clear" onclick="releasedBannerAction(this)">Clear filters</button>' :
    'Your banners will appear here when they go live.') + '</p>' :
    '<div class="archive-summary"><span role="status">' + shown.length + ' of ' + rows.length +
    (rows.length === 1 ? ' banner' : ' banners') + '</span><span>Lifetime sales <b>' +
    $f(rows.reduce((sum,row) => sum + row.revenue,0)) + '</b></span></div>' +
    '<table class="archive-table" aria-label="Released banner performance"><thead><tr>' +
    '<th scope="col">Banner</th><th scope="col">Lineup</th><th scope="col">Run</th>' +
    '<th scope="col">Lifetime sales</th></tr></thead>' +
    shown.map(row => tableRow(state,row,view,max)).join('') + '</table>' +
    (rows.length > shown.length ?
      '<button type="button" class="bt collection-more" data-gallery-key="more" onclick="releasedBannerAction(this)">Show ' +
      Math.min(pageSize,rows.length - shown.length) + ' more</button>' : '');
  return header + '<div role="tabpanel" id="banner-run-panel" aria-labelledby="runs-' + view.status + '">' + content + '</div>';
}

export function releasedBanners(state) {
  const view = sessionFor(state);
  const filter = (key,label,options) => '<select aria-label="' + label + '" data-gallery-key="' + key +
    '" onchange="releasedBannerAction(this)">' + options.map(([value,text]) =>
      '<option value="' + value + '"' + (view[key] === value ? ' selected' : '') + '>' + esc(text) + '</option>'
    ).join('') + '</select>';
  return '<section class="c released-collection" id="released-banners" aria-labelledby="archive-heading">' +
    '<div class="workspace-header"><h3 id="archive-heading">Released banners</h3></div>' +
    '<div class="collection-browser"><div class="collection-toolbar">' +
    '<input type="search" placeholder="Search banners, characters or weapons" aria-label="Search released banners" ' +
    'data-gallery-key="query" value="' + esc(view.query) + '" oninput="releasedBannerAction(this)">' +
    filter('kind','Banner type',[['','All types'],...BANNER_TYPES.map(type => [type.id,type.name])]) +
    filter('sort','Sort banners',orders) +
    '</div><div class="collection-results">' + results(state,view) + '</div></div></section>';
}

export function releasedBannerAction(sender,event) {
  const state = runtime.S, root = document.querySelector('#released-banners');
  if (state?.ph !== 3 || !root?.contains(sender)) return;
  const view = sessionFor(state), key = sender.dataset.galleryKey;
  const previous = view.limit;
  let focus;
  if (key === 'more') view.limit += pageSize;
  else if (key.startsWith('run:')) {
    const id = Number(key.slice(4));
    view.open = view.open === id ? null : id;
    focus = key;
  } else {
    if (key.startsWith('tab:')) {
      let index = tabs.findIndex(([id]) => id === key.slice(4));
      if (index < 0) return;
      if (event) {
        if (event.key === 'Home') index = 0;
        else if (event.key === 'End') index = tabs.length - 1;
        else if (event.key === 'ArrowRight') index = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') index = (index + tabs.length - 1) % tabs.length;
        else return;
        event.preventDefault();
      }
      view.status = tabs[index][0];
      focus = 'tab:' + view.status;
    } else if (key === 'reruns') {
      view.reruns = !view.reruns;
      focus = key;
    } else if (key === 'clear') {
      Object.assign(view,{query:'',kind:'',status:'all',reruns:false});
      for (const field of ['query','kind']) root.querySelector('[data-gallery-key="' + field + '"]').value = '';
      focus = 'query';
    } else if (key === 'query' || key === 'kind' || (key === 'sort' && Object.hasOwn(sortBy,sender.value))) {
      view[key] = sender.value;
    } else return;
    view.limit = pageSize;
    view.open = null;
  }
  root.querySelector('.collection-results').innerHTML = results(state,view);
  if (key === 'more') root.querySelectorAll('.archive-run .archive-toggle')[previous]?.focus();
  if (focus) root.querySelector('[data-gallery-key="' + focus + '"]')?.focus?.({preventScroll:true});
}
