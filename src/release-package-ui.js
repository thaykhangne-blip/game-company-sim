import { esc } from './utils.js';

function releasePackageEditor({
  plan, token, refresh, contentOptions, version
}) {
  return '<div id="release-plan-editor" class="config-form release-package-form" ' +
    'data-release-session="' + esc(token) + '">' +
    '<p class="design-brief">Package your new features, chapters, events, characters and fixes into ' +
    'a single update. Production keeps running until all selected content is ready.</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> ' +
      'Choose what goes into this version</legend>' +
      '<p class="config-caption">Choose one or more planned or completed content items. ' +
      'The same item cannot belong to two active releases. You can save an empty package and return after commissioning work.</p>' +
      '<div class="release-selection-options">' + (contentOptions ||
        '<p class="mu">No content available yet. Commission work under Features, Roster, Improvements or Events.</p>') +
      '</div><p class="mu">You can also create more content and return to this package later.</p></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> ' +
      'Name this version</legend>' +
      '<div class="release-auto-version"><small>Automatically assigned next version</small>' +
      '<strong id="rp-auto-version">v' + esc(version) + '</strong>' +
      '<p class="mu">For newly created updates, version numbering follows the Hotfix or Major choice from Overview. ' +
      'If another update ships first, this number will update automatically.</p></div>' +
      '<div class="config-fields"><label class="config-field config-field-wide" for="rp-name">' +
      '<span>Update name</span><input id="rp-name" maxlength="80" value="' +
      esc(plan?.name || 'Next content update') + '" oninput="' + refresh + '">' +
      '<small>For example: Moonlight Festival · The Forgotten Chapter · New Horizons</small></label>' +
      '<label class="config-field config-field-wide" for="rp-notes"><span>Release notes</span>' +
      '<textarea id="rp-notes" rows="3" maxlength="1200" oninput="' + refresh + '">' +
      esc(plan?.notes || '') + '</textarea>' +
      '<small>Tell players what is new. Notes appear in the App Store version history.</small>' +
      '</label></div></fieldset>' +
    '<section class="config-frame release-after-qa"><h3>Next: Release QA</h3>' +
      '<p class="config-caption">Complete every selected content pipeline, then pass release QA. ' +
      'Only afterward can you choose the release week, include banners and schedule a developer livestream. ' +
      'Changing this package’s content after QA resets the QA gate and release setup.</p></section>' +
    '<div id="release-plan-preview" class="design-quote release-plan-preview" aria-live="polite"></div>' +
    '<p id="release-plan-error" class="bad" role="alert"></p></div>';
}
export { releasePackageEditor };
