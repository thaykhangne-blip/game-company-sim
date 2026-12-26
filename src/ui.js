import { launchDesignKeys } from './design-plan.js';
import { launchProduction, launchEvents } from './launch-workflow.js';
import { MAX_EVENT_WEEK } from './live-event-calendar.js';
import { bannerDrafts } from './banner-drafts.js';
import { releasedRosterIndex } from './released-roster.js';
import { captureFinder, restoreFinder } from './catalog-finder.js';
import { collectionShortcut, releasedCollection, captureCollectionFocus, restoreCollectionFocus } from './released-roster-ui.js';
import { postProduction, unpackagedReleaseContent } from './production-phase.js';
import { applyLaunchFeatureProposal } from './manager-launch-features.js';
import { projectCash, projectSeats, projectResearch } from './company-resources.js';
import { resetSchedulePage } from './schedule-calendar.js';
import { canExpand, crewCost } from './game-portfolio.js';
import { otherTitle } from './portfolio-state.js';
import { releaseReadiness, pendingReleasePlan } from './release-planning.js';
import { studioRequests } from './studio-inbox.js';
import { uiIcon } from './ui-icons.js';
import { launchAction, launchDesignAction, outstandingWork, updateProgress } from './release-flow.js';
import { launchForecast } from './release-forecast.js';
import { plannerActions, forecastView, launchScheduleView, ringGroups, ringState } from './release-workspace-ui.js';
import { launchQuote, launchWork, selectedLaunchFeatures, setLaunchSelection } from './launch-features.js';
import { projectWorkspaceNav, releaseTiming, isLaunchAspect } from './project-workspace-nav.js';
import { departmentNavigationBar, refreshOfficeSales } from './department-navigation.js';
import { ceoOfficeScreen, refreshGameOverview } from './ceo-office-ui.js';
import { departmentWorkspace } from './department-workspace.js';
import { executiveWorkspace, launchEventEstimate, toggleCEOProposal } from './executive-directives-ui.js';
import { authorizationFor, isExecutiveAuthorized, needsExecutiveApproval, requestExecutiveRevision } from './executive-planning.js';
import { initialFinance } from './finance-model.js';
import { normalizeStudioField, validStudioIdentity, hasStudio, COMPANY_NAME_LIMIT, CEO_NAME_LIMIT } from './studio-identity.js';
import { C, ASP, GACHA_STAGES, ROLE, RD, MK, RO, PHASES, MON, GENRES, LOGOS, COLS } from './config.js';
import { runtime, wk } from './state.js';
import { metricTiles, metricButton, refreshMetricPanel } from './game-metrics.js';
import { $, n, esc, cl, $f } from './utils.js';
import { currentStage, need, missing, planCost, prodDone, invSet, launchRosterReady, improvementQuote } from './development.js';
import { frameworkCard } from './roster.js';
import { gachaCard } from './gacha.js';
import { news, presentPendingSalesReports, setSpeed } from './simulation.js';
import { save } from './storage.js';
import { stageCatalog } from './design.js';
import { designImpactCard, stageDesignSummary } from './design-ui.js';
import { rosterCatalog, rosterProgress } from './roster-production.js';
import { rosterCard, rosterStageSummary } from './roster-production-ui.js';
import { stageEditStatus } from './stage-edit.js';
import { pendingDesignStages } from './design-plan.js';
import { DEVELOPMENT_TABS, normalizeNavigation, setNavigationRenderer, selectTab, selectDevelopmentTab, pendingDesignTabs } from './navigation.js';
import { pendingDecision } from './pending-decision.js';
import { settingsScreen } from './settings.js';
import { socialScreen } from './social-ui.js';
import { trainingScreen, researchScreen } from './training-ui.js';
import { updatesScreen } from './updates-ui.js';
import { bannerScreen } from './banner-ui.js';
import { economyScreen } from './economy-ui.js';
import { featureCatalog, launchFeatureBreakdown } from './launch-feature-ui.js';
import { launchPlannerSnapshot } from './readiness-dashboard.js';
import { postProductionAttention } from './post-production-attention.js';
import { advisorModalContext, advisorToolbar } from './advisor-ui.js';
import { CATALOG } from './feature-areas.js';
import { clockPace, guidedStudio, guidedLaunchFeatures } from './tutorial-model.js';
import { renderAdvisorChat } from './advisor-chat-view.js';
import { updateCashFeedback } from './cash-feedback.js';
import { openPitchMeeting } from './pitch-meeting-ui.js';
import { refreshFinanceResources } from './finance-allocation-ui.js';
import { financeScreen } from './finance-ui.js';
import { marketScreen } from './market-ui.js';
import { liveScreen, eventWorkspace } from './live-ui.js';
import { liveAttentionTabs } from './live-project-readiness.js';
import { syncProductionMotion } from './production-motion.js';
import { motionViewKey, siblingTabs, captureChartMotion, animateChartMotion, captureTabMotion,
  markViewTransition, captureProgressMotion, animateProgressMotion } from './motion.js';
import { canDevelopLive, requiredResearch, researchStatus, RESEARCH } from './research.js';
import { canCommissionForRelease } from './release-planning.js';
import { stageQualityFeedback, qualityOverview, rosterCompositionCard, liveRosterCompositionCard } from './quality-ui.js';
import { marketingScreen } from './marketing-ui.js';
import { financeTeamSupport } from './platform-fees.js';
import { STAFF_ROLES, staffSummary, companyStaff, validStaffState, officeLimitMessage, MAX_GAME_ADVISORS } from './studio-staff.js';
import { gameConceptStatus, chooseGameTheme, chooseGameMechanics, gameThemeLabel, gameMechanicsLabel } from './game-concept.js';
import { launchRosterStatus, launchRosterSummary, launchRosterNeedsAttention, launchRosterTier, launchHeadliners } from './launch-roster.js';
import { quoteRosterScope } from './roster-commission-plan.js';
import { combatProfileLabel } from './roster-framework-icons.js';
import { chooseAutoRosterType, previewAutoRoster, autoCommissionRosterModel } from './roster-auto.js';
import { launchStandardBannerStatus, launchStandardBannerSummary, launchStandardBannerNeedsAttention } from './banners.js';

function stageView(job, key) {
  if (!Array.isArray(job.stages)) return '';
  if(job.featureProduction){
    const active=currentStage(job)?.stage;
    return '<p class="mu">'+(active?esc(ROLE[active.role])+' · '+
      (runtime.S.st[active.role]?'In production':'Staff required'):'Production complete')+'</p>'+
      (active?.qualityTest?.status==='rework'?stageQualityFeedback(job,job.stages.indexOf(active)):'');
  }
  const jobKey = key.replace(/^aspect:/, 'a:').replace(/^improve:/, 'i:').replace(/^update:/, 'u:');
  let end = 0;
  const pending = !jobKey.startsWith('r:') ? pendingDesignStages(runtime.S, jobKey) : [];
  const configureAll = pending.length ? '<div class="workspace-actions design-plan-cta">' +
    '<button type="button" class="bt on" onclick="configureDesignPlan(\'' + esc(jobKey) +
    '\')">Configure all ' + pending.length + ' remaining stages</button>' +
    '<small class="mu">Choose all remaining steps at once</small></div>' : '';
  return configureAll + '<div class="stage-list">' + job.stages.map((stage, index) => {
    const start = end;
    end += stage.need;
    const progress = cl((job.prog - start) / stage.need * 100);
    const edit = stageEditStatus(job, index);
    const done = edit.complete;
    const active = edit.active;
    const roster = jobKey.startsWith('r:');
    const catalog = roster ? rosterCatalog(job, index) : stageCatalog(jobKey, job, index);
    const needsDesign = !!catalog && !stage.approved;
    const status = done ? 'Complete · locked' : active ? (needsDesign ? 'Awaiting design' :
      runtime.S.st[stage.role] ? 'In progress' : 'Blocked: hire ' + ROLE[stage.role]) : 'Queued';
    return '<div class="stage-row ' + (done ? 'stage-done' : active ? 'stage-active' : '') + '">' +
      '<span class="stage-number">' + (done ? '✓' : index + 1) + '</span><div><b>' + esc(stage.name) + '</b>' +
      '<small>' + ROLE[stage.role] + ' · ' + status + '</small>' + bars(progress, 100, key + ':' + index) +
      (stage.choice ? '<small>' + esc(stage.choice) + '</small>' +
        (roster ? rosterStageSummary(stage, job, index) : stageDesignSummary(stage)) : '') +
      stageQualityFeedback(job, index) +
      (edit.editable && catalog && !job.autoConfigured ? '<button class="bt" onclick="' +
        (roster ? (stage.approved ? 'reconfigureRosterItem(' : 'configureRosterStage(') +
        job.itemId + ',' + index + ')' : 'configureStage(\'' + jobKey + '\',' + index + ')') +
        '">' + (stage.approved ? 'Reconfigure stage' : 'Configure design') + '</button>' : '') +
      '</div><span>' + Math.floor(done ? 100 : progress) + '%</span></div>';
  }).join('') + '</div>';
}
function setModalVisible(visible) {
  const overlay = $('#md');
  runtime.modalOpen = visible;
  overlay.inert = !visible;
  overlay.hidden = !visible;
}
function modal(title, body, buttons, className = '') {
  const advisorContext = advisorModalContext(body);
  runtime.MB = buttons.map(item => item[1]);
  setModalVisible(true);
  $('#md').innerHTML = '<div class="' + esc(className) + '" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
    '<h2 id="modal-title" style="margin-top:0">' + title + '</h2>' + (advisorContext ? advisorToolbar(advisorContext) : '') + '<div>' + body + '</div><p class="modal-actions">' +
    buttons.map((item, index) => '<button class="bt" onclick="mc(' + index + ')">' + item[0] + '</button>').join('') + '</p></div>';
}
function mc(index) {
  const callback = runtime.MB[index];
  if (typeof callback !== 'function') return;
  mclose();
  if (callback() === false) setModalVisible(true);
  // The release/launch result may precede a sales report for the same week.
  if (!runtime.modalOpen) presentPendingSalesReports();
}
function mclose(){setModalVisible(false)}
function setupStudio() {
  const state = runtime.S;
  const form = '<div class="studio-create-form">' +
    '<p class="mu">Starting funds · <b>' + $f(C.cash) + '</b></p>' +
    '<div class="studio-create-fields">' +
      '<label class="studio-create-field" for="studio-name"><span>Company name</span>' +
        '<input id="studio-name" type="text" maxlength="' + COMPANY_NAME_LIMIT +
          '" value="Aurora Games" autocomplete="organization" required></label>' +
      '<label class="studio-create-field" for="ceo-name"><span>CEO name</span>' +
        '<input id="ceo-name" type="text" maxlength="' + CEO_NAME_LIMIT +
          '" value="Alex Morgan" autocomplete="name" required></label>' +
    '</div><p id="studio-create-error" class="bad studio-create-error" role="alert"></p></div>';
  function create() {
    if (runtime.S !== state || runtime.MB[0] !== create || hasStudio(state) || state.ph !== 0) return;
    const studio = {
      name:normalizeStudioField($('#studio-name')?.value,COMPANY_NAME_LIMIT),
      ceo:normalizeStudioField($('#ceo-name')?.value,CEO_NAME_LIMIT)
    };
    if (!validStudioIdentity(studio)) {
      $('#studio-create-error').textContent = 'Enter a company name and CEO name.';
      queueMicrotask(() => $(studio.name ? '#ceo-name' : '#studio-name')?.focus?.());
      return false;
    }
    // Fund the company once, including old empty saves with a different starting balance.
    state.studio = studio;
    state.cash = C.cash;
    state.finance = initialFinance(state);
    state.ui = {...state.ui,tab:'ceo',ceoTab:'overview'};
    runtime.tab = 'ceo';
    runtime.MB = [];
    R(); hud();
    $('#create-first-game')?.focus?.({preventScroll:true});
  }
  modal('Create your studio',form,[['Create studio',create],['Cancel',() => { runtime.MB = []; }]],'studio-create-dialog');
  $('#studio-name')?.focus?.();
}

function setup(second=false) {
  if (second ? !canExpand(runtime.S) : runtime.S.g || runtime.S.ph !== 0) return;
  if (!second && !hasStudio(runtime.S)) return setupStudio();
  if (second) setSpeed(0);
  const form = '<div class="studio-create-form">' +
    '<p class="mu">Studio funds · <b>' + $f(runtime.S.cash) + '</b>' +
      (second ? ' shared with ' + esc(runtime.S.g.n) : '') + '</p>' +
    '<div class="studio-create-fields">' +
      '<label class="studio-create-field studio-create-field-full" for="gn"><span>Game title</span>' +
        '<input id="gn" type="text" maxlength="22" value="' + (second ? '' : 'Starfall Chronicles') + '" required></label>' +
    '</div>' +
    '<details class="pitch-brand"><summary>Logo &amp; brand color</summary><fieldset class="studio-create-options"><legend>Game logo</legend>' +
      LOGOS.map((logo, i) => '<label class="opt"><input type="radio" name="lg" value="' +
        esc(logo) + '" ' + (i===(second ? 1 : 0) ? 'checked' : '') + '><span>' + esc(logo) + '</span></label>').join('') +
    '</fieldset>' +
    '<fieldset class="studio-create-options"><legend>Brand color</legend>' +
      COLS.map((color, i) => '<label class="opt"><input type="radio" name="cl" value="' +
        esc(color) + '" ' + (i===(second ? 1 : 0) ? 'checked' : '') + '><span style="background:' +
        esc(color) + '">&nbsp;&nbsp;&nbsp;</span></label>').join('') +
    '</fieldset></details>' +
    (second ? '<label class="portfolio-crew"><input type="checkbox" id="hire-launch-crew"'+
      (projectCash(runtime.S)<crewCost?' disabled':'')+'><span><b>Hire 5 more employees · '+$f(crewCost)+'</b>'+
      '<small>Designer, artist, engineer, community manager and tester · $4K base pay / week</small></span></label>'+
      '<label class="portfolio-crew"><input type="checkbox" id="assign-game-team"><span><b>Assign existing staff after creation</b>'+
      '<small>'+companyStaff(runtime.S).headcount+' studio employees · No hiring fee</small></span></label>' : '')+
    '<p id="studio-create-error" class="bad studio-create-error" role="alert" aria-live="polite"></p>' +
    
  '</div>';
  openPitchMeeting({
    title:second?'Start a second game':'Create a game',form,mode:second?'second':'first',
    read() {
      const gameName=normalizeStudioField(($('#gn')?.value||'').replace(/[<>&"]/g,''),22);
      if(!gameName) {
        $('#studio-create-error').textContent='Enter a game title.';
        queueMicrotask(()=>$('#gn')?.focus?.());
        return false;
      }
      const error=$('#studio-create-error');
      if(error)error.textContent='';
      return {game:{n:gameName,logo:$('input[name=lg]:checked').value,col:$('input[name=cl]:checked').value},
        hire:second && !!$('#hire-launch-crew')?.checked,assign:second && !!$('#assign-game-team')?.checked};
    },
    finish({details}) {
      if(second)resetSchedulePage(runtime.S);
      else news('🎮 '+runtime.S.studio.name+', led by '+runtime.S.studio.ceo+', begins work on '+details.game.n+'.');
      runtime.tab='dev';
      R();hud();
      if(details.assign)window.openGameTeams();
    }
  });
}
// Concept and feature choices apply immediately. Keep any unsaved edits
// in the separate department proposal intact when recalculating its forecast.
function refreshLaunchBrief() {
  const state=runtime.S;
  if(state.executivePlanning?.launch?.status==='approved')requestExecutiveRevision(state);
  const editing=$('[data-proposal-editor][data-editing="true"]');
  const fields=Array.from(editing?.querySelectorAll?.('input[id],select[id]')||[],el=>[el.id,el.value]);
  if(state.ui){delete state.ui.executiveMessage;delete state.ui.executiveError;}
  R();hud();
  if(fields.length && toggleCEOProposal($('.ceo-scope-toggle'))) {
    for(const [id,value] of fields) {
      const field=$('#'+id);
      if(field)field.value=value;
    }
    $('[data-proposal-editor][data-editing="true"]')?.oninput?.();
  }
  return true;
}
function setGameTheme(id) {
  const state=runtime.S,previous=state.g?.theme;
  return chooseGameTheme(state,id) && (previous===id || refreshLaunchBrief());
}
function setGameMechanics(id) {
  const state=runtime.S,previous=state.g?.mechanics;
  return chooseGameMechanics(state,id) && (previous===id || refreshLaunchBrief());
}
function useLaunchFeatureProposal() {
  return applyLaunchFeatureProposal(runtime.S) && refreshLaunchBrief();
}
function toggleLaunchFeature(id) {
  const state=runtime.S;
  const selected=new Set(selectedLaunchFeatures(state));
  if (guidedStudio(state) && !selected.size && CATALOG.gameplay.some(([key])=>key===id)) {
    for (const feature of guidedLaunchFeatures(id)) selected.add(feature);
  } else if(!selected.delete(id))selected.add(id);
  if(!setLaunchSelection(state,[...selected]))return false;
  refreshLaunchBrief();
  $('[data-feature="'+id+'"]')?.focus?.({preventScroll:true});
  return true;
}
function applyFeatureCount(key,count) {
  const state=runtime.S;
  const area=launchQuote(state).areas.find(item=>item.key===key);
  if(!area || !Number.isInteger(count) || count<0 || count>area.options.length)return false;
  const chosen=new Set(selectedLaunchFeatures(state));
  const ordered=[...area.core,...area.options.filter(item=>!item.selected)];
  for(const [index,item] of ordered.entries()){
    if(index<count)chosen.add(item.id);
    else chosen.delete(item.id);
  }
  if(area.core.length===count)return state.ph===0;
  return setLaunchSelection(state,[...chosen]) && refreshLaunchBrief();
}
function feedModal(){selectTab('social')}
// Guidance is separate from the hard clock stops below. Never approve a
// budget, start QA or publish work through an informational shortcut.
function nextStep(text,run,label) {
  return '<div class="project-next" role="status">'+uiIcon('right')+
    '<span>'+esc(text)+'</span>'+(run?'<button type="button" class="bt" onclick="'+run+'">'+
    esc(label)+'</button>':'')+'</div>';
}
function launchHint(state) {
  const quote=launchQuote(state), team=missing();
  const action=launchAction(state,quote,team.length);
  const concept=gameConceptStatus(state);
  const text={
    brief:!concept.ready ? 'Choose your setting and combat style in Launch-a-Game → CEO Brief.' :
      action.label==='Review budget' ? 'Feature costs exceed the CEO budget. Review the budget or reduce the scope.' :
      'Review the feature budget in Launch-a-Game → CEO Brief.',
    features:quote.count ? 'Reduce feature costs to fit the available cash.' :
      'Choose launch features in Launch-a-Game → Features.',
    staff:'Recruit '+team.map(role=>ROLE[role]).join(', ')+' in Departments → Human Resources → Recruitment.',
    start:'Your team and budget are ready. Start production in Launch-a-Game → Release Planner.'
  }[action.area];
  const tab=action.area==='start'?'overview':action.area;
  const here=state.ui.tab==='dev' && state.ui.devTab===tab ||
    action.area==='staff' && state.ui.tab==='department' && state.ui.departmentId==='hr' && state.ui.departmentTab==='recruitment';
  if (guidedStudio(state)) return '💡 '+esc(text);
  if (here || state.ui.tab==='dev' && state.ui.devTab==='overview') return '';
  return action.area==='start' ? nextStep(text,"selectDevelopmentTab('overview')",'Open Release Planner') :
    nextStep(text,action.run,action.label);
}
function hint(){
  const state=runtime.S;
  if(!state?.g || state.over || runtime.modalOpen || state.ui.tab==='settings')return '';
  if(state.ph===0)return launchHint(state);
  if(state.ph===3){
    const plan=pendingReleasePlan(state);
    if(plan) {
      if(runtime.speed || guidedStudio(state) || state.ui.tab==='live' && state.ui.liveTab==='releases' ||
         state.ui.tab==='ceo' && state.ui.ceoTab==='overview')return '';
      const status=updateProgress(state,plan);
      return nextStep(status+(plan.targetWeek?' · Week '+plan.targetWeek:''),
        "selectLiveTab('releases')",'Review progress');
    }
    if (state.ui.tab!=='ceo' || state.ui.ceoTab!=='overview') return '';
    const quality=ASP.map(a=>[a,state.q[a[0]]||0]).sort((x,y)=>x[1]-y[1])[0];
    const active=state.bans.some(b=>b.kind==='standard'||b.s<=wk() && b.s+b.w>wk());
    const text=quality[1]<3 ? 'Player feedback points to weak '+quality[0][1]+' quality. Plan an improvement.' :
      active?'':'No active banner.';
    return text?'💡 '+text:'';
  }
  const next=Object.entries(pendingDesignTabs(state)).find(([,n])=>n>0);
  const label=id=>isLaunchAspect(id)?'Features':DEVELOPMENT_TABS.find(([key])=>key===id)?.[1] || id;
  const prefix='Launch-a-Game → ';
  let text='';
  if(next){
    const [area,count]=next;
    text='Review '+count+' decision'+(count===1?'':'s')+
      ' in '+prefix+label(area)+'.';
  }else if(state.ph===1){
    if(!state.items.length) {
      text='Build the launch roster in '+prefix+'Roster.';
      if (!guidedStudio(state) && !(state.ui.tab==='dev' && state.ui.devTab==='roster'))
        return nextStep(text,"selectDevelopmentTab('roster')",'Open Roster');
    }
    else if(prodDone()&&!launchRosterReady())
      text='Complete the required launch characters in '+prefix+'Roster.';
    else if(prodDone())text='Production complete. Continue to post-production from '+prefix+'Release Planner.';
  }else if(state.ph===2){
    const attention=postProductionAttention(state);
    if(!state.qa)text=state.jobs?.qa ? 'Final launch QA is running.' :
      'Complete launch testing in '+prefix+'Release QA.';
    else if(attention.roster)text=attention.roster+'. Review '+prefix+'Roster.';
    else if(state.mk==null)text='Choose the launch campaign in '+prefix+'Marketing.';
    else if(!state.lw)text='Set the launch date in '+prefix+'Release Planner.';
    else if(attention.banners)text=(launchStandardBannerStatus(state).count?
      'Schedule the remaining Limited banners in ':'Set the standard banner in ')+prefix+'Banners.';
    else if(attention.events)text='Schedule launch events in '+prefix+'Events.';
    else if(!runtime.speed)text='Launch is scheduled for week '+state.lw+'. Resume time when ready.';
  }
  return text?'💡 '+text:'';
}
function pauseActionNotice() {
  if (!runtime.S?.g || runtime.speed!==0 || runtime.modalOpen) return '';
  const hasReport=runtime.S.salesReports?.pending?.length>0;
  let decision=hasReport ? {kind:'sales-report',area:'finance',
    message:'Review your completed sales report to resume time.'} :
    pendingDecision(runtime.S);
  if (runtime.S.otherGame && !runtime.S.over && !hasReport && decision?.kind!=='release-extension') {
    const requests=studioRequests(runtime.S);
    if (requests.length) {
      const {game,entry}=requests[0];
      decision={kind:'ceo-event',area:'chat',message:requests.length===1 ?
        game.g.n+' · '+entry.sender+' needs your decision.' :
        'Decisions needed for '+requests.map(request=>request.game.g.n).join(' and ')+'.'};
    }
  }
  const background=!decision;
  const state=background?otherTitle(runtime.S):runtime.S;
  if (background) decision=pendingDecision(state);
  if (!decision) return '';
  const [run,label]=pauseTarget(state,decision);
  const ui=state.ui || {};
  const reviewing=!background && (
    ui.tab==='dev' && run==="selectDevelopmentTab('"+ui.devTab+"')" ||
    ui.tab==='live' && run==="selectLiveTab('"+ui.liveTab+"')" ||
    ui.tab==='dev' && ui.devTab==='overview' && ['design','milestone','launch','executive-approval'].includes(decision.kind) ||
    ui.tab==='live' && ui.liveTab==='brief' && decision.kind==='executive-approval' ||
    ui.tab==='live' && ui.liveTab==='releases' &&
      (decision.kind==='design' || decision.area==='releases' && ['release-package','release-qa','release'].includes(decision.kind))
  );
  const handler=background ?
    "if(switchToPendingGame("+state.gameId+",'"+decision.kind+"','"+decision.area+"',"+(decision.planId||0)+")){"+run+"}" : run;
  const heading=background?'Paused · '+state.g.n:'Time paused · Action required';
  return '<div class="time-pause-notice" role="status" data-time-pause-kind="'+
    (background?'other-game':decision.kind)+'"><span class="time-pause-icon" aria-hidden="true">'+uiIcon('pause')+'</span>'+
    '<span class="time-pause-copy"><b>'+esc(heading)+'</b><small>'+esc(decision.message)+'</small></span>'+
    (reviewing?'':'<button type="button" class="bt on" onclick="'+handler+'">'+
      (background?'Switch · ':'')+esc(label)+'</button>')+'</div>';
}

function pauseTarget(state,decision) {
  const isLaunch=state.ph!==3;
  if(decision.kind==='release-extension')return ['showMandatoryReleaseDelay()','Review delay'];
  if(decision.kind==='launch' && decision.area==='overview')
    return ["selectDevelopmentTab('overview');focusReleaseSection('date')",'Set launch week'];
  if(decision.kind==='release-setup' && decision.area==='releases') {
    const plan=state.releasePlans.find(item=>item.id===decision.planId);
    if (plan && !plan.targetWeek && releaseReadiness(state,plan).bannersReady)
      return ['openReleaseSchedule('+plan.id+')','Set release week'];
    return ["selectLiveTab('releases');focusReleaseSection('schedule')",'Review setup'];
  }
  if(['major-scope','major-package','release-package'].includes(decision.kind)) {
    const plan=state.releasePlans.find(item=>item.id===decision.planId);
    if(plan && unpackagedReleaseContent(state,plan).length)
      return ['openReleasePlanEditor('+plan.id+')','Edit package'];
    if(plan && decision.kind!=='release-package') {
      const gap=outstandingWork(state,plan,releaseReadiness(state,plan))[0];
      if(gap)return [gap.next.run,gap.next.label];
    }
  }
  const target=isLaunch && decision.kind!=='sales-report' ?
    ({
      'brief':["selectDevelopmentTab('brief')",'Open CEO Brief'],
      'overview':["selectDevelopmentTab('overview')",'Open Release Planner'],
      'story':["selectDevelopmentTab('story')",'Open Story'],
      'gameplay':["selectDevelopmentTab('gameplay')",'Open Gameplay'],
      'art':["selectDevelopmentTab('art')",'Open Art'],
      'audio':["selectDevelopmentTab('audio')",'Open Audio'],
      'tech':["selectDevelopmentTab('tech')",'Open Technology'],
      'comm':["selectDevelopmentTab('comm')",'Open Community'],
      'economy':["selectDevelopmentTab('economy')",'Open Gacha'],
      'roster':["selectDevelopmentTab('roster')",'Open Roster'],
      'marketing':["selectDevelopmentTab('marketing')",'Open Marketing'],
      'banners':["selectDevelopmentTab('banners')",'Open Banners'],
      'events':["selectDevelopmentTab('events')",'Open Events'],
      'qa':["openReadinessQA()",'Review QA'],
      'training':[decision.kind==='manager-approval'?"selectTrainingTab('managers')":"selectTrainingTab('cases')",
        decision.kind==='manager-approval'?'Review managers':'Review HR cases'],
      'chat':["openStudioChat()",'Open CEO chat']
    }[decision.area] || ["selectTab('dev')",'Open Launch-a-Game']) :
    ({
      'chat':["openStudioChat()", 'Open CEO chat'],
      'watch':["selectSocialTab('watch');openWatchPlanner('livestream')", 'Plan livestream'],
      'finance':["presentPendingSalesReports({userInitiated:true})", 'Review report'],
      'marketing':["selectLiveTab('marketing')", 'Open Marketing'],
      'banners':["selectLiveTab('banners')", 'Open Banners'],
      'events':["selectLiveTab('events')", 'Open Events'],
      'bugfix':["selectLiveTab('bugfix')", 'Open Bug Fixing'],
      'roster':["selectLiveTab('roster')", 'Open Roster'],
      'releases':["selectLiveTab('releases')", 'Open Release Planner'],
      'brief':["selectLiveTab('brief')", 'Review CEO Brief'],
      'qa':["selectLiveTab('releases')", 'Open Release Planner'],
      'settings':["selectTab('settings')", 'Open Settings'],
      'ceo':["selectTab('ceo')", 'Open CEO Office'],
      'training':[decision.kind==='manager-approval'?"selectTrainingTab('managers')":"selectTrainingTab('cases')",
        decision.kind==='manager-approval'?'Review managers':'Review HR cases']
    }[decision.area] || ["selectLiveTab('releases')",'Open Release Planner']);
  if (isLaunch && decision.kind==='design') {
    const next=launchDesignAction(state,decision.area);
    return [next.run,next.label];
  }
  if(!isLaunch && decision.kind==='design' && decision.area!=='releases')
    return ["openLiveProject('pending')",'Review design'];
  return target;
}
let mountedGame, mountedPace;
function hud(){
 const g=runtime.S.g;
 if (!g) {
   const {studio,cash}=runtime.S;
   $('#top').innerHTML=hasStudio(runtime.S) ?
     '<div class="brand"><i>'+uiIcon('office')+'</i><span class="brand-copy"><strong>'+esc(studio.name)+
     '</strong><small>CEO '+esc(studio.ceo)+'</small></span></div>'+
     '<div class="st" data-stat="cash" id="cash-stat"><span>Cash</span><b id="cash-amount">'+$f(cash)+'</b></div>'+
     '<button type="button" class="bt account-hud-button" id="account-indicator" onclick="openAccountPanel()">Account</button>' : '';
   updateCashFeedback(runtime.S,null);
   $('#hint').innerHTML='';
   if (typeof window !== 'undefined') window.updateAccountIndicator?.();
   return;
 }
 const shared = [['💰','Cash',$f(runtime.S.cash)],['📅','Date','Week '+wk()+', day '+(runtime.S.d%7+1)],
   ['🔬','Research',n(runtime.S.research?.points||0)+' RP']];
 const selected = [['🚧','Phase',PHASES[runtime.S.ph]],...metricTiles(runtime.S)];
 const T = [...shared,...selected];
 const pace = clockPace(runtime.S);
 // At 15× the next day can arrive between touchstart and click. Keep the
 // active clock mounted so a tap on Pause survives the daily HUD refresh.
 const running = runtime.speed && mountedGame===g && mountedPace===pace &&
   $('#top .hud-speed-controls [onclick="setSpeed('+runtime.speed+')"][aria-pressed="true"]');
 const stats = running && document.querySelectorAll('#top .st b');
 const budgetHint=name=>!runtime.S.otherGame || !['Cash','Research'].includes(name) ? '' :
   (name==='Cash' ? $f(projectCash(runtime.S)) : n(projectResearch(runtime.S))+' RP')+' available for '+g.n;
 if (stats?.length===T.length) {
   stats.forEach((node,i)=>{
     const value=String(T[i][2]);
     if (node.textContent!==value) node.textContent=value;
     const title=budgetHint(T[i][1]);
     if (title && node.parentElement) node.parentElement.title=title;
   });
 } else {
   mountedGame=g; mountedPace=pace;
   const studio = validStudioIdentity(runtime.S.studio) ? runtime.S.studio : null;
   const label = studio && !runtime.S.otherGame ? studio.name : g.n;
   const sublabel = studio ? (runtime.S.otherGame ? studio.name : g.n)+' · CEO '+studio.ceo : '';
   const speedLabels = pace===1 ? ['Pause','Normal speed','Triple speed'] :
     ['Pause','Tutorial speed '+pace+'×','Tutorial speed '+(pace*3)+'×'];
   const tile = item => {
     const [icon,name,value,key] = item;
     if (key) return metricButton(item);
     const cash = name === 'Cash';
     const budget=budgetHint(name);
     const hint=budget ? ' title="'+esc(budget)+'"' : '';
     return '<div class="st" data-stat="'+name.toLowerCase()+'"'+hint+(cash?' id="cash-stat"':'')+'><span>'+
       icon+' '+name+'</span><b'+(cash?' id="cash-amount"':'')+'>'+value+'</b>'+
       (cash?'<span id="cash-feedback" class="cash-feedback-stack" aria-hidden="true"></span>':'')+'</div>';
   };
   $('#top').innerHTML='<div class="brand"><i>'+esc(g.logo||'🎮')+'</i><span class="brand-copy"><strong title="'+esc(label)+'">'+esc(label)+'</strong>'+
   (sublabel ? '<small title="'+esc(sublabel)+'">'+esc(sublabel)+'</small>' : '')+'</span></div>'+
   '<div class="hud-group hud-shared" role="group" aria-label="Studio resources">'+shared.map(tile).join('')+'</div>'+
   '<div class="hud-group hud-game" role="group" aria-label="'+esc(g.n)+' metrics">'+selected.map(tile).join('')+'</div>'+
   '<div class="hud-speed-controls" role="group" aria-label="Game speed">'+speedLabels.map((label,i)=>
     '<button type="button" class="bt '+(runtime.speed===i?'on':'')+'" aria-pressed="'+(runtime.speed===i)+
     '" aria-label="'+label+'" title="'+label+'" onclick="setSpeed('+i+')">'+(i===0?uiIcon('pause'):(i===1?pace:pace*3)+'x')+'</button>').join('')+'</div>'+
   '<button type="button" class="bt account-hud-button" id="account-indicator" onclick="openAccountPanel()">Account</button>'+
   '<section id="game-metrics" aria-label="Metrics by game" hidden></section>';
 }
 refreshMetricPanel(runtime.S);
 refreshOfficeSales(runtime.S);
 if (runtime.tab==='department' && runtime.S.ui?.departmentId==='finance' && runtime.S.ui.departmentTab==='resources')
   refreshFinanceResources(runtime.S);
 if (runtime.tab==='ceo' && runtime.S.ui?.ceoTab==='overview') refreshGameOverview(runtime.S);
 updateCashFeedback(runtime.S,$('#cash-feedback'));
 if (typeof window !== 'undefined') window.updateAccountIndicator?.();
 const notice=pauseActionNotice() || hint(), hintEl=$('#hint');
 const noticeChanged=hintEl.innerHTML!==notice;
 if(noticeChanged)hintEl.innerHTML=notice;
 // The notification can change its height without a workspace rerender.
 if(noticeChanged && $('#sticky-menu-frost')?.classList?.contains?.('is-active'))
   updateStickyBackdrop();
 const bannerRevenue=$('#banner-revenue-today');if(bannerRevenue)bannerRevenue.textContent=$f(runtime.S.bannerRevenue||0)}
const chk=(ok,t)=>'<div>'+(ok?'✅':'⬜')+' '+t+'</div>';
const bars=(p,m,key='')=>'<div class="bar"'+(key?' data-progress="'+esc(key)+'"':'')+' role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(m?cl(p/m*100):0)+'"><i style="width:'+(m?cl(p/m*100):0)+'%"></i></div>';
function rosterTotals() {
  return runtime.S.items.reduce((total, item) => {
    const progress = rosterProgress(runtime.S, item);
    total.need += progress.need;
    total.prog += progress.prog;
    return total;
  }, { need: 0, prog: 0 });
}
function phaseProgress(index) {
  if (index < 3 && index < runtime.S.ph) return 100;
  if (index > runtime.S.ph) return 0;
  if (index === 0) return 100 * [gameConceptStatus(runtime.S).ready, !missing().length, invSet(), projectCash(runtime.S) >= planCost()].filter(Boolean).length / 4;
  if (index === 1) {
    let {total,done}=launchWork(runtime.S,launchQuote(runtime.S).areas);
    const gacha = runtime.S.jobs.gacha;
    const gachaNeed = gacha?.need ?? GACHA_STAGES.reduce((sum, stage, i) =>
      sum + (runtime.S.designChoices?.['gacha:' + i]?.need ?? 30 * stage[2] / 100), 0);
    total += gachaNeed;
    done += gacha?.prog ?? (runtime.S.gacha ? gachaNeed : 0);
    const roster = rosterTotals();
    total += roster.need;
    done += roster.prog;
    return Math.min(launchProduction(runtime.S).ready ? 100 : 99, total ? 100 * done / total : 0);
  }
  if (index === 2) return launchPlannerSnapshot(runtime.S).percent;
  return 100;
}
function stepper(){return '<div class="lifecycle">'+PHASES.map((p,i)=>{const v=phaseProgress(i),active=i===runtime.S.ph,done=i<runtime.S.ph,live=i===3&&active;return '<div class="life-stage '+(done?'life-done':active?'life-active':'')+'"><div class="life-title"><b>'+(done?'✓ ':live?'● ':'')+p+'</b><span>'+(live?'Ongoing':Math.floor(v)+'%')+'</span></div>'+bars(v,100,'phase:'+i)+'<small>'+(done?'Completed':live?'Continuous development':active?(v>=100?'Ready':'In progress'):'Upcoming')+'</small></div>'}).join('')+'</div>'+(runtime.S.ph>=1?designImpactCard():'')+(runtime.S.ph===3?liveCycle():'');}
function liveCycle(){const jobs=Object.entries(runtime.S.jobs).filter(([k,j])=>(k.startsWith('i:')||k.startsWith('u:')||k.startsWith('r:'))&&j.prog<j.need);const total=jobs.reduce((n,[k,j])=>n+j.need,0),done=jobs.reduce((n,[k,j])=>n+j.prog,0);return '<div class="live-cycle"><b>Live-service cycle</b><div class="live-loop"><span>Feedback</span><span>Planning</span><span>Development</span><span>Release</span></div><div class="life-title"><span>Active content workload · '+jobs.length+' jobs</span><b>'+(total?Math.floor(100*done/total)+'%':'Idle')+'</b></div>'+bars(done,total,'live:workload')+'</div>';}

function team() {
  const state = runtime.S, summary = companyStaff(state), required = need();
  const crew=staffSummary(state).employees, seat=crew.length<projectSeats(state,'office',summary.headcountLimit);
  const valid = validStaffState(state), full = summary.headcount >= summary.headcountLimit;
  const canPay = Number.isFinite(state.cash) && projectCash(state) >= C.fee;
  const amount = value => Number(value.toFixed(2));
  return '<section class="c workspace-panel"><div class="workspace-header"><h3>Team</h3><div class="workspace-actions">' +
    '<button class="bt" onclick="selectTrainingTab(\'staff\')">Manage staff</button>' +
    '<button class="bt" onclick="selectTrainingTab(\'facilities\')">Manage facilities</button></div></div>' +
    '<div class="m workspace-stats"><div><span class="mu">Studio headcount</span><b>' + summary.headcount + ' / ' + summary.headcountLimit +
    '</b></div><div><span class="mu">Weekly salaries</span><b>' + $f(summary.payroll) + '</b></div>' +
    '<div><span class="mu">Weekly facility upkeep</span><b>' + $f(summary.facilityUpkeep) + '</b></div>' +
    '<div><span class="mu">Weekly staff and facilities</span><b>' + $f(summary.weeklyCost) + '</b></div></div>' +
    '<p class="mu">Office level ' + summary.facilities.office + ' · up to ' + summary.roleLimit + ' employees in each standard role. One Game advisor per studio. ' +
    'Quick hires start at skill 1 with an $800 weekly salary. Live server costs are additional.</p>' +
    (!valid ? '<p class="bad" role="alert">The saved staff records are invalid. Load a valid backup in Settings to continue.</p>' : '') +
    (state.ui?.staffError ? '<p class="bad" role="alert">' + esc(state.ui.staffError) + '</p>' : '') +
    (state.ui?.staffMessage ? '<p class="ok" role="status">' + esc(state.ui.staffMessage) + '</p>' : '') +
    '<div class="workspace-grid">' + STAFF_ROLES.map(role => {
      const employee = crew.filter(employee => employee.role === role.id).at(-1);
      const limit = role.id === 'advisor' ? MAX_GAME_ADVISORS : summary.roleLimit;
      const advisorTaken = role.id === 'advisor' && (summary.counts.advisor ||
        state.otherGame?.staff?.employees.some(e=>e.role==='advisor'));
      const atLimit = advisorTaken || summary.counts[role.id] >= limit;
      const available = !!state.g && valid && canPay && seat && !full && !atLimit;
      const impact = role.production ? amount(summary.capacity[role.id]) + ' work points / week' : role.id === 'ops' ?
        amount((1 - summary.effects.serverCostMultiplier) * 100) + '% server-cost saving' :
        role.id === 'finance' ? financeTeamSupport(state).rateLabel + ' platform fee rate' :
        role.id === 'hr' ? 'Team wellbeing' : role.id === 'advisor' ? 'Game strategy' :
        role.id === 'tester' ? 'Release QA and polish' :
        '+' + amount((summary.effects.marketingMultiplier - 1) * 100) + '% player acquisition';
      return '<article class="config-frame" data-staff-role="' + role.id + '"><h4>' + esc(role.name) + ': ' +
        summary.counts[role.id] + ' / ' + limit + '</h4><p><b>' + impact + '</b></p><p class="mu">' +
        (required[role.id] ? 'Required. ' : '') + esc(role.production ? 'Works on ' + RD[role.id] + '.' : role.description) + '</p>' +
        '<div class="workspace-actions"><button class="bt" onclick="hire(\'' + role.id + '\',1)"' +
        (available ? '' : ' disabled') + '>+ Hire ' + $f(C.fee) + '</button>' +
        (employee ? '<button class="bt" onclick="confirmDismissStaff(' + employee.id + ')" aria-label="Dismiss ' + esc(employee.name) +
          '">Dismiss ' + esc(employee.name) + '</button>' : '') + '</div>' +
        (full || atLimit ? '<p class="mu">' + (advisorTaken ? 'Advisor position filled.' :
          officeLimitMessage(summary.facilities.office,!full)) + '</p>' : '') +
        '</article>';
    }).join('') + '</div><p class="mu">Training makes employees less available. ' +
    'Choose employees to train in Staff.</p></section>';
}
function autoCommissionRoster(request = 'auto') {
  const result = autoCommissionRosterModel(runtime.S, request);
  runtime.S.ui ||= {};
  runtime.S.ui.rosterAutoNotice = result.ok ?
    'Created ' + result.item.n + ' · ' + result.type[0] + '★ ' +
    (result.type.endsWith('w') ? 'weapon · Ready for production and testing.' :
      'Standard character · ' + combatProfileLabel(runtime.S.framework,result.item)) : result.error;
  runtime.S.ui.rosterAutoError = !result.ok;
  R(); hud();
  return result.ok;
}
function rosterCtl(kind = null) {
  const state = runtime.S, live = state.ph === 3;
  if (postProduction(state)) return '<p class="mu">You cannot create more characters or weapons after production.</p>';
  const allowed = (!live || canDevelopLive(state, 'roster')) && canCommissionForRelease(state,'roster');
  const research = RESEARCH.find(topic => topic.id === requiredResearch('roster'));
  const researchCost = research ? researchStatus(state,research.id).cost : 20;
  const plan=live && pendingReleasePlan(state);
  const activeMajorPlan=(state.releasePlans||[]).find(plan=>['draft','qa','ready'].includes(plan.status)&&
    plan.planningRequired===true&&!plan.majorCheckpointPlan?.confirmed);
  const notice = activeMajorPlan ?
    '<div class="workspace-notice"><b>Choose the major update scope.</b> <button class="bt on" onclick="selectLiveTab(\'releases\')">Open Release Planner</button></div>' :
    !canCommissionForRelease(state,'roster') ?
    !plan ? '<div class="workspace-notice">Plan an update first. <button class="bt" onclick="openNewLiveUpdate()">Create new update</button></div>' :
    plan.updateKind==='hotfix' ? '<div class="workspace-notice">Minor updates only allow bug fixes.</div>' :
    '<div class="workspace-notice">Approve this update first. <button class="bt" onclick="selectLiveTab(\'brief\')">Review CEO Brief</button></div>' :
    !allowed ? '<div class="workspace-notice"><b>' + esc(research?.name || 'Roster expansion') +
    ' · ' + researchCost + ' RP</b> <button class="bt" onclick="openReleaseResearch(\'roster-expansion\')">View research</button></div>' : '';
  return notice + '<div class="roster-commission-choices">' + [4, 5].map(rarity => {
    const types = Object.keys(RO).filter(type => +type[0] === rarity &&
      (kind == null || kind === (type.endsWith('w') ? 'weapon' : 'character')));
    if (!types.length) return '';
    return '<section class="roster-rarity-group rarity-' + rarity + '" data-roster-rarity="' + rarity + '">' +
      '<div class="roster-rarity-heading"><span class="roster-rarity-emblem">' +
      (rarity === 5 ? '✦ ✦ ✦ ✦ ✦' : '★ ★ ★ ★') +
      '</span><div><b>' + rarity + '★ roster</b><small>' +
      (rarity === 5 ? 'Premium rarity · higher production investment' : 'Core rarity · accessible production') +
      '</small></div></div><div class="roster-rarity-options">' +
      types.map(type => {
        const option = RO[type], count = state.items.filter(item => item.t === type).length;
        const scope = quoteRosterScope(state,type), auto = previewAutoRoster(state,type);
        const pair = live && type==='5c' ? quoteRosterScope(state,'5w') : null;
        const basePrice = scope.cost + (pair?.cost || 0);
        return '<article class="roster-commission-row roster-choice-card" data-roster-choice="' + type +
          '"><div class="roster-choice-details"><span class="roster-choice-icon" aria-hidden="true">' +
          (type.endsWith('w') ? '⚔️' : '👤') + '</span><div><b>' + esc(option[0]) +
          '</b><small class="mu">' + count + ' commissioned · ' +
          (pair ? 'Includes signature weapon · ' : '') +
          Number((scope.need+(pair?.need||0)).toFixed(2)) +
          ' base work points</small></div></div><div class="roster-choice-actions">' +
          '<button class="bt on" onclick="addItem(\'' + type + '\')" ' +
          (!allowed || projectCash(state) < basePrice ? 'disabled' : '') +
          '>Customize · ' + $f(basePrice) + '+</button>' +
          (!live ? '<button class="bt roster-auto-button" onclick="autoCommissionRoster(\'' + type +
          '\')" ' + (!auto.ok ? 'disabled' : '') +
          ' aria-label="Auto-create ' + (launchRosterTier(state,type)==='limited'?'Limited ':'Standard ') + esc(option[0]) +
          ' to fill missing roster roles and categories">✦ Auto-create</button>' : '') +
          '</div></article>';
      }).join('') + '</div></section>';
  }).join('') + '</div>';
}
function rosterCreationPanel(releasedCount = 0) {
  const state = runtime.S;
  if (postProduction(state)) return '<section class="c development-roster-create roster-scope-locked" data-post-production-scope="locked">' +
    '<div class="workspace-header"><h3>Roster scope locked</h3>'+collectionShortcut(releasedCount)+'</div><p class="mu">Your roster is set. Choose banners after QA.</p></section>';
  const live = state.ph === 3, next = !live ? chooseAutoRosterType(state) : null;
  const auto = next ? previewAutoRoster(state, next) : null, notice = state.ui?.rosterAutoNotice;
  return '<section class="c development-roster-create roster-creation-shared">' +
    '<div class="workspace-header"><div><h3>Create roster</h3></div>' + (!live ? '<button class="bt on roster-auto-next" onclick="autoCommissionRoster(\'auto\')"' +
    (!auto?.ok ? ' disabled' : '') + '>✦ Auto-fill next gap' +
    (next ? ' · ' + next[0] + '★ ' + (next.endsWith('w') ? 'weapon' : 'character') : '') +
    '</button>' : collectionShortcut(releasedCount)) + '</div>' +
    (notice && !live ? '<p class="' + (state.ui?.rosterAutoError ? 'bad' : 'ok') +
      ' roster-auto-notice" role="status">' + esc(notice) + '</p>' : '') +
    (!live ? '<p class="mu roster-auto-help">Auto-create fills a roster gap. Normal costs and testing still apply.</p>' : '') +
    '<div class="roster-commission-list">' + rosterCtl() + '</div></section>';
}
function liveWorkspace(){return updatesScreen()}
function aspectContent(aspect) {
  const [key, name, icon] = aspect, job = runtime.S.jobs['a:' + key], improvement = runtime.S.jobs['i:' + key], quality = runtime.S.q[key];
  let body;
  if (job) body = '<p>In development: ' + job.prog.toFixed(0) + ' / ' + Number(job.need.toFixed(2)) + ' work points</p>' + bars(job.prog, job.need, 'aspect:' + key) + stageView(job, 'aspect:' + key);
  else if (quality != null) {
    const reception = quality * 20, quote = improvementQuote(runtime.S, key), cost = quote?.cost ?? 12000 * (1 + Math.floor(quality));
    body = '<p><b>Quality ' + quality.toFixed(1) + '/5</b>' + (runtime.S.ph === 3 ? ' · reception ' + Math.floor(reception) + '%' : ' · initial production complete') + '</p>' + bars(reception, 100, 'quality:' + key) +
      (improvement ? '<p>Improvement: ' + improvement.prog.toFixed(0) + ' / ' + Number(improvement.need.toFixed(2)) + ' work points</p>' + bars(improvement.prog, improvement.need, 'improve:' + key) + stageView(improvement, 'improve:' + key) :
        runtime.S.ph === 3 && quality < 5 ? '<p class="mu">Improvements raise quality and earn research points on release.</p><p>' + quote.need +
          ' work points' + (quote.workMultiplier < 1 ? ' · research reduces the original ' + quote.baseNeed + ' points by 5%' : '') +
          '.</p><button class="bt on" onclick="improve(\'' + key + '\')" ' + (projectCash(runtime.S) < cost ? 'disabled' : '') + '>Develop improvement · ' + $f(cost) + '</button>' :
          '<p class="mu">' + (quality >= 5 ? 'This aspect has reached maximum quality.' : 'Improvements unlock after launch.') + '</p>');
  } else body = '<p class="mu">Choose features, then start production in Release Planner.</p>';
  const names=runtime.S.launchFeatures && launchQuote(runtime.S).areas.find(area=>area.key===key)?.selected.map(item=>item.label).join(' · ');
  return '<div class="c"><h3>'+icon+' '+name+'</h3>'+(names?'<p class="mu">'+esc(names)+'</p>':'')+body+'</div>';
}
function aspects(aspectKey) {
  const selected = aspectKey ? ASP.filter(aspect => aspect[0] === aspectKey) : ASP;
  return (aspectKey ? '' : gachaCard()) + selected.map(aspectContent).join('');
}
function pendingMark(count) {
  return count > 0 ? '<span class="pending-design-mark" aria-hidden="true">!</span>' : '';
}
function overviewTask(label, detail, done, tab = 'overview') {
  return '<div class="overview-task-row' + (done ? ' is-done' : '') + '">' +
    '<span class="overview-task-status" aria-hidden="true">' + (done ? '✓' : '○') + '</span>' +
    '<div class="overview-task-text"><b>' + esc(label) + '</b><small>' + esc(detail) + '</small></div>' +
    '<button class="bt" onclick="selectDevelopmentTab(\'' + tab + '\')">Open ' +
    esc(isLaunchAspect(tab) ? 'Features' : DEVELOPMENT_TABS.find(([id]) => id === tab)?.[1] || 'Release Planner') + '</button></div>';
}
function overviewPipeline(key, job, label, tab) {
  const active = Array.isArray(job?.stages) && Number.isFinite(job.prog) && Number.isFinite(job.need) ?
    currentStage(job) : null;
  const done = !!job && job.need > 0 && job.prog >= job.need - 1e-8;
  const pct = job?.need ? Math.max(0, Math.min(100, Math.floor(job.prog / job.need * 100))) : 0;
  const detail = job.featureProduction ? (done?'Complete':'In production') :
    done ? 'All stages completed · locked' : active ?
    'Stage ' + (active.index + 1) + ' of ' + job.stages.length + ': ' + active.stage.name +
    (!active.stage.approved ? ' · Awaiting design approval' : ' · ' +
      (active.stage.role ? ROLE[active.stage.role] + ' assigned' : 'In progress')) : 'Waiting for production';
  return '<details class="overview-task-pipeline" data-detail-key="overview:' + esc(key) + '">' +
    '<summary><span class="overview-task-status" aria-hidden="true">' + (done ? '✓' : active && !active.stage.approved ? '!' : '◌') +
    '</span><span class="overview-task-text"><b>' + esc(label) + '</b><small>' + esc(detail) +
    ' · ' + pct + '%</small></span><span class="overview-task-chevron">Details</span></summary>' +
    '<div class="overview-pipeline-body"><div class="workspace-actions"><button class="bt" onclick="selectDevelopmentTab(\'' +
    tab + '\')">Open ' + esc(isLaunchAspect(tab) ? 'Features' : DEVELOPMENT_TABS.find(([id]) => id === tab)?.[1] || 'Release Planner') +
    '</button></div>' + (Array.isArray(job?.stages) ? stageView(job, key) :
      '<p class="mu">This older job has no saved stage breakdown.</p>') + '</div></details>';
}
function overviewTasks({ embedded = false } = {}) {
  const state = runtime.S, phase = state.ph, rows = [];
  if (phase === 0) {
    for (const role of ['des', 'art', 'eng']) rows.push(overviewTask(
      'Hire ' + ROLE[role], missing().includes(role) ? 'Required specialist has not been hired.' : 'Required specialist available.',
      !missing().includes(role), 'overview'));
    const quote=launchQuote(state);
    rows.push(overviewTask('Launch features',quote.count+' selected · '+quote.work+' WP',quote.count>0,'features'));
    rows.push(overviewTask('Fund the approved plan', 'Budget ' + $f(planCost()) +
      ' · Available ' + $f(projectCash(state)), projectCash(state) >= planCost(), 'overview'));
  } else {
    for (const [key, label] of ASP) {
      const job = state.jobs['a:' + key] || state.jobs['i:' + key];
      if (job) rows.push(overviewPipeline(state.jobs['a:' + key] ? 'a:' + key : 'i:' + key, job,
        (state.jobs['i:' + key] ? 'Aspect improvement: ' + label : label + ' development'), key));
      else if (phase === 1 || phase === 2) rows.push(overviewTask(label + ' production',
        state.inv[key] === 0 ? 'No features selected.' :
          'Feature production complete.', true, key));
    }
    if (phase === 1) {
      if (!state.gacha) rows.push(overviewTask('Design the Gacha system',
        'Approve pull cost and rates in Gacha & shop.', false, 'economy'));
      else if (state.jobs.gacha) rows.push(overviewPipeline('gacha', state.jobs.gacha, 'Gacha development', 'economy'));
      else rows.push(overviewTask('Gacha system', 'System commissioned and all stages finished.', true, 'economy'));
    } else if (state.jobs.gacha) rows.push(overviewPipeline('gacha', state.jobs.gacha, 'Gacha development', 'economy'));
    if (phase <= 2 && !launchRosterStatus(state).ready) rows.push(overviewTask('Starting roster requirement',
      launchRosterSummary(launchRosterStatus(state)) + '. Finish 3 five-star and 5 four-star characters to launch; weapons do not count.', false, 'roster'));
    for (const item of state.items) {
      const job = state.jobs['r:' + item.id];
      const label = (item.t?.[1] === 'w' ? 'Weapon: ' : 'Character: ') + item.n;
      if (job) rows.push(overviewPipeline('r:' + item.id, job, label, 'roster'));
      else if (item.done) rows.push(overviewTask(label, item.releasePending ? 'Developed · awaiting publication.' :
        'All roster development stages completed.', true, 'roster'));
      else rows.push(overviewTask(label, 'Incomplete · open the Roster production pipeline.', false, 'roster'));
    }
    if (phase === 2) {
      if (state.jobs.qa) rows.push(overviewPipeline('qa', state.jobs.qa, 'Launch quality assurance', 'qa'));
      else rows.push(overviewTask('Launch quality assurance', state.qa ? 'QA and polish passed.' :
        'QA still needs work before launch.', !!state.qa, 'qa'));
      rows.push(overviewTask('Launch-ready roster', launchRosterReady() ?
        launchRosterSummary(launchRosterStatus(state)) : launchRosterSummary(launchRosterStatus(state)) + '. Finish the missing characters.',
        launchRosterReady(), 'roster'));
      rows.push(overviewTask('Pre-launch marketing', state.mk == null ?
        'Choose a marketing plan to establish opening audience.' : 'Marketing plan approved.',
        state.mk != null, 'overview'));
      rows.push(overviewTask('Launch week', state.lw ?
        'Scheduled for week ' + state.lw + '.' : 'Choose an upcoming launch week.',
        !!state.lw, 'overview'));
      rows.push(overviewTask('Required Standard launch banner', launchStandardBannerSummary(launchStandardBannerStatus(state)) +
        '. A valid Standard banner with finished roster members must start in the launch week.',
        launchStandardBannerStatus(state).ready, 'banners'));
    }
    if (phase === 3) {
      for (const [key, job] of Object.entries(state.jobs)) {
        if (key.startsWith('u:')) {
          const update = state.updates?.find(item => item.id === Number(key.slice(2)));
          rows.push(overviewPipeline(key, job, update ? 'Update: ' + update.name : 'Live update #' + key.slice(2), 'updates'));
        }
      }
      for (const plan of state.releasePlans || []) {
        if (['published', 'cancelled'].includes(plan.status)) continue;
        rows.push(overviewTask('Release draft: ' + (plan.name || '#' + plan.id),
          'Status: ' + (plan.status || 'draft') + (plan.targetWeek ? ' · Target week ' + plan.targetWeek : ' · Choose a release week') +
          ' · Review linked content and release QA in Updates.', false, 'updates'));
      }
      const activeLiveWork = Object.entries(state.jobs).some(([key, job]) =>
        (key.startsWith('i:') || key.startsWith('u:') || key.startsWith('r:')) && job.prog < job.need - 1e-8) ||
        (state.releasePlans || []).some(plan => !['published', 'cancelled'].includes(plan.status));
      if (!activeLiveWork) rows.push(overviewTask('Plan the next live release',
        'Commission an update, improve an aspect, or recruit another roster member.', false, 'updates'));
    }
  }
  const taskRows = '<div class="overview-tasks">' + rows.join('') + '</div>';
  if (embedded) return '<div class="overview-embedded-tasks" role="group" aria-label="Production tasks">' +
    '<div class="workspace-header"><h4>Production tasks</h4><span class="research-status">' +
    rows.length + ' tasks</span></div>' + taskRows + '</div>';
  return '<section class="c overview-task-list"><div class="workspace-header"><div><h3>Detailed task list</h3>' +
    '' +
    '</div><span class="research-status">' + rows.length + ' tasks</span></div>' + taskRows + '</section>';
}
// The shared renderer keeps launch and update groups, ordering and attention marks in sync.
function approvalLabel(count) {
  return count + (count === 1 ? ' design approval required' : ' design approvals required');
}
function launchBriefAttention(state=runtime.S) {
  if(state.ph!==0)return '';
  if(!isExecutiveAuthorized(state))return 'CEO approval required before launch production';
  return !gameConceptStatus(state).ready ? 'Complete the CEO Brief before production' : '';
}
function launchNavigationAttention(state=runtime.S) {
  const attention = postProductionAttention(state);
  if(state.ph===1){
    const {missing}=launchEvents(state);
    if(missing)attention.events='Commission '+missing+' more before QA or review the shortfall.';
    if(launchProduction(state).ready)attention.overview=missing?'Review event shortfall.':'Production complete. Start post-production with Release QA.';
  }
  return attention;
}
function developmentNav() {
  const ui = normalizeNavigation(), pending = pendingDesignTabs(runtime.S);
  if (runtime.S.ph === 3) return '';
  const launchWarning = launchRosterNeedsAttention(runtime.S);
  const bannerWarning = launchStandardBannerNeedsAttention(runtime.S);
  const attention = launchNavigationAttention();
  const briefPending=launchBriefAttention();
  const reasons = Object.fromEntries(DEVELOPMENT_TABS.map(([key]) => {
    const designCount = key==='features' ? ASP.reduce((sum,[id])=>sum+(pending[id]||0),0) : pending[key] || 0;
    const rosterWarning = key === 'roster' && launchWarning;
    const standardWarning = key === 'banners' && bannerWarning;
    return [key, [
      key === 'brief' ? briefPending : '',
      key === 'overview' && runtime.S.ph===0 && !invSet() ? 'Choose launch features' : '',
      designCount ? approvalLabel(designCount) : '',
      rosterWarning ? 'Launch roster incomplete: ' + launchRosterSummary(launchRosterStatus(runtime.S)) : '',
      standardWarning ? attention.banners : '',
      !rosterWarning && !standardWarning ? attention[key] : ''
    ].filter(Boolean).join(' · ')];
  }));
  return projectWorkspaceNav('launch', ui.devTab, reasons, {phase:runtime.S.ph});
}
function launchNextDetail(state,action,quote,summary) {
  if(state.ph===0)return quote.count ? quote.count+(quote.count===1?' feature':' features')+
    (isExecutiveAuthorized(state)?' · Approved':' · Awaiting approval') : 'No features selected';
  if(action.area==='banners'){
    const drafts=bannerDrafts(state).length;
    return drafts?drafts+(drafts===1?' draft':' drafts')+' ready to schedule':'Schedule the Standard banner for launch week.';
  }
  if(action.area==='events')return launchEvents(state).undated+' awaiting a date';
  if(action.area==='schedule')return 'Scheduled for week '+state.lw+' · Resume time to launch automatically';
  if(action.area==='production')return 'Designs approved · Production in progress';
  if(action.area==='roster' && !state.framework)return 'Choose a combat framework before commissioning characters';
  if(state.ph===1 && action.area==='qa')return 'Starting QA locks new commissions';
  if(action.area==='date')return 'Set the release week to open the calendars';
  if(summary.pendingCount)return approvalLabel(summary.pendingCount);
  if(action.area==='economy' && !state.gacha)return 'Choose the currency, price per pull and drop rates';
  return state.ph===2 && !state.qa?'Final testing in progress':PHASES[state.ph];
}
function readinessBoard(state,quote) {
  const summary = launchPlannerSnapshot(state,quote);
  const planning=state.ph===0, approved=isExecutiveAuthorized(state);
  const action=launchAction(state,quote,missing(state).length);
  const forecast=launchForecast(state,quote);
  const batch=state.ph===1 && state.gacha && !guidedStudio(state) && launchDesignKeys(state).length>1;
  const actions=plannerActions({
    mode:'launch',approved,editable:planning,action,catalog:state.ph!==2,
    title:state.g?.n || 'Original game',
    detail:launchNextDetail(state,action,quote,summary),
    brief:planning ? '<button type="button" class="bt" onclick="selectDevelopmentTab(\'brief\')">'+
      (approved?'Edit planning parameters':'Review CEO Brief')+'</button>' :
      batch?'<button class="bt" onclick="reviewLaunchDesigns()">Plan all stages</button>':''
  });
  return '<section class="c readiness-dashboard launch-release-readiness" data-launch-release-planner="true" data-overview-section="production-readiness">' +
    '<div class="workspace-header readiness-heading"><div><h3>Release Planner · v1.0.0</h3></div>' +
    releaseTiming(state) +
    (planning ? '' : '<div class="readiness-overall" aria-label="Overall required readiness: ' + summary.percent + ' percent, ' +
    summary.ready + ' of ' + summary.required + ' areas completed"><strong>' + summary.percent + '%</strong>' +
    '<small>' + summary.ready + ' / ' + summary.required + ' ready</small></div>') + '</div>' +
    actions + (state.ph===2?launchScheduleView(state,forecast):forecastView(forecast)) +
    '<div class="readiness-circle-scroll" tabindex="0" role="region" aria-label="Production readiness categories">' +
    '<div class="readiness-circle-grid" style="--launch-ring-count:' + summary.tiles.length + '">' + ringGroups(summary.tiles,state.ph,tile => {
      const locked=planning && ['events','economy'].includes(tile.id) ||
        state.ph<2 && ['qa','banners'].includes(tile.id);
      const mode=ringState(tile,action,locked,tile.percent===100,
        tile.percent>0 || state.ph===1 && tile.id==='features'||state.ph===2&&tile.id==='qa');
      const status = tile.pending ? 'Design approval needed · ' + tile.status :
        tile.alert ? (tile.warningMessage || 'Launch character requirement incomplete') + ' · ' + tile.status : tile.status;
      const classes = 'readiness-circle-tile' + (tile.percent === 100 ? ' is-complete' : '') +
        (tile.pending || tile.alert ? ' has-pending' : '') + (!tile.required ? ' is-optional' : '');
      const destination = DEVELOPMENT_TABS.find(([id])=>id===(tile.destination || tile.id))?.[1] || tile.label;
      const name=tile.id==='qa'?'Release QA':destination;
      const accessible = name + (tile.id==='features'?', '+tile.count+' selected':'') + ', ' + tile.percent + '% complete. ' + status +
        (tile.required ? '. Required area.' : '. Optional or later area.') + (locked?'':' Open ' + destination + '.');
      return '<button type="button" class="' + classes + '" data-readiness-tab="' + esc(tile.id) +
        '" data-ring-state="'+mode+'" '+(locked?'disabled ':'')+'data-completion="' + tile.percent + '" style="--readiness-progress:' + tile.percent +
        '%" aria-label="' + esc(accessible) + '" onclick="selectDevelopmentTab(\'' +
          (tile.destination || tile.id) + '\')">' +
        '<span class="readiness-circle-ring" aria-hidden="true"><span class="readiness-circle-inner"><b>' +
        (tile.id==='features'?tile.count+'</b><small class="readiness-circle-pct">'+tile.percent+'%</small>':
          tile.percent+'%</b>')+'</span></span><span class="readiness-circle-name"><span aria-hidden="true">' +
        tile.icon + '</span> ' + esc(name) + '</span>' +
        '<span class="readiness-circle-status">' + esc(tile.caption||tile.status) + '</span>' +
        (tile.pending || tile.alert ?
          '<span class="readiness-circle-alert" aria-hidden="true">!</span>' : '') +
        '</button>';
    }) + '</div></div>' +
    (state.ph===2 ? launchWeekControl(state,forecast) : '') +
    '</section>';
}
function openReadinessQA() {
  if (runtime.S.ph !== 2) return false;
  selectDevelopmentTab('qa');
  const section = document.querySelector?.('[data-qa-section="launch-qa"]');
  section?.scrollIntoView?.({ behavior: runtime.S.settings?.reducedMotion ? 'auto' : 'smooth', block: 'start' });
  const drawer = section?.querySelector?.('details[data-detail-key="qa:launch"]');
  if (drawer && !runtime.S.qa) drawer.open = true;
  return true;
}

function readinessCheck(label, done, note, tab = null) {
  const needsAttention = runtime.S.ph === 2 && !done;
  return '<div class="readiness-check"><span class="readiness-check-icon ' +
    (done ? 'is-ready' : 'needs-work') + '" aria-hidden="true">' + (done ? '✓' : '○') +
    '</span><div class="readiness-check-text"><b>' + esc(label) +
    (needsAttention ? pendingMark(1) : '') + '</b><small>' + esc(note) +
    '</small></div>' + (tab && !done ? '<button class="bt" type="button" onclick="selectDevelopmentTab(\'' +
    tab + '\')">Open ' + esc(tab==='qa'?'Release QA':tab==='economy'?'Gacha':DEVELOPMENT_TABS.find(([key]) => key === tab)?.[1] || 'area') +
    '</button>' : '') + '</div>';
}
function readinessPeople() {
  const staff = companyStaff(runtime.S);
  return '<section class="c dashboard-compact" data-overview-section="team-quickview">' +
    '<div class="workspace-header"><div><h3>Studio resources</h3><p class="mu">' +
    (validStudioIdentity(runtime.S.studio) ? '<strong>' + esc(runtime.S.studio.name) +
      '</strong> · CEO ' + esc(runtime.S.studio.ceo) + ' · ' : '') + staff.headcount + ' / ' + staff.headcountLimit + ' employees · ' + $f(staff.weeklyCost) +
    ' weekly staff and facility costs</p></div><div class="workspace-actions">' +
    '<button class="bt" onclick="selectTrainingTab(\'staff\')">Manage staff</button>' +
    '<button class="bt" onclick="selectTrainingTab(\'facilities\')">Facilities</button></div></div></section>';
}
function qaQualityReports() {
  return '<details class="c dashboard-drawer" data-detail-key="qa:quality">' +
    '<summary><span><b>Production testing and quality reports</b><small>Review passed checks, defects and repair work</small></span>' +
    '<span class="mu">View reports</span></summary>' + qualityOverview() + '</details>';
}
function readinessPreproduction(quote) {
  const state=runtime.S, concept=gameConceptStatus(state), auth=authorizationFor(state);
  const themeReady=concept.theme || concept.legacy, mechanicsReady=concept.mechanics || concept.legacy;
  const team=missing(), haveStaff=!team.length, planned=quote.count>0;
  const budget=auth && auth.status!=='legacy' ? auth.directives.budget : state.cash;
  const total=planCost();
  const limit=Math.min(projectCash(state),budget), affordable=planned && total<=limit;
  const approved=isExecutiveAuthorized(state);
  const checks=[themeReady,mechanicsReady,haveStaff,planned,affordable,approved];
  const funds=!planned ? 'Select features to calculate cost' :
    $f(total)+' of '+$f(limit)+(budget<projectCash(state)?' CEO budget':' available cash')+
    (affordable?'':' · '+$f(total-limit)+' over');
  return '<section class="c dashboard-compact" data-overview-section="planning-controls">' +
    '<div class="workspace-header"><h3>Before production</h3><span class="research-status">' +
    checks.filter(Boolean).length + ' / '+checks.length+' ready</span></div>' +
    '<div class="readiness-check-grid">' +
    readinessCheck('World theme', themeReady,
      themeReady ? gameThemeLabel(state.g) : 'Choose a world theme in CEO Brief') +
    readinessCheck('Core RPG mechanics', mechanicsReady,
      mechanicsReady ? gameMechanicsLabel(state.g) : 'Choose an RPG type in CEO Brief') +
    readinessCheck('Core team', haveStaff, haveStaff ? 'Required specialists hired' :
      'Hire ' + team.map(role => ROLE[role]).join(', ') + ' in Recruitment') +
    readinessCheck('Features', planned, planned ?
      quote.count+' selected · '+quote.work/C.pts+' person-weeks' : 'Choose at least one feature') +
    readinessCheck('Production funds', affordable, funds) +
    readinessCheck('CEO approval',approved,approved ? (auth?.status==='approved'?'Plan approved':'No approval needed') :
      auth?.status==='revision'?'Review changes in CEO Brief':'Awaiting approval') + '</div>' +
    (approved && concept.ready?'':'<div class="workspace-actions"><button class="bt" onclick="openLaunchExecutiveReview()"'+
      (concept.ready && haveStaff && affordable ? '' : ' disabled')+'>Review &amp; begin production</button>'+
      (haveStaff?'':'<button class="bt" onclick="selectTrainingTab(\'recruitment\')">Hire specialists</button>')+'</div>')+
    '</section>';
}
function readinessProduction() {
  const state=runtime.S;
  const {ready,features,economy,roster,finished}=launchProduction(state);
  const events=launchEvents(state);
  const queue=launchDesignKeys(state);
  const readyRoster=roster.ready && finished===state.items.length;
  const waiting=queue.length && !guidedStudio(state)?
    '<div class="launch-design-list">'+queue.map(key=>'<button class="bt" type="button" onclick="configureDesignPlan(\''+
      key+'\')">'+uiIcon('catalog')+esc(state.jobs[key].lb)+'</button>').join('')+'</div>':'';
  const hires=missing(state);
  return '<section class="c dashboard-compact" data-overview-section="production-controls">'+
    '<div class="workspace-header"><h3>Production handoff</h3><span class="research-status">'+
      (ready ? events.missing?'Review events':'Ready for QA' : 'In progress')+'</span></div>'+
    (hires.length?'<div class="workspace-actions"><b>'+esc(hires.map(role=>ROLE[role]).join(' · '))+
      ' needed</b><button class="bt" onclick="selectTrainingTab(\'recruitment\')">Hire specialists</button>'+
      (state.otherGame?'<button class="bt" onclick="openGameTeams()">Assign staff</button>':'')+'</div>':'')+
    '<div class="readiness-check-grid">'+
    readinessCheck('Features',features,features?'Development complete':'In production','features')+
    readinessCheck('Gacha system',economy,economy?'Complete':state.gacha?'In production':'Set pull cost and rarity rates','economy')+
    readinessCheck('Roster',readyRoster,finished+'/'+state.items.length+' developed · '+launchRosterSummary(roster),'roster')+
    (events.target||events.rows.length?readinessCheck('Launch events',!events.missing,
      events.rows.length+' commissioned'+(events.missing?' of '+events.target:' · Schedule after production'),'events'):'')+
    '</div>'+waiting+launchEventEstimate(state)+'</section>';
}
function readinessQA() {
  const state = runtime.S, qaJob = state.jobs.qa;
  const progress = state.qa ? 100 : qaJob ? Math.round(cl(qaJob.need ? qaJob.prog / qaJob.need * 100 : 0)) : 0;
  const waitingDesign = !!qaJob && !state.qa && !!pendingDesignTabs(state).qa;
  const status = state.qa ? 'Passed · locked' : waitingDesign ? '! Design approval needed' : qaJob ? 'In progress' : 'Not started';
  return '<section class="c dashboard-compact" data-qa-section="launch-qa">' +
    '<div class="workspace-header"><div><h3>QA &amp; polish</h3></div>' +
    '<span class="research-status">' + status + ' · ' + progress + '%</span></div>' +
    (qaJob && !state.qa ? bars(qaJob.prog, qaJob.need, 'qa:launch') +
      '<details class="dashboard-drawer dashboard-inline-drawer" data-detail-key="qa:launch"' +
      (waitingDesign ? ' open' : '') + '>' +
      '<summary><b>Configure or review the QA stage</b><span class="mu">Stage details</span></summary>' +
      stageView(qaJob, 'qa') + '</details>' :
      '<p class="mu">' + (state.qa ? 'QA has passed.' :
        'QA starts when the game enters post-production.') + '</p>') + '</section>';
}
function launchWeekControl(state,forecast) {
  const current=wk();
  const suggested=Math.max(current+1,forecast.finish||current+1);
  const week=state.ui.lw>current ? state.ui.lw : state.lw>current ? state.lw : suggested;
  const late=state.lw && forecast.finish>state.lw;
  const notes=['Current week '+current];
  if(!state.qa && forecast.finish)notes.push('Estimated QA finish · W'+forecast.finish);
  if(state.lw && (state.bans.length || launchEvents(state).scheduled || state.executivePlanning?.launch?.directives?.launchMarketing?.livestream))
    notes.push('Banners, events and livestream move with release');
  return '<div class="dashboard-launch-date" data-overview-section="launch-planning">' +
    '<label for="launch-week">'+uiIcon('planner')+'Release week'+
    (state.lw?'':'<span class="pending-design-mark" aria-hidden="true">!</span>')+'</label>' +
    '<input id="launch-week" type="number" min="' + (current+1) + '" max="'+MAX_EVENT_WEEK+'" value="' + week +
      '" required step="1" oninput="this.setCustomValidity(\'\')" onchange="runtime.S.ui.lw=+this.value">' +
    '<button type="button" class="bt on" onclick="setLaunch()">' + (state.lw ? 'Change week' : 'Set week') +
    '</button><small class="'+(late?'bad':'mu')+'">'+notes.join(' · ')+'</small></div>';
}
function readinessLive() {
  return '<section class="c dashboard-compact" data-overview-section="live-operations">' +
    '<div class="workspace-header"><div><h3>Your released game</h3>' +
    '</div>' +
    '<span class="workspace-phase">Live</span></div>' +
    '<div class="workspace-actions">' +
    '<button class="bt on" onclick="selectCEOTab(\'overview\')">Open CEO Office</button>' +
    '<button class="bt" onclick="selectTab(\'finance\')">Finance</button>' +
    '<button class="bt" onclick="selectMarketTab(\'trends\')">Consumer trends</button>' +
    '</div></section>';
}
function developmentQA() {
  const phase = runtime.S.ph;
  if (phase === 0) return '<section class="c" data-qa-section="locked">' +
    '<h3>QA &amp; polish</h3><p class="mu">Final QA unlocks in post-production. ' +
    'Start production to track stage testing, defects and repairs here.</p></section>';
  return (phase === 2 ? readinessQA() : '<section class="c" data-qa-section="upcoming">' +
    '<div class="workspace-header"><h3>Final QA &amp; polish</h3>' +
    '<span class="research-status">Unlocks in post-production</span></div>' +
    '<p class="mu">Finish features, gacha and the launch roster before final QA.</p></section>') +
    qaQualityReports();
}
function developmentOverview() {
  const phase = runtime.S.ph;
  const state = runtime.S;
  const quote=launchQuote(state);
  return readinessBoard(state,quote) +
    (phase === 0 ? readinessPreproduction(quote) : phase === 1 ? readinessProduction() :
      phase === 3 ? readinessLive() : '') +
    launchFeatureBreakdown(state,quote) + readinessPeople();
}


function developmentArchive() {
  const state = runtime.S, game = state.g || {}, gacha = state.gacha || {};
  const shippedRoster = (state.items || []).filter(item => item.done && !item.releasePending);
  const areas=state.launchFeatures ? launchQuote(state).areas : [];
  const summary = ASP.map(([key, name, icon]) => {
    const quality = Number.isFinite(state.q?.[key]) ? Number(state.q[key].toFixed(1)) + ' / 5' : 'Not recorded';
    const names=areas.find(area=>area.key===key)?.selected.map(item=>item.label).join(' · ');
    return '<div class="development-archive-aspect"><span>' + icon + ' ' + esc(name) +
      '</span><b>' + esc(quality) + '</b>' + (names?'<small>'+esc(names)+'</small>':'') + '</div>';
  }).join('');
  return '<section class="c development-archive-banner" role="note"><div>' +
    '<h3>Launch-a-Game is read-only after launch</h3><p>Manage updates in CEO Office.</p></div>' +
    '<button type="button" class="bt on" onclick="selectCEOTab(\'overview\')">Open CEO Office</button></section>' +
    '<section class="c"><h3>Original game design</h3><div class="workspace-stats">' +
    '<div><span>Game</span><strong>' + esc(game.n || 'Untitled') + '</strong></div>' +
    '<div><span>World theme</span><strong>' + esc(gameThemeLabel(game)) + '</strong></div>' +
    '<div><span>Combat format</span><strong>' + esc(gameMechanicsLabel(game)) + '</strong></div>' +
    '<div><span>Released roster</span><strong>' + shippedRoster.length + ' members</strong></div></div></section>' +
    '<section class="c"><h3>Original production quality</h3><div class="development-archive-aspects">' +
    summary + '</div></section>' +
    '<details class="c dashboard-drawer" data-detail-key="development:archived-economy"><summary>Original gacha and roster framework</summary>' +
    '<div class="workspace-stats"><div><span>Pull cost</span><strong>' + esc(gacha.cost ?? '—') +
    '</strong></div><div><span>5-star rate</span><strong>' + esc(gacha.rate ?? '—') +
    '%</strong></div><div><span>Currency</span><strong>' + esc(gacha.currency || 'Not configured') +
    '</strong></div></div>' +
    '<div class="development-archive-roster">' +
    (shippedRoster.length ? shippedRoster.slice(0, 30).map(item => '<span>' + esc(item.n || 'Unnamed') +
      ' · ' + esc(item.r) + '★ ' + (item.t?.[1] === 'w' ? 'weapon' : 'hero') + '</span>').join('') :
      '<p class="mu">No historical roster recorded.</p>') + '</div></details>';
}

function liveRosterScreen() {
  const state = runtime.S;
  if (state.ph !== 3) return V.ros();
  const active = (state.items || []).filter(item => !item.done || item.releasePending);
  const collection = releasedRosterIndex(state);
  const ready = active.filter(item => item.releasePending).length;
  const list = '<section class="c development-roster-list"><div class="workspace-header"><h3>Roster</h3>' +
    '<span class="research-status">' + (active.length - ready) + ' in production · ' + ready + ' awaiting release</span></div>' +
    (active.length ? '<div class="g roster-grid">' +
      active.map(item => '<div data-live-roster-id="' + item.id + '">' + rosterCard(item) + '</div>').join('') +
      '</div>' : '<p class="mu">No active commissions. Start a character or weapon above.</p>') +
    '</section>';
  return rosterCreationPanel(collection.entries.size) +
    '<details class="c dashboard-drawer" data-detail-key="live:framework-icons">' +
    '<summary>Combat framework &amp; category icons</summary>' + frameworkCard() + '</details>' +
    liveRosterCompositionCard() + list + releasedCollection(state,collection);
}

function developmentScreen() {
  if (runtime.S.ph === 3) return '<header class="workspace-header"><div><h2>Launch-a-Game archive</h2>' +
    '<p class="mu">View the original game design. All live production now takes place in Live Operations.</p></div>' +
    '<span class="workspace-phase">Read-only</span></header>' + developmentArchive();
  const { devTab } = normalizeNavigation();
  let content;
  if (devTab === 'overview') content = developmentOverview();
  else if (devTab === 'features') content = featureCatalog(runtime.S);
  else if (devTab === 'brief') content = executiveWorkspace(runtime.S);
  else if (devTab === 'roster') content = V.ros();
  else if (devTab === 'events') content = runtime.S.ph === 0 ?
    '<section class="c empty-state" data-development-events="locked"><h3>Events unlock in production</h3>' +
    '<p>Begin game production to commission launch events. Choose their dates in post-production.</p>' +
    '<button type="button" class="bt" onclick="selectDevelopmentTab(\'overview\')">Go to Release Planner</button></section>' :
    launchEventEstimate(runtime.S) + eventWorkspace(runtime.S);
  else if (devTab === 'banners') content = bannerScreen();
  else if (devTab === 'economy') content = economyScreen();
  else if (devTab === 'marketing') content = marketingScreen();
  else if (devTab === 'qa') content = developmentQA();
  else content = '<div class="workspace-actions launch-feature-back">'+
    '<button type="button" class="bt" onclick="selectDevelopmentTab(\'features\')">All features</button></div>'+aspects(devTab);
  const studio=runtime.S.studio?.name;
  return '<header class="workspace-header"><div><h2>Launch-a-Game</h2>' +
    (studio ? '<small class="mu">' + esc(studio) + '</small>' : '') +
    '</div><span class="workspace-phase" data-production-project="launch" data-production-phase="' +
    runtime.S.ph + '">' + PHASES[runtime.S.ph] + '</span></header>' +
    developmentNav() + '<div class="development-content" id="development-' + devTab + '">' + content + '</div>';
}
const V={
ceo:ceoOfficeScreen,
department:() => departmentWorkspace(runtime.S),
dev:developmentScreen,
live:liveScreen,
research:researchScreen,
  ros() {
    if (runtime.S.ph < 1) return frameworkCard() +
      '<section class="c"><h3>🔒 Roster is locked</h3>' +
      '<p>Characters and weapons unlock in production.</p></section>';
    const state = runtime.S, items = state.items || [];
    const ready = items.filter(item => item.done).length;
    const planned = items.length - ready;
    const launch = launchRosterStatus(state);
    const create = rosterCreationPanel();
    const roster = '<section class="c development-roster-list">' +
      '<div class="workspace-header"><h3>Roster</h3>' +
        '<span class="research-status">' + ready + ' ready · ' + planned + ' planned</span></div>' +
      '<p class="mu roster-panel-note">Launch roster: 5★ ' +
        launch.fiveStar + '/' + launch.requiredFiveStar + ' · 4★ ' +
        launch.fourStar + '/' + launch.requiredFourStar + '</p>' +
      (launch.requiredLimited || launch.requiredWeapons ?
        '<p class="mu">'+esc(launchHeadliners(launch))+'</p>':'') +
      (items.length ? '<div class="g roster-grid">' + items.map(rosterCard).join('') +
        '</div>' : '<p class="mu roster-empty">No roster members yet. Use Create roster above to begin.</p>') +
      '</section>';
    return frameworkCard() + create +
      '<div class="development-roster-columns">' + rosterCompositionCard() + roster + '</div>';
  },
ban:bannerScreen,
finance:financeScreen,
market:marketScreen,
social:socialScreen,
training:trainingScreen,
settings:settingsScreen
};

const TABS={rnd:'🧪 R&D Lab',finance:'💵 Finance',market:'🌐 Market',social:'📱 Social',training:'👥 HR',settings:'⚙ Settings'};
function splash(){
  return '<div id="splash" class="studio-onboarding">'+
    '<span class="studio-onboarding-kicker">STUDIO SETUP</span>'+
    '<h1>Gacha Tycoon</h1>'+
    '<p>Starting capital <b>'+$f(C.cash)+'</b></p>'+
    '<button class="big" onclick="setup()">CREATE YOUR STUDIO</button>'+
    (runtime.accountMode==='guest'?'<p><button type="button" class="bt guest-tutorials" onclick="openAccountPanel(\'guest-warning\')">Tutorials</button></p>':'')+
    (runtime.accountMode==='practice'?'<p class="mu">Practice studio · Progress stays in this session.</p>':
    '<div class="splash-account"><button type="button" class="bt account-entry" id="account-indicator" onclick="openAccountPanel()">Account</button>'+
    '<small>'+(runtime.accountMode==='cloud'?'Progress saved across devices':'Progress saved locally in this browser')+'</small></div>'+
    '<p><button class="bt" onclick="selectTab(\'settings\')">Load a backup</button></p>')+'</div>';
}
function saveRecoveryNotice() {
  if (!runtime.saveProtection) {
    const error=runtime.saveValidationError;
    if (!error) return '';
    return '<section class="c workspace-panel save-validation-notice" role="alert">' +
      '<strong>⚠ Autosave paused · previous save protected</strong>' +
      '<p class="mu">The current game state cannot be saved: ' +
      esc(error.message || 'Validation failed') +
      '. Your previous stored snapshot has not been replaced. ' +
      'Avoid refreshing before exporting or resolving the issue.</p>' +
      '<details><summary>Technical details</summary><pre>' +
      esc([error.operation,error.name,error.message,error.stack].filter(Boolean).join('\\n')) +
      '</pre></details></section>';
  }
  const fromBackup = runtime.saveProtection.kind === 'backup';
  return '<section class="c workspace-panel save-recovery-notice" role="alert">' +
    '<strong>Saved game recovery needed</strong>' +
    '<p class="mu">' + (fromBackup ?
      'A previous autosave has been loaded for review. Saving is paused until you confirm restoration.' :
      'Existing browser save data could not be loaded. It has been preserved; automatic saving is paused to prevent overwriting it.') +
    '</p><button class="bt on" onclick="selectTab(\'settings\')">Open Save recovery</button></section>';
}
// Keep scrolling stable during same-view rerenders (buttons, selects and
// simulation ticks). Navigation to a different workspace still starts at top.
function scrollAnchor(element, root) {
  if (element.id) return '[id="' + element.id.replaceAll('\\', '\\\\').replaceAll('"', '\\"') + '"]';
  for (const attr of ['data-detail-key', 'data-live-work-key', 'data-marketing-progress',
    'data-home-department', 'data-release-plan-qa', 'data-live-category']) {
    const value = element.getAttribute?.(attr);
    if (value) return '[' + attr + '="' + value.replaceAll('\\', '\\\\').replaceAll('"', '\\"') + '"]';
  }
  const indices = [];
  let node = element;
  while (node && node !== root) {
    const parent = node.parentElement;
    if (!parent) return null;
    indices.push(Array.prototype.indexOf.call(parent.children, node));
    node = parent;
  }
  return indices.reverse();
}
function captureWorkspaceScroll(root) {
  if (!root) return null;
  const nested = [];
  for (const element of root.querySelectorAll?.('*') || []) {
    if (!element.scrollTop && !element.scrollLeft) continue;
    const anchor = scrollAnchor(element, root);
    if (anchor != null) nested.push({ anchor, top: element.scrollTop, left: element.scrollLeft });
  }
  return { top:root.scrollTop, left:root.scrollLeft, nested };
}
function restoreWorkspaceScroll(root, snapshot) {
  if (!root || !snapshot) return;
  // Scroll nested elements first, then restore the outer pane last so the
  // browser does not scroll the main area while adjusting children.
  for (const entry of snapshot.nested) {
    let target;
    if (typeof entry.anchor === 'string') {
      try { target = root.querySelector?.(entry.anchor); } catch { /* stale key */ }
    } else {
      target = root;
      for (const index of entry.anchor) {
        target = target?.children?.[index];
        if (!target) break;
      }
    }
    if (target) { target.scrollTop = entry.top; target.scrollLeft = entry.left; }
  }
  root.scrollTop = snapshot.top;
  root.scrollLeft = snapshot.left;
}
function workspaceScrollKey(tab, ui = {}) {
  if (tab==='department') return 'department:'+(ui.departmentId||'development')+':'+(ui.departmentTab||'metrics');
  const field = { ceo:'ceoTab', dev:'devTab', live:'liveTab', finance:'financeTab',
    market:'marketTab', social:'socialTab', training:'trainingTab' }[tab];
  // Unlike motionViewKey, filters such as daily/monthly finance charts do not
  // count as navigation; changing them should never jump the page.
  return String(tab || 'dev') + ':' + (field ? String(ui?.[field] || '') : '');
}
let lastMotionView = null;
let lastScrollView = null;
// The main element persists while screens rerender. Detect actual sticky state
// rather than blurring the gutters while the submenu is still in page flow.
// No timers, saved flags or changes to game ticks are involved.
let stickyBackdropRoot = null;
let stickyBackdropResizeBound = false;
function updateStickyBackdrop() {
  const root=$('#main'), frost=$('#sticky-menu-frost');
  if (!root || typeof root.querySelector!=='function' ||
      typeof root.getBoundingClientRect!=='function') return;
  const menu=root.querySelector(':scope > nav.subnav');
  if (!menu || typeof menu.getBoundingClientRect!=='function' ||
      typeof menu.classList?.toggle!=='function') {
    frost?.classList?.remove?.('is-active');
    if(frost?.style)frost.style.height='0px';
    return;
  }
  // Sticky top:0 is inset inside #main's padding box, not its border.
  const mainBounds=root.getBoundingClientRect();
  const menuBounds=menu.getBoundingClientRect();
  const topPadding=typeof getComputedStyle==='function' ?
    Number.parseFloat(getComputedStyle(root).paddingTop)||0 : 0;
  const stuck=root.scrollTop>0 &&
    menuBounds.top<=mainBounds.top+topPadding+1;
  menu.classList.toggle('is-stuck',stuck);
  // The frost lives outside #main's clipped overflow, covers both gutters,
  // and runs behind #hint from the primary nav to the sticky submenu.
  if(!frost?.style || typeof frost.classList?.toggle!=='function')return;
  const mainNav=$('#nav');
  if(!stuck || !mainNav ||
      typeof mainNav.getBoundingClientRect!=='function') {
    frost.classList.remove('is-active');
    frost.style.height='0px';
    return;
  }
  const top=Math.max(0,Math.floor(mainNav.getBoundingClientRect().bottom)-1);
  // Draw beyond the menu's lower edge before starting the CSS mask fade.
  // This avoids feathering the menu labels or exposing content behind them.
  const featherBelowMenu=68;
  const bottom=Math.max(top,Math.ceil(menuBounds.bottom)+featherBelowMenu);
  frost.style.top=top+'px';
  frost.style.height=(bottom-top)+'px';
  frost.classList.add('is-active');
}
function bindStickyBackdrop() {
  const root=$('#main');
  // Lightweight test DOMs may lack scroll listeners. This is cosmetic only.
  if (!root || typeof root.addEventListener!=='function') return;
  if (stickyBackdropRoot!==root) {
    root.addEventListener('scroll',updateStickyBackdrop,{passive:true});
    stickyBackdropRoot=root;
  }
  if(!stickyBackdropResizeBound && typeof window!=='undefined' &&
      typeof window.addEventListener==='function') {
    window.addEventListener('resize',updateStickyBackdrop,{passive:true});
    stickyBackdropResizeBound=true;
  }
  updateStickyBackdrop();
}
function projectAlerts(state) {
  const pending = pendingDesignTabs(state);
  const livePending = state.ph === 3 ? pending.live || 0 : 0;
  const devPending = Object.values(pending).reduce((sum, value) => sum + value, 0) - livePending;
  const launchWarning = launchRosterNeedsAttention(state);
  const launchSummary = launchWarning ? launchRosterSummary(launchRosterStatus(state)) : '';
  const bannerWarning = launchStandardBannerNeedsAttention(state);
  const launchAttention = launchNavigationAttention(state);
  const liveAttention = liveAttentionTabs(state);
  const watchAttention = state.ph===3 && (state.releasePlans||[]).some(plan=>
    plan.livestream===true && ['draft','qa','ready'].includes(plan.status) &&
    !(state.watchChannel?.videos||[]).some(video=>
      video.type==='livestream' && video.planId===plan.id));
  const liveActionSummary = Object.entries(liveAttention)
    .map(([area, reasons]) => area + ': ' + reasons.join(' · ')).join(' · ');
  const launchBriefPending = launchBriefAttention(state);
  const devAlert = devPending || launchBriefPending || launchWarning || bannerWarning ||
    Object.values(launchAttention).some(Boolean);
  const liveAlert = livePending || !!liveActionSummary;
  const devTitle = [
    launchBriefPending,
    devPending ? approvalLabel(devPending) : '',
    launchWarning ? 'Launch roster incomplete: ' + launchSummary : '',
    bannerWarning ? launchAttention.banners : '',
    launchAttention.overview, launchAttention.qa, launchAttention.events, launchAttention.marketing
  ].filter(Boolean).join(' · ');
  const liveTitle = liveActionSummary || (livePending ? approvalLabel(livePending) : '');
  return {
    devAlert, liveAlert, watchAttention, devTitle, liveTitle,
    ceoAlert: !!needsExecutiveApproval(state)
  };
}

function R({ persist = true } = {}) {
  const scrollSnapshot = captureWorkspaceScroll($('#main'));
  const collectionFocus = captureCollectionFocus();
  const finder = captureFinder();
  const scrollView = (runtime.S.gameId || 1)+'/'+workspaceScrollKey(runtime.tab, runtime.S.ui);
  const previousScrollView = lastScrollView;
  // Carry the rail across sibling tabs, even with movement disabled. Reset
  // when the player switches titles, departments or workspaces.
  const railOffset = siblingTabs(scrollView, previousScrollView)
    ? document.querySelector?.('#main > .subnav:not(.grouped-subnav)')?.scrollLeft : 0;
  // A simulation repaint can land between opening a project menu and
  // choosing a tab. Restore the same group, with fresh availability flags.
  const openMenu=runtime.speed && previousScrollView===scrollView &&
    document.querySelector('#main .subnav-dropdown[open]');
  const menuName=openMenu && openMenu.querySelector('[role="group"]')?.getAttribute('aria-label');
  const menuFocus=openMenu && openMenu.contains(document.activeElement) ?
    document.activeElement.getAttribute('onclick') || 'summary' : null;
  const menuScroll=openMenu && openMenu.querySelector('[role="group"]')?.scrollTop;
  const socialScroll = (runtime.tab === 'social' || (runtime.tab === 'department' &&
    runtime.S.ui?.departmentId === 'social-community')) ? {
    main: $('#main')?.scrollTop, panel: $('#social-panel')?.scrollTop,
    body: document.querySelector?.('#social-panel .x-main')?.scrollTop
  } : null;
  const tableBefore = document.querySelector?.('#staff-table-scroll');
  const staffScroll = tableBefore ? { top: tableBefore.scrollTop, left: tableBefore.scrollLeft } : null;
  const details = new Map(Array.from(document.querySelectorAll?.('#main details[data-detail-key]') || [])
    .map(detail => [detail.dataset.detailKey, detail.open]));
  normalizeNavigation();
  const motionView = (runtime.S.gameId || 1)+'/'+motionViewKey(runtime.tab, runtime.S.ui);
  const reducedMotion = !!runtime.S.settings?.reducedMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const main = $('#main');
  const updating = !reducedMotion && lastMotionView === motionView;
  const previousChartBars = updating ? captureChartMotion(main) : null;
  const previousProgress = updating ? captureProgressMotion(main) : null;
  const fromTab = captureTabMotion(main, motionView, lastMotionView, reducedMotion);
  document.documentElement.setAttribute?.('data-reduced-motion', String(reducedMotion));
  const appearance=runtime.entryPending ? document.documentElement.dataset?.appearance || 'dark' :
    runtime.S.settings?.appearance==='light'?'light':'dark';
  if(runtime.accountMode!=='practice' && !runtime.entryPending && appearance!==document.documentElement.dataset?.appearance) {
    try { sessionStorage.setItem('gcs-appearance',appearance); } catch {}
  }
  document.documentElement.setAttribute?.('data-appearance',appearance);
  document.querySelector?.('meta[name="theme-color"]')?.setAttribute?.('content',
    appearance==='light'?'#f5f5f7':'#0b0b0d');
  document.documentElement.style.setProperty('--brand', runtime.S.g?.col || '#7c5cff');
  if (persist) save();
  const recoveryNotice = saveRecoveryNotice();
  const side = $('#side'), feed = $('#feed');
  if (side) side.hidden = true;
  if (feed) feed.innerHTML = '';
  $('#wrap').style.gridTemplateColumns = 'minmax(0,1fr)';
  $('#wrap').style.gridTemplateRows = 'minmax(0,1fr)';
  const navigation = $('#nav');
  navigation.hidden = !hasStudio(runtime.S);
  if (navigation.hidden) {
    navigation.innerHTML = '';
    // Keep backup imports accessible without displaying the game workspace tabs.
    const pregameHR=runtime.tab==='department' && runtime.S.ui?.departmentId==='hr' &&
      ['recruitment','staff','facilities'].includes(runtime.S.ui?.departmentTab);
    $('#main').innerHTML = recoveryNotice +
      (pregameHR ? departmentWorkspace(runtime.S) :
        ['settings','training'].includes(runtime.tab) ? V[runtime.tab]() : splash());
    markViewTransition($('#main'), motionView, lastMotionView, reducedMotion);
    lastMotionView = motionView;
    lastScrollView = scrollView;
    // Clear the global frosted layer if the player returns to the splash
    // screen, even though this render path exits before the usual binding.
    updateStickyBackdrop();
    renderAdvisorChat();
    return;
  }
  // Don't unmount the menu under a tap when the running simulation repaints.
  if (!runtime.speed || previousScrollView!==scrollView || !navigation.querySelector?.('.rnd-nav-dropdown[open]')) {
    const alerts=runtime.S.g ? projectAlerts(runtime.S) : {};
    navigation.innerHTML=departmentNavigationBar(runtime.S,alerts);
  }
  $('#main').innerHTML = recoveryNotice + V[runtime.tab]();
  if (menuName) {
    const list=Array.from(document.querySelectorAll('#main .subnav-dropdown-menu'))
      .find(item=>item.getAttribute('aria-label')===menuName);
    if (list) {
      const menu=list.closest('details');
      menu.setAttribute?.('data-restored', '');
      menu.open=true;
      list.scrollTop=menuScroll || 0;
      if (menuFocus) {
        const target=Array.from(list.querySelectorAll('button:enabled'))
          .find(button=>button.getAttribute('onclick')===menuFocus);
        (target || menu.querySelector('summary')).focus({preventScroll:true});
      }
    }
  }
  if (socialScroll) {
    if (Number.isFinite(socialScroll.main)) $('#main').scrollTop = socialScroll.main;
    const panel = $('#social-panel'), body = document.querySelector?.('#social-panel .x-main');
    if (panel && Number.isFinite(socialScroll.panel)) panel.scrollTop = socialScroll.panel;
    if (body && Number.isFinite(socialScroll.body)) body.scrollTop = socialScroll.body;
  }
  const tableAfter = document.querySelector?.('#staff-table-scroll');
  if (staffScroll && tableAfter) {
    tableAfter.scrollTop = staffScroll.top;
    tableAfter.scrollLeft = staffScroll.left;
  }
  for (const detail of document.querySelectorAll?.('#main details[data-detail-key]') || []) {
    if (details.has(detail.dataset.detailKey)) detail.open = details.get(detail.dataset.detailKey);
  }
  renderAdvisorChat();
  if (previousScrollView === scrollView) restoreWorkspaceScroll($('#main'), scrollSnapshot);
  else {
    if (previousScrollView !== null && $('#main')) $('#main').scrollTop = 0;
    // Reveal the selected tab on narrow screens without scrolling the page.
    const tabs = document.querySelector?.('#main > .subnav:not(.grouped-subnav)');
    if (tabs && tabs.scrollWidth > tabs.clientWidth) {
      if (railOffset) tabs.scrollLeft = railOffset;
      const selected = tabs.querySelector('[aria-current="page"]');
      if (selected) {
        const item = selected.getBoundingClientRect(), bar = tabs.getBoundingClientRect();
        if (item.right > bar.right || item.left < bar.left)
          tabs.scrollLeft += item.left - bar.left - (bar.width - item.width) / 2;
      }
    }
  }
  if (previousScrollView===scrollView) {
    restoreCollectionFocus(collectionFocus);
    restoreFinder(finder);
  }
  lastScrollView = scrollView;
  bindStickyBackdrop();
  markViewTransition(main, motionView, lastMotionView, reducedMotion, fromTab);
  lastMotionView = motionView;
  animateChartMotion(main, previousChartBars, reducedMotion);
  animateProgressMotion(main, previousProgress);
  syncProductionMotion(main, runtime.S, reducedMotion);
}

setNavigationRenderer(() => {
  // Same-tab selections are UI refreshes, not jumps to the top.
  // R() handles true cross-view navigation separately.
  R();
  hud();
});

export { autoCommissionRoster, rosterCreationPanel, stageView, modal, mc, mclose, openReadinessQA, setup, setGameTheme, setGameMechanics, toggleLaunchFeature, useLaunchFeatureProposal, applyFeatureCount, feedModal, hint, hud, chk, bars, phaseProgress, stepper, liveCycle, overviewTasks, pendingMark, team, rosterCtl, liveWorkspace, aspects, developmentNav, developmentOverview, developmentQA, developmentArchive, liveRosterScreen, developmentScreen, V, TABS, splash, R };
