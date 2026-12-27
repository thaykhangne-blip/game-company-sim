import { launchMarketingCost } from './launch-marketing.js';
import { projectCash } from './company-resources.js';
// Workspace routing is a view of the existing gates. The simulation still
// validates every action when the player takes it.
import { ASP } from './config.js';
import { activeStage } from './readiness-dashboard.js';
import { pendingDesignStages } from './design-plan.js';
import { canConfigureRoster } from './roster-production.js';
import { gameConceptStatus } from './game-concept.js';
import { launchProduction, launchEvents } from './launch-workflow.js';
import { launchRosterNeedsAttention } from './launch-roster.js';
import { postProductionAttention } from './post-production-attention.js';
import { isExecutiveAuthorized } from './executive-planning.js';
import { pendingDesignTabs } from './navigation.js';
import { majorPackageDecision, packageGaps, flagshipPackageStatus } from './release-scope.js';
import { hasPackagedScope, availableReleaseContent, releaseReadiness } from './release-planning.js';
import { pendingLiveDesign, unpackagedReleaseContent } from './pending-decision.js';
import { canDevelopLive, requiredResearch } from './research.js';
import { watchPlanningNeeded, videoForPlan } from './watch-model.js';
import { livestreamQuote } from './release-livestream.js';

export const stages=['CEO Brief','Scope','Production','Release QA','Setup','Release'];

// A "ready" plan has passed testing. Scheduling may still be incomplete.
export function updateProgress(state,plan) {
  if (!isExecutiveAuthorized(state,plan)) return 'Awaiting CEO review';
  if (plan.status==='qa') return 'Release QA in progress';
  if (plan.status!=='ready') return hasPackagedScope(plan)?'In production':'In planning';
  const ready=releaseReadiness(state,plan);
  if (!ready.qaPassed) return 'Review Release QA';
  if (!ready.bannersReady) return 'Banner setup required';
  if (!plan.targetWeek) return 'Set release week';
  if (!ready.eventsReady) return 'Schedule events';
  if (!ready.livestreamReady) return 'Plan livestream';
  if (plan.autoPublish || plan.delayCount) return 'Auto-release scheduled';
  return ready.due?'Ready to publish':'Manual release scheduled';
}
const action=(step,label,run,area='',blocking=false)=>({step,label,run,area,blocking});
const launch=(step,label,area,blocking=false)=>action(step,label,"selectDevelopmentTab('"+area+"')",area,blocking);
const live=(step,label,area,blocking=false)=>action(step,label,"selectLiveTab('"+area+"')",area,blocking);
const focus=(step,label,section,blocking=false)=>action(step,label,"focusReleaseSection('"+section+"')",section,blocking);

// Route directly to the existing editor. Approval, costs and validation
// still happen there, whether the player arrived from the planner or pause notice.
export function launchDesignAction(state,area) {
  if (area==='economy' && !state.gacha)
    return action(2,'Configure gacha','gachaConfig()',area,true);
  const aspect=ASP.find(([id])=>id===area);
  const key=aspect?'a:'+area:area==='economy'?'gacha':area==='qa'?'qa':null;
  const step=area==='qa'?3:2;
  if (key && pendingDesignStages(state,key).length)
    return action(step,'Configure '+(aspect?.[1] || (key==='qa'?'launch QA':'gacha stages')),
      "configureDesignPlan('"+key+"')",area,true);
  if (area==='roster') {
    for (const item of state.items || []) {
      const stage=activeStage(state.jobs?.['r:'+item.id]);
      if (stage && !stage.approved && canConfigureRoster(state,item.id,stage.index))
        return action(step,'Review '+item.n,'configureRosterStage('+item.id+','+stage.index+')',area,true);
    }
  }
  if (area==='qa') return action(step,'Review QA','openReadinessQA()',area,true);
  return launch(step,area==='roster'?'Review roster':'Review design',area,true);
}

export function launchAction(state,quote,missingStaff) {
  const plan=state.executivePlanning?.launch;
  if(state.ph===0) {
    if(!gameConceptStatus(state).ready)return launch(0,'Review CEO Brief','brief',true);
    if(!quote.count)return launch(1,'Choose features','features',true);
    if(quote.cost>projectCash(state))return launch(1,'Reduce feature cost','features',true);
    const total=quote.cost+launchMarketingCost(plan?.directives);
    if(plan?.status!=='legacy' && total>Math.min(projectCash(state),plan?.directives?.budget))
      return launch(0,'Review budget','brief',true);
    if(!isExecutiveAuthorized(state))return launch(0,'Review CEO Brief','brief',true);
    if(missingStaff)return action(1,'Hire specialists',"selectTrainingTab('recruitment')",'staff',true);
    return action(1,'Begin production','openLaunchExecutiveReview()','start');
  }
  if(state.ph===1){
    const area=Object.keys(pendingDesignTabs(state))[0];
    if(area)return launchDesignAction(state,area);
    const production=launchProduction(state);
    if(!production.roster.ready && launchRosterNeedsAttention(state))
      return !state.framework ? action(2,'Set up roster framework','frameworkEditor()','roster',true) :
        launch(2,'Complete roster','roster',true);
    if(production.ready)
      return action(3,launchEvents(state).missing?'Review event shortfall':'Start Release QA','toPost()','qa',true);
    return focus(2,'Review progress','production');
  }
  if(!state.qa)return pendingDesignTabs(state).qa ? launchDesignAction(state,'qa') :
    action(3,'Review QA','openReadinessQA()','qa');
  const attention=postProductionAttention(state);
  if(attention.roster)return launch(4,'Complete roster','roster',true);
  if(state.mk==null)return launch(4,'Choose campaign','marketing',true);
  if(!state.lw)return focus(4,'Set launch week','date',true);
  if(attention.banners)return launch(4,'Set up banners','banners',true);
  if(attention.events)return launch(4,'Schedule events','events',true);
  return focus(5,'View release schedule','schedule');
}

const requirementLabels = {
  features:'Choose features', limitedCharacters:'Complete roster', limitedWeapons:'Add signatures',
  signaturePairs:'Complete roster',
  flagshipEvents:'Plan flagship event', smallEvents:'Plan smaller events',
  cosmetics:'Create cosmetic', promotions:'Add promotion'
};
// A commission can already exist outside the current package. Prefer
// attaching it in the package editor before sending the player to buy more.
function canAttach(state,plan,row,content) {
  if (row.tab==='events' && content.type==='event') {
    const flagship=flagshipPackageStatus(state,plan,[content.key]).count===1;
    return (row.key==='flagshipEvents')===flagship;
  }
  if (row.tab==='roster' && content.itemId) {
    const item=state.items.find(entry=>entry.id===content.itemId);
    return item?.t==='5c' && row.key!=='limitedWeapons' && ['limited','special'].includes(item.bannerTier) ||
      item?.t==='5w' && row.key!=='limitedCharacters' && item.weaponTier==='limited';
  }
  return row.tab==='features' && content.type==='feature' || row.tab==='cosmetics' && content.type==='cosmetic';
}
function requirementAction(state,row) {
  const research = row.tab==='events' && !canDevelopLive(state,'event') ? 'Research events' :
    row.tab==='roster' && !canDevelopLive(state,'roster') ? 'Research roster expansion' :
    row.tab==='roster' && !canDevelopLive(state,'signature') ? 'Research signature weapons' :
    row.tab==='cosmetics' && !canDevelopLive(state,'cosmetic') ? 'Research cosmetic design' : '';
  if (research) {
    const topic=requiredResearch(row.tab==='events'?'event':row.tab==='cosmetics'?'cosmetic':
      canDevelopLive(state,'roster')?'signature':'roster');
    return {...action(1,research,"openReleaseResearch('"+topic+"')",row.tab,true),research:true};
  }
  return live(1,requirementLabels[row.key] || 'Complete package',row.tab,true);
}

export function outstandingWork(state,plan,r) {
  if (r.scopeReady || !r.planningReady || !isExecutiveAuthorized(state,plan)) return [];
  const available=availableReleaseContent(state).filter(item=>item.reservedBy==null);
  return packageGaps(plan,r).map(row=>{
    const attach=available.some(item=>canAttach(state,plan,row,item));
    const next=attach ? action(1,'Edit package','openReleasePlanEditor('+plan.id+')','package',true) :
      requirementAction(state,row);
    const hint=attach?'Edit package':next.research?'Research':'';
    return {...row,next,hint};
  });
}

export function updateAction(state,plan,r,board,proposal,work=outstandingWork(state,plan,r)){
  const id=plan.id,hotfix=plan.updateKind==='hotfix';
  const edit=()=>action(1,'Complete package','openReleasePlanEditor('+id+')','package',true);
  const resolve=row=>work.find(item=>item.key===row.key)?.next || requirementAction(state,row);
  const flagship=()=>resolve({key:'flagshipEvents',tab:'events'});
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
    if(r.bannerChoice===null && !hotfix && plan.bannerRequired!==true)
      return focus(4,'Choose banner option','schedule',true);
    if(!r.bannersReady)return live(4,'Set up banners','banners',true);
    if(!plan.targetWeek)return action(4,'Set release week','openReleaseSchedule('+id+')','date',true);
    if(!r.eventsReady)return live(4,'Schedule events','events',true);
    if(!r.livestreamReady || plan.livestream && !plan.livestreamHosted && !videoForPlan(state,plan.id)?.premiered &&
      projectCash(state)<livestreamQuote(state,true).cost)
      return action(4,'Review livestream','openReleasePlanEditor('+id+')','package',true);
    if(r.ready && r.due && !plan.delayCount && !plan.autoPublish)
      return action(5,'Publish release','publishReleasePlanNow('+id+')','publish',true);
    return focus(5,'View release schedule','schedule');
  }
  if(r.qa.status==='running')return focus(3,'Review QA','qa');
  const required=majorPackageDecision(state,plan);
  const unmet=required?.[0]||(!r.unfinished.length && r.majorScope.required && r.majorScope.missing[0]);
  if(unmet)return resolve(unmet);
  const task=pendingLiveDesign(state);
  if(task)return action(2,'Review design',"openLiveProject('pending')",task.area,true);
  const pending=board.tiles.find(tile=>tile.pending && tile.id!=='qa');
  if(pending)return live(2,'Review '+pending.label.toLowerCase(),pending.id,true);
  if(!r.flagship.ready)return flagship();
  if(!r.limitedRoster.ready)return resolve({tab:'roster',key:'signaturePairs'});
  if(r.contentReady)return action(3,'Start Release QA','startReleasePlanQA('+id+')','qa',true);
  return focus(2,'Review progress','production');
}
