import { projectCash } from './company-resources.js';
// Workspace routing is a view of the existing gates. The simulation still
// validates every action when the player takes it.
import { gameConceptStatus } from './game-concept.js';
import { launchRosterStatus } from './launch-roster.js';
import { postProductionAttention } from './post-production-attention.js';
import { isExecutiveAuthorized } from './executive-planning.js';
import { pendingDesignTabs } from './navigation.js';
import { majorPackageDecision } from './release-scope.js';
import { hasPackagedScope, availableReleaseContent } from './release-planning.js';
import { pendingLiveDesign, unpackagedReleaseContent } from './pending-decision.js';
import { canDevelopLive } from './research.js';
import { watchPlanningNeeded } from './watch-model.js';
import { livestreamQuote } from './release-livestream.js';

export const stages=['CEO Brief','Scope','Production','Release QA','Setup','Release'];
const action=(step,label,run,area='',blocking=false)=>({step,label,run,area,blocking});
const launch=(step,label,area,blocking=false)=>action(step,label,"selectDevelopmentTab('"+area+"')",area,blocking);
const live=(step,label,area,blocking=false)=>action(step,label,"selectLiveTab('"+area+"')",area,blocking);
const focus=(step,label,section,blocking=false)=>action(step,label,"focusReleaseSection('"+section+"')",section,blocking);

export function launchAction(state,quote,missingStaff) {
  const plan=state.executivePlanning?.launch;
  if(state.ph===0) {
    if(!gameConceptStatus(state).ready)return launch(0,'Review CEO Brief','brief',true);
    if(!quote.count)return launch(1,'Choose features','features',true);
    if(quote.cost>projectCash(state))return launch(1,'Reduce feature cost','features',true);
    if(plan?.status!=='legacy' && quote.cost>plan?.directives?.budget)
      return launch(0,'Review budget','brief',true);
    if(!isExecutiveAuthorized(state))return launch(0,'Review CEO Brief','brief',true);
    if(missingStaff)return action(1,'Hire specialists',"selectTrainingTab('recruitment')",'staff',true);
    return action(1,'Begin production','openLaunchExecutiveReview()','start');
  }
  if(state.ph===1){
    if(!state.gacha)return launch(2,'Configure gacha','economy',true);
    const area=Object.keys(pendingDesignTabs(state))[0];
    if(area)return launch(2,area==='roster'?'Review roster':'Review design',area,true);
    if(!launchRosterStatus(state).ready && state.items.every(row=>row.done))
      return launch(2,'Complete roster','roster',true);
    if(!state.jobs.gacha && !Object.keys(state.jobs).some(key=>key.startsWith('a:')) &&
        state.items.every(row=>row.done) && launchRosterStatus(state).ready)
      return action(3,'Start Release QA','toPost()','qa',true);
    return focus(2,'Review progress','production');
  }
  if(!state.qa)return launch(3,'Review QA','qa',!!pendingDesignTabs(state).qa);
  const attention=postProductionAttention(state);
  if(attention.roster)return launch(4,'Complete roster','roster',true);
  if(state.mk==null)return launch(4,'Choose campaign','marketing',true);
  if(!state.lw)return focus(4,'Set launch week','date',true);
  if(attention.banners)return launch(4,'Set up banners','banners',true);
  if(attention.events)return launch(4,'Schedule events','events',true);
  return focus(5,'View release schedule','schedule');
}

export function updateAction(state,plan,r,board,proposal){
  const id=plan.id,hotfix=plan.updateKind==='hotfix';
  const edit=()=>action(1,'Complete package','openReleasePlanEditor('+id+')','package',true);
  const flagship=()=>canDevelopLive(state,'event') ? live(1,'Plan flagship event','events',true) :
    action(1,'Research events',"selectTab('research')",'events',true);
  if(!isExecutiveAuthorized(state,plan)){
    if(proposal?.error && plan.featurePicks?.length)return live(1,'Review selections','features',true);
    if(!hotfix && !hasPackagedScope(plan) && !plan.featurePicks?.length &&
        !proposal?.managed && plan.executive.status!=='revision' && plan.executive.directives.targets.features)
      return live(1,'Choose features','features');
    return live(0,'Review CEO Brief','brief',true);
  }
  if(watchPlanningNeeded(state,plan))
    return action(2,'Plan livestream',"selectSocialTab('watch');openWatchPlanner('livestream')",'marketing',true);
  if(r.missing.length||r.unavailableBugs.length||r.cosmeticDependencies.length||
      unpackagedReleaseContent(state,plan).length)return edit();
  if(!hasPackagedScope(plan)){
    if(availableReleaseContent(state).some(item=>!item.reservedBy))return edit();
    if(hotfix)return live(1,'Choose bug fixes','bugfix',true);
    if(r.flagship.required && !r.flagship.ready)return flagship();
    return live(1,'Choose features','features',true);
  }
  if(r.qaPassed){
    if(!plan.targetWeek)return action(4,'Set release week','openReleaseSchedule('+id+')','date',true);
    if(!r.bannersReady)return live(4,'Set up banners','banners',true);
    if(!r.eventsReady)return live(4,'Schedule events','events',true);
    if(!r.livestreamReady || plan.livestream && projectCash(state)<livestreamQuote(state,true).cost)
      return action(4,'Review livestream','openReleasePlanEditor('+id+')','package',true);
    if(r.ready && r.due && !plan.delayCount && !plan.autoPublish)
      return action(5,'Publish release','publishReleasePlanNow('+id+')','publish',true);
    return focus(5,'View release schedule','schedule');
  }
  if(r.qa.status==='running')return focus(3,'Review QA','qa');
  const required=majorPackageDecision(state,plan);
  const unmet=required?.[0]||(!r.unfinished.length && r.majorScope.required && r.majorScope.missing[0]);
  if(unmet?.tab==='events' && !canDevelopLive(state,'event'))return flagship();
  if(unmet)return live(1,'Complete package',unmet.tab,true);
  const task=pendingLiveDesign(state);
  if(task)return action(2,'Review design',"openLiveProject('pending')",task.area,true);
  const pending=board.tiles.find(tile=>tile.pending && tile.id!=='qa');
  if(pending)return live(2,'Review '+pending.label.toLowerCase(),pending.id,true);
  if(!r.flagship.ready)return flagship();
  if(!r.limitedRoster.ready)return live(1,'Complete roster','roster',true);
  if(r.contentReady)return action(3,'Start Release QA','startReleasePlanQA('+id+')','qa',true);
  return focus(2,'Review progress','production');
}
