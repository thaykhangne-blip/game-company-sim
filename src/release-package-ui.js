import { esc, $f } from './utils.js';

function releasePackageEditor({
  plan, token, refresh, contentOptions, bannerOptions, week, version,
  livestream
}) {
  return '<div id="release-plan-editor" class="config-form release-package-form" ' +
    'data-release-session="' + esc(token) + '">' +
    '<p class="design-brief">Package your new features, chapters, events, characters and fixes into ' +
    'a single update. Production keeps running until all selected content is ready.</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> ' +
      'Choose what goes into this version</legend>' +
      '<p class="config-caption">Choose one or more planned or completed content items. ' +
      'The same item cannot belong to two active releases.</p>' +
      '<div class="release-selection-options">' + (contentOptions ||
        '<p class="mu">No content available yet. Develop something first in Live → Projects.</p>') +
      '</div><p class="mu">You can also create more content and return to this package later.</p></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> ' +
      'Name this version</legend>' +
      '<div class="release-auto-version"><small>Automatically assigned next version</small>' +
      '<strong id="rp-auto-version">v' + esc(version) + '</strong>' +
      '<p class="mu">The version number is generated from the types of content being released. ' +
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
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> ' +
      'Choose release time</legend>' +
      '<label class="config-field" for="rp-week"><span>In-game release week ' +
      '<span class="mu">optional until ready</span></span>' +
      '<input id="rp-week" type="number" min="' + week + '" step="1" value="' +
      (plan?.targetWeek || '') + '" oninput="' + refresh + '">' +
      '<small>Current game week: ' + week +
      '. Publication is manual when the chosen week arrives and release QA passes.</small>' +
      '</label></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">4</span> ' +
      'Livestream announcement <span class="mu">optional</span></legend>' +
      '<label class="release-stream-toggle" for="rp-livestream">' +
      '<input type="checkbox" id="rp-livestream" ' +
      (plan?.livestream ? 'checked ' : '') + 'onchange="' + refresh + '">' +
      '<span><b>Host a developer livestream when this version releases</b>' +
      '<small>Broadcast a simulated showcase with about ' +
        livestream.viewers.toLocaleString('en-US') + ' viewers, +' +
        livestream.hype + ' temporary community hype, and new timeline reactions. ' +
        'Costs ' + $f(livestream.cost) + ' at publication, not while planning.</small>' +
      '</span></label><p class="config-caption">If funds are insufficient at publication, ' +
      'the release is blocked until you fund the event or switch it off.</p></fieldset>' +
    '<details class="config-frame release-optional-banners"><summary>Optional: ' +
      'Include gacha banners</summary><p class="config-caption">Link banner schedules to your update. ' +
      'They will launch relative to the publication week.</p>' +
      '<div class="release-selection-options">' + (bannerOptions ||
        '<p class="mu">No unstarted banners available. Plan banners in Live → Banners.</p>') +
      '</div></details>' +
    '<div id="release-plan-preview" class="design-quote release-plan-preview" aria-live="polite"></div>' +
    '<p id="release-plan-error" class="bad" role="alert"></p></div>';
}
export { releasePackageEditor };
