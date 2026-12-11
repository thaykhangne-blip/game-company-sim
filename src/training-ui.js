import { runtime } from './state.js';
import { esc, n } from './utils.js';
import { RESEARCH, researchStatus, unlockResearch } from './research.js';
import { RESEARCH_BRANCHES, researchUnlockBudget, researchProductionQuote } from './research-progression.js';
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

const RESEARCH_FOCUS = ['all', ...RESEARCH_BRANCHES.map(branch => branch.id)];
const BRANCH_ICONS = { production:'⚙️', roster:'🎭', 'live-operations':'📡', 'game-systems':'🧩' };
const topicBranch = topic => RESEARCH_BRANCHES.find(branch => branch.topics.includes(topic.id));
function topicTier(topic, trail = []) {
  if (trail.includes(topic.id)) return 1;
  const prerequisites = topic.requires.map(id => RESEARCH.find(entry => entry.id === id)).filter(Boolean);
  return Math.max(topic.tier || 1, prerequisites.length ?
    1 + Math.max(...prerequisites.map(entry => topicTier(entry, [...trail,topic.id]))) : 1);
}
function researchFocus(state) {
  const value = state?.ui?.researchFocus;
  return RESEARCH_FOCUS.includes(value) ? value : 'all';
}
function setResearchFocus(value) {
  if (!RESEARCH_FOCUS.includes(value) || !runtime.S?.ui) return false;
  runtime.S.ui.researchFocus = value;
  R();
  return true;
}
function projectedEfficiency(state) {
  const fields = [
    ['character','Character pipeline'],
    ['event','Event pipeline'],
    ['feature','Feature development'],
    ['release-qa','Release QA']
  ];
  return '<section class="c research-lab-impact"><div class="workspace-header"><div><h3>Studio technology impact</h3>' +
    '<p class="mu">Projected cost and work for a new commission; existing projects keep their original quotes.</p></div>' +
    '<span class="research-status">Live effects</span></div><div class="research-lab-impact-grid">' +
    fields.map(([kind,label]) => {
      const quote = researchProductionQuote(state,kind,1000,100);
      const costSaving = Math.round((1-quote.cost/1000)*1000)/10;
      const workSaving = Math.round((1-quote.need/100)*1000)/10;
      return '<div class="research-lab-impact-card"><b>' + label + '</b><div class="research-lab-impact-values">' +
        '<span><strong>' + workSaving + '%</strong> less work</span><span><strong>' +
        costSaving + '%</strong> lower cost</span></div><small>' +
        (quote.sources.length ? quote.sources.length + ' active technologies' : 'No efficiency technology unlocked yet') +
        '</small></div>';
    }).join('') + '</div></section>';
}
function branchSelector(state, statuses, focus) {
  return '<div class="research-lab-branch-grid" role="group" aria-label="Research specializations">' +
    [['all','All disciplines',RESEARCH,'🧪'],...RESEARCH_BRANCHES.map(branch =>
      [branch.id,branch.name,RESEARCH.filter(topic => branch.topics.includes(topic.id)),BRANCH_ICONS[branch.id]])]
      .map(([id,label,topics,icon]) => {
        const completed = topics.filter(topic => state.research?.unlocked?.[topic.id] === true).length;
        const progress = topics.length ? Math.round(completed/topics.length*100) : 0;
        return '<button type="button" class="research-lab-branch' + (focus === id ? ' is-active' : '') +
          '" aria-pressed="' + (focus===id) + '" onclick="setResearchFocus(\'' + id + '\')">' +
          '<span class="research-lab-branch-heading"><span>' + icon + ' ' + label +
          '</span><strong>' + completed + '/' + topics.length + '</strong></span>' +
          '<span class="research-lab-branch-track"><i style="width:' + progress + '%"></i></span>' +
          '<small>' + progress + '% researched</small></button>';
      }).join('') + '</div>';
}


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
  return '<article class="research-compact-card research-' + mode + '" data-research-topic="' + esc(topic.id) +
    '" data-research-tier="' + topicTier(topic) + '">' +
    '<div class="research-compact-main"><div class="research-compact-title"><h4>' + esc(topic.name) +
    '</h4><span class="research-compact-price">' + (status.unlocked ? '✓ Unlocked' : topic.cost + ' RP') +
    '</span></div><span class="research-compact-branch">' + esc(branch?.name || 'Research') + '</span>' +
    '<p class="research-compact-benefit">' + esc(benefit) + '</p>' +
    '<span class="research-lab-tier">Tier ' + topicTier(topic) + ' · ' +
      esc(missing.length ? missing.length + ' prerequisite(s) pending' : 'Prerequisites satisfied') + '</span>' +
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
  const state = runtime.S, live = state.ph === 3, balance = points(state.research?.points);
  const focus = researchFocus(state);
  const completedTotal = RESEARCH.filter(topic => state.research?.unlocked?.[topic.id] === true).length;
  const earned = points(state.research?.earned);
  const invested = Math.max(0, earned - balance);
  const visibleTopics = focus === 'all' ? RESEARCH :
    RESEARCH.filter(topic => topicBranch(topic)?.id === focus);
  const statuses = visibleTopics.map(topic => ({ topic, status: researchStatus(state, topic.id) }));
  const completed = statuses.filter(entry => entry.status.unlocked).map(entry => entry.topic);
  const ready = statuses.filter(entry => entry.status.available).map(entry => entry.topic)
    .sort((a,b) => topicTier(a)-topicTier(b) || a.cost-b.cost);
  const next = statuses.filter(entry => !entry.status.unlocked && !entry.status.available)
    .sort((a, b) => a.status.missing.length - b.status.missing.length ||
      topicTier(a.topic)-topicTier(b.topic) || a.topic.cost - b.topic.cost).map(entry => entry.topic);
  const recommended = ready[0] || next[0] || null;
  const recommendation = recommended ? researchUnlockBudget(state,recommended.id,RESEARCH) : null;
  return '<header class="workspace-header research-lab-header"><div><h2>🔬 R&D Lab / Research</h2>' +
    '<p class="mu">Shape your studio capabilities, specialize and plan the next generation of game content.</p></div>' +
    '<span class="workspace-phase">' + (live ? 'Active laboratory' : 'Unlocks after launch') + '</span></header>' +
    '<section class="c research-compact-overview"><div class="research-compact-heading">' +
    '<div><h3>Technology portfolio</h3><p class="mu">All RP spending and completed upgrades are permanent.</p></div>' +
    '<div class="research-points-balance"><strong>' + n(balance) + ' RP</strong><span>Available research points</span></div></div>' +
    '<div class="research-compact-stats"><span><b>' + completedTotal + '/' + RESEARCH.length +
      '</b> technologies unlocked</span>' +
      '<span><b>' + n(invested) + '</b> RP invested</span>' +
      '<span><b>' + n(earned) + '</b> RP earned</span>' +
      '<span><b>' + statuses.filter(entry => entry.status.available).length + '</b> ready in view</span></div>' +
    (!live ? '<p class="research-compact-note">Available after launch · Your initial release grants ' +
      RELEASE_REWARDS.launch + ' RP. Use this roadmap to plan ahead.</p>' :
      '<p class="research-compact-note">Earn RP by publishing releases. Prerequisites unlock advanced tiers; upgrades affect future work, never work already underway.</p>') +
    (state.ui?.researchError ? '<p class="bad" role="alert">' + esc(state.ui.researchError) + '</p>' : '') +
    (state.ui?.researchMessage ? '<p class="ok" role="status">' + esc(state.ui.researchMessage) + '</p>' : '') +
    '</section>' + branchSelector(state, statuses, focus) +
    (recommended ? '<section class="c research-lab-recommendation"><div><span class="research-lab-eyebrow">' +
      (ready.length ? 'AVAILABLE NOW' : 'NEXT RESEARCH PATH') + '</span>' +
      '<h3>' + esc(recommended.name) + '</h3><p class="mu">' + esc(recommended.effectDescription || recommended.description) + '</p></div>' +
      '<div class="research-lab-recommendation-budget"><b>' + n(recommendation?.totalCost ?? recommended.cost) +
      ' RP</b><small>Remaining path total</small>' +
      (recommendation?.shortfall ? '<small>' + n(recommendation.shortfall) + ' RP still needed</small>' : '') +
      '</div></section>' : '') +
    projectedEfficiency(state) + inlineAdvisor('research') +
    researchSection('research-ready', 'Ready to research', 'Available technology upgrades you can purchase right now.', ready, state) +
    researchSection('research-upcoming', live ? 'Technology roadmap' : 'Available after launch',
      'Follow prerequisite chains to discover advanced tiers.', next, state) +
    researchSection('research-complete', 'Completed', 'Technologies already operating at your studio.', completed, state);
}
function trainingScreen() {
  const selected = runtime.S.ui?.trainingTab;
  const tab = TRAINING_TABS.some(([key]) => key === selected) ? selected : 'recruitment';
  const content = tab === 'staff' ? staffScreen() : tab === 'facilities' ? facilitiesScreen() : recruitmentScreen();
  return '<header class="workspace-header"><div><h2>👥 HR</h2>' +
    '<p class="mu">Recruit, develop and manage the people behind your studio.</p></div></header>' +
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
    (result.topic.effectDescription || 'Its production options are now available in R&D Lab.') : '';
  R();
  hud();
  return result.ok;
}

export { trainingScreen, researchScreen, researchTopic, setResearchFocus };
