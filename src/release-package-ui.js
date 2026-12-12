import { esc } from './utils.js';

function releasePackageEditor({
  plan, token, refresh, contentOptions, bugOptions, promotionOptions, endgameOption,
  version, livestreamCost
}) {
  return '<div id="release-plan-editor" class="config-form release-package-form" ' +
    'data-release-session="' + esc(token) + '">' +
    '' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> ' +
      'Add content to this update ' + '' + '</legend>' +
      '<div class="release-selection-options">' + (contentOptions ||
        '<p class="mu">Create features, characters or events first, then add them here.</p>') +
      '</div></fieldset>' +
    '<fieldset class="config-frame" data-release-package-bugs="true"><legend><span class="config-step">2</span> ' +
      'Choose bug fixes</legend>' +
      '<p class="mu">Select the bugs you want fixed in this update.</p>' +
      '<div class="release-selection-options">' + (bugOptions ||
        '<p class="mu">Choose bugs in Bug Fixing to add them here.</p>') + '</div></fieldset>' +
    '<fieldset class="config-frame" data-release-package-extras="true"><legend><span class="config-step">3</span> ' +
      'Promotions &amp; End-game</legend>' +
      '<p class="mu">Scheduled discounts can be removed with a full pre-release refund. ' +
      'New shop packs created for this update are included automatically; edit them in Promotion. ' +
      'Removing an End-game rotation stops its production without a refund.</p>' +
      '<h4>Promotion content</h4><div class="release-selection-options">' +
      (promotionOptions || '<p class="mu">No promotions yet. Create a shop discount in Promotion, then return here.</p>') +
      '</div><h4>End-game content</h4><div class="release-selection-options">' +
      (endgameOption || '<p class="mu">No rotation commissioned. Create one in End-game, then return here.</p>') +
      '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">4</span> ' +
      'Update details</legend>' +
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
    '<fieldset class="config-frame"><legend><span class="config-step">5</span> ' +
      'Developer livestream</legend>' +
      (plan?.updateKind === 'hotfix' ?
        '<p class="mu">Livestreams are not available for bugfixes.</p>' :
        '<label class="release-stream-toggle" for="rp-livestream">' +
        '<input id="rp-livestream" type="checkbox"' +
        (plan?.livestream === true ? ' checked' : '') +
        ' onchange="' + refresh + '">' +
        '<span><b>Host a developer livestream</b>' +
        '<small>Optional · ' + esc(livestreamCost || '$8.0K') +
        ' at release · Brings in more viewers</small></span></label>') +
      '</fieldset>' +
    '<section class="config-frame release-after-qa"><h3>Release QA</h3><small>Changes after QA mean testing again.</small></section>' +
    '<div id="release-plan-preview" class="design-quote release-plan-preview" aria-live="polite"></div>' +
    '<p id="release-plan-error" class="bad" role="alert"></p></div>';
}
export { releasePackageEditor };
