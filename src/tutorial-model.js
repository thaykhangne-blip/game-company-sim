// A tutorial marker in a newly registered account's first save. An empty studio,
// day zero, or the absence of a marker never opts a returning player in.
export function beginFirstGame(state, session, snapshot, revision) {
  if (session.registeredNow === true && !snapshot && revision === 0 && !state.g)
    state.firstGameGuide = { version: 1, intro: 0 };
}

export function guidedStudio(state) {
  return state?.firstGameGuide?.version === 1 && !state.over;
}

export function guideChapter(state) {
  if (!state.g) return 0;
  if (!state.ph) return state.launchFeatures?.length ? 1 : 0;
  if (state.ph === 1) return 2;
  if (state.ph === 2) return 3;
  return state.releasePlans?.[0]?.contentKeys?.length ? 5 : 4;
}

export const guideChapters = ['Studio', 'Team', 'Production', 'Launch', 'First update', 'Release'];

// Include queued heroes. Waiting for finished ones here could commission
// hundreds of duplicates before the first simulation day.
export function queuedHeroes(state) {
  const count = type => state.items.filter(item => item.t === type).length;
  return { four: count('4c'), five: count('5c') };
}

export const starterTeam = [
  ['des', 'designer', 'Designers turn your ideas into playable systems.'],
  ['art', 'artist', 'Artists make character art, animation and event assets.'],
  ['eng', 'engineer', 'Engineers build features and handle repairs.'],
  ['tester', 'tester', 'Testers help your team catch defects and polish releases.'],
  ['cm', 'community manager', 'Community managers support players and live content.']
];

export function nextRecruit(state) {
  const { employees = [], candidates = [] } = state.staff || {};
  const role = starterTeam.find(([id]) => !employees.some(person => person.role === id));
  if (!role) return null;
  const candidate = candidates.filter(person => person.role === role[0])
    .sort((a,b) => b.skill - a.skill)[0];
  return { role: role[0], title: role[1], reason: role[2], candidate };
}
