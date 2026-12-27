import { projectResearch } from './company-resources.js';
import { runtime } from './state.js';
import { esc, n } from './utils.js';
import { RESEARCH, researchByKey, researchStatus, unlockResearch } from './research.js';
import { RESEARCH_BRANCHES, researchUnlockBudget, researchProductionQuote } from './research-progression.js';
import { starters } from './technology-research.js';
import { catalogFinder } from './catalog-finder.js';
import { learnedAction, researchSuggestion } from './research-guide.js';
import { RESEARCH_COST_STEP } from './research-pricing.js';
import { featureResearchProgress, featureResearchGroups, studioResearchGroups, researchDestination, researchView } from './research-groups-ui.js';
import { RELEASE_REWARDS } from './releases.js';
import { HR_TABS, selectTab } from './navigation.js';
import { wellbeingScreen, leaveScreen, hrCasesScreen } from './hr-wellbeing-ui.js';
import { benefitsScreen } from './hr-career-ui.js';
import { staffScreen, recruitmentScreen, facilitiesScreen } from './staff-ui.js';
import { workforceTeamsScreen } from './workforce-teams-ui.js';
import { managerScreen } from './manager-ui.js';
import { R, hud, modal } from './ui.js';
import { postProduction } from './production-phase.js';
import { inlineAdvisor } from './advisor-ui.js';

const UNLOCK_LABELS = {
  character: 'New characters', weapon: 'New weapons', event: 'Seasonal events',
  chapter: 'Story chapters', feature: 'New game features'
};
const points = value => Number.isFinite(value) ? Math.max(0, value) : 0;

const RESEARCH_FOCUS = ['all','features','studio', ...RESEARCH_BRANCHES.map(branch => branch.id)];
function topicTier(topic, trail = []) {
  if(topic.track)return topic.tier;
  if (trail.includes(topic.id)) return 1;
  const prerequisites = topic.requires.map(id => researchByKey(id)).filter(Boolean);
  return Math.max(topic.tier || 1, prerequisites.length ?
    1 + Math.max(...prerequisites.map(entry => topicTier(entry, [...trail,topic.id]))) : 1);
}
function focusResearch(state,value) {
  state.ui.researchFocus=value;
  const {studio,area}=researchView(state);
  if(!studio)state.ui.researchArea=area;
  state.ui.researchMessage='';
  state.ui.researchError='';
}
function setResearchFocus(value) {
  const state=runtime.S;
  if (state?.ph!==3 || !RESEARCH_FOCUS.includes(value) || !state.ui) return false;
  focusResearch(state,value);
  R();
  const selector=value.startsWith('area-')?'[data-lab-area="'+value.slice(5)+'"]':'[data-lab-view="'+value+'"]';
  document.querySelector(selector)?.focus?.({preventScroll:true});
  return true;
}

// Reveal the blocking unlock even if the last visit filtered it out.
// The player still reviews the cost and buys it on the ordinary research card.
export function openReleaseResearch(id) {
  const state=runtime.S;
  const topic=researchByKey(id)||starters.find(item=>item.id===id);
  if (!topic || state?.ph!==3 || !state.ui || runtime.modalOpen) return false;
  focusResearch(state,researchDestination(topic));
  selectTab('research');
  const card=document.querySelector('[data-research-topic="'+topic.id+'"], [data-starter="'+topic.id+'"]');
  if (card) {
    const group=card.closest?.('details.lab-group');
    // Reveal immediately so a transitioning, hidden details panel doesn't
    // swallow focus when following an Advisor or prerequisite link.
    if(group){
      group.setAttribute('data-reveal','');
      group.open=true;
    }
    card.tabIndex=-1;
    card.focus({preventScroll:true});
    group?.removeAttribute('data-reveal');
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
    (status.unlocked && topic.featureId?learnedAction(state,topic):!status.unlocked && nextStudy && !prerequisiteAction?
      '<button type="button" class="catalog-link" onclick="trackResearch(\''+topic.id+'\')">Track</button>':'')+
    (prerequisiteAction || (nextStudy ?
      '<button type="button" class="bt" onclick="openReleaseResearch(\''+nextStudy.id+'\')" '+
      'aria-label="View prerequisite: '+esc(nextStudy.name)+'">View prerequisite</button>' :
      !status.unlocked ? '<button type="button" class="bt' + (status.available ? ' on' : '') +
      '" onclick="researchTopic(\'' + topic.id + '\')"'  + (status.available ? '' : 'disabled') +
      '>' + (status.available ? (topic.maxLevel ? 'Research Level ' + status.nextLevel + ' · ' : 'Research · ') + status.cost + ' RP' : 'Locked') +
      '</button>' : '<span class="research-compact-check" aria-label="Completed">✓</span>')) + '</article>';
}

function researchScreen(embedded=false) {
  const state = runtime.S;
  if(state.ph!==3)return '<section class="c empty-state"><h3>Available after launch</h3>'+
    '<p>Earn '+RELEASE_REWARDS.launch+' RP when your game goes live.</p></section>';
  const balance = points(state.research?.points);
  const {studio,area}=researchView(state);
  const earned = points(state.research?.earned);
  const invested = Math.max(0, earned - balance);
  const groups=featureResearchProgress(state);
  const upgrades=RESEARCH.filter(topic=>!topic.track);
  const learned=groups.reduce((sum,group)=>sum+group.count,0);
  const total=groups.reduce((sum,group)=>sum+group.total,0);
  const completed=upgrades.filter(topic=>researchStatus(state,topic.id).unlocked).length;
  const viewButton=(id,label,active,count,total)=>
    '<button type="button" class="bt" data-lab-view="'+id+'" aria-pressed="'+active+
    '" onclick="setResearchFocus(\''+id+'\')">'+label+' <span>'+count+'/'+total+'</span></button>';
  return (embedded ? '' : '<header class="workspace-header research-lab-header"><div><h2>🔬 R&D Lab / Research</h2>' +
    '</div></header>') +
    '<section class="live-feature-catalog research-lab" aria-label="Research specializations">'+
    '<div class="lab-toolbar"><div class="lab-views" role="group" aria-label="Research type">'+
    viewButton('features','Features',!studio,learned,total)+
    viewButton('studio','Studio research',studio,completed,upgrades.length)+'</div>'+
    '<div class="lab-balance"><strong title="Available research points">'+projectResearch(state).toLocaleString('en-US')+
    ' RP available</strong><small>Each purchase adds '+RESEARCH_COST_STEP+' RP to remaining costs.</small></div>'+
    inlineAdvisor('research')+'</div>'+
    catalogFinder('lab')+researchSuggestion(state,groups,area,studio)+
    (state.ui?.researchError ? '<p class="bad" role="alert">' + esc(state.ui.researchError) + '</p>' : '') +
    (state.ui?.researchMessage ? '<p class="ok" role="status">' + esc(state.ui.researchMessage) + '</p>' : '') +
    (studio?studioResearchGroups(state,researchCard):featureResearchGroups(state,area,groups))+
    '<details class="lab-portfolio" data-detail-key="lab:portfolio"><summary>Technology portfolio · '+
    (learned+completed)+'/'+(total+upgrades.length)+' unlocked</summary>'+
    '<p class="mu">'+n(invested)+' RP invested · '+n(earned)+' RP earned</p>'+
    projectedEfficiency(state)+'</details></section>';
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
// Preview one purchase. Only a current confirmation can spend RP. This
// never adds production work, even if the study immediately unlocks it.
function researchTopic(id,{goal,after}={}) {
  const state=runtime.S;
  if(!state || runtime.modalOpen)return false;
  const {topic,cost,points,available,reason,nextLevel}=researchStatus(state,id);
  const inline=state.ui?.tab==='live' && state.ui.liveTab==='features';
  const blocked=()=>inline && postProduction(state);
  const fail=message=>{
    state.ui.researchMessage='';
    state.ui.researchError=message;
    R();
    return false;
  };
  if(!available || blocked())return fail(blocked()?'Production is closed.':reason);
  const project=state.gameId;
  const source=document.activeElement;
  const learn=()=>{
    if(runtime.MB[0]!==learn)return;
    runtime.MB=[];
    if(runtime.S!==state || state.gameId!==project)return;
    const current=researchStatus(state,id);
    if(blocked() || !current.available || current.cost!==cost || current.nextLevel!==nextLevel ||
      (goal && state.ui.researchGoal!==goal)){
      fail('Research changed. Review the current cost and availability.');
      return;
    }
    if(applyResearch(id))after?.();
  };
  const cancel=()=>{
    runtime.MB=[];
    source?.focus?.({preventScroll:true});
  };
  const label=topic.name+(topic.maxLevel?' · Level '+nextLevel:'');
  const feature=topic.track || topic.featureId;
  const rp=value=>value.toLocaleString('en-US')+' RP';
  modal('Research '+esc(label)+'?',
    '<div class="study-confirm" data-confirm-study="'+id+'">'+
    '<p>'+esc(topic.effectDescription||topic.description||'')+'</p>'+
    '<div><span>Available</span><strong>'+rp(points)+'</strong></div>'+
    '<div><span>Research cost</span><strong>−'+rp(cost)+'</strong></div>'+
    '<div><span>Remaining</span><strong>'+rp(points-cost)+'</strong></div>'+
    (feature?'<p class="mu">Select the feature again to add it to your update.</p>':'')+'</div>',
    [['Learn · '+rp(cost),learn],['Cancel',cancel]],'research-confirm-dialog');
  document.querySelector('#md .research-confirm-dialog .modal-actions button:last-child')?.focus?.();
  return true;
}

function applyResearch(id) {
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
