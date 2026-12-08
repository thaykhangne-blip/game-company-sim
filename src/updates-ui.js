import { developmentCost } from './development-costs.js';
import { UPDATE_TYPES, LIVE_FEATURES, LIVE_FEATURE_GROUPS } from './config.js';
import { LIVE_EVENT_PRESETS, LIVE_COSMETIC_PRESETS } from './live-content-catalog.js';
import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { canDevelopLive, canDevelopFeature, requiredResearch, RESEARCH } from './research.js';
import { researchProductionQuote, requiredFeatureResearch } from './research-progression.js';
import { RELEASE_REWARDS, currentGameVersion } from './releases.js';
import { bars, stageView } from './ui.js';
import { inlineAdvisor } from './advisor-ui.js';
import { releasePlannerScreen } from './release-planning-ui.js';
import { canCommissionForRelease, pendingReleasePlan } from './release-planning.js';
import { assignedFlagships, launchEventPlan } from './live-event-calendar.js';
import { recurringCommissionsInPlan } from './live-recurring-features.js';

const UPDATE_DESCRIPTIONS = {
  patch: 'Resolve player complaints through triage, repairs and verification. Patches are always available after launch.',
  event: 'Build an event with its own design, assets, implementation and testing.',
  chapter: 'Expand the story through narrative, art production, integration and testing.'
};

function researchRequirement(type) {
  const topic = RESEARCH.find(item => item.id === requiredResearch(type));
  return topic ? '<p class="workspace-notice">Requires <b>' + esc(topic.name) + '</b> · ' + topic.cost +
    ' RP. <button class="bt" onclick="selectTrainingTab(\'research\')">Open HR Research</button></p>' : '';
}

function updateCard(type) {
  const state = runtime.S, update = UPDATE_TYPES[type], researchAllowed = canDevelopLive(state, type),
    allowed = researchAllowed && canCommissionForRelease(state);
  const quote = researchProductionQuote(state, type, developmentCost(state, update.cost), update.need);
  return '<section class="c workspace-panel" data-live-project-type="' + esc(type) + '"><h3>' + esc(update.name) + '</h3><p class="mu">' +
    UPDATE_DESCRIPTIONS[type] + '</p><p><b>' + $f(quote.cost) + '</b> · ' + quote.need +
    ' work points · ' + update.stages.length + ' stages</p>' +
    (quote.sources.length ? '<p class="ok">Research applied: ' + (quote.workMultiplier < 1 ? '5% less work' : '') +
      (quote.workMultiplier < 1 && quote.costMultiplier < 1 ? ' · ' : '') + (quote.costMultiplier < 1 ? '10% lower commission cost' : '') + '.</p>' : '') +
    '<p class="ok">Release reward: +' +
    RELEASE_REWARDS[type] + ' RP</p>' + (!researchAllowed ? researchRequirement(type) : '') +
    '<button class="bt on" onclick="commissionUpdate(\'' + type + '\')"' +
    (!allowed || state.cash < quote.cost ? ' disabled' : '') + '>Develop ' + esc(update.name.toLowerCase()) +
    '</button>' + (allowed && state.cash < quote.cost ? '<p class="bad">Insufficient cash.</p>' : '') + '</section>';
}

function featureCards() {
  const state = runtime.S, plan = pendingReleasePlan(state);
  const featureLabReady = canDevelopLive(state, 'feature');
  const rows = group => LIVE_FEATURES.filter(feature => (feature.group || 'advanced') === group.id)
    .sort((left,right) => Number(!!right.recurring) - Number(!!left.recurring))
    .map(feature => {
      const recurring = feature.recurring === true;
      const type = recurring ? feature.updateType : 'feature';
      const template = UPDATE_TYPES[type];
      const quote = researchProductionQuote(state,type,
        developmentCost(state,feature.cost ?? template.cost),feature.need ?? template.need);
      const repeated = recurring ? recurringCommissionsInPlan(state,type,plan,
        type==='feature'?feature.id:null) : [];
      const existing = !recurring ? state.updates?.find(item => item.featureId === feature.id) : null;
      const unlocked = canDevelopFeature(state, feature.id);
      const topicId = recurring ? requiredResearch(type) :
        featureLabReady ? requiredFeatureResearch(feature.id) : requiredResearch('feature');
      const needed = RESEARCH.find(topic => topic.id === topicId);
      const status = existing ? existing.done ? 'Released' :
        existing.ready ? 'Ready for release' : 'In development' :
        !plan ? 'Create an update first' : plan.updateKind==='hotfix' && type!=='patch' ?
          'Feature update only' : !canCommissionForRelease(state,type) ? 'Approve checkpoints in Release Planner' : !unlocked ?
          'Research: ' + (needed?.name || 'Required research') :
          state.cash < quote.cost ? 'Insufficient funds' :
          recurring ? (repeated.length ? repeated.length + ' commissioned · Repeatable' : 'Available · Repeatable') :
            'Available';
      const enabled = !existing && !!plan && canCommissionForRelease(state,type) && unlocked && state.cash >= quote.cost &&
        (plan.updateKind!=='hotfix'||type==='patch') && (type!=='feature'||!repeated.length);
      const action = existing ? '<span class="mu">' +
        (existing.done ? 'Completed' : 'Already commissioned') + '</span>' :
        '<button type="button" class="bt on" onclick="commissionUpdate(\'' + type + '\'' +
        (type === 'feature' ? ',\'' + esc(feature.id) + '\'' : '') + ')"' +
        (enabled ? '' : ' disabled') + '>' +
        (recurring && repeated.length ? type==='feature'?'Commissioned':'Develop another' : 'Develop') + '</button>' +
        (!unlocked && needed ? '<button type="button" class="bt feature-research-button" ' +
          'onclick="selectTrainingTab(\'research\')">Research</button>' : '');
      return '<tr data-live-feature="' + esc(feature.id) + '"' +
        (recurring ? ' data-recurring-feature="' + esc(type) + '"' : '') +
        '><td><strong>' + esc(feature.name) + '</strong><small>' +
        esc(feature.description) + '</small>' +
        (recurring ? '<small class="feature-recurring-note">↻ Recurring every version · +' +
          RELEASE_REWARDS[type] + ' RP per release</small>' : '') +
        '</td><td class="feature-table-cost">' + $f(quote.cost) +
        '<small>' + quote.need + ' work pts · ' + (feature.stages || template.stages).length +
        ' stages</small></td><td><span class="research-status">' +
        esc(status) + '</span></td><td>' + action + '</td></tr>';
    }).join('');
  return '<section class="c workspace-panel live-feature-catalog" data-live-project-type="feature">' +
    '<div class="workspace-header"><div><h3>Feature catalog</h3><p class="mu">' +
    LIVE_FEATURES.length + ' choices grouped by system. Recurring content can be developed once per update.' +
    '</p></div><span class="research-status">' + LIVE_FEATURES.filter(f=>f.recurring).length +
    ' recurring · ' + LIVE_FEATURES.filter(f=>!f.recurring).length + ' one-time</span></div>' +
    (!plan ? '<p class="workspace-notice">Create an update in Live Operations → Overview before commissioning content. ' +
      '<button type="button" class="bt" onclick="selectLiveTab(\'overview\')">Open Overview</button></p>' : '') +
    (state.ui?.updateError ? '<p class="bad" role="alert">' + esc(state.ui.updateError) + '</p>' : '') +
    LIVE_FEATURE_GROUPS.map(group => '<section class="feature-group" data-feature-group="' +
      group.id + '"><div class="feature-group-head"><h4>' + esc(group.name) +
      '</h4><p class="mu">' + esc(group.description) +
      '</p></div><div class="feature-table-scroll"><table class="feature-table">' +
      '<thead><tr><th scope="col">Feature</th><th scope="col">Production</th><th scope="col">Status</th>' +
      '<th scope="col">Action</th></tr></thead><tbody>' + rows(group) +
      '</tbody></table></div></section>').join('') + '</section>';
}
function eventPresetCards() {
  const state = runtime.S, prelaunch = [1,2].includes(state.ph);
  const researched = prelaunch || canDevelopLive(state, 'event');
  const allowed = researched && canCommissionForRelease(state);
  const plan = prelaunch ? launchEventPlan(state) : pendingReleasePlan(state);
  const flagships = plan ? assignedFlagships(state, plan.id).length : 0;
  const section = (category, label, description) =>
    '<section class="live-event-preset-group" data-event-category="' + category + '">' +
    '<div class="feature-group-head"><h4>' + label + '</h4><p class="mu">' + description + '</p></div>' +
    '<div class="workspace-grid live-preset-grid">' +
    LIVE_EVENT_PRESETS.filter(preset => preset.category === category).map(preset => {
      const quote = researchProductionQuote(state, 'event', developmentCost(state,preset.cost),preset.need);
      const unavailable = !allowed || state.cash < quote.cost ||
        category === 'flagship' && flagships >= 1;
      return '<article class="research-card live-preset-card"><div class="live-preset-head"><span>' +
        preset.icon + '</span><h4>' + esc(preset.name) + '</h4></div>' +
        '<p class="mu">' + esc(preset.description) + '</p>' +
        '<p><b>' + $f(quote.cost) + '</b> · ' + quote.need + ' work pts · ' +
        preset.durationWeeks + ' weeks' +
        (prelaunch ? ' · Launch activity' : ' · +' + RELEASE_REWARDS.event + ' RP') + '</p>' +
        '<button type="button" class="bt on" onclick="commissionUpdate(\'event\',\'' +
          preset.id + '\')"' + (unavailable ? ' disabled' : '') +
        '>Commission ' + (category === 'flagship' ? 'flagship' : 'event') + '</button>' +
        (category === 'flagship' && flagships >= 1 ?
          '<p class="mu">Flagship slot filled for this ' +
          (prelaunch ? 'launch' : 'version') + '.</p>' : '') + '</article>';
    }).join('') + '</div></section>';
  return '<section class="c workspace-panel" data-live-project-type="event"><h3>Event formats</h3>' +
    '<p class="mu">Schedule commissioned events on the calendar.</p>' +
    (!researched ? researchRequirement('event') : '') +
    section('flagship', '★ Flagship events · ' + Math.min(flagships,1) + '/1',
      prelaunch ? 'The headline event for the initial launch. You can commission one flagship for launch.' :
        'The headline activity for a version. Only one flagship can be commissioned or packaged per version.') +
    section('general', 'General events', 'Smaller events that can run alongside the flagship.') +
    '</section>';
}
function cosmeticPresetCards() {
  const state = runtime.S, allowed = canCommissionForRelease(state) && canDevelopLive(state, 'cosmetic');
  const released = (state.items || []).filter(item => item.done && !item.releasePending);
  return '<section class="c workspace-panel" data-live-project-type="cosmetic"><h3>Create cosmetics</h3>' +
    '<p class="mu">Outfits and weapon looks require released roster members.</p>' +
    '<div class="workspace-grid live-preset-grid">' +
    LIVE_COSMETIC_PRESETS.map(preset => {
      const quote = researchProductionQuote(state, 'cosmetic', developmentCost(state, preset.cost), preset.need);
      const eligible = !preset.target ? [] : released.filter(item =>
        item.t?.endsWith(preset.target === 'character' ? 'c' : 'w'));
      return '<article class="research-card live-preset-card"><div class="live-preset-head"><span>' +
        preset.icon + '</span><h4>' + esc(preset.name) + '</h4></div>' +
        '<p class="mu">' + esc(preset.description) + '</p>' +
        (preset.target ? '<label for="cosmetic-target-' + preset.id +
          '">Apply to <select id="cosmetic-target-' + preset.id +
          '" aria-label="Choose a released ' + preset.target + '">' +
          (eligible.length ? eligible.map(item => '<option value="' + item.id + '">' +
            esc(item.n) + '</option>').join('') : '<option value="">No released ' +
            preset.target + 's available</option>') + '</select></label>' : '') +
        '<p><b>' + $f(quote.cost) + '</b> · ' + quote.need + ' work pts · +' +
        RELEASE_REWARDS.cosmetic + ' RP</p>' +
        '<button type="button" class="bt on" onclick="commissionCosmeticPreset(\'' +
        preset.id + '\')"' + (!allowed || state.cash < quote.cost ||
        (preset.target && !eligible.length) ? ' disabled' : '') +
        '>Commission cosmetic</button></article>';
    }).join('') + '</div></section>';
}
function updatePipeline(update) {
  const job = runtime.S.jobs['u:' + update.id];
  const completedJob = update.production?.stages ? { ...update.production, prog: update.production.need,
    designGroup: 'update:' + update.type } : null;
  const pipeline = job || completedJob;
  return '<section class="c workspace-panel release-card" data-live-project-id="' + update.id + '"><div class="workspace-header"><h3>' + esc(update.name) +
    '</h3><span class="research-status">' + (update.done ? 'Released · week ' + esc(update.completed) : update.ready ? 'Ready · awaiting publication' : 'In development') +
    '</span></div>' + (pipeline ? '<p class="mu">' + Number(pipeline.prog.toFixed(2)) + ' / ' +
      Number(pipeline.need.toFixed(2)) + ' work points · ' + (update.done ? 'Completed stages are locked.' :
        '+' + (RELEASE_REWARDS[update.type] || 0) + ' RP when the complete pipeline ships.') + '</p>' +
      bars(pipeline.prog, pipeline.need, 'update:' + update.id) + (update.done ? '<details><summary>Production history</summary>' : '') +
      stageView(pipeline, 'update:' + update.id) + (update.done ? '</details>' : '') :
      '<p class="mu">' + (update.done ? 'This update was released before detailed pipeline history was recorded.' :
        'No active production stages are available for this update.') + '</p>') + '</section>';
}

function updatesScreen({ includePlans = true, compact = false, embedded = false,
  types = ['patch','event','chapter'], includeFeatures = true } = {}) {
  const state = runtime.S;
  const header = '<header class="workspace-header"><div><h2>Live updates</h2><p class="mu">Develop content for your next release.</p></div></header>';
  if (state.ph !== 3) return header + '<section class="c empty-state"><h3>Your live development pipeline starts after launch</h3>' +
    '<p>Launching the game earns ' + RELEASE_REWARDS.launch + ' research points. Spend them in HR → Research to unlock roster expansion, events, story chapters and features.</p>' +
    '<p>Quality patches and aspect improvements are available immediately after launch, so there is always a way to earn more research points.</p>' +
    '<button class="bt" onclick="selectTrainingTab(\'research\')">Preview research</button></section>';
  const updates = Array.isArray(state.updates) ? state.updates : [];
  const active = updates.filter(update => !update.done), completed = updates.filter(update => update.done).reverse();
  const rosterResearchAllowed = canDevelopLive(state, 'roster');
  const rosterAllowed = rosterResearchAllowed && canCommissionForRelease(state);
  if (compact) return '<details class="' + (embedded ? 'dashboard-drawer' : 'c dashboard-drawer') +
    ' live-new-projects" data-detail-key="live:new-updates">' +
    '<summary>Commission content · ' + types.map(type => UPDATE_TYPES[type]?.name || type).join(', ') +
    (includeFeatures ? ', new features' : '') + '</summary>' +
    '' +
    (!canCommissionForRelease(state) ? '<p class="workspace-notice">Plan an update before starting new projects. <button class="bt" onclick="selectLiveTab(\'overview\')">Open Overview</button></p>' : '') +
    (state.ui?.updateError ? '<p class="bad" role="alert">' + esc(state.ui.updateError) + '</p>' : '') +
    inlineAdvisor('updates') + '<div class="workspace-grid">' +
    types.filter(type => ['patch','event','chapter','cosmetic'].includes(type)).map(type =>
      type === 'event' ? eventPresetCards() : type === 'cosmetic' ? cosmeticPresetCards() : updateCard(type)).join('') + '</div>' +
    (includeFeatures ? featureCards() : '') + '</details>';
  return header + inlineAdvisor('updates') + '<section class="c workspace-panel"><div class="workspace-stats"><div><span>Released version</span><strong>' +
    esc(currentGameVersion(state)) + '</strong></div><div><span>Research balance</span><strong>' + (state.research?.points || 0) +
    ' RP</strong></div><div><span>Update pipelines</span><strong>' + active.length + ' active</strong></div></div>' +
    '' +
    '<div class="workspace-actions"><button class="bt" onclick="selectTrainingTab(\'research\')">Open HR Research</button>' +
    '<button class="bt" onclick="openStoreVersionHistory()">App Store version history</button>' +
    '<button class="bt" onclick="selectLiveTab(\'banners\')">Plan banners</button></div>' +
    '<p class="mu">Banners unlock after Release QA.</p>' +
    (state.ui?.updateError ? '<p class="bad" role="alert">' + esc(state.ui.updateError) + '</p>' : '') + '</section>' +
    (includePlans ? releasePlannerScreen() : '') + '<div class="workspace-grid">' + ['patch', 'event', 'chapter'].map(type => type === 'event' ? eventPresetCards() : updateCard(type)).join('') +
    '<section class="c workspace-panel"><h3>Characters and weapons ' + '' + '</h3>' +
    '<p class="ok">Release reward: +' + RELEASE_REWARDS.character + ' RP per character · +' + RELEASE_REWARDS.weapon + ' RP per weapon</p>' +
    (!rosterResearchAllowed ? researchRequirement('roster') : '') + '<button class="bt" onclick="selectLiveTab(\'roster\')">Open Roster</button></section></div>' +
    featureCards() + '<header class="workspace-header"><h3>In development</h3></header>' +
    (active.length ? active.map(updatePipeline).join('') : '<section class="c empty-state"><p>No active projects. Commission something new to get started.</p></section>');
}

function releasedUpdatesScreen() {
  const state = runtime.S;
  const completed = (state.updates || []).filter(update => update.done && !update.launchEvent).slice().reverse();
  const releases = (state.releases || []).filter(release => !release.legacy && release.type !== 'launch').slice().reverse();
  return '<header class="workspace-header"><div><h2>Released content history</h2>' +
    '<p class="mu">Completed updates are archived here, separate from current production. App Store version history remains in Social.</p></div></header>' +
    '<section class="c"><div class="workspace-stats"><div><span>Released content</span><strong>' + completed.length +
    '</strong></div><div><span>Current version</span><strong>' + esc(currentGameVersion(state)) +
    '</strong></div><div><span>Recorded releases</span><strong>' + releases.length + '</strong></div></div>' +
    '<button class="bt" onclick="openStoreVersionHistory()">Open App Store version history</button></section>' +
    (completed.length ? completed.map(update => {
      const found = (state.releasePlans || []).find(plan =>
        plan.status === 'published' && (plan.contentKeys || []).includes('u:' + update.id));
      return '<details class="c dashboard-drawer released-update-history" data-released-update-id="' + update.id +
        '"><summary>' + esc(update.name || 'Update') + ' · ' +
        esc(found?.version || found?.publishedVersion || 'Published') + '</summary>' +
        updatePipeline(update) + '</details>';
    }).join('') : '<section class="c empty-state"><p>No updates have been released yet. Published updates will appear here automatically.</p></section>');
}
export { updatesScreen, updatePipeline, releasedUpdatesScreen, featureCards, eventPresetCards, cosmeticPresetCards };
