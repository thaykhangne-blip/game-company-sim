import { UPDATE_TYPES, LIVE_FEATURES } from './config.js';
import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { canDevelopLive, canDevelopFeature, requiredResearch, RESEARCH } from './research.js';
import { researchProductionQuote, requiredFeatureResearch } from './research-progression.js';
import { RELEASE_REWARDS, currentGameVersion } from './releases.js';
import { bars, stageView } from './ui.js';
import { inlineAdvisor } from './advisor-ui.js';
import { releasePlannerScreen } from './release-planning-ui.js';
import { canCommissionForRelease } from './release-planning.js';

const UPDATE_DESCRIPTIONS = {
  patch: 'Resolve player complaints through triage, repairs and verification. Patches are always available after launch.',
  event: 'Build a seasonal event with its own design, assets, implementation and testing.',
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
  const quote = researchProductionQuote(state, type, update.cost, update.need);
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
  const state = runtime.S, update = UPDATE_TYPES.feature,
    researchAllowed = canDevelopLive(state, 'feature'), allowed = researchAllowed && canCommissionForRelease(state);
  const quote = researchProductionQuote(state, 'feature', update.cost, update.need);
  return '<section class="c workspace-panel" data-live-project-type="feature"><h3>New game features</h3><p class="mu">Each predefined feature gets a separate four-stage pipeline: specification, prototype, implementation and release verification. A feature can be developed once per game.</p>' +
    (!researchAllowed ? researchRequirement('feature') : '') + '<div class="workspace-grid">' + LIVE_FEATURES.map(feature => {
      const existing = state.updates?.find(item => item.featureId === feature.id);
      const featureAllowed = canDevelopFeature(state, feature.id), research = RESEARCH.find(topic => topic.id === requiredFeatureResearch(feature.id));
      return '<article class="research-card"><h4>' + esc(feature.name) + '</h4><p class="mu">' + esc(feature.description) +
        '</p><p>' + $f(quote.cost) + ' · ' + quote.need + ' work points · +' + RELEASE_REWARDS.feature + ' RP on release</p>' +
        (feature.stages ? '<p class="mu">' + feature.stages.map(([name]) => esc(name)).join(' → ') + '</p>' : '') +
        (research && !featureAllowed && !existing ? '<p class="workspace-notice">Requires <b>' + esc(research.name) + '</b> · ' + research.cost +
          ' RP after its prerequisites. <button class="bt" onclick="selectTrainingTab(\'research\')">Open HR Research</button></p>' : '') +
        (existing ? '<span class="research-status">' + (existing.done ? 'Released' : existing.ready ? 'Awaiting publication' : 'In development') + '</span>' :
          '<button class="bt on" onclick="commissionUpdate(\'feature\',\'' + feature.id + '\')"' +
          (!allowed || !featureAllowed || state.cash < quote.cost ? ' disabled' : '') + '>Develop feature</button>') + '</article>';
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
  const header = '<header class="workspace-header"><div><h2>Live updates</h2><p class="mu">Plan the next release, develop each stage and earn research points when it ships.</p></div></header>';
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
    '<p class="mu">New projects develop in stages, then join a version after release QA.</p>' +
    (!canCommissionForRelease(state) ? '<p class="workspace-notice">Create a new update in Overview to unlock commissions. <button class="bt" onclick="selectLiveTab(\'overview\')">Open Overview</button></p>' : '') +
    (state.ui?.updateError ? '<p class="bad" role="alert">' + esc(state.ui.updateError) + '</p>' : '') +
    inlineAdvisor('updates') + '<div class="workspace-grid">' +
    types.filter(type => ['patch','event','chapter'].includes(type)).map(updateCard).join('') + '</div>' +
    (includeFeatures ? featureCards() : '') + '</details>';
  return header + inlineAdvisor('updates') + '<section class="c workspace-panel"><div class="workspace-stats"><div><span>Released version</span><strong>' +
    esc(currentGameVersion(state)) + '</strong></div><div><span>Research balance</span><strong>' + (state.research?.points || 0) +
    ' RP</strong></div><div><span>Update pipelines</span><strong>' + active.length + ' active</strong></div></div>' +
    '<p class="mu">Approve each stage to begin work. Specialists share their capacity across all active projects. Released choices affect satisfaction and paid banner demand; commissioning alone does not award research.</p>' +
    '<div class="workspace-actions"><button class="bt" onclick="selectTrainingTab(\'research\')">Open HR Research</button>' +
    '<button class="bt" onclick="openStoreVersionHistory()">App Store version history</button>' +
    '<button class="bt" onclick="selectLiveTab(\'banners\')">Plan banners</button></div>' +
    '<p class="mu">Starting a live update, roster member or aspect improvement reopens banner planning for as long as that work remains unfinished.</p>' +
    (state.ui?.updateError ? '<p class="bad" role="alert">' + esc(state.ui.updateError) + '</p>' : '') + '</section>' +
    (includePlans ? releasePlannerScreen() : '') + '<div class="workspace-grid">' + ['patch', 'event', 'chapter'].map(updateCard).join('') +
    '<section class="c workspace-panel"><h3>Characters and weapons</h3><p class="mu">Commission new roster members through their individual eight-stage character or six-stage weapon pipelines.</p>' +
    '<p class="ok">Release reward: +' + RELEASE_REWARDS.character + ' RP per character · +' + RELEASE_REWARDS.weapon + ' RP per weapon</p>' +
    (!rosterResearchAllowed ? researchRequirement('roster') : '') + '<button class="bt" onclick="selectLiveTab(\'roster\')">Open Roster</button></section></div>' +
    featureCards() + '<header class="workspace-header"><h3>In development</h3></header>' +
    (active.length ? active.map(updatePipeline).join('') : '<section class="c empty-state"><p>No update is in production. Choose a new project above.</p></section>');
}

function releasedUpdatesScreen() {
  const state = runtime.S;
  const completed = (state.updates || []).filter(update => update.done).slice().reverse();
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
export { updatesScreen, updatePipeline, releasedUpdatesScreen };
