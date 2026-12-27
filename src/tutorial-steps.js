// Follow the live controls and infer the next action from practice state.
// Revisiting a hint must never repeat a purchase.
import { nextRecruit, nextManager, starterManagers, queuedHeroes, guideChapter, guideChapters, validChapter, TUTORIAL_PACE } from './tutorial-model.js';
import { pendingDecision } from './pending-decision.js';
import { pendingDesignTabs } from './navigation.js';
import { launchRosterStatus } from './launch-roster.js';
import { launchStandardBannerStatus } from './banners.js';
import { pendingReleasePlan } from './release-planning.js';
import { bannerDrafts } from './banner-drafts.js';
import { researchStatus } from './research.js';
import { LAUNCH_TABS, LIVE_TABS } from './project-workspace-nav.js';
import { quoteMarketingCampaign } from './marketing.js';
import { eventSchedule } from './live-event-calendar.js';

const get = selector => document.querySelector(selector);
const action = (handler, root = '#main') => root + ' [onclick="' + handler + '"]:not(:disabled)';
const prompt = (selector, title, text, options) => ({selector, title, text, ...options});
const explain = (selector,title,text,next) => prompt(selector,title,text,{next, readOnly:true});
const confirm = (title,text) => prompt('#md .modal-actions button:first-child',title,text,{review:true});
const nav = key => action("selectTab('" + key + "')", '#nav');
const sub = (live,id) => action((live?'selectLiveTab':'selectDevelopmentTab')+"('"+id+"')",'.grouped-subnav');

const sections = Object.fromEntries([...LAUNCH_TABS,...LIVE_TABS]);

function project(s,id) {
  const live = s.ph === 3;
  if (s.ui.tab !== (live?'live':'dev'))
    return prompt('.project-workspace-tab',live?'Return to the update':'Open Launch-a-Game');
  if ((live?s.ui.liveTab:s.ui.devTab) === id) return null;
  return prompt(sub(live,id),'Open '+sections[id]);
}

function department(s,id,tab) {
  if (s.ui.tab !== 'department' || s.ui.departmentId !== id)
    return prompt(action("selectDepartment('"+id+"')",'#nav'),id==='hr'?'Open Human Resources':'Open R&D Lab');
  if (s.ui.departmentTab === tab) return null;
  const [title,text] = {
    recruitment:['Open Recruitment','Pay a hiring fee now and a salary each week.'],
    managers:['Open Managers','Appoint two department heads to present proposals at your first pitch.'],
    cases:['Open HR Cases'],
    research:['Open Research','Each unlock raises the cost of the next one.']
  }[tab];
  return prompt(action("selectDepartmentTab('"+tab+"')"),title,text);
}

// A stopped clock needs an action. While it runs, show only the current task.
function clock(title,activity,text) {
  return prompt('#top .hud-speed-controls',title,text,{clock:true,activity,allow:'button:not([aria-label="Pause"])'});
}

function modalStep(s, view) {
  const dialog = get('#md > div');
  const inputStep = (selector,title,text) => prompt(selector,title,text,{next:'Next',input:true});
  if (get('#md [data-confirm-study]')) return confirm('Confirm research','Check the RP cost and choose Learn.');
  if (get('#md #pitch-results:not([hidden])')) return prompt('#md > div','Create the CEO Brief',
    'Review the meeting results. Production still needs your approval.',
    {editor:true,allow:'.modal-actions button:first-child'});
  if (get('#md #studio-name')) return prompt('#md > div','Create a practice studio',
    'Choose a company and CEO name to open your office.',
    {editor:true,allow:'.studio-create-form, .modal-actions button:first-child'});
  const departmentId = get('#md [data-manager-editor]')?.dataset.managerEditor;
  const manager=starterManagers.find(entry=>entry.id===departmentId);
  if (manager) {
    const {title,proposal}=manager;
    const head=s.organization?.managerIds?.[departmentId];
    if (head) {
      const name=s.staff.employees.find(employee=>employee.id===head).name;
      return confirm('Close the manager panel',name+' will propose the '+proposal+' at your first meeting.');
    }
    return prompt('#md .manager-appointment-row:has(#manager-hire-'+departmentId+')',
      (departmentId==='hr'?'Hire an ':'Hire a ')+title+' manager','Choose a candidate and hire them to lead '+title+'.');
  }
  if (get('#md #gn')) {
    if (!view.page) return inputStep('#gn','Name your first game','Keep the suggested title or enter your own.');
    for (const {id,title,proposal} of starterManagers) {
      const row='#pitch-list [data-pitch="'+id+'"]';
      if (get(row+'[data-agreed="false"]')) return prompt(row,'Review the '+title+' pitch',
        'Check the '+proposal+' and choose OK.',
        {allow:'[data-pitch-action="ok"]'});
    }
    return confirm('Review all six pitches','You lead the other four departments. Choose OK all & review to see the meeting results.');
  }
  if (get('#md #framework-package')) return prompt('#md > div','Build your combat framework',
    'Edit a preset or choose Original framework. Fill all four lists, then save.',
    {editor:true,allow:'.config-form, .modal-actions button:first-child'});
  if (get('#md #roster-draft')) {
    if (!get('#use-character-pick').disabled) return prompt('#use-character-pick','Use the roster pick',
      s.ph===3?'The suggested hero avoids repeating recent banners.':'The suggestion fills gaps in your team’s roles and elements.');
    return s.ph === 3 ? confirm('Create the pair','The price includes the 5★ hero and their signature weapon.') :
      confirm('Create a Standard 5★','This hero joins the permanent banner.');
  }
  if (get('#md #gc')) return confirm('Approve the gacha rates','Pity guarantees a 5★ after a set number of pulls.');
  if (get('#md #design-plan-editor')) return confirm('Approve the balanced plan',
    'One approval covers all remaining stages.');
  if (get('#md #banner-scheduling-grid')) {
    const kind = s.ph === 2 ? 'standard' : 'limited';
    const week = s.ph === 2 ? s.lw : pendingReleasePlan(s)?.targetWeek;
    return prompt('#md [data-banner-drop-kind="'+kind+'"][data-banner-drop-week="'+week+'"]',
      'Place the banner in week '+week);
  }
  if (get('#md #banner-kind')) {
    if (s.ph === 2 && get('#banner-editor-pool input:not(:checked)'))
      return prompt('#include-launch-roster','Include the launch roster','Add all eight heroes to the Standard banner.');
    if (s.ph === 3) {
      if (!get('#bi')?.value) return prompt('#bi','Select the new Limited 5★');
      if (document.querySelectorAll('#md .banner-featured-four:checked').length !== 3)
        return prompt(action('autoChooseLimitedFourStars()','#md'),'Auto-select three 4★ heroes');
    }
    return confirm('Save the banner','Saved banners still need a calendar slot.');
  }
  if (get('#md #new-live-update-name')) {
    if (!view.page) return inputStep('#new-live-update-name','Name the update');
    const week=get('#new-live-release-week')?.value;
    return confirm('Review the department pitches',week && 'Feature-series update · Week '+week);
  }
  if (get('#md #rp-content-0')) {
    const row = get('#md input[id^="rp-content-"]:not(:checked):not(:disabled)');
    if (row) return prompt('label[for="'+row.id+'"]','Include '+row.parentElement.querySelector('b').textContent);
    return confirm('Save the package','Changes need CEO approval.');
  }
  if (dialog.matches('.sales-report-dialog')) return confirm('Review gross sales',
    'Compare this period with the last one. Check Finance Reports for costs and net income.');
  if (dialog.matches('.release-extension-dialog')) return confirm('Confirm the delay','Check the new date and satisfaction penalty.');
  if (dialog.matches('.release-result-dialog')) return s.releasePlans.length ?
    confirm('Review the update results') :
    confirm('Your game is live','You have '+s.research.points+' research points (RP), including a practice bonus. Spend them on heroes and events for your first update.');
  if (s.ph === 0) return confirm('Start production','You pay for the selected features now.');
  return confirm('Review and confirm');
}

function studio(s) {
  const hire = nextRecruit(s);
  if (hire) {
    if (s.ui.tab==='ceo') return prompt(action("selectTrainingTab('recruitment')"),'Recruit staff',
      'Hire five specialists before pitching your game. Each hire costs cash now and a salary every week.');
    const route = department(s,'hr','recruitment');
    if (route) return route;
    const person = hire.candidate;
    if (!person) return prompt(action('refreshRecruitment()'),'Find candidates','New candidates appear each week.');
    return prompt(action('recruitStaff('+person.id+')'),'Hire '+(/^[aeiou]/.test(hire.title)?'an ':'a ')+hire.title,
      person.name+' · Skill '+person.skill+' · $'+person.salary.toLocaleString('en-US')+'/week\n'+hire.reason);
  }
  const manager=nextManager(s);
  if (manager) return department(s,'hr','managers') ||
    prompt(action("selectManagerDepartment('"+manager.id+"')"),'Appoint a manager for '+manager.title,
      'This manager will propose the '+manager.proposal+'.');
  if (s.ui.tab!=='ceo') return prompt(nav('ceo'),'Return to CEO Office','Your team is ready for the first pitch.');
  return prompt('#create-first-game','Create a game','Open the pitch meeting with your new managers.');
}

function planning(s) {
  const guide = s.firstGameGuide;
  const intro = [
    ['#top','Watch your cash','Hiring and production cost money before launch. Check your cash here before committing to a budget.'],
    ['#nav','Find your next task','Plan releases in your game tab. Use Departments for staff and research, and CEO Office to start updates.'],
    ['#advisor-chat-fab','When time pauses','Look for a ! on the task or chat that needs your decision. Choose a speed to resume.']
  ];
  if (intro[guide.intro]) return {...explain(...intro[guide.intro],'Next'),intro:true};
  if (!s.g.theme) return project(s,'brief') || prompt('[aria-label="World theme"].launch-concept-options',
    'Choose a setting');
  if (!s.g.mechanics) return project(s,'brief') || prompt('[aria-label="Core RPG mechanics"].launch-concept-options',
    'Choose a combat style');
  if (!s.launchFeatures?.length) {
    if (s.ui.tab !== 'dev') return project(s,'overview');
    if (s.ui.devTab === 'brief') return prompt('.launch-brief-features button','Open Release Planner',
      'Follow the rings from planning through production to launch.');
    if (s.ui.devTab === 'overview') return prompt(action("selectDevelopmentTab('features')",'#development-overview'),
      'Open Features');
    if (s.ui.devTab === 'features' && s.ui.featureArea && s.ui.featureArea !== 'gameplay')
      return prompt('[data-live-area="gameplay"]','Open Gameplay');
    return project(s,'features') || prompt('[data-feature-area="gameplay"] .launch-feature-options',
      'Pick a gameplay feature','The starter package fills out all six areas. Review the cost before production.');
  }
  if(!s.launchFeatures.includes('aspect-gameplay-combat-sandbox')){
    const route=project(s,'features');
    if(route)return route;
    if(s.ui.featureArea && s.ui.featureArea!=='gameplay')return prompt('[data-live-area="gameplay"]','Open Gameplay');
    return prompt('[data-aspect-option="aspect-gameplay-combat-sandbox"]','Add a combat sandbox',
      'Compare cost, work and Improvement points. Production builds these features automatically.');
  }
  return project(s,'overview') || prompt(action('openLaunchExecutiveReview()'),'Review the launch budget');
}

function designPlan(s,area,key) {
  const feature = key.startsWith('a:');
  if (feature && s.ui.tab === 'dev' && s.ui.devTab === 'features') {
    if ((s.ui.featureArea || 'gameplay') !== area)
      return prompt('[data-live-area="'+area+'"]','Select the feature marked !');
    return prompt(action("selectDevelopmentTab('"+area+"')"),'Open the feature plan');
  }
  if (!feature || s.ui.devTab !== area || s.ui.tab !== 'dev') {
    const route = project(s,feature?'features':area);
    if (route) return route;
  }
  return prompt(action("configureDesignPlan('"+key+"')"),key==='qa'?'Set up launch QA':'Configure all stages');
}

function production(s) {
  if (!s.gacha) return project(s,'economy') || prompt(action('gachaConfig()'),'Set up gacha',
    'Check the price per pull and the drop rates.');
  const pending = pendingDesignTabs(s);
  if (pending.economy) return designPlan(s,'economy','gacha');
  const area = Object.keys(pending)[0];
  if (area) return designPlan(s,area,'a:'+area);
  const {four,five} = queuedHeroes(s);
  if (four<5 || five<3) {
    const route = project(s,'roster');
    if (route) return route;
    if (!s.framework) return prompt(action('frameworkEditor()'),'Set up the combat framework');
    if (!five) return prompt(action("addItem('5c')"),'Customize a 5★ hero');
    return prompt(action("autoCommissionRoster('auto')"),'Auto-fill the next slot',
      '5★ heroes '+five+'/3  ·  4★ heroes '+four+'/5');
  }
  const route = project(s,'overview');
  if (route) return route;
  if (launchRosterStatus(s).ready && !s.jobs.gacha && !Object.keys(s.jobs).some(k=>k.startsWith('a:')))
    return prompt(action('toPost()'),'Start Release QA','Starting QA locks your roster and features. After testing, set a launch date and schedule the Standard banner.');
  return clock(s.d?'Resume production':'Run production','Building the game',s.d?'':
    'Practice runs at '+TUTORIAL_PACE+'× or '+(3*TUTORIAL_PACE)+'×. Your studio runs at 1× or 3×. Decisions still pause time.');
}

function scheduleBanner(s,kind,week) {
  const route = project(s,'banners');
  if (route) return route;
  if (!bannerDrafts(s).some(d=>d.kind===kind)) return prompt(action('openBannerCreate()'),
    kind==='standard'?'Create a Standard banner':'Create a Limited banner',
    kind==='standard'?'Launch requires a permanent banner.':'Feature the new 5★ hero.');
  return prompt(action('openBannerSchedule()'),'Open Schedule','Place the saved banner in week '+week+'.');
}

function launch(s) {
  if (!s.qa) {
    if (pendingDesignTabs(s).qa) return designPlan(s,'qa','qa');
    return project(s,'overview') || clock('Run launch QA','Testing the game');
  }
  if (s.mk == null) {
    const route=project(s,'marketing');
    if (route) return route;
    const campaign=quoteMarketingCampaign(s,'community');
    return prompt(action("selectMarketingCampaign('community')"),'Book the community preview',
      '$'+campaign.cost.toLocaleString('en-US')+' · '+campaign.reach.toLocaleString('en-US')+' extra players at launch');
  }
  if (!s.lw) {
    const week=get('#launch-week')?.value;
    return project(s,'overview') || prompt(action('setLaunch()'),week?'Set launch for week '+week:'Set launch week');
  }
  if (!launchStandardBannerStatus(s).ready) return scheduleBanner(s,'standard',s.lw);
  return project(s,'overview') || clock('Run to launch week','Launching in week '+s.lw,
    'The game launches automatically in week '+s.lw+'.');
}

function firstUpdate(s,decision) {
  const plan = s.releasePlans[0];
  if (!plan) {
    for (const [id,reason] of [
      ['roster-expansion','Create new heroes and weapons.'],
      ['signature-weapons','Pair the new 5★ hero with a signature weapon.'],
      ['events','Create the flagship event.']
    ]) {
      const {unlocked,topic,cost} = researchStatus(s,id);
      if (!unlocked) return department(s,'development','research') ||
        (s.ui.researchFocus!=='studio' && prompt(action("setResearchFocus('studio')"),'Open Studio research')) ||
        prompt(action("researchTopic('"+id+"')"),'Unlock '+topic.name,cost+' RP · '+reason);
    }
    if (s.ui.tab !== 'ceo') return prompt(nav('ceo'),'Open CEO Office');
    if (s.ui.ceoTab !== 'overview') return prompt(action("selectCEOTab('overview')"),'Open Overview');
    return prompt(action('openNewLiveUpdate()'),'Plan the first update');
  }
  if (plan.status === 'published') return {finish:true,title:'Ready to play?'};
  if (plan.executive?.status !== 'approved') return project(s,'brief') ||
    prompt(action('approveCEOReport('+plan.id+')'),plan.contentKeys.length?'Approve the revised budget':'Approve the CEO brief',
      plan.contentKeys.length?'Approval starts work on the package.':'Check the budget and release targets.');
  if (!plan.contentKeys.length) {
    if (!s.items.some(item=>item.t==='5c' && item.bannerTier==='limited'))
      return project(s,'roster') || prompt(action("addItem('5c')"),'Create a Limited 5★ hero',
        'A signature weapon is required.');
    if (!s.updates?.some(item=>item.type==='event' && item.commissionPlanId===plan.id))
      return project(s,'events') || prompt(action("commissionUpdate('event','headline-story')"),
        'Commission the flagship story','This update needs one flagship event.');
    return project(s,'releases') || prompt(action('openReleasePlanEditor('+plan.id+')'),'Edit the package',
      'Include the hero, signature weapon and flagship event.');
  }
  if (decision?.kind === 'release-qa') return project(s,'releases') ||
    prompt(action('startReleasePlanQA('+plan.id+')'),'Start Release QA',
      'Starting QA locks this package. After QA passes, schedule your banner and event for release week.');
  if (plan.qa.status === 'passed') {
    if (!plan.bannerIds.length) return scheduleBanner(s,'limited',plan.targetWeek);
    const event = s.updates.find(item=>item.type==='event' && item.commissionPlanId===plan.id);
    if (event && !eventSchedule(s,event.id).start) {
      const route = project(s,'events');
      if (route) return route;
      const tile = '[data-event-calendar-id="'+event.id+'"]';
      if (!get(tile+'[data-event-selected]')) return prompt(tile,'Select the flagship event');
      return prompt('[data-event-calendar-week="'+plan.targetWeek+'"]','Start the event in week '+plan.targetWeek,
        'The banner starts that week too.');
    }
    if (decision?.kind==='release') return project(s,'releases') ||
      prompt(action('publishReleasePlanNow('+plan.id+')'),'Publish the update');
    return project(s,'releases') || clock('Run to week '+plan.targetWeek,'Release in week '+plan.targetWeek);
  }
  return project(s,'releases') || (plan.qa.status==='running' ?
    clock('Run update QA','Testing the update') :
    clock('Run production','Building the update'));
}

function interruption(s,decision) {
  const open = get('#advisor-chat-panel:not([hidden])');
  if (decision?.kind==='ceo-event') {
    if (!open) return prompt('#advisor-chat-fab','Open Chat');
    const question = get('.studio-chat-choices')?.closest('.advisor-chat-bubble');
    return prompt('.studio-chat-choices','Choose a reply',question?.querySelector('p')?.textContent,{review:true});
  }
  if (open) return prompt('#advisor-chat-panel [onclick="closeAdvisorChat()"]','Close Chat');
  if (decision?.kind==='hr-case') return department(s,'hr','cases') ||
    prompt('[data-hr-case-status="open"] button[onclick*="rebalance"]','Rebalance the workload',
      'A lighter workload reduces fatigue.');
  if (decision?.kind==='release-extension') return clock('Review the delay','Checking the deadline',
    'Choose a speed to see the new deadline.');
  return null;
}

// Expose closed menus one at a time. Always click through the real disclosure
// so nested drawers, mobile navigation and keyboard users follow the same path.
export function resolveTarget(step) {
  if (step.finish) return step;
  const target = get(step.selector);
  if (!target) return {...step,target:null};
  const closed = [];
  for (let node=target.parentElement; node; node=node.parentElement) {
    if (node.matches('details:not([open])') && !node.querySelector(':scope > summary')?.contains(target))
      closed.push(node);
  }
  if (!closed.length) return {...step,target};
  const menu = closed.at(-1);
  const summary = menu.querySelector(':scope > summary');
  if (menu.matches('[data-department-nav]')) return {target:summary,title:'Open Departments'};
  if (menu.matches('[data-research-branch]'))
    return {target:summary,title:'Open '+summary.querySelector('.lab-title').textContent};
  if (menu.matches('.subnav-dropdown')) {
    const group = summary.getAttribute('aria-label').split(',')[0];
    return {target:summary,title:'Open '+group};
  }
  const title = menu.matches('[data-aspect-track]') ? 'Open Practice & trials' :
    menu.matches('.hr-case-actions') ? 'Review the HR case' :
    menu.matches('.live-new-projects') ? 'Open event commissions' :
    menu.dataset.detailKey==='qa:launch' ? 'Open the QA stage' : 'Show details';
  return {target:summary,title};
}

export function tutorialStep(s,view) {
  if (get('#md:not([hidden]) > div')) return resolveTarget(modalStep(s,view));
  const chapter=s.firstGameGuide.chapter;
  // Let the player acknowledge the real launch and release reports first.
  if (validChapter(chapter) && (guideChapter(s)>chapter || s.releasePlans?.[0]?.status==='published'))
    return {finish:true,chapterDone:true,title:guideChapters[chapter]+' complete'};
  if (!s.g && s.studio) return resolveTarget(studio(s));
  if (!s.g) return resolveTarget(prompt('#splash .big','Start practice',
    chapter===0?'Create a studio, recruit five specialists and hire two managers.' :
      'Follow the highlights to launch a game and ship its first update. You can exit practice at any time.'));
  const decision = pendingDecision(s);
  const step = interruption(s,decision) || [planning,production,launch,firstUpdate][s.ph](s,decision);
  return resolveTarget(step);
}
