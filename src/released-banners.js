import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { BANNER_TYPES, bannerKind, bannerPool } from './banners.js';
import { bannerItemMarkup, bannerItemName } from './banner-labels.js';
import { financeBannerSales } from './finance-live-report.js';
import { characterPoster } from './banner-art.js';
import { itemArt } from './gacha-art.js';

const sessions = new WeakMap();
const pageSize = 12;
const labels = { active: 'Live', ended: 'Ended', archived: 'Archived' };
const normalize = text => String(text || '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();

function sessionFor(state) {
  if (!sessions.has(state.g)) sessions.set(state.g, { query:'', status:'', kind:'', limit:pageSize });
  return sessions.get(state.g);
}

// Use Finance's status and lifetime totals, including older sales-only records.
// A draft or an unpublished plan never belongs in the released collection.
function releases(state, view) {
  const saved = new Map(state.bans?.map(banner => [banner.id, banner]));
  const query = normalize(view.query);
  return financeBannerSales(state).rows.flatMap(row => {
    if (!Object.hasOwn(labels,row.status)) return [];
    const live = row.status === 'active';
    if (view.status && (view.status === 'active') !== live) return [];
    const banner = saved.get(row.id);
    const kind = banner ? bannerKind(state,banner) : row.kind;
    if (view.kind && (view.kind === 'rerun' ? !row.rerun : view.kind !== kind)) return [];
    const pool = banner ? bannerPool(state,banner).filter(item => !item.releasePending) : [];
    const name = banner?.name || (banner ? 'Banner #' + row.id : row.name);
    if (query && !normalize(name).includes(query) &&
        !pool.some(item => normalize(bannerItemName(state,item)).includes(query))) return [];
    return [{ ...row, name, kind, banner, pool, live }];
  }).sort((a,b) => Number(b.live) - Number(a.live) ||
    (b.banner?.s || 0) - (a.banner?.s || 0) || b.id - a.id);
}

function lineup(state, pool) {
  const members = items => items.map(item => '<span>' + itemArt(state,item) +
    '<span>' + bannerItemMarkup(state,item) + '</span></span>').join('');
  return '<div class="archive-members">' + members(pool.slice(0,4)) +
    (pool.length > 4 ? '<details><summary>+' + (pool.length - 4) + ' more</summary>' +
      members(pool.slice(4)) + '</details>' : '') + '</div>';
}

function card(state, row) {
  const { banner, kind, pool } = row;
  const type = BANNER_TYPES.find(type => type.id === kind);
  const caption = (type?.name || 'Banner') + (row.rerun ? ' · Rerun' : '');
  const schedule = !banner ? '' : type?.persistent ? 'Since week ' + banner.s :
    banner.w === 1 ? 'Week ' + banner.s : 'Weeks ' + banner.s + '–' + (banner.s + banner.w - 1);
  const poster = kind === 'limited' && banner && characterPoster(state, banner, pool, { caption });
  return '<article class="archive-banner" data-released-banner="' + row.id + '" tabindex="-1">' +
    '<div class="archive-meta"><span class="banner-status banner-status-' + row.status + '">' +
    labels[row.status] + '</span><span>' + schedule + '</span></div>' +
    (poster || '<div class="archive-identity"><span class="mu">' + esc(caption) + '</span><h4>' +
      esc(row.name) + '</h4></div>' + lineup(state,pool)) +
    '<div class="archive-meta"><span>Lifetime sales</span><b>' + $f(row.revenue) + '</b></div></article>';
}

function results(state, view) {
  const rows = releases(state,view);
  const shown = rows.slice(0,view.limit);
  if (!rows.length) return '<p class="collection-empty">' + (view.query || view.status || view.kind ?
    'No banners match these filters.' : 'Your banners will appear here when they go live.') + '</p>';
  return '<p class="collection-count" role="status">' + shown.length + ' of ' + rows.length +
    (rows.length === 1 ? ' banner' : ' banners') + '</p><div class="archive-grid">' + shown.map(row => card(state,row)).join('') +
    '</div>' + (rows.length > shown.length ?
      '<button type="button" class="bt collection-more" data-gallery-key="more" onclick="releasedBannerAction(this)">Show ' +
      Math.min(pageSize,rows.length - shown.length) + ' more</button>' : '');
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
    filter('status','Banner status',[['','All runs'],['active','Live'],['ended','Past']]) +
    filter('kind','Banner type',[['','All types'],...BANNER_TYPES.map(type => [type.id,type.name]),['rerun','Reruns']]) +
    '</div><div class="collection-results">' + results(state,view) + '</div></div></section>';
}

export function releasedBannerAction(sender) {
  const state = runtime.S, root = document.querySelector('#released-banners');
  if (state?.ph !== 3 || !root?.contains(sender)) return;
  const view = sessionFor(state), key = sender.dataset.galleryKey;
  const previous = view.limit;
  if (key === 'more') view.limit += pageSize;
  else if (['query','kind','status'].includes(key)) {
    view[key] = sender.value;
    view.limit = pageSize;
  } else return;
  root.querySelector('.collection-results').innerHTML = results(state,view);
  if (key === 'more') root.querySelectorAll('.archive-banner')[previous]?.focus();
}
