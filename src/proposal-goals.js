// Extra scope decisions are optional on older saves. An absent decision keeps
// the existing manager policy, including future appointments and retries.
export const SINGLE_GOALS=['cosmetics','endgame','promotions','marketing','livestream'];
export const GOAL_LIMITS=Object.freeze({
  ...Object.fromEntries(SINGLE_GOALS.map(key=>[key,1])),bugfix:3,banners:12
});
export function requiredGoal(plan,key) {
  if(key==='banners')return !!plan?.bannerRequired || plan?.versionBump==='major';
  return plan?.versionBump==='major' && ['cosmetics','promotions'].includes(key);
}
export function validGoals(goals,plan) {
  if(goals===undefined)return true;
  return !!goals && typeof goals==='object' && !Array.isArray(goals) &&
    Object.entries(goals).every(([key,n])=>Object.hasOwn(GOAL_LIMITS,key) &&
      Number.isSafeInteger(n) && n>=0 && n<=GOAL_LIMITS[key] &&
      (plan===undefined || (!!plan && (key==='bugfix'||plan.updateKind!=='hotfix') &&
        (!requiredGoal(plan,key)||n>=1))));
}
