// The launch brief counts five-stars. The starter pool also needs accessible
// four-stars. Count paid work immediately, even before it passes QA.
import { launchRosterTier, REQUIRED_FIVE_STAR_CHARACTERS, REQUIRED_FOUR_STAR_CHARACTERS } from './launch-roster.js';
import { frameworkEntryOptions, validFrameworkEntries } from './roster-framework-entries.js';
import { rosterRandom } from './manager-roster-blueprint.js';
import { prepareAutoRoster, commitAutoRoster } from './roster-auto.js';
import { quoteRosterScope } from './roster-commission-plan.js';
import { remainingLaunchBudget } from './manager-launch-stages.js';
import { signatureWeaponForCharacter } from './signature-weapons.js';

const nameKey = name => name.trim().toLowerCase();
const isHero = item => item.t==='5c' || item.t==='4c';

export function launchRosterOrder(state,approval) {
  const targets=approval.directives.targets;
  const goal={
    '5c':Math.max(REQUIRED_FIVE_STAR_CHARACTERS,targets.characters),
    '4c':REQUIRED_FOUR_STAR_CHARACTERS,
    '5w':targets.weapons,
    '4w':REQUIRED_FOUR_STAR_CHARACTERS
  };
  const missing=[];
  let cost=0;
  for (const [type,target] of Object.entries(goal)) {
    const gap=target-state.items.filter(item=>item.t===type).length;
    if (gap<=0) continue;
    cost+=quoteRosterScope(state,type).cost*gap;
    for (let i=0;i<gap;i++) missing.push(type);
  }
  const framework=state.framework;
  const ready=!approval.awaitingFramework && validFrameworkEntries(framework) &&
    ['roles','elements','types','functions'].every(key=>Array.isArray(framework?.[key]) &&
      framework[key].length && framework[key].every(value=>typeof value==='string' && value.trim()));
  const remaining=remainingLaunchBudget(state,approval);
  return {goal,missing,cost,ready,remaining};
}

// Preserve named framework entries where possible, and give each custom
// weapon type a user before filling remaining roles with balanced profiles.
function nextProfile(sim,type) {
  const names=new Set(sim.items.map(row=>nameKey(row.n)));
  const unused=kind=>frameworkEntryOptions(sim.framework,kind).filter(row=>!names.has(nameKey(row.name)));
  const heroes=sim.items.filter(item=>isHero(item) && sim.framework.types.includes(item.type));
  const weapons=unused('weapon');
  if (type.endsWith('c')) {
    const uncovered=weapons.find(weapon=>!heroes.some(hero=>hero.type===weapon.type));
    return {entry:unused('character')[0],preferredType:uncovered?.type};
  }
  const five=type==='5w';
  let candidates=five ? heroes.filter(hero=>hero.t==='5c' && !signatureWeaponForCharacter(sim,hero.id)) :
    heroes.filter(hero=>hero.t==='4c');
  if (five && launchRosterTier(sim,type)==='limited') {
    const limited=candidates.filter(hero=>['limited','special'].includes(hero.bannerTier));
    if (limited.length) candidates=limited;
  }
  // Prioritize a compatible named weapon, then spread each rarity across
  // weapon types. A five-star signature never overwrites an existing link.
  const matches=entry=>candidates.some(hero=>hero.type===entry.type);
  const entry=weapons.find(matches) ??
    (five ? undefined : weapons.find(row=>heroes.some(hero=>hero.type===row.type)));
  const pool=entry ? heroes.filter(hero=>hero.type===entry.type && (!five || candidates.includes(hero))) : candidates;
  const count=hero=>sim.items.filter(item=>item.t===type && item.type===hero.type).length;
  const hero=pool.sort((a,b)=>count(a)-count(b))[0];
  return {entry,hero};
}

export function commissionLaunchRoster(state,order) {
  if (!order.ready || !order.missing.length || order.cost>order.remaining) return 0;
  // Preview against the growing roster so later picks see earlier names,
  // roles and pairings. Never charge for a partially prepared batch.
  const sim={...state,items:state.items.slice()};
  const lines=[];
  let total=0;
  for (const type of order.missing) {
    const random=rosterRandom(sim,{id:'launch'},type,sim.iid+1);
    const line=prepareAutoRoster(sim,type,random,nextProfile(sim,type));
    if (!line.ok || sim.jobs['r:'+line.item.id]) return 0;
    lines.push(line);
    sim.items.push(line.item);
    sim.iid=line.item.id;
    total+=line.cost;
  }
  if (total!==order.cost || total>order.remaining) return 0;
  for (const line of lines) commitAutoRoster(state,line);
  return lines.length;
}
