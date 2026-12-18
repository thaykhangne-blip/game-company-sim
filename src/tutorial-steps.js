// Steps point at the same controls a player uses outside the tutorial. After a
// reload we reconstruct the next action from the save, never replay a purchase.
import { nextRecruit, queuedHeroes } from './tutorial-model.js';
import { pendingDecision } from './pending-decision.js';
import { pendingDesignTabs } from './navigation.js';
import { launchRosterStatus } from './launch-roster.js';
import { launchStandardBannerStatus } from './banners.js';
import { bannerDrafts } from './banner-drafts.js';
import { researchStatus } from './research.js';
import { eventSchedule } from './live-event-calendar.js';

const get = selector => document.querySelector(selector);
const action = (handler, root = '#main') => root + ' [onclick="' + handler + '"]:not(:disabled)';
const prompt = (selector, title, text, options) => ({selector, title, text, ...options});
const explain = (selector,title,text,next) => prompt(selector,title,text,{next, readOnly:true});
const confirm = (title,text) => prompt('#md .modal-actions button:first-child',title,text,{review:true});
const nav = key => action("selectTab('" + key + "')", '#nav');
const sub = (live,id) => action((live?'selectLiveTab':'selectDevelopmentTab')+"('"+id+"')",'.grouped-subnav');

const sections = {
  features: ['Features', 'Choose game systems, story, art, sound, technology and languages.'],
  roster: ['Roster', 'Design characters and weapons, then track their production here.'],
  qa: ['Bug Fixing', 'Review tests, approve the final QA stage and check for defects.'],
  marketing: ['Marketing', 'A campaign builds launch interest. Higher reach costs more.'],
  economy: ['Promotion', 'Set the pull rates, currency and shop packs players will use.'],
  banners: ['Banners', 'Choose who appears in the gacha and when each banner runs.'],
  events: ['Events', 'Build activities, then put them on the calendar after QA.'],
  overview: ['Release Planner', 'The rings show readiness. An exclamation mark points to a decision.'],
  releases: ['Release Planner', 'Package work, check the deadline and start release QA.'],
  brief: ['CEO Brief', 'Review the proposed scope, budget and staffing before approving work.']
};

function project(s,id) {
  const live = s.ph === 3;
  if (s.ui.tab !== (live?'live':'dev')) return prompt('.project-workspace-tab',live?'Return to your update':'Return to Launch-a-Game',
    live?'The version tab keeps your current update together.':'Your project tab holds the brief, launch tasks and release date.');
  if ((live?s.ui.liveTab:s.ui.devTab) === id) return null;
  const [label,description] = sections[id];
  return prompt(sub(live,id),'Open '+label,description);
}

function department(s,id,tab) {
  const hr = id === 'hr';
  if (s.ui.tab !== 'department' || s.ui.departmentId !== id)
    return prompt(action("selectDepartment('"+id+"')",'#nav'),hr?'Open Human Resources':'Open R&D Lab',
      hr?'HR handles recruiting, careers, managers and employee concerns.':'Use release rewards to unlock new kinds of work.');
  if (s.ui.departmentTab === tab) return null;
  const [title,text] = {
    recruitment:['Open Recruitment','Find candidates here. Train hires in Staff & Careers and expand capacity in Facilities.'],
    cases:['Open HR Cases','Time pauses when an employee needs a decision. Review the open case.'],
    research:['Open Research','New releases earn research points. Each purchase raises the price of the next one.']
  }[tab];
  return prompt(action("selectDepartmentTab('"+tab+"')"),title,text);
}

function clock(title,text) {
  return prompt('#top .hud-speed-controls',title,text,{clock:true,allow:'button:not([aria-label="Pause"])'});
}

function modalStep(s, view) {
  const dialog = get('#md > div');
  const inputStep = (selector,title,text) => prompt(selector,title,text,{next:'Continue',input:true});
  if (get('#md .studio-create-form')) {
    const fields = [
      ['#studio-name','Name your studio','Type a company name or keep the suggestion.'],
      ['#ceo-name','Meet the CEO','Your name appears on the dashboard and in studio decisions.'],
      ['#gn','Name your first game','This title appears in the store, banners and launch reports.']
    ];
    if (view.page < fields.length) return inputStep(...fields[view.page]);
    if (view.page === 3) return prompt('#md fieldset:first-of-type','Pick your logo','Choose a symbol for your game or keep the current one.',{next:'Continue'});
    if (view.page === 4) return prompt('#md fieldset:last-of-type','Choose a brand color','This color represents your game across the studio.',{next:'Continue'});
    return confirm('Create your game','Confirm the studio and title. You’ll choose the game concept next.');
  }
  if (get('#md #framework-package')) {
    const preset = get('#framework-package').value;
    if (!preset || preset === 'custom') return prompt('#framework-package','Choose a roster preset',
      'Pick any populated preset. It supplies the elements, team roles, weapon types and effects.');
    return confirm('Save your framework','This is the shared list of choices for you and your managers.');
  }
  if (get('#md #roster-draft')) {
    if (!get('#use-character-pick').disabled) return prompt('#use-character-pick','Use the roster pick',
      'The suggestion fills gaps in your team. Managers use the same logic and check recent banners.');
    return s.ph === 3 ? confirm('Commission the pair','A Limited 5★ comes with a matching signature weapon. The price covers both jobs.') :
      confirm('Commission your first 5★','The coverage chart previews your new hero. Start production with the Standard tag.');
  }
  if (get('#md #gc')) return confirm('Approve the gacha system','Keep the starting rates and pity limit. Pity caps how long players wait for a top-rarity pull.');
  if (get('#md #design-plan-editor')) return confirm('Approve the production plan',
    'The balanced plan covers every remaining stage. Review the cost before approving.');
  if (get('#md #banner-kind')) {
    if (s.ph === 2 && get('#banner-editor-pool input:not(:checked)'))
      return prompt('#include-launch-roster','Fill the permanent pool','Include the launch roster so players can pull both 4★ and 5★ characters.');
    if (s.ph === 3) {
      if (!get('#bi')?.value) return prompt('#bi','Choose your headliner','Select the Limited 5★ from this update.');
      if (document.querySelectorAll('#md .banner-featured-four:checked').length !== 3)
        return prompt(action('autoChooseLimitedFourStars()','#md'),'Add three 4★ characters','Auto-choose fills the supporting slots from your completed roster.');
    }
    return confirm('Save the banner','Saving adds it to the unscheduled list. You’ll place it on the calendar next.');
  }
  if (get('#md #new-live-update-name')) {
    if (!view.page) return inputStep('#new-live-update-name','Name your first update',
      'Choose a title for the new version. We’ll use the feature series and your team’s recommended deadline.');
    return confirm('Create the update','Keep the suggested release week. A longer schedule leaves more time for testing and polish.');
  }
  if (get('#md #rp-content-0')) {
    const row = get('#md input[id^="rp-content-"]:not(:checked):not(:disabled)');
    if (row) return prompt('label[for="'+row.id+'"]','Include '+row.parentElement.querySelector('b').textContent,
      'Only checked projects ship together. Include the character, signature weapon and flagship event.');
    return confirm('Save the package','Your team now has a defined delivery list. Changes to scope go back for approval.');
  }
  if (dialog.matches('.sales-report-dialog')) return confirm('Review sales','This report compares revenue and player activity. Acknowledge it to continue.');
  if (dialog.matches('.release-extension-dialog')) return confirm('Confirm the extension','The team needs more time. Review the revised date and satisfaction cost.');
  if (dialog.matches('.release-result-dialog')) return s.releasePlans.length ?
    confirm('Your first update is live','Check polish, player response and earnings. Continue to finish the tutorial.') :
    confirm('Your game is live','Review your launch results. Your '+s.research.points+' RP cover the two research topics you’ll need for your first update.');
  if (s.ph === 0) return confirm('Approve and begin production','Check the scope and budget. This starts work and charges the feature cost once.');
  return confirm('Review the decision','Read the message, then confirm to return to the tutorial.');
}

function planning(s) {
  const guide = s.firstGameGuide;
  const intro = [
    ['#top','Your studio at a glance','Track cash, players, satisfaction and hype. Time stays paused while you make decisions.'],
    ['#nav','Your workspace','CEO Office tracks results. The project tab holds your game. Departments manage the studio. Use Settings for saves and appearance.'],
    ['#advisor-chat-fab','Watch for the ! marker','Chat brings employee, press and business decisions. A hired advisor also answers questions here.']
  ];
  if (intro[guide.intro]) return {...explain(...intro[guide.intro],'Next'),intro:true};
  if (!s.g.theme) return project(s,'brief') || prompt('[aria-label="World theme"].launch-concept-options',
    'Choose your world','The CEO Brief sets the direction. Pick the setting you want to build.');
  if (!s.g.mechanics) return project(s,'brief') || prompt('[aria-label="Core RPG mechanics"].launch-concept-options',
    'Choose how players fight','Select the core RPG style that best fits your world.');
  if (!s.launchFeatures?.length) {
    if (s.ui.tab !== 'dev') return project(s,'overview');
    if (s.ui.devTab === 'brief') return prompt('.launch-brief-features button','Open Release Planner',
      'This is your checklist from the first feature through launch day.');
    if (s.ui.devTab === 'overview') return prompt(action("selectDevelopmentTab('features')",'#development-overview'),
      'Choose launch features','Each feature adds cost and work. Start with one gameplay feature.');
    if (s.ui.devTab === 'features' && s.ui.featureArea && s.ui.featureArea !== 'gameplay')
      return prompt('[data-live-area="gameplay"]','Open Gameplay','Start with one feature for your combat system.');
    return project(s,'features') || prompt('[data-feature-area="gameplay"] .launch-feature-options',
      'Pick a gameplay feature','Choose one for this first release. You can expand the game after launch.');
  }
  const hire = nextRecruit(s);
  if (hire) {
    const route = department(s,'hr','recruitment');
    if (route) return route;
    const person = hire.candidate;
    if (!person) return prompt(action('refreshRecruitment()'),'Find candidates',
      'Each week brings a new shortlist. Compare skill, hiring fee and weekly salary.');
    return prompt(action('recruitStaff('+person.id+')'),'Hire '+(/^[aeiou]/.test(hire.title)?'an ':'a ')+hire.title,
      hire.reason+' Recruit '+person.name+' at skill '+person.skill+' for $'+person.salary.toLocaleString('en-US')+' a week.');
  }
  return project(s,'overview') || prompt(action('openLaunchExecutiveReview()'),'Review the launch plan',
    'Your core team is in place. Check the cost and staffing before committing funds.');
}

function designPlan(s,area,key) {
  const feature = key.startsWith('a:');
  if (feature && s.ui.tab === 'dev' && s.ui.devTab === 'features') {
    if ((s.ui.featureArea || 'gameplay') !== area)
      return prompt('[data-live-area="'+area+'"]','Find the pending feature','The exclamation mark flags work waiting for design approval.');
    return prompt(action("selectDevelopmentTab('"+area+"')"),'Open the feature plan',
      'View the production stages for your chosen feature.');
  }
  if (!feature || s.ui.devTab !== area || s.ui.tab !== 'dev') {
    const route = project(s,feature?'features':area);
    if (route) return route;
  }
  return prompt(action("configureDesignPlan('"+key+"')"),key==='qa'?'Configure launch QA':'Configure all stages',
    key==='qa'?'Approve the testing strategy before QA can start.':'Set the whole pipeline at once so the team can move between stages.');
}

function production(s) {
  if (!s.gacha) return project(s,'economy') || prompt(action('gachaConfig()'),'Configure gacha',
    'Set the currency, pull price, rarity rates and guarantee rules.');
  const pending = pendingDesignTabs(s);
  if (pending.economy) return designPlan(s,'economy','gacha');
  const area = Object.keys(pending)[0];
  if (area) return designPlan(s,area,'a:'+area);
  const {four,five} = queuedHeroes(s);
  if (four<5 || five<3) {
    const route = project(s,'roster');
    if (route) return route;
    if (!s.framework) return prompt(action('frameworkEditor()'),'Set the roster framework',
      'Define the combat choices shared by every character and weapon.');
    if (!five) return prompt(action("addItem('5c')"),'Customize your first hero',
      'Start with a 5★ character for the permanent launch pool.');
    return prompt(action("autoCommissionRoster('auto')"),'Fill the next roster gap',
      'Queued · '+five+'/3 five-stars and '+four+'/5 four-stars. Each click commissions one missing hero. Weapons are optional.');
  }
  const route = project(s,'overview');
  if (route) return route;
  if (launchRosterStatus(s).ready && !s.jobs.gacha && !Object.keys(s.jobs).some(k=>k.startsWith('a:')))
    return prompt(action('toPost()'),'Start Release QA','All required production is complete. Starting QA locks launch content.');
  return clock('Run production','Your team builds features, the gacha and eight heroes. Start 1× or 3×. We’ll pause when you’re needed.');
}

function scheduleBanner(s,kind,week) {
  const route = project(s,'banners');
  if (route) return route;
  if (!bannerDrafts(s).some(d=>d.kind===kind)) return prompt(action("openBannerDraftEditor('"+kind+"')"),
    kind==='standard'?'Create a Standard banner':'Create a Limited banner',
    kind==='standard'?'A permanent banner is required for launch.':'Feature the new character to promote this update.');
  return prompt('[data-banner-drop-kind="'+kind+'"][data-banner-drop-week="'+week+'"]',
    'Place the banner in week '+week,'Tap the highlighted calendar slot. The first waiting banner of this type is already selected.');
}

function launch(s) {
  if (!s.qa) {
    if (pendingDesignTabs(s).qa) return designPlan(s,'qa','qa');
    return project(s,'overview') || clock('Run launch QA','Resume time for testing and any repairs. The guide pauses when QA passes.');
  }
  if (s.mk == null) return project(s,'marketing') || prompt(action("selectMarketingCampaign('community')"),
    'Commit a community preview','Spend $15,000 on a modest launch campaign to reach more players.');
  if (!s.lw) return project(s,'overview') || prompt(action('setLaunch()'),'Set launch week',
    'Use the suggested date to leave room for your campaign and banner.');
  if (!launchStandardBannerStatus(s).ready) return scheduleBanner(s,'standard',s.lw);
  return project(s,'overview') || clock('Launch in week '+s.lw,'Resume time. The game will go live automatically on launch day.');
}

function firstUpdate(s,decision) {
  const plan = s.releasePlans[0];
  if (!plan) {
    for (const [id,title,reason] of [
      ['roster-expansion','Unlock roster expansion','This unlocks new characters and weapons after launch.'],
      ['events','Unlock live events','This lets you create the flagship event for your first update.']
    ]) {
      const topic = researchStatus(s,id);
      if (!topic.unlocked) return department(s,'development','research') ||
        prompt(action("researchTopic('"+id+"')"),title,'Spend '+topic.cost+' RP. '+reason);
    }
    if (s.ui.tab !== 'ceo') return prompt(nav('ceo'),'Open CEO Office',
      'Overview has the calendar. Live performance tracks sales. Reviews and Decisions explain what happened.');
    if (s.ui.ceoTab !== 'overview') return prompt(action("selectCEOTab('overview')"),'Open Overview','This is where new updates begin.');
    return prompt(action('openNewLiveUpdate()'),'Plan your first update','Create a feature-series release to add content to your existing game.');
  }
  if (plan.status === 'published') return {finish:true,title:'First update delivered',text:
    'You’ve launched a studio and shipped your first update. Check player feedback in CEO Office before planning the next one.'};
  if (plan.executive?.status !== 'approved') return project(s,'brief') ||
    prompt(action('approveCEOReport('+plan.id+')'),plan.contentKeys.length?'Approve the revised scope':'Approve the update brief',
      plan.contentKeys.length?'The package changed the plan. Review the new cost and approve it to start work.':
        'Check the budget and delivery targets. You’ll commission work yourself until you appoint managers.');
  if (!plan.contentKeys.length) {
    if (!s.items.some(item=>item.t==='5c' && item.bannerTier==='limited'))
      return project(s,'roster') || prompt(action("addItem('5c')"),'Create a Limited 5★',
        'Your update needs a new headline character and their signature weapon.');
    if (!s.updates?.some(item=>item.type==='event' && item.commissionPlanId===plan.id))
      return project(s,'events') || prompt(action("commissionUpdate('event','headline-story')"),
        'Commission a flagship story','Each update needs one flagship event. This story gives your new hero a place to shine.');
    return project(s,'releases') || prompt(action('openReleasePlanEditor('+plan.id+')'),'Edit the package',
      'Commissioned work is waiting. Choose what belongs in this specific release.');
  }
  if (decision?.kind === 'release-qa') return project(s,'releases') ||
    prompt(action('startReleasePlanQA('+plan.id+')'),'Start Release QA',
      'The package is ready. Test it as one release before setting up banners and events.');
  if (plan.qa.status === 'passed') {
    if (!plan.bannerIds.length) return scheduleBanner(s,'limited',plan.targetWeek);
    const event = s.updates.find(item=>item.type==='event' && item.commissionPlanId===plan.id);
    if (event && !eventSchedule(s,event.id).start) {
      const route = project(s,'events');
      if (route) return route;
      const tile = '[data-event-calendar-id="'+event.id+'"]';
      if (!get(tile+'[data-event-selected]')) return prompt(tile,'Select the flagship event',
        'Tap its card in Event commissions to pick it up for scheduling.');
      return prompt('[data-event-calendar-week="'+plan.targetWeek+'"]','Schedule opening week',
        'Tap week '+plan.targetWeek+' to start the event alongside your new banner.');
    }
    if (decision?.kind==='release') return project(s,'releases') ||
      prompt(action('publishReleasePlanNow('+plan.id+')'),'Publish your first update','Confirm publication to make this version available to players.');
    return project(s,'releases') || clock('Release in week '+plan.targetWeek,'Run time to the scheduled date. Your update will publish automatically.');
  }
  return project(s,'releases') || (plan.qa.status==='running' ?
    clock('Run release tests','Let the engineers finish QA. If tests find defects, they’ll repair and retest them.') :
    clock('Build the update','Time advances production. Sales reports and urgent decisions may interrupt work.'));
}

function interruption(s,decision) {
  const open = get('#advisor-chat-panel:not([hidden])');
  if (decision?.kind==='ceo-event') {
    if (!open) return prompt('#advisor-chat-fab','Open the new message','A CEO decision is waiting. Your current work is safe while time is paused.');
    const question = get('.studio-chat-choices')?.closest('.advisor-chat-bubble');
    return prompt('.studio-chat-choices','Choose your reply',question?.querySelector('p')?.textContent ||
      'Read the request and pick one response.',{review:true});
  }
  if (open) return prompt('#advisor-chat-panel [onclick="closeAdvisorChat()"]','Return to work','The decision is recorded. Close Chat to resume your project.');
  if (decision?.kind==='hr-case') return department(s,'hr','cases') ||
    prompt('[data-hr-case-status="open"] button[onclick*="rebalance"]','Reduce the workload',
      'Give this employee some breathing room. Wellbeing and Leave help prevent recurring concerns.');
  if (decision?.kind==='release-extension') return clock('Review the deadline','Select a speed to review the mandatory release extension.');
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
  if (menu.matches('[data-department-nav]')) return {target:summary,title:'Open Departments',
    text:'Find HR, Finance, R&D, QA, Live Operations, Marketing, Market Research and Social here. Open Menus for a quick reference.'};
  if (menu.matches('.subnav-dropdown')) {
    const group = summary.getAttribute('aria-label').split(',')[0];
    const notes = {
      Production:'Build features, review bugs and plan improvements or end-game challenges.',
      Content:'Create your roster here. After launch you can also design cosmetics.',
      Engagement:'Manage events, banners, shop promotions and marketing here.'
    };
    return {target:summary,title:'Open '+group,text:notes[group]};
  }
  const title = menu.matches('.hr-case-actions') ? 'Review the open case' :
    menu.matches('.live-new-projects') ? 'Open event commissions' :
    menu.dataset.detailKey==='qa:launch' ? 'Open the QA stage' : 'Expand the details';
  return {target:summary,title,text:step.text};
}

export function tutorialStep(s,view) {
  if (get('#md:not([hidden]) > div')) return resolveTarget(modalStep(s,view));
  if (!s.g) return resolveTarget(prompt('#splash .big','Create your studio',
    'Follow the highlighted controls from your first hire to your first live update. You can leave the tutorial at any time.'));
  const decision = pendingDecision(s);
  const step = interruption(s,decision) || [planning,production,launch,firstUpdate][s.ph](s,decision);
  return resolveTarget(step);
}
