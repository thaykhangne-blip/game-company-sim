import { rosterComposition } from './quality.js';

// Shared composition view for launch and updates. Only available characters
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
const ATTRIBUTES = {
  'character-roles': ['roles','role'],
  'character-elements': ['elements','element'],
  'character-types': ['types','type'],
  'weapon-functions': ['functions','role'],
  'weapon-types': ['types','type']
};

function liveRosterSnapshot(state) {
  const composition = rosterComposition(state);
  const seen = new Set();
  const items = (Array.isArray(state?.items) ? state.items : []).filter(item => {
    if (!item || !Number.isSafeInteger(item.id) || item.id <= 0 ||
        !RARITIES.some(rarity => rarity.id === item.t) || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
  const queued = items.filter(item => !item.done || item.releasePending === true);
  const summarize = members => {
    const released = members.filter(item => item.done && item.releasePending !== true).length;
    return { released, queued:members.length-released, members };
  };
  const rarities = RARITIES.map(rarity => ({
    ...rarity, ...summarize(items.filter(item => item.t === rarity.id))
  }));
  const dimensions = composition.categories.map(category => {
    const [group,field] = ATTRIBUTES[category.id];
    const byValue = new Map();
    const suffix = category.kind === 'character' ? 'c' : 'w';
    for (const item of items) {
      if (!item.t.endsWith(suffix)) continue;
      const value = item[field];
      if (!byValue.has(value)) byValue.set(value,[]);
      byValue.get(value).push(item);
    }
    const counts = category.counts.map(({name},index) => {
      const entry = summarize(byValue.get(name) || []);
      const status = entry.released ? 'covered' : entry.queued ? 'planned' : 'gap';
      return { name,index,status,...entry };
    });
    const projected = counts.filter(entry => entry.status !== 'gap').length;
    return { id:category.id, name:DIMENSION_NAMES[category.id] || category.name,
      group,field,kind:category.kind, covered:category.covered, total:category.total, projected, counts };
  });
  // Use the same equal weight per defined dimension as rosterComposition.
  // Projected coverage is for display only and never feeds the simulation.
  const defined = dimensions.filter(row => row.total);
  const projectedCoverage = defined.length ?
    defined.reduce((sum,row) => sum + row.projected / row.total,0) / defined.length : null;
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
    coverage: composition.coverage, projectedCoverage,
    satisfactionDelta:composition.satisfactionDelta, demandMultiplier:composition.demandMultiplier,
    rarities, dimensions, gaps
  };
}

// Combine at most one open gap per field. A sword and a sword user are
// separate kinds of coverage. Prefer a pairing that has a real counterpart.
function gapTargets(snapshot,kind,selected = null) {
  const rows = snapshot.dimensions.filter(row => row.kind === kind);
  if (!rows.length || rows.some(row => !row.total)) return null;
  const other = snapshot.dimensions.find(row => row.kind !== kind && row.field === 'type');
  const partners = new Map(other.counts.map(entry => [entry.name,entry.released + entry.queued]));
  const fields = {};
  let needsUser = null;
  for (const row of rows) {
    const open = row.counts.filter(entry => entry.status === 'gap');
    if (row.field === 'type') open.sort((a,b) => partners.get(b.name) - partners.get(a.name));
    const pick = row.id === selected?.id ? open.find(entry => entry.name === selected.name) : open[0];
    if (!pick) continue;
    if (kind === 'weapon' && row.field === 'type' && !partners.get(pick.name)) {
      needsUser = pick.name;
      continue;
    }
    fields[row.field] = pick.name;
  }
  if (kind === 'weapon' && (needsUser || fields.role) && ![...partners.values()].some(Boolean))
    return {needsUser: needsUser || other.counts[0].name};
  if (needsUser && (selected?.id === 'weapon-types' || !Object.keys(fields).length)) return { needsUser };
  return Object.keys(fields).length ? { fields } : null;
}

export { liveRosterSnapshot, gapTargets };
