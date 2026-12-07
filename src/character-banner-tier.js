// Character banner identity is separate from rarity and combat role.
// Older saves had no classification: treat their characters as Standard.
// Weapons do not carry this identity, even when paired with a character.
const CHARACTER_BANNER_TIERS = Object.freeze([
  { id: 'standard', label: 'Standard', description: 'A regular roster character; ideal for permanent and beginner pools.' },
  { id: 'limited', label: 'Limited', description: 'A featured character intended for a time-limited banner.' },
  { id: 'special', label: 'Special', description: 'An Archon-level marquee character suited to major limited banners.' }
]);
const validCharacterBannerTier = value =>
  CHARACTER_BANNER_TIERS.some(tier => tier.id === value);
const characterBannerTier = item => item?.t?.[1] === 'c' ?
  (validCharacterBannerTier(item.bannerTier) ? item.bannerTier : 'standard') : null;
const characterBannerTierInfo = item =>
  CHARACTER_BANNER_TIERS.find(tier => tier.id === characterBannerTier(item)) || null;
const characterBannerTierLabel = item => {
  const tier = characterBannerTierInfo(item);
  return tier ? tier.label + (tier.id === 'special' ? ' (Archon-tier)' : '') : '';
};
const characterBannerTierBadge = item => {
  const tier = characterBannerTierInfo(item);
  return tier ? '<span class="character-banner-tier is-' + tier.id +
    '" title="' + tier.description + '">' +
    (tier.id === 'special' ? '✦ ' : '') + tier.label + '</span>' : '';
};
export { CHARACTER_BANNER_TIERS, validCharacterBannerTier, characterBannerTier,
  characterBannerTierInfo, characterBannerTierLabel, characterBannerTierBadge };
