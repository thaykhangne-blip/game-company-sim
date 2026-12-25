import { characterBannerTierLabel } from './character-banner-tier.js';

export const collectionPageSize = 36;
export const collectionDefaults = Object.freeze({
  query:'', rarity:'', element:'', type:'', role:'', tier:'', signature:'',
  group:'smart', sort:'newest', limit:collectionPageSize
});
const normalize = text => String(text || '').toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu,'').replace(/đ/g,'d').trim();
const byName = new Intl.Collator(undefined,{numeric:true,sensitivity:'base'}).compare;
const isMember = item => Number.isSafeInteger(item?.id) && item.id > 0 &&
  ['4c','5c','4w','5w'].includes(item.t);
const released = item => !!item.done && !item.releasePending;

// A launch member may have no release metadata. Never infer a version from
// an item's ID, a commission plan, or its position in a sorted collection.
function releasesByItem(state) {
  const releases = new Map();
  for (const release of state.releases || []) {
    if (['character','weapon'].includes(release.type) && release.itemId)
      releases.set(release.itemId,release);
    for (const key of release.contentKeys || []) {
      if (/^r:\d+$/.test(key)) releases.set(Number(key.slice(2)),release);
    }
  }
  return releases;
}

export function releasedRosterIndex(state) {
  const releases = releasesByItem(state);
  const entries = new Map(), characters = [], weapons = [];
  for (const item of state.items || []) {
    if (!isMember(item) || !released(item) || entries.has(item.id)) continue;
    const character = item.t.endsWith('c');
    const release = releases.get(item.id);
    const week = release?.week || item.releasedWeek || 0;
    const version = release?.version ? 'v'+release.version : week ? 'Week '+week : '';
    const tier = character ? characterBannerTierLabel(item) : item.weaponTier === 'limited' ? 'Limited' : 'Standard';
    const entry = { item, character, week, version, tier, rarity:item.t[0], links:[], pending:0 };
    entries.set(item.id,entry);
    (character ? characters : weapons).push(entry);
  }
  // Match by the persisted owner ID, never by name, type or rarity. Older
  // rosters can have several different weapons for a single character.
  for (const item of state.items || []) {
    if (!isMember(item) || !item.t.endsWith('w')) continue;
    const owner = entries.get(item.signatureCharacterId);
    if (!owner?.character) continue;
    const weapon = entries.get(item.id);
    if (!released(item)) { owner.pending++; continue; }
    if (weapon?.item !== item) continue;
    owner.links.push(item);
    weapon.links.push(owner.item);
  }
  return { entries,characters,weapons };
}

const newest = (a,b) => b.week-a.week || b.item.id-a.item.id;
const sorts = {
  newest,
  name:(a,b) => byName(a.item.n,b.item.n) || newest(a,b),
  power:(a,b) => (b.item.pw ?? -1) - (a.item.pw ?? -1) || newest(a,b)
};

function matches(entry,view,words) {
  const {item,tier,rarity,links,version} = entry;
  if (view.rarity && view.rarity !== rarity || view.tier && view.tier !== tier ||
      view.element && view.element !== item.element || view.type && view.type !== item.type ||
      view.role && view.role !== item.role || view.signature && (view.signature === 'paired') !== !!links.length)
    return false;
  if (!words.length) return true;
  const text = normalize([item.n,item.baseCharacterName,item.element,item.type,item.role,
    tier,rarity+'★',version,...links.map(link => link.n)].join(' '));
  return words.every(word => text.includes(word));
}

function groupOf(entry,group,latest) {
  const {item,tier,rarity,version,week} = entry;
  switch (group) {
    case 'none': return ['',0];
    case 'rarity': return [rarity+'★',-Number(rarity)];
    case 'tier': return [tier,0];
    case 'release': return [version || 'Earlier roster',-week];
    case 'element': case 'type': case 'role': return [item[group] || 'Unspecified',0];
    default:
      if (latest && week === latest) return ['Latest additions · '+(version || 'Week '+week),0];
      if (rarity === '5' && tier !== 'Standard') return ['5★ Featured',1];
      return rarity === '5' ? ['5★ Standard',2] : ['4★',3];
  }
}

// Determine the newest cohort before filtering. Searches should not
// promote an older match to "Latest additions" or duplicate a member.
export function releasedGroups(entries,options = {}) {
  const view = {...collectionDefaults,...options};
  const latest = entries.reduce((max,entry) => Math.max(max,entry.week),0);
  const words = normalize(view.query).split(/\s+/).filter(Boolean);
  const groups = new Map();
  let count = 0;
  for (const entry of entries) {
    if (!matches(entry,view,words)) continue;
    const [name,rank] = groupOf(entry,view.group,latest);
    if (!groups.has(name)) groups.set(name,{name,rank,entries:[]});
    groups.get(name).entries.push(entry);
    count++;
  }
  const ordered = [...groups.values()].sort((a,b) => a.rank-b.rank || byName(a.name,b.name));
  let left = view.limit;
  const visible = [];
  for (const group of ordered) {
    if (left <= 0) break;
    group.entries.sort(sorts[view.sort] || newest);
    const page = group.entries.slice(0,left);
    visible.push({name:group.name,total:group.entries.length,entries:page});
    left -= page.length;
  }
  return {groups:visible,count,shown:Math.min(count,view.limit)};
}
