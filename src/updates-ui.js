import { isFeatureUpdate } from './feature-production.js';
import { projectCash, projectResearch } from './company-resources.js';
import { developmentCost } from './development-costs.js';
import { UPDATE_TYPES } from './config.js';
import { LIVE_EVENT_PRESETS, LIVE_COSMETIC_PRESETS } from './live-content-catalog.js';
import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { canDevelopLive, requiredResearch, researchStatus, RESEARCH } from './research.js';
import { researchProductionQuote } from './research-progression.js';
import { RELEASE_REWARDS, currentGameVersion } from './releases.js';
import { cosmeticTargetAvailable } from './release-planning.js';
import { bars, stageView } from './ui.js';
import { inlineAdvisor } from './advisor-ui.js';
import { releasePlannerScreen } from './release-planning-ui.js';
import { canCommissionForRelease, pendingReleasePlan } from './release-planning.js';
import { assignedFlagships, launchEventPlan } from './live-event-calendar.js';
import { featureCards } from './live-feature-ui.js';

const UPDATE_DESCRIPTIONS = {
  patch: 'Fix player-reported issues. Available after launch.',
  event: 'Create a new in-game event.',
  chapter: 'Add a new story chapter.'
};

function researchRequirement(type) {
  const topic = RESEARCH.find(item => item.id === requiredResearch(type));
  return topic ? '<p class="workspace-notice">Requires <b>' + esc(topic.name) + '</b> · ' + researchStatus(runtime.S,topic.id).cost +
    ' RP <button class="bt" onclick="openReleaseResearch(\'' + topic.id + '\')">View research</button></p>' : '';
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
    (!allowed || projectCash(state) < quote.cost ? ' disabled' : '') + '>Develop ' + esc(update.name.toLowerCase()) +
    '</button>' + (allowed && projectCash(state) < quote.cost ? '<p class="bad">Insufficient cash.</p>' : '') + '</section>';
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
      const unavailable = !allowed || projectCash(state) < quote.cost ||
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
    '' +
    (!researched ? researchRequirement('event') : '') +
    section('flagship', '★ Flagship events · ' + Math.min(flagships,1) + '/1',
      prelaunch ? 'One flagship for launch.' :
        'One flagship per update.') +
    section('general', 'General events', '') +
    '</section>';
}
function cosmeticPresetCards() {
  const state = runtime.S, allowed = canCommissionForRelease(state) && canDevelopLive(state, 'cosmetic');
  if(!canDevelopLive(state,'cosmetic'))return '<section class="c workspace-panel" data-live-project-type="cosmetic">'+
    '<h3>Create cosmetics</h3>'+researchRequirement('cosmetic')+'</section>';
  const candidates = (state.items || []).filter(item => cosmeticTargetAvailable(state,item));
  return '<section class="c workspace-panel" data-live-project-type="cosmetic"><h3>Create cosmetics</h3>' +
    '<p class="mu">Choose any released or planned character or weapon. Unreleased targets must be included in the same release package.</p>' +
    '<div class="workspace-grid live-preset-grid">' +
    LIVE_COSMETIC_PRESETS.map(preset => {
      const quote = researchProductionQuote(state, 'cosmetic', developmentCost(state, preset.cost), preset.need);
      const eligible = !preset.target ? [] : candidates.filter(item =>
        item.t?.endsWith(preset.target === 'character' ? 'c' : 'w'));
      return '<article class="research-card live-preset-card"><div class="live-preset-head"><span>' +
        preset.icon + '</span><h4>' + esc(preset.name) + '</h4></div>' +
        '<p class="mu">' + esc(preset.description) + '</p>' +
        (preset.target ? '<label for="cosmetic-target-' + preset.id +
          '">Apply to <select id="cosmetic-target-' + preset.id +
          '" aria-label="Choose a released or planned ' + preset.target + '">' +
          (eligible.length ? eligible.map(item => '<option value="' + item.id + '">' +
            esc(item.n) + (item.done && !item.releasePending ? ' · Released' :
              item.done ? ' · Awaiting release' : ' · In production') + '</option>').join('') : '<option value="">No released or planned ' +
            preset.target + 's available</option>') + '</select></label>' : '') +
        '<p><b>' + $f(quote.cost) + '</b> · ' + quote.need + ' work pts · +' +
        RELEASE_REWARDS.cosmetic + ' RP</p>' +
        '<button type="button" class="bt on" onclick="commissionCosmeticPreset(\'' +
        preset.id + '\')"' + (!allowed || projectCash(state) < quote.cost ||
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
      Number(pipeline.need.toFixed(2)) + ' work points · ' + (update.done ? 'Finished steps cannot be changed.' :
        '+' + (RELEASE_REWARDS[update.type] || 0) + ' RP when the complete pipeline ships.') + '</p>' +
      bars(pipeline.prog, pipeline.need, 'update:' + update.id) + (update.done ? '<details><summary>Production history</summary>' : '') +
      stageView(pipeline, 'update:' + update.id) + (update.done ? '</details>' : '') :
      '<p class="mu">' + (update.done ? 'Earlier production details are not available.' :
        'No active work on this update.') + '</p>') + '</section>';
}

function updatesScreen({ includePlans = true, compact = false, embedded = false,
  types = ['patch','event','chapter'], includeFeatures = true } = {}) {
  const state = runtime.S;
  const header = '<header class="workspace-header"><div><h2>Live updates</h2></div></header>';
  if (state.ph !== 3) return header + '<section class="c empty-state"><h3>Your live development pipeline starts after launch</h3>' +
    '<p>Earn ' + RELEASE_REWARDS.launch + ' RP at launch to start researching new features.</p></section>';
  const updates = Array.isArray(state.updates) ? state.updates : [];
  const active = updates.filter(update => !update.done);
  const rosterResearchAllowed = canDevelopLive(state, 'roster');
  const rosterAllowed = rosterResearchAllowed && canCommissionForRelease(state);
  if (compact) return '<details class="' + (embedded ? 'dashboard-drawer' : 'c dashboard-drawer') +
    ' live-new-projects" data-detail-key="live:new-updates">' +
    '<summary>Commission content · ' + types.map(type => UPDATE_TYPES[type]?.name || type).join(', ') +
    (includeFeatures ? ', new features' : '') + '</summary>' +
    '' +
    (!canCommissionForRelease(state) ? (pendingReleasePlan(state) ?
      '<p class="workspace-notice">Review the current plan. <button class="bt" onclick="selectLiveTab(\'releases\')">Release Planner</button></p>' :
      '<p class="workspace-notice"><button class="bt" onclick="openNewLiveUpdate()">Create new update</button></p>') : '') +
    (state.ui?.updateError ? '<p class="bad" role="alert">' + esc(state.ui.updateError) + '</p>' : '') +
    inlineAdvisor('updates') + '<div class="workspace-grid">' +
    types.filter(type => ['patch','event','chapter','cosmetic'].includes(type)).map(type =>
      type === 'event' ? eventPresetCards() : type === 'cosmetic' ? cosmeticPresetCards() : updateCard(type)).join('') + '</div>' +
    (includeFeatures ? featureCards() : '') + '</details>';
  const other=active.filter(update=>!isFeatureUpdate(update.type));
  return header + inlineAdvisor('updates') + '<section class="c workspace-panel"><div class="workspace-stats"><div><span>Released version</span><strong>' +
    esc(currentGameVersion(state)) + '</strong></div><div><span>Research balance</span><strong>' + projectResearch(state) +
    ' RP</strong></div><div><span>Update pipelines</span><strong>' + active.length + ' active</strong></div></div>' +
    '' +
    '<div class="workspace-actions"><button class="bt" onclick="selectTab(\'research\')">Open R&D Research</button>' +
    '<button class="bt" onclick="openStoreVersionHistory()">App Store version history</button>' +
    '<button class="bt" onclick="selectLiveTab(\'banners\')">Plan banners</button></div>' +
    '<p class="mu">Banners require passed Release QA.</p>' +
    (state.ui?.updateError ? '<p class="bad" role="alert">' + esc(state.ui.updateError) + '</p>' : '') + '</section>' +
    (includePlans ? releasePlannerScreen() : '') + '<div class="workspace-grid">' + ['patch', 'event', 'chapter'].map(type => type === 'event' ? eventPresetCards() : updateCard(type)).join('') +
    '<section class="c workspace-panel"><h3>Characters and weapons ' + '' + '</h3>' +
    '<p class="ok">Release reward: +' + RELEASE_REWARDS.character + ' RP per character · +' + RELEASE_REWARDS.weapon + ' RP per weapon</p>' +
    (!rosterResearchAllowed ? researchRequirement('roster') : '') + '<button class="bt" onclick="selectLiveTab(\'roster\')">Open Roster</button></section></div>' +
    featureCards() + (other.length ? '<header class="workspace-header"><h3>In development</h3></header>' +
      other.map(updatePipeline).join('') : '');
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
