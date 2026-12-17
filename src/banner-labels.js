// Resolve saved roster IDs at display time, so edits and reruns use the current
// pairing. Banner titles, roster names and sales records stay independent.
import { signatureWeaponTarget } from './signature-weapons.js';
import { esc } from './utils.js';

function signatureTag(state, item) {
  const hero = signatureWeaponTarget(state, item);
  return hero?.n ? "(" + hero.n + "'s signature)" : '';
}

// Native select options and accessible labels require plain text.
function bannerItemName(state, item) {
  if (!item?.n) return '';
  const tag = signatureTag(state, item);
  return tag ? item.n + ' ' + tag : item.n;
}

function bannerItemMarkup(state, item) {
  if (!item?.n) return '';
  const tag = signatureTag(state, item);
  return esc(item.n) + (tag ? ' <span class="banner-signature-tag">' + esc(tag) + '</span>' : '');
}

function displayBannerName(state, banner, fallback) {
  const name = banner.name || fallback || 'Banner #' + banner.id;
  if (!['limited', 'weapon'].includes(banner.kind)) return name;
  const kind = banner.kind === 'weapon' ? 'w' : 'c';
  const ids = [banner.item, ...(Array.isArray(banner.pool) ? banner.pool : [])];
  const featured = ids.map(id => state?.items?.find(item => item?.id === id))
    .find(item => item?.t?.[1] === kind);
  const itemName = featured?.n?.trim();
  if (!itemName) return name;
  if (!name.toLowerCase().includes(itemName.toLowerCase()))
    return name + ' · ' + bannerItemName(state, featured);
  const tag = signatureTag(state, featured);
  return tag && !name.includes(tag) ? name + ' ' + tag : name;
}

export { bannerItemName, bannerItemMarkup, displayBannerName };
