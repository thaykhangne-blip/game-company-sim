import { runtime } from './state.js';
import { esc, n } from './utils.js';
import { RESEARCH, researchStatus, unlockResearch } from './research.js';
import { RELEASE_REWARDS } from './releases.js';
import { R, hud } from './ui.js';

const UNLOCK_LABELS = {
  character: 'New characters', weapon: 'New weapons', event: 'Seasonal events',
  chapter: 'Story chapters', feature: 'New game features'
};
const points = value => Number.isFinite(value) ? Math.max(0, value) : 0;

function researchCard(state, topic) {
  const status = researchStatus(state, topic.id);
  const prerequisites = topic.requires.map(id => {
    const prerequisite = RESEARCH.find(entry => entry.id === id);
    const complete = state.research?.unlocked?.[id] === true;
    return '<span class="' + (complete ? 'ok' : 'mu') + '">' + (complete ? '✓ ' : '') + esc(prerequisite?.name || id) + '</span>';
  }).join(', ');
  const label = status.unlocked ? 'Research complete' : status.available ? 'Research for ' + topic.cost + ' RP' :
    state.ph !== 3 ? 'Available after launch' : status.missing.length ? 'Prerequisite needed' : 'Need ' + Math.ceil(topic.cost - status.points) + ' more RP';
  return '<article class="c research-card' + (status.unlocked ? ' is-unlocked' : '') + '">' +
    '<div class="workspace-header"><h3>' + esc(topic.name) + '</h3><span class="research-cost">' + topic.cost + ' RP</span></div>' +
    '<p>' + esc(topic.description) + '</p><div class="config-frame"><strong>Unlocks</strong><p class="research-unlocks">' +
    topic.unlocks.filter(id => UNLOCK_LABELS[id]).map(id => esc(UNLOCK_LABELS[id])).join(' · ') + '</p></div>' +
    '<p class="research-prerequisites"><span class="mu">Prerequisite: </span>' + (prerequisites || 'None') + '</p>' +
    '<p class="research-status ' + (status.unlocked ? 'ok' : 'mu') + '">' +
    (status.unlocked ? '✓ Available in Development.' : status.available ? 'Ready to research.' : esc(status.reason)) + '</p>' +
    '<button class="bt' + (status.available ? ' on' : '') + '" onclick="researchTopic(\'' + topic.id + '\')"' +
    (status.available ? '' : ' disabled') + '>' + esc(label) + '</button></article>';
}

function trainingScreen() {
  const state = runtime.S, live = state.ph === 3;
  const balance = points(state.research?.points), earned = points(state.research?.earned);
  const completed = RESEARCH.filter(topic => state.research?.unlocked?.[topic.id] === true).length;
  return '<header class="workspace-header"><div><h2>🎓 Training</h2><p class="mu">Turn experience from shipped releases into new development capabilities.</p></div></header>' +
    '<section class="c workspace-panel"><div class="m workspace-stats"><div><span class="mu">Available research</span><b>' + n(balance) + ' RP</b></div>' +
    '<div><span class="mu">Research earned</span><b>' + n(earned) + ' RP</b></div><div><span class="mu">Topics completed</span><b>' + completed + ' / ' + RESEARCH.length + '</b></div></div>' +
    '<p>' + (live ? 'Research unlocks new update types in Development. Points are awarded when a release ships, so complete development pipelines to fund the next unlock.' :
      'Research becomes available when your game goes live. Your initial release awards ' + RELEASE_REWARDS.launch + ' RP; shipping updates earns more.') + '</p>' +
    '<p class="mu">Quality patches and improvements are available after launch without research. Research is a permanent unlock for this game.</p>' +
    (state.ui?.researchError ? '<p class="bad" role="alert">' + esc(state.ui.researchError) + '</p>' : '') +
    (state.ui?.researchMessage ? '<p class="ok" role="status">' + esc(state.ui.researchMessage) + '</p>' : '') + '</section>' +
    '<div class="workspace-grid research-list">' + RESEARCH.map(topic => researchCard(state, topic)).join('') + '</div>';
}

function researchTopic(id) {
  const result = unlockResearch(runtime.S, id);
  runtime.S.ui ||= {};
  runtime.S.ui.researchError = result.ok ? '' : result.error;
  runtime.S.ui.researchMessage = result.ok ? result.topic.name + ' unlocked. Its production options are now available in Development.' : '';
  R();
  hud();
  return result.ok;
}

export { trainingScreen, researchTopic };
