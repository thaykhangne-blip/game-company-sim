// A tutorial marker in a newly registered account's first save. An empty studio,
// day zero, or the absence of a marker never opts a returning player in.
export function beginFirstGame(state, session, snapshot, revision) {
  if (session.registeredNow === true && !snapshot && revision === 0 && !state.g)
    state.firstGameGuide = { version: 1, intro: 0 };
}

export function guidedStudio(state) {
  return state?.firstGameGuide?.version === 1 && !state.over;
}

// Compress the wait between days, keeping every payroll, stage and decision
// on the normal calendar for players who keep this studio after the guide.
export const TUTORIAL_PACE = 5;
export function clockPace(state) {
  return guidedStudio(state) ? TUTORIAL_PACE : 1;
}

// Pair the player's pick with a playable launch across all six areas.
// These are regular features, priced and produced through the normal jobs.
export function guidedLaunchFeatures(pick) {
  return [pick, pick==='tutorial'?'bosses':'tutorial',
    'journal','prologue','bond-stories','portraits','battle-effects','ultimates',
    'sound-effects','battle-music','graphics','cloud-sync','notices','help'];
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
  ['des', 'designer', 'Designs gameplay systems.'],
  ['art', 'artist', 'Creates art and animations.'],
  ['eng', 'engineer', 'Builds features and fixes bugs.'],
  ['tester', 'tester', 'Tests releases for bugs.'],
  ['cm', 'community manager', 'Handles player feedback.']
];

export function nextRecruit(state) {
  const { employees = [], candidates = [] } = state.staff || {};
  const role = starterTeam.find(([id]) => !employees.some(person => person.role === id));
  if (!role) return null;
  const candidate = candidates.filter(person => person.role === role[0])
    .sort((a,b) => b.skill - a.skill)[0];
  return { role: role[0], title: role[1], reason: role[2], candidate };
}
