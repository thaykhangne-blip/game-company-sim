// Steps point at the same controls a player uses outside the tutorial. After a
// reload we reconstruct the next action from the save, never replay a purchase.
import { nextRecruit, queuedHeroes, TUTORIAL_PACE } from './tutorial-model.js';
import { pendingDecision } from './pending-decision.js';
import { pendingDesignTabs } from './navigation.js';
import { launchRosterStatus } from './launch-roster.js';
import { launchStandardBannerStatus } from './banners.js';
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
  if (get('#md .studio-create-form')) {
    const fields = [
      ['#studio-name','Name your studio','Keep the default or enter a new name.'],
      ['#ceo-name','Name your CEO'],
      ['#gn','Name your game']
    ];
    if (view.page < fields.length) return inputStep(...fields[view.page]);
    if (view.page === 3) return prompt('#md fieldset:first-of-type','Pick a logo','',{next:'Next'});
    if (view.page === 4) return prompt('#md fieldset:last-of-type','Pick a color','',{next:'Next'});
    return confirm('Create your game');
  }
  if (get('#md #framework-package')) return prompt('#md > div','Build your combat framework',
    'Edit a preset or choose Original framework. Fill all four lists, then save.',
    {editor:true,allow:'.config-form, .modal-actions button:first-child'});
  if (get('#md #roster-draft')) {
    if (!get('#use-character-pick').disabled) return prompt('#use-character-pick','Use the roster pick',
      s.ph===3?'Managers avoid repeating recent banners.':'Managers favor missing roles and elements.');
    return s.ph === 3 ? confirm('Create the pair','The price includes the 5★ hero and their signature weapon.') :
      confirm('Create a Standard 5★','This hero joins the permanent banner.');
  }
  if (get('#md #gc')) return confirm('Approve the gacha rates','Pity guarantees a 5★ after a set number of pulls.');
  if (get('#md #design-plan-editor')) return confirm('Approve the balanced plan',
    'One approval covers all remaining stages.');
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
    return confirm('Create the update',week && 'Feature-series update · Week '+week);
  }
  if (get('#md #rp-content-0')) {
    const row = get('#md input[id^="rp-content-"]:not(:checked):not(:disabled)');
    if (row) return prompt('label[for="'+row.id+'"]','Include '+row.parentElement.querySelector('b').textContent);
    return confirm('Save the package','Changes need CEO approval.');
  }
  if (dialog.matches('.sales-report-dialog')) return confirm('Review sales');
  if (dialog.matches('.release-extension-dialog')) return confirm('Confirm the delay','Check the new date and satisfaction penalty.');
  if (dialog.matches('.release-result-dialog')) return s.releasePlans.length ?
    confirm('Review the update results') :
    confirm('Your game is live','You earned '+s.research.points+' research points (RP).');
  if (s.ph === 0) return confirm('Start production','You pay for the selected features now.');
  return confirm('Review and confirm');
}

function planning(s) {
  const guide = s.firstGameGuide;
  const intro = [
    ['#top','Studio stats','Track cash, players, satisfaction and hype.'],
    ['#nav','Studio menus','Check results in CEO Office. Manage staff and research in Departments.'],
    ['#advisor-chat-fab','Chat requests','Requests marked ! pause the clock until you reply.']
  ];
  if (intro[guide.intro]) return {...explain(...intro[guide.intro],'Next'),intro:true};
  if (!s.g.theme) return project(s,'brief') || prompt('[aria-label="World theme"].launch-concept-options',
    'Choose a setting');
  if (!s.g.mechanics) return project(s,'brief') || prompt('[aria-label="Core RPG mechanics"].launch-concept-options',
    'Choose a combat style');
  if (!s.launchFeatures?.length) {
    if (s.ui.tab !== 'dev') return project(s,'overview');
    if (s.ui.devTab === 'brief') return prompt('.launch-brief-features button','Open Release Planner',
      'Each ring tracks a launch task.');
    if (s.ui.devTab === 'overview') return prompt(action("selectDevelopmentTab('features')",'#development-overview'),
      'Open Features');
    if (s.ui.devTab === 'features' && s.ui.featureArea && s.ui.featureArea !== 'gameplay')
      return prompt('[data-live-area="gameplay"]','Open Gameplay');
    return project(s,'features') || prompt('[data-feature-area="gameplay"] .launch-feature-options',
      'Pick a gameplay feature','The starter package fills out all six areas. Review the cost before production.');
  }
  const hire = nextRecruit(s);
  if (hire) {
    const route = department(s,'hr','recruitment');
    if (route) return route;
    const person = hire.candidate;
    if (!person) return prompt(action('refreshRecruitment()'),'Find candidates','New candidates appear each week.');
    return prompt(action('recruitStaff('+person.id+')'),'Hire '+(/^[aeiou]/.test(hire.title)?'an ':'a ')+hire.title,
      person.name+' · Skill '+person.skill+' · $'+person.salary.toLocaleString('en-US')+'/week\n'+hire.reason);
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
    return prompt(action('toPost()'),'Start Release QA','This locks the launch roster and features.');
  return clock(s.d?'Resume production':'Run production','Building the game',s.d?'':
    'Tutorial speeds are '+TUTORIAL_PACE+'× and '+(3*TUTORIAL_PACE)+'×. Decisions still pause time.');
}

function scheduleBanner(s,kind,week) {
  const route = project(s,'banners');
  if (route) return route;
  if (!bannerDrafts(s).some(d=>d.kind===kind)) return prompt(action("openBannerDraftEditor('"+kind+"')"),
    kind==='standard'?'Create a Standard banner':'Create a Limited banner',
    kind==='standard'?'Launch requires a permanent banner.':'Feature the new 5★ hero.');
  return prompt('[data-banner-drop-kind="'+kind+'"][data-banner-drop-week="'+week+'"]',
    'Place the banner in week '+week);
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
      ['events','Create the flagship event.']
    ]) {
      const {unlocked,topic,cost} = researchStatus(s,id);
      if (!unlocked) return department(s,'development','research') ||
        prompt(action("researchTopic('"+id+"')"),'Unlock '+topic.name,cost+' RP · '+reason);
    }
    if (s.ui.tab !== 'ceo') return prompt(nav('ceo'),'Open CEO Office');
    if (s.ui.ceoTab !== 'overview') return prompt(action("selectCEOTab('overview')"),'Open Overview');
    return prompt(action('openNewLiveUpdate()'),'Plan the first update');
  }
  if (plan.status === 'published') return {finish:true,title:'Your first update is live',
    text:'Keep running '+s.g.n+' or create your own game from scratch. Normal speed resumes either way.'};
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
      'Banners and events open for scheduling after QA passes.');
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
  if (menu.matches('.subnav-dropdown')) {
    const group = summary.getAttribute('aria-label').split(',')[0];
    return {target:summary,title:'Open '+group};
  }
  const title = menu.matches('.hr-case-actions') ? 'Review the HR case' :
    menu.matches('.live-new-projects') ? 'Open event commissions' :
    menu.dataset.detailKey==='qa:launch' ? 'Open the QA stage' : 'Show details';
  return {target:summary,title};
}

export function tutorialStep(s,view) {
  if (get('#md:not([hidden]) > div')) return resolveTarget(modalStep(s,view));
  if (!s.g) return resolveTarget(prompt('#splash .big','Create your studio',
    'Follow the highlights to launch a game and release its first update.'));
  const decision = pendingDecision(s);
  const step = interruption(s,decision) || [planning,production,launch,firstUpdate][s.ph](s,decision);
  return resolveTarget(step);
}
