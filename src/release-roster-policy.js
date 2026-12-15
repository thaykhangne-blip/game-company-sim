// New non-hotfix updates may introduce at most two limited 5-star characters,
// each accompanied by exactly one matching limited 5-star signature weapon.
// Existing release plans without the policy marker retain their original scope.
const MAX_LIMITED_PAIRS = 2;
const pairedRelease = plan => plan?.updateKind === 'major' &&
  plan?.limitedRosterPolicy === 1;
const validPairTargets = (plan, targets) =>
  !pairedRelease(plan) || (
    Number.isSafeInteger(targets?.characters) &&
    targets.characters >= (plan.versionBump === 'major' ? 2 :
      plan.flagshipRequired === true ? 1 : 0) &&
    targets.characters <= MAX_LIMITED_PAIRS &&
    targets.weapons === targets.characters);
const pairTargetError = 'Feature and major updates allow at most 2 limited 5★ characters, each with one matching 5★ signature weapon. Signature weapon targets must equal character targets.';

function limitedRosterStatus(state, plan, keys = plan?.contentKeys || []) {
  const selected = new Set(keys);
  const roster = (state?.items || []).filter(item => selected.has('r:' + item.id));
  const characters = roster.filter(item => item.t === '5c' &&
    ['limited','special'].includes(item.bannerTier));
  const weapons = roster.filter(item => item.t === '5w' &&
    item.weaponTier === 'limited');
  const required = pairedRelease(plan);
  if (!required) return { required:false, ready:true, characters:characters.length,
    weapons:weapons.length, pairs:[], reason:'' };
  if (characters.length > MAX_LIMITED_PAIRS || weapons.length > MAX_LIMITED_PAIRS)
    return {required,ready:false,characters:characters.length,weapons:weapons.length,
      pairs:[],reason:'Each update can package at most 2 limited 5★ characters and their 2 signature weapons.'};
  const minimum=plan.versionBump==='major'?2:plan.flagshipRequired===true?1:0;
  if (characters.length < minimum)
    return {required,ready:false,characters:characters.length,weapons:weapons.length,
      pairs:[],reason:'Include at least '+minimum+' limited 5★ character'+
        (minimum===1?'':'s')+' and matching signature weapon'+
        (minimum===1?'':'s')+' before Release QA.'};
  const pairs = [];
  for (const character of characters) {
    const matching = weapons.filter(weapon =>
      weapon.signatureCharacterId === character.id &&
      weapon.type === character.type);
    if (matching.length !== 1) {
      return {required,ready:false,characters:characters.length,weapons:weapons.length,
        pairs,reason:'Include exactly one compatible limited 5★ signature weapon for ' +
          character.n + ' in the same update package.'};
    }
    pairs.push({characterId:character.id,weaponId:matching[0].id});
  }
  if (weapons.length !== characters.length || weapons.some(weapon =>
      !pairs.some(pair => pair.weaponId === weapon.id))) {
    return {required,ready:false,characters:characters.length,weapons:weapons.length,
      pairs,reason:'Every packaged limited 5★ weapon must be the signature of a packaged limited 5★ character.'};
  }
  return {required,ready:true,characters:characters.length,weapons:weapons.length,
    pairs,reason:''};
}
export {MAX_LIMITED_PAIRS,pairedRelease,validPairTargets,pairTargetError,limitedRosterStatus};
