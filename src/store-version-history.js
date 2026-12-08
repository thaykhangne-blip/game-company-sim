import { esc, n, cl } from './utils.js';

const RELEASE_TYPES = {
  launch: 'Initial launch', patch: 'Quality patch', event: 'Seasonal event',
  chapter: 'Story chapter', feature: 'Gameplay feature',
  character: 'Character', weapon: 'Weapon', improvement: 'Game improvement'
};
function storeVersionHistory(state) {
  const releases = (Array.isArray(state?.releases) ? state.releases : [])
    .filter(release => release && typeof release === 'object')
    .slice().reverse();
  const rows = releases.map(release => {
    const notes = (Array.isArray(release.notes) ? release.notes : [release.notes])
      .filter(note => typeof note === 'string' && note.trim());
    const week = Number.isInteger(release.week) && release.week > 0 ? release.week :
      Math.floor((release.day || 0) / 7) + 1;
    return '<article class="store-history-release"><div class="store-history-head">' +
      '<div><strong>Version ' + esc(release.version || 'Unrecorded') + '</strong>' +
      '<h4>' + esc(release.name || RELEASE_TYPES[release.type] || 'Update') + '</h4>' +
      '<span>' + esc(RELEASE_TYPES[release.type] || 'Game update') +
      ' · Week ' + Math.max(1, week) + '</span></div>' +
      '<span class="store-history-reward">' +
      (release.legacy ? 'Imported history' : '+' + (Math.max(0, release.researchPoints || 0)) + ' RP') +
      '</span></div>' +
      (notes.length ? '<ul>' + notes.map(note => '<li>' + esc(note) + '</li>').join('') +
        '</ul>' : '<p class="store-empty-note">No release notes recorded.</p>') +
      (Number.isFinite(release.satisfactionGain) ? '<p class="store-history-satisfaction"><strong>' +
        (release.satisfactionGain > 0 ? '+' : '') + release.satisfactionGain.toFixed(2) + ' player satisfaction</strong></p>' : '') +
      (Number.isInteger(release.polishScore) ? '<p class="store-history-satisfaction">Polish <strong>' + release.polishScore + '/100</strong></p>' : '') +
      (release.livestream === true ? '<p class="store-history-stream">🔴 Developer livestream hosted' +
        (Number.isFinite(release.livestreamViewers) ? ' · ' +
          n(Math.max(0, release.livestreamViewers)) + ' simulated viewers' : '') + '</p>' : '') +
      (release.legacy ? '<p class="store-empty-note">Imported from an earlier save; historical rewards were not replayed.</p>' : '') +
      '</article>';
  }).join('');
  return '<section class="store-section store-history-section"><div class="store-section-head">' +
    '<h3>Version History</h3><span>' + releases.length +
    ' release' + (releases.length === 1 ? '' : 's') + '</span></div>' +
    '<details class="store-history-details" id="store-version-history">' +
    '<summary>See every published version and its release notes</summary>' +
    '<div class="store-history-list">' + (rows || '<div class="store-empty-note">' +
      'Your first launch and all later updates will appear here.</div>') + '</div>' +
    '</details></section>';
}
export { storeVersionHistory };
