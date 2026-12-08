import { esc } from './utils.js';
import { helpTip } from './ui-help.js';

function releasePackageEditor({
  plan, token, refresh, contentOptions, version
}) {
  return '<div id="release-plan-editor" class="config-form release-package-form" ' +
    'data-release-session="' + esc(token) + '">' +
    '' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> ' +
      'Choose what goes into this version ' + helpTip('Select planned or completed work. Content can belong to only one active release; empty drafts are allowed.') + '</legend>' +
      '<div class="release-selection-options">' + (contentOptions ||
        '<p class="mu">No content available yet. Commission work under Features, Roster, Improvements or Events.</p>') +
      '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> ' +
      'Name this version</legend>' +
      '<div class="release-auto-version"><small>Version ' + helpTip('Assigned automatically based on update type and the latest published version.') + '</small>' +
      '<strong id="rp-auto-version">v' + esc(version) + '</strong>' +
      '</div>' +
      '<div class="config-fields"><label class="config-field config-field-wide" for="rp-name">' +
      '<span>Update name</span><input id="rp-name" maxlength="80" value="' +
      esc(plan?.name || 'Next content update') + '" oninput="' + refresh + '">' +
      '</label>' +
      '<label class="config-field config-field-wide" for="rp-notes"><span>Release notes ' + helpTip('Shown in App Store version history.') + '</span>' +
      '<textarea id="rp-notes" rows="3" maxlength="1200" oninput="' + refresh + '">' +
      esc(plan?.notes || '') + '</textarea>' +
      '</label></div></fieldset>' +
    '<section class="config-frame release-after-qa"><h3>Release QA ' + helpTip('Complete content before QA. Changing packaged content after QA resets its approval and release setup.') + '</h3></section>' +
    '<div id="release-plan-preview" class="design-quote release-plan-preview" aria-live="polite"></div>' +
    '<p id="release-plan-error" class="bad" role="alert"></p></div>';
}
export { releasePackageEditor };
