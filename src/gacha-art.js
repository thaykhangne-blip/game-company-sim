import { GAME_THEMES } from './game-concept.js';
import { esc } from './utils.js';

// Use the same world in the theme picker and the project's cover. Until the
// studio chooses a setting, the original office artwork represents the title.
export function worldArt(theme) {
  const world = GAME_THEMES.some(option => option.id === theme) ? theme : 'studio';
  return '<span class="world-art" data-world-art="' + world + '" aria-hidden="true"></span>';
}

// Frames are numbered left to right, then top to bottom. A custom equipment
// type keeps its own framework icon and uses the neutral crystal artwork.
const equipment = new Map([
  ['sword',0], ['blade',0], ['katana',0],
  ['claymore',1], ['greatsword',1], ['broadblade',1],
  ['bow',2], ['longbow',2], ['polearm',3], ['spear',3], ['lance',3],
  ['catalyst',4], ['tome',4], ['book',4], ['grimoire',4],
  ['gauntlets',6], ['gauntlet',6], ['fists',6],
  ['pistols',7], ['pistol',7], ['gun',7], ['guns',7],
  ['staff',8], ['wand',8], ['scepter',8]
]);

const positive = value => Number.isSafeInteger(value) && value > 0;
function portraitIndex(state, item) {
  // Permanent IDs survive roster sorting, name edits, reruns and imports.
  // Offset each title and vary the second cycle for heroes created in pairs
  // with signature weapons. Alternate versions keep the original face.
  const id = positive(item.baseCharacterId) ? item.baseCharacterId : item.id;
  const index = positive(id) ? id - 1 : 0;
  const game = positive(state?.gameId) ? state.gameId - 1 : 0;
  return (index % 16 + Math.floor(index / 16) % 16 * 7 + game % 16 * 5) % 16;
}

// Cosmetic keys only. Resolve imports against known local sheets before using
// them in markup. A game's setting never limits which pack can be selected.
export const portraitPacks = [{ id:'classic', name:'Classic' }, ...GAME_THEMES];
export const portraitsPerPack = 16;
const portraitIds = new Set(portraitPacks.flatMap(pack =>
  Array.from({length:portraitsPerPack}, (_,i) => pack.id + ':' + i)));
export const validPortrait = key => portraitIds.has(key);

export function characterPortrait(state,item) {
  if (validPortrait(item.portraitId)) return item.portraitId;
  if (positive(item.baseCharacterId)) {
    const base = state?.items?.find(hero => hero.id === item.baseCharacterId);
    if (validPortrait(base?.portraitId)) return base.portraitId;
  }
  return 'classic:' + portraitIndex(state,item);
}

// Only the original armory uses a 3×3 grid. All themed weapon sheets have
// matching positions so switching collections never changes the weapon type.
export const weaponDesigns = ['Sword','Greatsword','Bow','Spear','Tome','Core','Gauntlet','Twin pistols',
  'Staff','Katana','Hammer','Scythe','Dagger','Chakram','Axe','Crossbow'];
export const weaponPackSize = pack => pack === 'classic' ? 9 : weaponDesigns.length;
const weaponIds = new Set(portraitPacks.flatMap(pack =>
  Array.from({length:weaponPackSize(pack.id)}, (_,i) => pack.id + ':' + i)));
export const validWeaponArt = key => weaponIds.has(key);

export function weaponArtwork(item) {
  if (validWeaponArt(item.weaponArtId)) return item.weaponArtId;
  return 'classic:' + (equipment.get(String(item.type || '').trim().toLowerCase()) ?? 5);
}

export function itemArt(state, item, { icon, title } = {}) {
  if (!item || !['4c','5c','4w','5w'].includes(item.t)) return '';
  const weapon = item.t.endsWith('w');
  const [pack,index] = (weapon ? weaponArtwork(item) : characterPortrait(state,item)).split(':');
  const sheet = pack !== 'classic' ? ' data-art-pack="' + pack + '"' : '';
  const frame = Number(index);
  const size = weapon && pack === 'classic' ? 3 : 4;
  // Inset the source rectangle slightly to avoid neighboring pixels at
  // fractional device scales. Coordinates are numeric, never player input.
  const pos = i => ((i + .015) / (size - .97) * 100).toFixed(4) + '%';
  return '<i class="item-art ' + (weapon ? 'art-weapon' : 'art-hero') + ' art-r' + item.t[0] +
    '"' + sheet + ' aria-hidden="true"' + (title ? ' title="' + esc(title) + '"' : '') +
    ' style="--art-x:' + pos(frame % size) + ';--art-y:' + pos(Math.floor(frame / size)) + '">' +
    (icon ? '<span class="art-glyph">' + esc(icon) + '</span>' : '') + '</i>';
}
