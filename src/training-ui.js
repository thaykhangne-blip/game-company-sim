import { runtime } from './state.js';
import { esc, n } from './utils.js';
import { RESEARCH, researchStatus, unlockResearch } from './research.js';
import { RESEARCH_BRANCHES, researchUnlockBudget } from './research-progression.js';
import { RELEASE_REWARDS } from './releases.js';
import { TRAINING_TABS } from './navigation.js';
import { staffScreen, recruitmentScreen, facilitiesScreen } from './staff-ui.js';
import { R, hud } from './ui.js';

const UNLOCK_LABELS = {
  character: 'New characters', weapon: 'New weapons', event: 'Seasonal events',
  chapter: 'Story chapters', feature: 'New game features'
};
const points = value => Number.isFinite(value) ? Math.max(0, value) : 0;

function researchCard(state, topic) {
  const status = researchStatus(state, topic.id);
  const budget = researchUnlockBudget(state, topic.id, RESEARCH);
  const prerequisites = topic.requires.map(id => {
    const prerequisite = RESEARCH.find(entry => entry.id === id);
    const complete = state.research?.unlocked?.[id] === true;
    return '<span class="' + (complete ? 'ok' : 'mu') + '">' + (complete ? '✓ ' : '') + esc(prerequisite?.name || id) + '</span>';
  }).join(', ');
  const label = status.unlocked ? 'Research complete' : status.available ? 'Research for ' + topic.cost + ' RP' :
    state.ph !== 3 ? 'Available after launch' : status.missing.length ? 'Prerequisite needed' : 'Need ' + Math.ceil(topic.cost - status.points) + ' more RP';
  return '<article class="c research-card' + (status.unlocked ? ' is-unlocked' : '') + '">' +
    '<div class="workspace-header"><h3>' + esc(topic.name) + '</h3><span class="research-cost">' + topic.cost + ' RP</span></div>' +
    '<p>' + esc(topic.description) + '</p><div class="config-frame"><strong>' + (topic.effects ? 'Production benefit' : 'Unlocks') + '</strong><p class="research-unlocks">' +
    (topic.effectDescription ? esc(topic.effectDescription) : topic.unlocks.filter(id => UNLOCK_LABELS[id]).map(id => esc(UNLOCK_LABELS[id])).join(' · ')) + '</p></div>' +
    '<p class="research-prerequisites"><span class="mu">Prerequisite: </span>' + (prerequisites || 'None') + '</p>' +
    (!status.unlocked && budget.ok ? '<div class="config-frame research-budget"><strong>Remaining path: ' + budget.totalCost + ' RP</strong>' +
      '<p class="mu">' + (budget.prerequisiteCost ? budget.prerequisiteCost + ' RP of prerequisites + ' + topic.cost + ' RP for this topic. ' : '') +
      (budget.shortfall ? 'Earn ' + n(budget.shortfall) + ' more RP to fund this path; ' + Math.ceil(budget.shortfall / RELEASE_REWARDS.patch) +
        ' published quality patches at ' + RELEASE_REWARDS.patch + ' RP would cover it. Other content and bundles can earn more.' :
        'Your current balance covers this path. Complete any remaining prerequisites before this topic.') + '</p>' +
      (budget.missing.length ? '<details data-detail-key="research-path:' + topic.id + '"><summary>Research order</summary><ol>' + budget.path.map(id => {
        const entry = RESEARCH.find(topic => topic.id === id);
        return '<li>' + esc(entry.name) + ' · ' + entry.cost + ' RP</li>';
      }).join('') + '</ol></details>' : '') + '</div>' : '') +
    '<p class="research-status ' + (status.unlocked ? 'ok' : 'mu') + '">' +
    (status.unlocked ? '✓ Available in Development.' : status.available ? 'Ready to research.' : esc(status.reason)) + '</p>' +
    '<button class="bt' + (status.available ? ' on' : '') + '" onclick="researchTopic(\'' + topic.id + '\')"' +
    (status.available ? '' : ' disabled') + '>' + esc(label) + '</button></article>';
}

function researchBranchSection(state, branch) {
  const topics = branch.topics.map(id => RESEARCH.find(topic => topic.id === id)).filter(Boolean);
  const completed = topics.filter(topic => researchStatus(state, topic.id).unlocked).length;
  const next = topics.map(topic => ({ topic, budget: researchUnlockBudget(state, topic.id, RESEARCH) }))
    .filter(entry => entry.budget.ok && !entry.budget.unlocked).sort((a, b) => a.budget.totalCost - b.budget.totalCost)[0];
  const first = next ? RESEARCH.find(topic => topic.id === next.budget.path[0]) : null;
  return '<section class="research-branch" aria-labelledby="research-' + branch.id + '"><header class="workspace-header"><div><h3 id="research-' + branch.id + '">' +
    esc(branch.name) + '</h3><p class="mu">' + esc(branch.description) + '</p></div><span class="research-status">' + completed + ' / ' + topics.length +
    ' completed</span></header>' + (next ? '<p class="config-caption"><b>Next step:</b> ' + esc(first.name) + ' · ' + first.cost + ' RP. ' +
      (next.budget.shortfall ? n(next.budget.shortfall) + ' more RP funds the remaining path to ' + esc(next.topic.name) + '.' :
        'The remaining path to ' + esc(next.topic.name) + ' is affordable.') + '</p>' : '<p class="ok">This research branch is complete.</p>') +
    '<div class="workspace-grid research-list">' + topics.map(topic => researchCard(state, topic)).join('') + '</div></section>';
}

function researchScreen() {
  const state = runtime.S, live = state.ph === 3;
  const balance = points(state.research?.points), earned = points(state.research?.earned);
  const completed = RESEARCH.filter(topic => state.research?.unlocked?.[topic.id] === true).length;
  return '<section class="c workspace-panel"><div class="m workspace-stats"><div><span class="mu">Available research</span><b>' + n(balance) + ' RP</b></div>' +
    '<div><span class="mu">Research earned</span><b>' + n(earned) + ' RP</b></div><div><span class="mu">Topics completed</span><b>' + completed + ' / ' + RESEARCH.length + '</b></div></div>' +
    '<p>' + (live ? 'Research unlocks new update types in Development. Points are awarded when a release ships, so complete development pipelines to fund the next unlock.' :
      'Research becomes available when your game goes live. Your initial release awards ' + RELEASE_REWARDS.launch + ' RP; shipping updates earns more.') + '</p>' +
    '<p class="mu">Quality patches and improvements are available after launch without research. Research is a permanent unlock for this game.</p>' +
    (state.ui?.researchError ? '<p class="bad" role="alert">' + esc(state.ui.researchError) + '</p>' : '') +
    (state.ui?.researchMessage ? '<p class="ok" role="status">' + esc(state.ui.researchMessage) + '</p>' : '') + '</section>' +
    RESEARCH_BRANCHES.map(branch => researchBranchSection(state, branch)).join('');
}

function trainingScreen() {
  const selected = runtime.S.ui?.trainingTab;
  const tab = TRAINING_TABS.some(([key]) => key === selected) ? selected : 'research';
  const content = tab === 'staff' ? staffScreen() : tab === 'recruitment' ? recruitmentScreen() : tab === 'facilities' ? facilitiesScreen() : researchScreen();
  return '<header class="workspace-header"><div><h2>👥 HR</h2><p class="mu">Recruit specialists, manage staff, improve facilities and research new capabilities.</p></div></header>' +
    '<nav class="subnav training-subnav" aria-label="HR areas">' + TRAINING_TABS.map(([key, label]) =>
      '<button class="bt subnav-button ' + (tab === key ? 'on' : '') + '" ' + (tab === key ? 'aria-current="page" ' : '') +
      'onclick="selectTrainingTab(\'' + key + '\')">' + label + '</button>').join('') + '</nav>' +
    '<div class="training-content" id="training-' + tab + '">' + content + '</div>';
}

function researchTopic(id) {
  const result = unlockResearch(runtime.S, id);
  runtime.S.ui ||= {};
  runtime.S.ui.researchError = result.ok ? '' : result.error;
  runtime.S.ui.researchMessage = result.ok ? result.topic.name + ' unlocked. ' +
    (result.topic.effectDescription || 'Its production options are now available in Development.') : '';
  R();
  hud();
  return result.ok;
}

export { trainingScreen, researchScreen, researchTopic };
