// The bank and research tree stay shared. Reservations only protect a
// project's claim on the pool. They are never extra cash, staff or points.
const keys = ['cash','research','office','interns','training','qa'];
const blank = () => Object.fromEntries(keys.map(key=>[key,0]));
const whole = n => Number.isSafeInteger(n) && n >= 0;
export const officeCapacity = level => ({headcountLimit:40+20*level,roleLimit:10+5*level});
export const internshipSeats = level => 4+2*level;
export const trainingSeats = level => 4+2*level;

export function initResources(state) {
  if (!state.otherGame || state.studioResources) return;
  // Legacy titles paid for independent upgrades. Combine those levels once,
  // retaining existing hires and courses even if already over capacity.
  const a=state.staff.facilities, b=state.otherGame.staff.facilities;
  for (const id of ['office','training','qa']) a[id]=b[id]=Math.min(10,a[id]+b[id]);
  state.studioResources={1:blank(),2:blank()};
}

export function validResources(state) {
  const data=state.studioResources;
  if (data===undefined) return true;
  if (!state.otherGame || !data || Array.isArray(data) || Object.keys(data).length!==2) return false;
  const games=[state,state.otherGame];
  if (!games.every(g=>g.staff?.facilities && Array.isArray(g.staff.employees)) ||
      !['office','training','qa'].every(key=>state.staff.facilities[key]===state.otherGame.staff.facilities[key]))
    return false;
  const pair=[data[1],data[2]];
  return pair.every(row=>row && !Array.isArray(row) && Object.keys(row).length===keys.length &&
    keys.every(key=>whole(row[key]))) && resourceRows(state).every(({key,total,used})=>
      poolRemaining(total,used,[data[1][key],data[2][key]])>=0);
}

export const unreservedCash = state => state.cash-(state.studioResources?.[1].cash||0)-(state.studioResources?.[2].cash||0);
export const reservedElsewhere = (state,key) => state?.studioResources?.[3-state.gameId]?.[key] || 0;
export function projectCash(state) {
  const held=reservedElsewhere(state,'cash');
  return held ? Math.max(0,state.cash-held) : state?.cash;
}
export function projectResearch(state) {
  return Math.max(0,(state?.research?.points || 0)-reservedElsewhere(state,'research'));
}

// Spend the active project's earmark first. Essential running costs are
// always paid and can erode the other reserve if the studio runs out of cash.
export function consumeReserve(state,key,amount) {
  const data=state.studioResources;
  if (!data || amount<=0) return;
  const own={...data[state.gameId]}, other={...data[3-state.gameId]};
  if (!own[key] && !other[key]) return;
  const balance=Math.max(0,Math.floor(key==='cash' ? state.cash : state.research.points));
  own[key]=Math.max(0,Math.floor(own[key]-amount));
  other[key]=Math.min(other[key],balance);
  own[key]=Math.min(own[key],balance-other[key]);
  state.studioResources={[state.gameId]:own,[3-state.gameId]:other};
}

export function projectSeats(state,key,total) {
  const employees=state.otherGame?.staff?.employees || [];
  const used=key==='office' ? employees.length : key==='interns' ?
    state.otherGame?.workforce?.interns?.length || 0 : employees.filter(e=>e.training).length;
  return Math.max(0,total-Math.max(used,reservedElsewhere(state,key)));
}
const testing=game=>Object.entries(game?.jobs || {}).some(([key,job])=>
  (key==='qa' || key.startsWith('releaseqa:')) && job?.prog<job?.need);
export const concurrentQA = state => !!state?.otherGame && testing(state) && testing(state.otherGame);

export function labShare(state,split=concurrentQA(state)) {
  if (!state?.studioResources) return 1;
  // The project has its own reservation, plus half the free time when busy.
  const available=100-reservedElsewhere(state,'qa');
  const own=state.studioResources[state.gameId].qa;
  return (split ? (available+own)/2 : available)/100;
}

export function resourceRows(state) {
  const games=[state,state.otherGame].sort((a,b)=>a.gameId-b.gameId);
  const levels=state.staff.facilities;
  return [
    ['cash','Cash ($)',Math.max(0,Math.floor(state.cash))],
    ['research','Research (RP)',state.research?.points || 0],
    ['office','Office seats',officeCapacity(levels.office).headcountLimit,g=>g.staff.employees.length],
    ['interns','Internships',internshipSeats(levels.office),g=>g.workforce?.interns?.length || 0],
    ['training','Training slots',trainingSeats(levels.training),g=>g.staff.employees.filter(e=>e?.training).length],
    ['qa','QA lab time (%)',100]
  ].map(([key,label,total,used])=>({key,label,total,used:games.map(g=>used?used(g):0)}));
}

// An older save may already exceed today's capacity. Keep those assignments
// and permit releasing reservations without creating any new availability.
export function poolRemaining(total,used,amounts) {
  if (used[0]+used[1]>total) return 0-amounts[0]-amounts[1];
  return total-Math.max(amounts[0],used[0])-Math.max(amounts[1],used[1]);
}

export function setReservations(state,data) {
  if (!state?.otherGame || state.over) return 'Open two active projects to allocate resources.';
  const next={1:blank(),2:blank()};
  for (const {key,label,total,used} of resourceRows(state)) {
    const a=data?.[1]?.[key], b=data?.[2]?.[key];
    if (!whole(a) || !whole(b)) return 'Enter whole numbers for '+label+'.';
    // Existing staff and active courses occupy seats even without a reservation.
    if (poolRemaining(total,used,[a,b])<0)
      return label+' exceeds the shared pool. Check existing assignments.';
    next[1][key]=a; next[2][key]=b;
  }
  state.studioResources=next;
  return '';
}
