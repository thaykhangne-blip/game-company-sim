import { projectCash } from './company-resources.js';
// Optional version-bound end-game rotations. A published rotation remains active
// until a later version ships a replacement; skipping a version is always valid.
import { checkpointReady } from './release-scope.js';

export const ENDGAME_COST = 40000;
const ENDGAME_MODES = Object.freeze([
  { id: 'gauntlet', name: 'Boss Gauntlet', icon: '⚔️',
    description: 'Two-sided boss encounters with a strict clear-time rating.',
    objectives: [['clear','Defeat the bosses'],['speed','Beat the timer'],['perfect','No team wipe']] },
  { id: 'onslaught', name: 'Wave Onslaught', icon: '🌊',
    description: 'Respawning enemy waves where total points and area damage matter.',
    objectives: [['clear','Clear waves'],['score','Reach score threshold'],['speed','Speed-run waves']] },
  { id: 'theater', name: 'Tactical Theater', icon: '🎭',
    description: 'Multiple squads, rotating elements and restrictive roster strategy.',
    objectives: [['clear','Finish all acts'],['perfect','Full-star acts'],['score','Earn performance points']] },
  { id: 'ascent', name: 'Endless Ascent', icon: '🏔️',
    description: 'Escalating floors, survival pressure and optional challenge modifiers.',
    objectives: [['clear','Complete the ascent'],['survive','No defeated characters'],['speed','Timed ascent']] }
]);
const ENEMY_MODIFIERS = [
  ['none','No special affix'],['shield','Shielded elites'],['enrage','Enemy enrage timer'],
  ['attrition','Health-draining encounters'],['resistance','Elemental resistance']
];
const TEAM_BLESSINGS = [
  ['balanced','Balanced rotation'],['damage','Damage bonus'],['sustain','Healing / shielding bonus'],
  ['featured','Featured element bonus']
];
const ROSTER_RULES = [
  ['open','Open roster'],['featured','Featured elements encouraged'],['restricted','Restricted elements']
];
const REWARD_TIERS = [
  ['standard','Standard rewards'],['generous','Generous rewards'],['prestige','Prestige / cosmetics']
];
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
const record = x => !!x && typeof x === 'object' && !Array.isArray(x);
const validId = x => Number.isSafeInteger(x) && x > 0;
const nonneg = x => Number.isFinite(x) && x >= 0;
const toDay = state => Math.max(0,Math.floor(Number.isFinite(state?.d) ? state.d : 0));
const getMode = type => ENDGAME_MODES.find(mode => mode.id === type);
const getRotation = (state,id) => (state?.endgame?.rotations || []).find(row => row.id === id) || null;
const endgameJobKey = id => 'endgame:' + id;
function defaultMode(type) {
  return { type, enemyHp: 100, stages: type === 'ascent' ? 7 : 5,
    teams: type === 'theater' ? 2 : 1, objective: 'clear',
    affix: 'none', blessing: 'balanced', rosterRule: 'open' };
}
function validMode(mode) {
  const catalog = getMode(mode?.type);
  return !!catalog && Number.isSafeInteger(mode.enemyHp) && mode.enemyHp >= 60 && mode.enemyHp <= 220 &&
    mode.enemyHp % 10 === 0 && Number.isSafeInteger(mode.stages) && mode.stages >= 3 && mode.stages <= 12 &&
    [1,2,3].includes(mode.teams) && catalog.objectives.some(row => row[0] === mode.objective) &&
    ENEMY_MODIFIERS.some(row => row[0] === mode.affix) &&
    TEAM_BLESSINGS.some(row => row[0] === mode.blessing) &&
    ROSTER_RULES.some(row => row[0] === mode.rosterRule);
}
export function modeWork(modes) {
  return 16 + modes.reduce((sum,mode) => sum + 25 + (mode.teams - 1)*5 +
    (mode.affix !== 'none' ? 4 : 0) + (mode.rosterRule === 'restricted' ? 4 : 0),0);
}
function endgameForPlan(state,planOrId) {
  const id = typeof planOrId === 'object' ? planOrId?.endgameRotationId : planOrId;
  return validId(id) ? getRotation(state,id) : null;
}
function activeEndgame(state) {
  return getRotation(state,state?.endgame?.activeId);
}
function endgameProgress(state,plan) {
  const rotation = endgameForPlan(state,plan);
  if (!rotation || rotation.planId !== plan?.id || rotation.status !== 'draft')
    return { rotation: null, job: null, ready: false, percent: 0 };
  const job = state.jobs?.[endgameJobKey(rotation.id)] || null;
  const ready = !!job && Number.isFinite(job.need) && job.need > 0 &&
    Number.isFinite(job.prog) && job.prog >= job.need - 1e-8;
  return { rotation, job, ready, percent: job ? clamp(Math.round(job.prog / job.need * 100),0,100) : 0 };
}
function editablePlan(state) {
  const plan = (state.releasePlans || []).find(item => ['draft','qa','ready'].includes(item.status));
  if (state.ph !== 3 || state.research?.unlocked?.['endgame-operations'] !== true)
    return { error: 'Unlock End-game operations with research points after launch.' };
  if (!plan) return { error: 'Create an update in Release Planner first.' };
  if (plan.updateKind === 'hotfix') return { error: 'Minor updates can only include bug fixing.' };
  if (!checkpointReady(plan)) return { error: 'Approve the major-version checkpoint plan in Release Planner first.' };
  if (plan.status !== 'draft' || plan.qa?.status !== 'idle')
    return { error: 'End-game scope locks when Release QA starts.' };
  return { plan };
}
function migrateEndgame(state) {
  if (!record(state.endgame)) state.endgame = { version: 1, nextId: 0, activeId: null, rotations: [], history: [] };
  return state.endgame;
}
function beginEndgameRotation(state) {
  const check = editablePlan(state);
  if (!check.plan) return { ok: false, error: check.error };
  if (endgameForPlan(state,check.plan)) return { ok: false, error: 'This release already has an End-game rotation.' };
  const cost = ENDGAME_COST;
  if (!Number.isFinite(state.cash) || projectCash(state) < cost)
    return { ok: false, error: 'The initial End-game commission costs $40,000.' };
  const endgame = migrateEndgame(state);
  const old = activeEndgame(state), modes = old ? old.modes.map(mode => ({ ...mode })) : [defaultMode('gauntlet')];
  const rotation = { id: ++endgame.nextId, planId: check.plan.id, status: 'draft',
    name: (check.plan.name || 'New update').slice(0,80) + ' challenges',
    rewardTier: old?.rewardTier || 'standard', modes, createdDay: toDay(state), revisions: 0 };
  endgame.rotations.push(rotation);
  check.plan.endgameRotationId = rotation.id;
  // Release QA workload is keyed to the optional endgame scope. Keep the idle
  // QA snapshot valid for autosaves until testing starts.
  if (Number.isFinite(check.plan.qa?.need)) check.plan.qa.need += 4;
  state.jobs ||= {};
  state.jobs[endgameJobKey(rotation.id)] = { lb: 'End-game: ' + rotation.name,
    need: modeWork(modes), prog: 0, roles: ['des','eng'] };
  state.cash -= cost;
  return { ok: true, rotation, cost };
}
function rework(state,rotation,modes,changed) {
  const job = state.jobs?.[endgameJobKey(rotation.id)];
  if (!job) return { ok: false, error: 'Missing End-game production work. Restore the job before editing.' };
  const fee = changed && job.prog > 0 ? 6000 : 0;
  if (projectCash(state) < fee) return { ok: false, error: 'This revision requires $6,000 for rework.' };
  if (rotation.revisions >= 100) return { ok: false, error: 'This challenge has reached its revision limit.' };
  state.cash -= fee;
  job.need = job.prog > 0 ? Math.max(job.need,modeWork(modes)) + (changed ? 12 : 0) : modeWork(modes);
  rotation.modes = modes;
  rotation.revisions++;
  return { ok: true, cost: fee, extraWork: fee ? 12 : 0 };
}
function addEndgameMode(state,type) {
  const check = editablePlan(state);
  if (!check.plan) return { ok: false, error: check.error };
  const rotation = endgameForPlan(state,check.plan);
  if (!rotation || !getMode(type) || rotation.modes.some(mode => mode.type === type) ||
      rotation.modes.length >= 3) return { ok: false, error: 'Choose an unused mode (maximum three per rotation).' };
  return rework(state,rotation,[...rotation.modes,defaultMode(type)],true);
}
function tuneEndgameMode(state,type,patch) {
  const check = editablePlan(state);
  if (!check.plan) return { ok: false, error: check.error };
  const rotation = endgameForPlan(state,check.plan);
  const index = rotation?.modes.findIndex(mode => mode.type === type) ?? -1;
  if (index < 0 || !record(patch)) return { ok: false, error: 'Choose a mode in the current rotation.' };
  const previous = rotation.modes[index];
  if (Object.keys(patch).some(key => !['enemyHp','stages','teams','objective','affix','blessing','rosterRule'].includes(key)))
    return { ok: false, error: 'Unknown challenge setting.' };
  const proposed = { ...previous, ...patch };
  if (!validMode(proposed)) return { ok: false, error: 'Choose valid HP, stages, squads, objectives and modifiers.' };
  if (JSON.stringify(previous) === JSON.stringify(proposed))
    return { ok: true, cost: 0, unchanged: true };
  const modes = rotation.modes.map((mode,i) => i === index ? proposed : mode);
  return rework(state,rotation,modes,true);
}
function tuneEndgameRewards(state,tier) {
  const check = editablePlan(state);
  if (!check.plan) return { ok: false, error: check.error };
  const rotation = endgameForPlan(state,check.plan);
  if (!rotation || !REWARD_TIERS.some(([id]) => id === tier))
    return { ok: false, error: 'Choose a valid reward track.' };
  if (rotation.rewardTier === tier) return { ok: true, cost: 0, unchanged: true };
  const result = rework(state,rotation,rotation.modes,true);
  if (result.ok) rotation.rewardTier = tier;
  return result;
}
function removeEndgameMode(state,type) {
  const check = editablePlan(state);
  if (!check.plan) return { ok: false, error: check.error };
  const rotation = endgameForPlan(state,check.plan);
  if (!rotation || rotation.modes.length < 2 || !rotation.modes.some(mode => mode.type === type))
    return { ok: false, error: 'A rotation requires at least one mode. Skip the rotation to remove it.' };
  return rework(state,rotation,rotation.modes.filter(mode => mode.type !== type),true);
}
function skipEndgameRotation(state) {
  const check = editablePlan(state);
  if (!check.plan) return { ok: false, error: check.error };
  const rotation = endgameForPlan(state,check.plan);
  if (!rotation) return { ok: false, error: 'There is no End-game rotation in this update.' };
  delete state.jobs?.[endgameJobKey(rotation.id)];
  delete check.plan.endgameRotationId;
  if (Number.isFinite(check.plan.qa?.need)) check.plan.qa.need = Math.max(0,check.plan.qa.need-4);
  rotation.status = 'cancelled';
  return { ok: true };
}
function cancelPlanEndgame(state,plan) {
  const rotation = endgameForPlan(state,plan);
  if (!rotation || rotation.status !== 'draft') return;
  rotation.status = 'cancelled';
  delete state.jobs?.[endgameJobKey(rotation.id)];
}
function publishPlanEndgame(state,plan,release) {
  const progress = endgameProgress(state,plan);
  if (!progress.rotation) return null;
  if (!progress.ready) return null;
  const endgame = migrateEndgame(state);
  const previous = activeEndgame(state);
  if (previous && previous.id !== progress.rotation.id) previous.status = 'archived';
  const rotation = progress.rotation;
  rotation.status = 'live';
  rotation.publishedDay = toDay(state);
  rotation.version = release.version;
  endgame.activeId = rotation.id;
  delete state.jobs[endgameJobKey(rotation.id)];
  return rotation;
}
function forecastMode(state,mode) {
  const count = (state.items || []).filter(item => item.done && !item.releasePending).length;
  const quality = Number.isFinite(state.q?.gameplay) ? state.q.gameplay : 3;
  const strength = clamp((quality - 3)*3 + Math.min(12,count)*.6, -7,15);
  const objectives = { clear: 0, speed: 11, perfect: 10, score: 9, survive: 12 };
  const affixes = { none: 0, shield: 9, enrage: 13, attrition: 12, resistance: 10 };
  const blessings = { balanced: 0, damage: 8, sustain: 5, featured: 6 };
  const restrictions = { open: 0, featured: 4, restricted: 12 };
  const difficulty = 52 + (mode.enemyHp - 100)*.32 + (mode.stages - 5)*3 +
    (mode.teams - 1)*5 + objectives[mode.objective] + affixes[mode.affix] +
    restrictions[mode.rosterRule] - blessings[mode.blessing] - strength;
  const clearRate = clamp(Math.round(91 - difficulty*.58),5,97);
  const target = mode.type === 'onslaught' ? 67 : mode.type === 'theater' ? 60 : 63;
  const gap = clearRate - target;
  const verdict = gap < -15 ? 'Too difficult' : gap > 17 ? 'Too easy' : 'Well balanced';
  const complaint = clearRate < 42 ?
    mode.enemyHp > 110 ? 'Enemy HP feels inflated; players call fights a damage sponge.' :
      mode.rosterRule === 'restricted' ? 'Too few viable teams for the restrictions.' :
        'Too few players can clear the objectives.' :
    clearRate > 84 ? 'Veteran players say the challenge lacks depth.' :
    mode.rosterRule === 'restricted' ? 'Players request more accessible roster options.' :
    mode.affix === 'attrition' ? 'Some teams struggle with sustained damage.' :
    'Most players find this rotation fair.';
  const recommendation = gap < -12 ?
    (mode.enemyHp > 70 ? 'Nerf enemy HP by 10-20% next cycle.' :
      'Ease the objective, restriction or special enemy affix.') :
    gap > 14 ? (mode.enemyHp < 200 ? 'Buff enemy HP by 10-20% or add an advanced objective.' :
      'Introduce a tighter objective or special enemy affix.') :
      'Maintain the difficulty; rotate enemies, buffs or objectives for freshness.';
  const satisfaction = clamp(1.1 - Math.abs(gap)*.15 - (mode.rosterRule === 'restricted' ? .3 : 0), -6,1.1);
  return { ...mode, clearRate, target, gap, verdict, complaint, recommendation,
    estimatedPlayers: Math.round(Math.max(0,state.mau || 0) *
      clamp(.25 - Math.max(0,35-clearRate)*.002, .08,.28)), satisfaction };
}
function previewEndgame(state,rotation) {
  if (!rotation) return { modes: [], averageClearRate: 0, satisfactionDelta: 0, verdict: 'No active End-game rotation',
    participation: 0, engagementMultiplier: 1, churnMultiplier: 1 };
  const modes = rotation.modes.map(mode => forecastMode(state,mode));
  const averageClearRate = Math.round(modes.reduce((sum,m) => sum+m.clearRate,0)/modes.length);
  const mean = modes.reduce((sum,m) => sum+m.satisfaction,0)/modes.length;
  const reward = rotation.rewardTier === 'generous' ? .6 : rotation.rewardTier === 'prestige' ? -.4 : 0;
  const satisfactionDelta = Number(clamp(mean+reward,-6,1.7).toFixed(2));
  const participation = Math.round(modes.reduce((sum,m) => sum+m.estimatedPlayers,0)/modes.length);
  const verdict = averageClearRate < 48 ? 'Players struggle to clear' :
    averageClearRate > 82 ? 'Veterans want more challenge' : 'Healthy challenge balance';
  return { modes, averageClearRate, satisfactionDelta, verdict, participation,
    engagementMultiplier: clamp(1 + satisfactionDelta*.006,.97,1.015),
    churnMultiplier: clamp(1 - satisfactionDelta*.008,.985,1.05) };
}
function advanceEndgameDay(state) {
  const rotation = activeEndgame(state);
  if (!rotation || state.ph !== 3) return previewEndgame(state,null);
  const result = previewEndgame(state,rotation);
  const day = toDay(state), endgame = migrateEndgame(state);
  if (endgame.lastDay !== day) {
    endgame.lastDay = day;
    endgame.latest = { rotationId: rotation.id, day, clearRate: result.averageClearRate,
      participation: result.participation, satisfactionDelta: result.satisfactionDelta,
      verdict: result.verdict };
    if ((day - rotation.publishedDay) % 7 === 0) {
      endgame.history.push({ ...endgame.latest });
      endgame.history = endgame.history.slice(-24);
    }
  }
  return result;
}
function validEndgameState(state) {
  const endgame = state?.endgame;
  if (endgame == null) return true; // all pre-feature saves
  if (!record(endgame) || endgame.version !== 1 || !Number.isSafeInteger(endgame.nextId) ||
      endgame.nextId < 0 || !Array.isArray(endgame.rotations) || endgame.rotations.length > 100 ||
      !Array.isArray(endgame.history) || endgame.history.length > 24 ||
      !(endgame.activeId == null || validId(endgame.activeId))) return false;
  if (endgame.lastDay !== undefined && (!Number.isSafeInteger(endgame.lastDay) || endgame.lastDay > state.d))
    return false;
  if (!endgame.rotations.every(row => record(row) && validId(row.id) && row.id <= endgame.nextId &&
      validId(row.planId) && ['draft','live','archived','cancelled'].includes(row.status) &&
      typeof row.name === 'string' && row.name.length <= 120 && REWARD_TIERS.some(([id]) => id === row.rewardTier) &&
      Number.isSafeInteger(row.createdDay) && row.createdDay >= 0 && row.createdDay <= state.d &&
      Number.isSafeInteger(row.revisions) && row.revisions >= 0 && row.revisions <= 100 &&
      (row.publishedDay === undefined || Number.isSafeInteger(row.publishedDay) && row.publishedDay >= row.createdDay && row.publishedDay <= state.d) &&
      (row.version === undefined || typeof row.version === 'string' && row.version.length <= 30) &&
      Array.isArray(row.modes) && row.modes.length >= 1 && row.modes.length <= 3 &&
      row.modes.every(validMode) && new Set(row.modes.map(mode => mode.type)).size === row.modes.length))
    return false;
  if (new Set(endgame.rotations.map(row => row.id)).size !== endgame.rotations.length) return false;
  if (endgame.activeId != null && !endgame.rotations.some(row => row.id === endgame.activeId && row.status === 'live')) return false;
  if (endgame.latest != null && (!record(endgame.latest) || !validId(endgame.latest.rotationId) ||
      !Number.isSafeInteger(endgame.latest.day) || endgame.latest.day > state.d ||
      !nonneg(endgame.latest.clearRate) || !nonneg(endgame.latest.participation) ||
      !Number.isFinite(endgame.latest.satisfactionDelta) || typeof endgame.latest.verdict !== 'string')) return false;
  if (!endgame.history.every(row => record(row) && validId(row.rotationId) &&
      Number.isSafeInteger(row.day) && row.day >= 0 && row.day <= state.d &&
      nonneg(row.clearRate) && nonneg(row.participation) && Number.isFinite(row.satisfactionDelta) &&
      typeof row.verdict === 'string')) return false;
  return true;
}
export { ENDGAME_MODES, ENEMY_MODIFIERS, TEAM_BLESSINGS, ROSTER_RULES, REWARD_TIERS,
  defaultMode, validMode, endgameJobKey, endgameForPlan, activeEndgame, endgameProgress,
  beginEndgameRotation, addEndgameMode, tuneEndgameMode, tuneEndgameRewards, removeEndgameMode,
  skipEndgameRotation, cancelPlanEndgame, publishPlanEndgame, migrateEndgame, validEndgameState,
  previewEndgame, advanceEndgameDay };
