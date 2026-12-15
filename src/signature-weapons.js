// A signature weapon belongs to an existing character in the studio roster.
// This is a descriptive pairing, not an automatic sales or combat bonus.
const isCharacter = item => item && typeof item.t === 'string' && item.t.endsWith('c') &&
  Number.isSafeInteger(item.id) && item.id > 0;

function signatureCharacters(state) {
  return (state?.items || []).filter(isCharacter);
}
function signatureCharacter(state, id) {
  return signatureCharacters(state).find(item => item.id === id) || null;
}
function signatureWeaponTarget(state, weapon) {
  return weapon?.t?.endsWith('w') && Number.isSafeInteger(weapon.signatureCharacterId)
    ? signatureCharacter(state, weapon.signatureCharacterId) : null;
}
function signatureWeaponForCharacter(state, characterId) {
  return (state?.items||[]).find(item=>item?.t?.endsWith('w') &&
    item.signatureCharacterId===characterId) || null;
}
function compatibleSignatureTarget(state, characterId, weaponType) {
  const character = signatureCharacter(state, characterId);
  return character && (!character.type || character.type === weaponType) ? character : null;
}
function validSignatureWeapons(state) {
  if (!Array.isArray(state?.items)) return false;
  return state.items.every(item => {
    if (item.signatureCharacterId == null) return true; // Existing pre-signature saves.
    if (!item.t?.endsWith('w') || !Number.isSafeInteger(item.signatureCharacterId) ||
        item.signatureCharacterId <= 0) return false;
    return !!compatibleSignatureTarget(state, item.signatureCharacterId, item.type);
  });
}
function detachSignatureWeapons(state, characterId) {
  let count = 0;
  for (const item of state?.items || []) {
    if (item.t?.endsWith('w') && item.signatureCharacterId === characterId) {
      delete item.signatureCharacterId;
      count++;
    }
  }
  return count;
}
export { signatureCharacters, signatureCharacter, signatureWeaponTarget,
  signatureWeaponForCharacter,
  compatibleSignatureTarget, validSignatureWeapons, detachSignatureWeapons };
