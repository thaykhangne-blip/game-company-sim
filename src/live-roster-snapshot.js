import { rosterComposition } from './quality.js';

// Historical roster snapshot for Live Operations. Only released characters
// and weapons contribute to the primary counts. New commissions and members
// awaiting publication are counted separately, so future plans never inflate
// current roster coverage.
const RARITIES = Object.freeze([
  { id: '4c', name: '4★ Characters', kind: 'character', rarity: 4 },
  { id: '5c', name: '5★ Characters', kind: 'character', rarity: 5 },
  { id: '4w', name: '4★ Weapons', kind: 'weapon', rarity: 4 },
  { id: '5w', name: '5★ Weapons', kind: 'weapon', rarity: 5 }
]);
const DIMENSION_NAMES = Object.freeze({
  'character-roles': 'Character combat roles',
  'character-elements': 'Character elements',
  'character-types': 'Character weapon types',
  'weapon-functions': 'Weapon functions',
  'weapon-types': 'Weapon categories'
});
const ATTRIBUTE = Object.freeze({
  'character-roles': 'role',
  'character-elements': 'element',
  'character-types': 'type',
  'weapon-functions': 'role',
  'weapon-types': 'type'
});

function liveRosterSnapshot(state) {
  const composition = rosterComposition(state);
  const seen = new Set();
  const items = (Array.isArray(state?.items) ? state.items : []).filter(item => {
    if (!item || !Number.isSafeInteger(item.id) || item.id <= 0 ||
        !RARITIES.some(rarity => rarity.id === item.t) || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
  const released = items.filter(item => !!item.done && item.releasePending !== true);
  const queued = items.filter(item => !item.done || item.releasePending === true);
  const rarities = RARITIES.map(({ id,name,kind,rarity }) => ({
    id, name, kind, rarity,
    released: released.filter(item => item.t === id).length,
    queued: queued.filter(item => item.t === id).length
  }));
  const dimensions = composition.categories.map(category => {
    const field = ATTRIBUTE[category.id];
    const relevant = queued.filter(item =>
      item.t?.[1] === (category.kind === 'character' ? 'c' : 'w'));
    const counts = category.counts.map(entry => ({
      name:entry.name,
      released:entry.count,
      queued:relevant.filter(item => item[field] === entry.name).length
    }));
    return { id:category.id, name:DIMENSION_NAMES[category.id] || category.name,
      kind:category.kind, covered:category.covered, total:category.total, counts };
  });
  const gaps = dimensions.flatMap(dimension => dimension.counts.map(entry => ({
    dimension:dimension.name, kind:dimension.kind, name:entry.name,
    released:entry.released, queued:entry.queued
  }))).filter(entry => !entry.released)
    .sort((a,b) => a.queued - b.queued || a.dimension.localeCompare(b.dimension) ||
      a.name.localeCompare(b.name));
  return {
    releasedCharacters: composition.characters,
    releasedWeapons: composition.weapons,
    queuedCharacters: queued.filter(item => item.t.endsWith('c')).length,
    queuedWeapons: queued.filter(item => item.t.endsWith('w')).length,
    coverage: composition.coverage,
    rarities, dimensions, gaps
  };
}

export { liveRosterSnapshot };
