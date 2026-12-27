import { projectResearch } from './company-resources.js';
import { runtime } from './state.js';
import { esc, n } from './utils.js';
import { researchByKey, researchStatus, unlockResearch } from './research.js';
import { RESEARCH_BRANCHES } from './research-progression.js';
import { starters } from './technology-research.js';
import { catalogFinder } from './catalog-finder.js';
import { researchSuggestion } from './research-guide.js';
import { RESEARCH_COST_STEP } from './research-pricing.js';
import { featureResearchProgress, featureResearchGroups, researchDestination, researchView } from './research-groups-ui.js';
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

const points = value => Number.isFinite(value) ? Math.max(0, value) : 0;

const RESEARCH_FOCUS = ['all','features', ...RESEARCH_BRANCHES.map(branch => branch.id)];
function focusResearch(state,value) {
  state.ui.researchFocus=value;
  state.ui.researchArea=researchView(state).area;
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
function researchScreen(embedded=false) {
  const state = runtime.S;
  if(state.ph!==3)return '<section class="c empty-state"><h3>Available after launch</h3>'+
    '<p>Earn '+RELEASE_REWARDS.launch+' RP when your game goes live.</p></section>';
  const balance = points(state.research?.points);
  const {area}=researchView(state);
  const earned = points(state.research?.earned);
  const invested = Math.max(0, earned - balance);
  const groups=featureResearchProgress(state);
  const learned=groups.reduce((sum,group)=>sum+group.count,0);
  const total=groups.reduce((sum,group)=>sum+group.total,0);
  return (embedded ? '' : '<header class="workspace-header research-lab-header"><div><h2>🔬 R&D Lab / Research</h2>' +
    '</div></header>') +
    '<section class="live-feature-catalog research-lab" aria-label="Research specializations">'+
    '<div class="lab-toolbar"><strong>Features · '+learned+'/'+total+' learned</strong>'+
    '<div class="lab-balance"><strong title="Available research points">'+projectResearch(state).toLocaleString('en-US')+
    ' RP available</strong><small>Each purchase adds '+RESEARCH_COST_STEP+' RP to remaining costs.</small></div>'+
    inlineAdvisor('research')+'</div>'+
    catalogFinder('lab')+researchSuggestion(state,groups,area)+
    (state.ui?.researchError ? '<p class="bad" role="alert">' + esc(state.ui.researchError) + '</p>' : '') +
    (state.ui?.researchMessage ? '<p class="ok" role="status">' + esc(state.ui.researchMessage) + '</p>' : '') +
    featureResearchGroups(state,area,groups)+
    '<details class="lab-portfolio" data-detail-key="lab:portfolio"><summary>Technology portfolio · '+
    learned+'/'+total+' learned</summary>'+
    '<p class="mu">'+n(invested)+' RP invested · '+n(earned)+' RP earned</p>'+
    '</details></section>';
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
  const {topic,cost,points,available,reason}=researchStatus(state,id);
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
    if(blocked() || !current.available || current.cost!==cost ||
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
  const rp=value=>value.toLocaleString('en-US')+' RP';
  modal('Research '+esc(topic.name)+'?',
    '<div class="study-confirm" data-confirm-study="'+id+'">'+
    '<p>'+esc(topic.description)+'</p>'+
    '<div><span>Available</span><strong>'+rp(points)+'</strong></div>'+
    '<div><span>Research cost</span><strong>−'+rp(cost)+'</strong></div>'+
    '<div><span>Remaining</span><strong>'+rp(points-cost)+'</strong></div>'+
    '<p class="mu">Select the feature again to add it to your update.</p></div>',
    [['Learn · '+rp(cost),learn],['Cancel',cancel]],'research-confirm-dialog');
  document.querySelector('#md .research-confirm-dialog .modal-actions button:last-child')?.focus?.();
  return true;
}

function applyResearch(id) {
  const result = unlockResearch(runtime.S, id);
  runtime.S.ui ||= {};
  runtime.S.ui.researchError = result.ok ? '' : result.error;
  runtime.S.ui.researchMessage = result.ok ?
    result.topic.name+' learned. '+result.topic.description : '';
  R();
  hud();
  return result.ok;
}

export { trainingScreen, researchScreen, researchTopic, setResearchFocus };
