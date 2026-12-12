// Optional archetypes declared while designing an original roster framework.
// They are reusable setup shortcuts; actual roster items are still commissioned
// through the normal production and balance rules.
const MAX_FRAMEWORK_ENTRIES = 60;
function validFrameworkEntries(framework) {
  if (framework?.entries == null) return true;
  if (!Array.isArray(framework.entries) || framework.entries.length > MAX_FRAMEWORK_ENTRIES) return false;
  const names = new Set();
  return framework.entries.every(entry => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
        !['character', 'weapon'].includes(entry.kind) ||
        typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 40 ||
        names.has(entry.kind + ':' + entry.name.toLowerCase())) return false;
    names.add(entry.kind + ':' + entry.name.toLowerCase());
    if (entry.kind === 'character')
      return typeof entry.role === 'string' && framework.roles?.includes(entry.role) &&
        typeof entry.element === 'string' && framework.elements?.includes(entry.element);
    return typeof entry.type === 'string' && framework.types?.includes(entry.type);
  });
}
function normalizeFrameworkEntries(framework) {
  if (!Array.isArray(framework?.entries)) return [];
  return framework.entries.map(entry => ({...entry}));
}
function frameworkEntryOptions(framework, kind) {
  return normalizeFrameworkEntries(framework).filter(entry => entry.kind === kind);
}
export { MAX_FRAMEWORK_ENTRIES, validFrameworkEntries, normalizeFrameworkEntries, frameworkEntryOptions };
