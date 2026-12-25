// The studio belongs to the company and CEO; the separately named game is
// the product the company builds. Older backups can omit this newer identity.
const COMPANY_NAME_LIMIT = 40;
const CEO_NAME_LIMIT = 60;

function normalizeStudioField(value, limit) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit).trim()
    : '';
}
function validStudioIdentity(studio) {
  const validField = (value, limit) => typeof value === 'string' && value.length > 0 &&
    value.length <= limit && !!value.trim() && value === value.trim() &&
    !/[\u0000-\u001f\u007f]/.test(value);
  return !!studio && typeof studio === 'object' && !Array.isArray(studio) &&
    validField(studio.name, COMPANY_NAME_LIMIT) && validField(studio.ceo, CEO_NAME_LIMIT);
}
// A saved company can exist before its first title. Older games may have no studio field.
export function hasStudio(state) {
  return !!state?.g || validStudioIdentity(state?.studio);
}
export { COMPANY_NAME_LIMIT, CEO_NAME_LIMIT, normalizeStudioField, validStudioIdentity };
