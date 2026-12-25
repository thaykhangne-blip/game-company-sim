// Only the disposable tutorial instance gets a guide and an accelerated clock.
export function beginPractice(runtime,display={}) {
  runtime.accountMode='practice';
  runtime.storageMode='practice';
  runtime.S.firstGameGuide={version:1,intro:0};
  runtime.S.settings={...runtime.S.settings,autoSave:false,
    appearance:display.appearance==='light'?'light':'dark',reducedMotion:display.reducedMotion==='true'};
}

export function guidedStudio(state) {
  return state?.firstGameGuide?.version === 1 && !state.over;
}

// Compress the wait between days, keeping every payroll, stage and decision
// on the normal calendar inside the practice studio.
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
  if (!state.g && (!state.studio || nextRecruit(state) || nextManager(state))) return 0;
  if (!state.ph) return 1;
  if (state.ph === 1) return 2;
  if (state.ph === 2) return 3;
  return state.releasePlans?.[0]?.contentKeys?.length ? 5 : 4;
}

export const guideChapters = ['Studio & hiring', 'First pitch', 'Production', 'Launch', 'First update', 'Release'];
export const chapterTopics = [
  'Create a studio and hire staff and managers',
  'Create a game, review pitches and approve the launch budget',
  'Set up gacha, design stages and build a roster',
  'Run QA and schedule the Standard banner',
  'Research, plan and commission new content',
  'Approve the package, run QA and schedule the event and Limited banner'
];
export const validChapter = index => Number.isInteger(index) && index>=0 && index<guideChapters.length;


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

// These specialist managers pitch workload and spending while the player
// still gets to commission the roster and events in the production lessons.
export const starterManagers = [
  {id:'hr', title:'HR', proposal:'workload policy'},
  {id:'finance', title:'Finance', proposal:'spending limit'}
];

export function nextManager(state) {
  return starterManagers.find(({id}) => !state.organization?.managerIds?.[id]);
}

export function nextRecruit(state) {
  const { employees = [], candidates = [] } = state.staff || {};
  const role = starterTeam.find(([id]) => !employees.some(person => person.role === id));
  if (!role) return null;
  const candidate = candidates.filter(person => person.role === role[0])
    .sort((a,b) => b.skill - a.skill)[0];
  return { role: role[0], title: role[1], reason: role[2], candidate };
}
