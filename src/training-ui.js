import { runtime } from './state.js';
import { helpTip } from './ui-help.js';
import { esc, n } from './utils.js';
import { RESEARCH, researchStatus, unlockResearch } from './research.js';
import { RESEARCH_BRANCHES, researchUnlockBudget } from './research-progression.js';
import { RELEASE_REWARDS } from './releases.js';
import { TRAINING_TABS } from './navigation.js';
import { staffScreen, recruitmentScreen, facilitiesScreen } from './staff-ui.js';
import { R, hud } from './ui.js';
import { inlineAdvisor } from './advisor-ui.js';

const UNLOCK_LABELS = {
  character: 'New characters', weapon: 'New weapons', event: 'Seasonal events',
  chapter: 'Story chapters', feature: 'New game features'
};
const points = value => Number.isFinite(value) ? Math.max(0, value) : 0;

function researchCard(state, topic) {
  const status = researchStatus(state, topic.id);
  const budget = researchUnlockBudget(state, topic.id, RESEARCH);
  const branch = RESEARCH_BRANCHES.find(entry => entry.topics.includes(topic.id));
  const benefit = topic.effectDescription || topic.unlocks.filter(id => UNLOCK_LABELS[id])
    .map(id => UNLOCK_LABELS[id]).join(' · ') || topic.description;
  const missing = status.missing.map(id => RESEARCH.find(item => item.id === id)?.name || id);
  const mode = status.unlocked ? 'done' : status.available ? 'ready' : 'locked';
  const reason = status.unlocked ? 'Research complete' : state.ph !== 3 ? 'Available after launch' :
    missing.length ? 'Requires ' + missing.join(' + ') :
      status.points < topic.cost ? 'Need ' + n(topic.cost - status.points) + ' more RP' : 'Ready to research';
  return '<article class="research-compact-card research-' + mode + '">' +
    '<div class="research-compact-main"><div class="research-compact-title"><h4>' + esc(topic.name) +
    '</h4><span class="research-compact-price">' + (status.unlocked ? '✓ Unlocked' : topic.cost + ' RP') +
    '</span></div><span class="research-compact-branch">' + esc(branch?.name || 'Research') + '</span>' +
    '<p class="research-compact-benefit">' + esc(benefit) + '</p>' +
    '<p class="research-compact-reason' + (status.unlocked ? ' ok' : '') + '">' + esc(reason) + '</p>' +
    (!status.unlocked && budget.ok && budget.missing.length ?
      '<details class="research-compact-details" data-detail-key="research-path:' + topic.id +
      '"><summary>View unlock path</summary><p>Remaining path: ' + n(budget.totalCost) +
      ' RP' + (budget.shortfall ? ' · ' + n(budget.shortfall) + ' RP short' : '') +
      '</p><ol>' + budget.path.map(id => {
        const required = RESEARCH.find(item => item.id === id);
        return '<li>' + esc(required?.name || id) + ' · ' + (required?.cost ?? 0) + ' RP</li>';
      }).join('') + '</ol></details>' : '') + '</div>' +
    (!status.unlocked ? '<button type="button" class="bt' + (status.available ? ' on' : '') +
      '" onclick="researchTopic(\'' + topic.id + '\')"'  + (status.available ? '' : 'disabled') +
      '>' + (status.available ? 'Research · ' + topic.cost + ' RP' : 'Locked') +
      '</button>' : '<span class="research-compact-check" aria-label="Completed">✓</span>') + '</article>';
}

function researchSection(id, title, note, entries, state) {
  if (!entries.length) return '';
  return '<section class="research-compact-section" aria-labelledby="' + id + '">' +
    '<header class="workspace-header"><div><h3 id="' + id + '">' + title +
    '</h3><p class="mu">' + note + '</p></div><span class="research-status">' +
    entries.length + '</span></header><div class="research-compact-list">' +
    entries.map(topic => researchCard(state, topic)).join('') + '</div></section>';
}

function researchScreen() {
  const state = runtime.S, live = state.ph === 3;
  const balance = points(state.research?.points);
  const statuses = RESEARCH.map(topic => ({ topic, status: researchStatus(state, topic.id) }));
  const completed = statuses.filter(entry => entry.status.unlocked).map(entry => entry.topic);
  const ready = statuses.filter(entry => entry.status.available).map(entry => entry.topic);
  const next = statuses.filter(entry => !entry.status.unlocked && !entry.status.available)
    .sort((a, b) => a.status.missing.length - b.status.missing.length ||
      a.topic.cost - b.topic.cost).map(entry => entry.topic);
  return '<section class="c research-compact-overview"><div class="research-compact-heading">' +
    '<div><h3>Research ' + helpTip('Spend research points earned from released content to unlock capabilities.') + '</h3></div>' +
    '<div class="research-points-balance"><strong>' + n(balance) + ' RP</strong><span>Available research points</span></div></div>' +
    '<div class="research-compact-stats"><span><b>' + ready.length + '</b> ready now</span>' +
      '<span><b>' + completed.length + '/' + RESEARCH.length + '</b> unlocked</span>' +
      '<span><b>' + next.length + '</b> remaining</span></div>' +
    (!live ? '<p class="research-compact-note">Available after launch · Your initial release grants ' +
      RELEASE_REWARDS.launch + ' RP.</p>' :
      '<p class="research-compact-note">Earn more research points by publishing game updates. Unlocks are permanent.</p>') +
    (state.ui?.researchError ? '<p class="bad" role="alert">' + esc(state.ui.researchError) + '</p>' : '') +
    (state.ui?.researchMessage ? '<p class="ok" role="status">' + esc(state.ui.researchMessage) + '</p>' : '') +
    '</section>' + inlineAdvisor('research') +
    researchSection('research-ready', 'Ready to research', 'Spend your points on an available upgrade.', ready, state) +
    researchSection('research-upcoming', live ? 'Coming up' : 'Available after launch',
      'See what you need to unlock next.', next, state) +
    researchSection('research-complete', 'Completed', 'Your permanent studio upgrades.', completed, state);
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
