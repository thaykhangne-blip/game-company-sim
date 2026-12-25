import { itemArt } from './gacha-art.js';
import { characterBannerTierLabel } from './character-banner-tier.js';
import { esc } from './utils.js';

function portrait(state, item) {
  return itemArt(state, item, { title: (item.n || 'Roster member') + ' · ' + characterBannerTierLabel(item) });
}

// Choose by rarity, never by pool position. Only the editor reserves empty slots.
// Old releases can have just one character or an incomplete pool.
export function characterPoster(state, banner, pool, { editing = false, compact = false, caption = '', controls = '' } = {}) {
  if (banner.kind && banner.kind !== 'limited') return '';
  const lead = pool.find(item => item.t === '5c');
  if (!lead && !editing) return '';
  const supports = pool.filter(item => item.t === '4c').slice(0, 3);
  const keyArt = '<span class="banner-key-art">' +
    (lead ? portrait(state, lead) : '<span class="banner-art-slot">5★</span>') + '</span>';
  if (compact) {
    return '<span class="banner-mini" aria-hidden="true">' + keyArt +
      supports.map(item => portrait(state, item)).join('') + '</span>';
  }
  const title = String(banner.name || '').trim();
  const supportingCast = Array.from({ length: editing ? 3 : supports.length }, (_, i) => {
    const item = supports[i];
    return '<span class="banner-companion">' + (item ?
      portrait(state, item) + '<span class="banner-stars" aria-label="4 stars">★★★★</span>' +
      '<span class="banner-companion-name" title="' + esc(item.n) + '">' + esc(item.n) + '</span>' :
      '<span class="banner-art-slot">4★</span>') + '</span>';
  }).join('');
  return '<div class="banner-poster"><div class="banner-scene">' + keyArt +
    '<div class="banner-billing">' +
    '<span class="banner-edition">' + esc(caption || (banner.rerun ? 'Limited · Rerun' : 'Limited character')) + '</span>' +
    (title ? '<span class="banner-event-title">' + esc(title) + '</span>' : '') +
    (lead ? '<span class="banner-stars" aria-label="5 stars">★★★★★</span>' +
      '<span class="banner-draft-featured">' + esc(lead.n) + '</span>' :
      '<span class="banner-draft-featured">Choose a five-star</span>') +
    controls + '</div>' +
    (supportingCast ? '<div class="banner-cast">' + supportingCast + '</div>' : '') +
    '</div></div>';
}
