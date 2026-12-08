import { esc } from './utils.js';

function releasePackageEditor({
  plan, token, refresh, contentOptions, bugOptions, version, livestreamCost
}) {
  return '<div id="release-plan-editor" class="config-form release-package-form" ' +
    'data-release-session="' + esc(token) + '">' +
    '' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> ' +
      'Choose what goes into this version ' + '' + '</legend>' +
      '<div class="release-selection-options">' + (contentOptions ||
        '<p class="mu">No content available yet. Commission work under Features, Roster, Improvements or Events.</p>') +
      '</div></fieldset>' +
    '<fieldset class="config-frame" data-release-package-bugs="true"><legend><span class="config-step">2</span> ' +
      'Bug fixing · select repairs for this update</legend>' +
      '<p class="mu">Selected reports become Engineering production jobs and enter Release QA with the rest of the package.</p>' +
      '<div class="release-selection-options">' + (bugOptions ||
        '<p class="mu">No bug fixes shortlisted yet. Go to Live Operations → Bug Fixing to choose reported issues, then reopen Edit package.</p>') + '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> ' +
      'Name this version</legend>' +
      '<div class="release-auto-version"><small>Version ' + '' + '</small>' +
      '<strong id="rp-auto-version">v' + esc(version) + '</strong>' +
      '</div>' +
      '<div class="config-fields"><label class="config-field config-field-wide" for="rp-name">' +
      '<span>Update name</span><input id="rp-name" maxlength="80" value="' +
      esc(plan?.name || 'Next content update') + '" oninput="' + refresh + '">' +
      '</label>' +
      '<label class="config-field config-field-wide" for="rp-notes"><span>Release notes ' + '' + '</span>' +
      '<textarea id="rp-notes" rows="3" maxlength="1200" oninput="' + refresh + '">' +
      esc(plan?.notes || '') + '</textarea>' +
      '</label></div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">4</span> ' +
      'Developer livestream</legend>' +
      (plan?.updateKind === 'hotfix' ?
        '<p class="mu">Minor bugfix updates cannot include a livestream.</p>' :
        '<label class="release-stream-toggle" for="rp-livestream">' +
        '<input id="rp-livestream" type="checkbox"' +
        (plan?.livestream === true ? ' checked' : '') +
        ' onchange="' + refresh + '">' +
        '<span><b>Host a developer livestream for this update</b>' +
        '<small>Optional · ' + esc(livestreamCost || '$8.0K') +
        ' charged on release · Adds community hype and viewers</small></span></label>') +
      '</fieldset>' +
    '<section class="config-frame release-after-qa"><h3>Release QA</h3><small>Changing included content after QA resets approval.</small></section>' +
    '<div id="release-plan-preview" class="design-quote release-plan-preview" aria-live="polite"></div>' +
    '<p id="release-plan-error" class="bad" role="alert"></p></div>';
}
export { releasePackageEditor };
