import { scopeLocked } from './production-phase.js';
import { esc } from './utils.js';

function releasePackageEditor({
  plan, token, refresh, contentOptions, bugOptions,unassigned, promotionOptions, endgameOption,
  version, livestreamCost
}) {
  const detailsOnly=scopeLocked(plan);
  return '<div id="release-plan-editor" class="config-form release-package-form" ' +
    'data-release-session="' + esc(token) + '">' +
    (detailsOnly ? '<p class="mu">Production locked · Your QA progress is preserved.</p>' :
    '<fieldset class="config-frame"><legend>' +
      'Content</legend>' +
      (unassigned?'<button type="button" class="bt" onclick="includeUpdateCommissions(\''+token+'\')">'+
        'Select this update’s '+unassigned+' unassigned commission'+(unassigned===1?'':'s')+'</button>':'')+
      '<div class="release-selection-options">' + (contentOptions ||
        '<p class="mu">Create features, characters or events first, then add them here.</p>') +
      '</div></fieldset>' +
    '<fieldset class="config-frame" data-release-package-bugs="true"><legend>' +
      'Choose bug fixes</legend>' +
      '<div class="release-selection-options">' + (bugOptions ||
        '<p class="mu">Choose bugs in Bug Fixing to add them here.</p>') + '</div></fieldset>' +
    '<fieldset class="config-frame" data-release-package-extras="true"><legend>' +
      'Promotions &amp; End-game</legend>' +
      '<p class="mu">Removing an End-game rotation cancels its work without a refund.</p>' +
      '<h4>Promotion content</h4><div class="release-selection-options">' +
      (promotionOptions || '<p class="mu">No promotions planned.</p>') +
      '</div><h4>End-game content</h4><div class="release-selection-options">' +
      (endgameOption || '<p class="mu">No rotation commissioned.</p>') +
      '</div></fieldset>') +
    '<fieldset class="config-frame"><legend>' +
      'Update details</legend>' +
      '<div class="release-auto-version"><small>Version</small>' +
      '<strong id="rp-auto-version">v' + esc(version) + '</strong>' +
      '</div>' +
      '<div class="config-fields">' +
      '<label class="config-field config-field-wide" for="rp-notes"><span>Release notes</span>' +
      '<textarea id="rp-notes" rows="3" maxlength="1200" oninput="' + refresh + '">' +
      esc(plan?.notes || '') + '</textarea>' +
      '</label></div></fieldset>' +
    '<fieldset class="config-frame"><legend>' +
      'Developer livestream</legend>' +
      (plan?.updateKind === 'hotfix' ?
        '<p class="mu">Livestreams are not available for bugfixes.</p>' :
        '<label class="release-stream-toggle" for="rp-livestream">' +
        '<input id="rp-livestream" type="checkbox"' +
        (plan?.livestream === true ? ' checked' : '') +
        ' onchange="' + refresh + '">' +
        '<span><b>Host a developer livestream</b>' +
        '<small>Optional · ' + esc(livestreamCost || '$8.0K') +
        ' at release</small></span></label>') +
      '</fieldset>' +
    (detailsOnly ? '' : '<div id="release-plan-preview" class="design-quote release-plan-preview" aria-live="polite"></div>') +
    '<p id="release-plan-error" class="bad" role="alert"></p></div>';
}
export { releasePackageEditor };
