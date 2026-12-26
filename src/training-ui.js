import { projectResearch } from './company-resources.js';
import { runtime } from './state.js';
import { esc, n } from './utils.js';
import { RESEARCH, researchByKey, researchStatus, unlockResearch } from './research.js';
import { RESEARCH_BRANCHES, researchUnlockBudget, researchProductionQuote } from './research-progression.js';
import { RELEASE_REWARDS } from './releases.js';
import { HR_TABS, selectTab } from './navigation.js';
import { wellbeingScreen, leaveScreen, hrCasesScreen } from './hr-wellbeing-ui.js';
import { benefitsScreen } from './hr-career-ui.js';
import { staffScreen, recruitmentScreen, facilitiesScreen } from './staff-ui.js';
import { workforceTeamsScreen } from './workforce-teams-ui.js';
import { managerScreen } from './manager-ui.js';
import { R, hud } from './ui.js';
import { inlineAdvisor } from './advisor-ui.js';

const UNLOCK_LABELS = {
  character: 'New characters', weapon: 'New weapons', event: 'Seasonal events',
  chapter: 'Story chapters', feature: 'New game features'
};
const points = value => Number.isFinite(value) ? Math.max(0, value) : 0;

const RESEARCH_FOCUS = ['all', ...RESEARCH_BRANCHES.map(branch => branch.id)];
const BRANCH_ICONS = { 'feature-design':'🎯', production:'⚙️', roster:'🎭', 'live-operations':'📡', 'game-systems':'🧩',
  graphics:'🖥️', sound:'🔊', languages:'🌐' };
const topicBranch = topic => RESEARCH_BRANCHES.find(branch => branch.topics.includes(topic.id));
function topicTier(topic, trail = []) {
  if(topic.track)return topic.tier;
  if (trail.includes(topic.id)) return 1;
  const prerequisites = topic.requires.map(id => researchByKey(id)).filter(Boolean);
  return Math.max(topic.tier || 1, prerequisites.length ?
    1 + Math.max(...prerequisites.map(entry => topicTier(entry, [...trail,topic.id]))) : 1);
}
function researchFocus(state) {
  const value = state?.ui?.researchFocus;
  return RESEARCH_FOCUS.includes(value) ? value : 'all';
}
function setResearchFocus(value) {
  if (runtime.S?.ph!==3 || !RESEARCH_FOCUS.includes(value) || !runtime.S.ui) return false;
  runtime.S.ui.researchFocus = value;
  R();
  return true;
}

// Reveal the blocking unlock even if the last visit filtered it out.
// The player still reviews the cost and buys it on the ordinary research card.
export function openReleaseResearch(id) {
  const state=runtime.S;
  const topic=RESEARCH.find(entry=>entry.id===id);
  if (!topic || state?.ph!==3 || !state.ui || runtime.modalOpen) return false;
  const branch=topicBranch(topic);
  if (topic.track || researchFocus(state)!=='all') state.ui.researchFocus=branch?.id || 'all';
  selectTab('research');
  const card=document.querySelector('[data-research-topic="'+topic.id+'"]');
  if (card) {
    card.tabIndex=-1;
    card.focus({preventScroll:true});
    card.scrollIntoView({block:'center',behavior:state.settings?.reducedMotion?'instant':'smooth'});
  }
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
    '<p class="mu">New commissions only.</p></div>' +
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
      [branch.id,branch.name,RESEARCH.filter(topic => branch.topics.includes(topic.id)),branch.icon||BRANCH_ICONS[branch.id]])]
      .map(([id,label,topics,icon]) => {
        const completed = topics.filter(topic => state.research?.unlocked?.[topic.id] === true).length;
        const progress = topics.length ? Math.round(completed/topics.length*100) : 0;
        return '<button type="button" class="research-lab-branch' + (focus === id ? ' is-active' : '') +
          '" aria-pressed="' + (focus===id) + '" onclick="setResearchFocus(\'' + id + '\')">' +
          '<span class="research-lab-branch-heading"><span>' + icon + ' ' + label +
          '</span><strong>' + completed + '/' + topics.length + '</strong></span>' +
          '<span class="research-lab-branch-track"><i style="width:' + progress + '%"></i></span>' +
          '<small>' + progress + '% researched · ' +
          topics.filter(topic=>researchStatus(state,topic.id).available).length+' ready</small></button>';
      }).join('') + '</div>';
}


export function researchCard(state, topic, prerequisiteAction='') {
  const status = researchStatus(state, topic.id);
  const budget = researchUnlockBudget(state, topic.id, RESEARCH);
  const branch = RESEARCH_BRANCHES.find(entry => entry.topics.includes(topic.id));
  const benefit = topic.effectDescription || topic.unlocks.filter(id => UNLOCK_LABELS[id])
    .map(id => UNLOCK_LABELS[id]).join(' · ') || topic.description;
  const missing = status.missing.map(id => researchByKey(id)?.name || id);
  const nextStudy = missing.length && budget.ok && budget.path.length ?
    researchByKey(budget.path[0]) : null;
  const mode = status.unlocked ? 'done' : status.available ? 'ready' : 'locked';
  const reason = status.unlocked ? '' : missing.length ? 'Requires ' + missing.join(' + ') :
    status.points < status.cost ? 'Need ' + n(status.cost - status.points) + ' more RP' : '';
  const levelDisplay = topic.maxLevel ? '<strong class="research-compact-level" data-research-level="' +
    status.level + '">Level ' + status.level + '/' + status.maxLevel +
    ' · Currently +' + status.level*2 + ' Polish</strong>' : '';
  return '<article class="research-compact-card research-' + mode + '" data-research-topic="' + esc(topic.id) +
    '" data-research-tier="' + topicTier(topic) + '">' +
    '<div class="research-compact-main"><div class="research-compact-title"><h4>' + esc(topic.name) +
    '</h4><span class="research-compact-price">' + (status.unlocked ? '✓ Unlocked' : status.cost + ' RP') +
    '</span></div><span class="research-compact-branch">' + esc(branch?.name || 'Research') + '</span>' +
    levelDisplay + '<p class="research-compact-benefit">' + esc(benefit) + '</p>' +
    '<span class="research-lab-tier">Tier ' + topicTier(topic) + '</span>' +
    (reason ? '<p class="research-compact-reason">' + esc(reason) + '</p>' : '') +
    (!status.unlocked && budget.ok && budget.missing.length ?
      '<details class="research-compact-details" data-detail-key="research-path:' + topic.id +
      '"><summary>View unlock path</summary><p>Remaining path: ' + n(budget.totalCost) +
      ' RP' + (budget.shortfall ? ' · ' + n(budget.shortfall) + ' RP short' : '') +
      '</p><ol>' + budget.path.map(id => {
        const required = researchByKey(id);
        const price = budget.pathCosts.find(entry => entry.id === id)?.cost;
        return '<li>' + esc(required?.name || id) + ' · ' + price + ' RP</li>';
      }).join('') + '</ol></details>' : '') + '</div>' +
    (prerequisiteAction || (nextStudy ?
      '<button type="button" class="bt" onclick="openReleaseResearch(\''+nextStudy.id+'\')" '+
      'aria-label="View prerequisite: '+esc(nextStudy.name)+'">View prerequisite</button>' :
      !status.unlocked ? '<button type="button" class="bt' + (status.available ? ' on' : '') +
      '" onclick="researchTopic(\'' + topic.id + '\')"'  + (status.available ? '' : 'disabled') +
      '>' + (status.available ? (topic.maxLevel ? 'Research Level ' + status.nextLevel + ' · ' : 'Research · ') + status.cost + ' RP' : 'Locked') +
      '</button>' : '<span class="research-compact-check" aria-label="Completed">✓</span>')) + '</article>';
}

function researchSection(id, title, note, entries, state) {
  if (!entries.length) return '';
  return '<section class="research-compact-section" aria-labelledby="' + id + '">' +
    '<header class="workspace-header"><div><h3 id="' + id + '">' + title +
    '</h3>' + (note ? '<p class="mu">' + note + '</p>' : '') +
    '</div><span class="research-status">' +
    entries.length + '</span></header><div class="research-compact-list">' +
    entries.map(topic => researchCard(state, topic)).join('') + '</div></section>';
}

function researchScreen(embedded=false) {
  const state = runtime.S;
  if(state.ph!==3)return '<section class="c empty-state"><h3>Available after launch</h3>'+
    '<p>Earn '+RELEASE_REWARDS.launch+' RP when your game goes live.</p></section>';
  const balance = points(state.research?.points);
  const focus = researchFocus(state);
  const completedTotal = RESEARCH.filter(topic => state.research?.unlocked?.[topic.id] === true).length;
  const earned = points(state.research?.earned);
  const invested = Math.max(0, earned - balance);
  const visibleTopics = focus === 'all' ? RESEARCH :
    RESEARCH.filter(topic => topicBranch(topic)?.id === focus);
  const statuses = visibleTopics.map(topic => ({ topic, status: researchStatus(state, topic.id) }));
  const completed = statuses.filter(entry => entry.status.unlocked).map(entry => entry.topic);
  const ready = statuses.filter(entry => entry.status.available)
    .sort((a,b) => topicTier(a.topic)-topicTier(b.topic) || a.status.cost-b.status.cost)
    .map(entry => entry.topic);
  const next = statuses.filter(entry => !entry.status.unlocked && !entry.status.available)
    .sort((a, b) => a.status.missing.length - b.status.missing.length ||
      topicTier(a.topic)-topicTier(b.topic) || a.status.cost - b.status.cost).map(entry => entry.topic);
  return (embedded ? '' : '<header class="workspace-header research-lab-header"><div><h2>🔬 R&D Lab / Research</h2>' +
    '</div>' +
    '<span class="workspace-phase">Active laboratory</span></header>') +
    '<section class="c research-compact-overview"><div class="research-compact-heading">' +
    '<div><h3>Technology portfolio</h3></div>' +
    '<div class="research-points-balance"><strong>' + n(projectResearch(state)) + ' RP</strong><span>Available research points</span></div></div>' +
    '<div class="research-compact-stats"><span><b>' + completedTotal + '/' + RESEARCH.length +
      '</b> technologies unlocked</span>' +
      '<span><b>' + n(invested) + '</b> RP invested</span>' +
      '<span><b>' + n(earned) + '</b> RP earned</span>' +
      '<span><b>' + statuses.filter(entry => entry.status.available).length + '</b> ready in view</span></div>' +
    '<p class="mu research-cost-rule">Each purchase adds 5 RP to remaining costs.</p>' +
    (state.ui?.researchError ? '<p class="bad" role="alert">' + esc(state.ui.researchError) + '</p>' : '') +
    (state.ui?.researchMessage ? '<p class="ok" role="status">' + esc(state.ui.researchMessage) + '</p>' : '') +
    '</section>' + branchSelector(state, statuses, focus) +
    projectedEfficiency(state) + inlineAdvisor('research') +
    researchSection('research-ready', 'Ready to research', '', ready, state) +
    researchSection('research-upcoming', 'Technology roadmap',
      '', next, state) +
    researchSection('research-complete', 'Completed', '', completed, state);
}
function trainingScreen(embedded=false) {
  const selected = runtime.S.ui?.trainingTab;
  const tab = HR_TABS.some(([key]) => key === selected) ? selected : 'recruitment';
  const content = tab === 'staff' ? staffScreen() : tab === 'facilities' ? facilitiesScreen() :
    tab === 'teams' ? workforceTeamsScreen() :
    tab === 'wellbeing' ? wellbeingScreen() : tab === 'leave' ? leaveScreen() :
    tab === 'managers' ? managerScreen() : tab === 'policies' ? benefitsScreen() :
    tab === 'cases' ? hrCasesScreen() : recruitmentScreen();
  return (embedded ? '' : '<header class="workspace-header"><div><h2>👥 HR</h2>' +
    '</div></header>' +
    '<nav class="subnav training-subnav" aria-label="HR areas">' + HR_TABS.map(([key, label]) =>
      '<button class="bt subnav-button ' + (tab === key ? 'on' : '') + '" ' + (tab === key ? 'aria-current="page" ' : '') +
      'onclick="selectTrainingTab(\'' + key + '\')">' + label + '</button>').join('') + '</nav>') +
    '<div class="training-content" id="training-' + tab + '">' + content + '</div>';
}
function researchTopic(id) {
  const result = unlockResearch(runtime.S, id);
  runtime.S.ui ||= {};
  runtime.S.ui.researchError = result.ok ? '' : result.error;
  runtime.S.ui.researchMessage = result.ok ?
    (result.topic.maxLevel ? result.topic.name + ': Level ' + result.level + '/' + result.maxLevel +
      ' complete. Future live releases gain up to +' + result.bonus + ' Polish.' :
      result.topic.track ? result.topic.name+' learned. '+result.topic.description :
      result.topic.name + ' unlocked. ' +
      (result.topic.effectDescription || 'Its production options are now available.')) : '';
  R();
  hud();
  return result.ok;
}

export { trainingScreen, researchScreen, researchTopic, setResearchFocus };
