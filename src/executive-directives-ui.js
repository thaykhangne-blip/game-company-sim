import { synergyLabel } from './character-synergy.js';
import { launchManagerPicks } from './launch-feature-ui.js';
import { managerLaunchRosterStatus } from './department-automation.js';
import { LIVESTREAM_COST } from './release-livestream.js';
import { launchMarketingChoices, setLaunchMarketing } from './launch-marketing.js';
import { launchEventOrder } from './manager-launch-events.js';
import { projectCash } from './company-resources.js';
import { uiIcon } from './ui-icons.js';
import { technologySummary } from './game-technology.js';
import { updateAssignments } from './update-workflow.js';
import { featureScoreView } from './feature-score-ui.js';
import { estimateUpdate } from './update-estimate.js';
import { releasePolish } from './update-timing.js';
import { packagePreview } from './release-forecast.js';
import { proposalView } from './release-workspace-ui.js';
import { selectDevelopmentTab, selectLiveTab } from './navigation.js';
import { featureSelectionQuote, managerFeatureChoices, packagedFeatures } from './live-feature-plan.js';
import { launchTarget } from './launch-features.js';
import { setSpeed } from './simulation.js';
import { requiredGoal, GOAL_LIMITS } from './proposal-goals.js';
import { launchBriefSections, launchCostView, launchEstimate } from './launch-brief-ui.js';
import { releaseTiming } from './project-workspace-nav.js';
import { DEPARTMENTS } from './organization-model.js';
import { runtime } from './state.js';
import { esc, $f, $ } from './utils.js';
import { modal, R, hud } from './ui.js';
import { beginProd, missing, invSet, planCost } from './development.js';
import { gameConceptStatus } from './game-concept.js';
import { recordManagementDecision } from './management-legacy.js';
import { majorScopeStatus, requiresFlagshipEvent, flagshipPackageStatus } from './release-scope.js';
import { canDevelopLive } from './research.js';
import { managerProposalDraft, managerTargetFeedback } from './manager-proposals.js';
import { managerForRing, featureCommissionBlocker } from './manager-release-commission.js';
import { CATEGORY as RELEASE_RINGS, liveProjectReadiness } from './live-project-readiness.js';
import { reportedBugList } from './live-bugfixes.js';
import { combatProfileLabel, weaponProfileLabel } from './roster-framework-icons.js';
import { managerRosterBlueprint } from './manager-roster-blueprint.js';
import { makeNegotiation } from './cross-department-coordination.js';
import { pairedRelease,MAX_LIMITED_PAIRS,validPairTargets } from './release-roster-policy.js';
import {
  STRATEGIES, QUALITY_POLICIES, WORKFORCE_POLICIES, TARGETS,
  manualPlanningReport, draftWeekRange, updateTargetError, authorizationFor, isExecutiveAuthorized, validDirectives,
  collectManagerProposals, decideManagerProposal,
  saveExecutiveDirectives, requestExecutiveRevision, approveExecutivePlan
} from './executive-planning.js';

function currentPlan(state) {
  if(state.ph!==3)return null;
  const active=(state.releasePlans||[]).filter(row=>['draft','qa','ready'].includes(row.status));
  return active.find(row=>row.id===state.ui?.activeReleasePlanId) || active[0] || null;
}
const planId = plan => plan?.id ?? null;
const detail = (label, text, emphasis = '') => '<div class="ceo-brief-fact' +
  (emphasis ? ' is-' + emphasis : '') + '"><span class="mu">' + esc(label) +
  '</span><strong>' + esc(String(text)) + '</strong></div>';
const money = number => $f(Math.round(number || 0));
const planCall = (fn, plan) => fn + '(' + (plan ? plan.id : 'null') + ')';
function selectField(id, label, choices, value) {
  return '<label class="config-field" for="' + id + '"><span>' + esc(label) +
    '</span><select id="' + id + '">' +
    Object.entries(choices).map(([key, name]) =>
      '<option value="' + esc(key) + '"' + (value === key ? ' selected' : '') +
      '>' + esc(name) + '</option>').join('') + '</select></label>';
}
function field(id, label, value, min = 0, max = 12) {
  return '<label class="config-field" for="' + id + '"><span>' + esc(label) +
    '</span><input type="number" id="' + id + '" value="' + value +
    '" min="' + min + '" max="' + max + '" step="1" required></label>';
}
// Planning data remains unchanged. This view is intentionally a short
// executive decision summary; drill-downs expose evidence and recommendations.
// The initial manager plan is a fixed proposal, not a moving "+1" quote.
// Accepted or declined targets remain visible with explicit outcomes.
function managerRecommendations(report) {
  const managed=(report.management?.sections||[]).filter(section=>section.owner==='manager');
  const snapshot=report.management?.proposal?.entries?.filter(item=>item.key!=='improvements');
  if(!managed.length && !snapshot?.length) return '';
  if(snapshot?.length) {
    const pending=snapshot.filter(item=>item.decision==='pending');
    const rows=snapshot.map(item=>
      '<div class="ceo-brief-advice-row" data-manager-proposal="' +
      esc(item.department+':'+item.key) + '" data-proposal-decision="' +
      esc(item.decision) + '"><div><b>' + esc(item.managerName) +
      ' · ' + esc(item.department) + '</b><p>' +
      esc(TARGETS[item.key]?.label||item.key) + ': <strong>' + item.baseline +
      '</strong> → <strong>' + item.recommended + '</strong></p>' +
      '<small class="mu">' + esc(item.confidence) + ' confidence · ' +
      esc(item.explanation) + '</small></div>' +
      (item.decision==='pending' && report.approvals.status!=='approved' ?
        '<div class="workspace-actions"><button type="button" class="bt on" onclick="applyManagerAlternative(' +
        (report.planId??'null') + ',\'' + item.department + '\',\'' +
        item.key + '\')">Use proposal</button>' +
        '<button type="button" class="bt" onclick="respondManagerAdvice(' +
        (report.planId??'null') + ',\'' + item.department + '\',\'' +
        item.key + '\',\'reject\')">Keep current</button></div>' :
        '<span class="ceo-proposal-decision is-' + esc(item.decision) +
        '">' + (item.decision==='accepted'?'Adopted':item.decision==='kept'?
          'CEO kept original':'Awaiting review') + '</span>') +
      '</div>').join('');
    return '<details class="ceo-brief-expand ceo-brief-manager-recommendations' +
      (pending.length?' has-proposals':'') +
      '" data-detail-key="executive:managers" open>' +
      '<summary>Manager recommendations <span class="ceo-brief-manager-count">' +
      snapshot.length + ' submitted</span><span class="ceo-proposal-count">' +
      pending.length + ' awaiting decision</span></summary>' +
      '<div class="ceo-brief-advice-list">' + rows + '</div></details>';
  }
  // Old-save reports without a snapshot still show advice as a read-only
  // preview; the CEO can capture a fixed proposal before accepting it.
  const suggestions=managed.flatMap(section=>Object.values(section.targets||{})
    .filter(item=>item.alternative!=null && item.alternative!==item.current)
    .map(item=>({section,item})));
  return '<details class="ceo-brief-expand" data-detail-key="executive:managers">' +
    '<summary>Manager recommendations · ' + managed.length + ' department' +
    (managed.length===1?'':'s') + '</summary>' +
    '<div class="ceo-brief-advice-list">' +
    (suggestions.length?suggestions.map(({section,item})=>
      '<div class="ceo-brief-advice-row"><b>' + esc(section.managerName) +
      ' · ' + esc(TARGETS[item.key]?.label||item.key) + ' · ' +
      item.current + ' → ' + item.alternative + '</b></div>').join('') :
      '<p class="mu">No alternative proposals currently available.</p>') +
    '</div></details>';
}
// The CEO reviews the same eleven categories as the Release Planner rings.
// Proposal quantities remain separate from post-QA scheduling and actual work.
// Signature weapons are a 1:1 part of the limited-character commitment.
function releaseRosterTargetField(plan,directives,key,definition) {
  if (pairedRelease(plan) && key==='weapons')
    return '<div class="config-field ceo-paired-signatures" data-signature-target>'+
      '<span>5★ signature weapons</span><strong>1 per limited character</strong>'+
      '<small class="mu">Automatically paired with the selected characters.</small></div>';
  return field('ceo-target-'+key,
    pairedRelease(plan)&&key==='characters'?'Limited 5★ characters':definition.label,
    directives.targets[key],
    pairedRelease(plan)&&key==='characters'?
      (plan.versionBump==='major'?2:1):
      plan?.versionBump==='major' && key==='features'?5:
      plan?.versionBump==='major' && key==='events'?7:
      key==='events'&&requiresFlagshipEvent(plan)?1:0,
    pairedRelease(plan)&&key==='characters'?MAX_LIMITED_PAIRS:definition.max);
}
function optionalFourStarFields(plan,directives) {
  if(!plan||plan.updateKind==='hotfix')return '';
  const extras=directives.rosterExtras||{};
  const checkbox=(key,label)=>'<label class="ceo-roster-option">'+
    '<input type="checkbox" id="ceo-'+key+'"'+(extras[key]?' checked':'')+'>'+
    '<span>'+label+'</span></label>';
  return '<fieldset class="ceo-optional-roster"><legend>Optional 4★ additions</legend>'+
    checkbox('characters4','1 four-star character')+
    checkbox('weapons4','1 four-star weapon')+'</fieldset>';
}
function proposedRosterNames(state,plan,directives) {
  const blueprint=managerRosterBlueprint(state,plan,directives);
  if(!blueprint.valid)return '<span class="mu">Complete the combat framework first.</span>';
  const entries=blueprint.entries;
  if(!entries.length)return '<span class="mu">No roster additions</span>';
  const heroes=entries.filter(row=>row.item.t==='5c');
  const weapons=entries.filter(row=>row.item.t==='5w');
  const names=[];
  const members=[...entries.map(row=>row.item),...(state.items||[])];
  const combo=row=>synergyLabel(members,row.item);
  const profileLine=row=>'<small class="ceo-character-profile">'+
    esc((row.item.t.endsWith('w') ? weaponProfileLabel : combatProfileLabel)(state.framework,row.item))+'</small>'+
    (combo(row)?'<small class="ceo-character-fit">'+esc(combo(row))+'</small>':'')+
    (row.fit?'<small class="ceo-character-fit">'+esc(row.fit.message)+'</small>':'');
  for(const row of heroes) {
    const item=row.item;
    const signature=weapons.find(weapon=>weapon.item.signatureCharacterId===item.id);
    names.push('<div class="ceo-roster-proposed-character" data-proposed-rarity="5">'+
      '<strong>5★ '+esc(item.n)+'</strong>'+profileLine(row)+
      (signature?'<small>↳ Signature: 5★ '+esc(signature.item.n)+'</small>'+profileLine(signature):
        '<small class="bad">Signature weapon required</small>')+'</div>');
  }
  for(const row of weapons.filter(row=>!row.item.signatureCharacterId))
    names.push('<div class="ceo-roster-proposed-item">5★ Weapon: '+
      esc(row.item.n)+profileLine(row)+'</div>');
  for(const row of entries.filter(row=>row.item.t==='4c'||row.item.t==='4w'))
    names.push('<div class="ceo-roster-proposed-item" data-proposed-rarity="4">'+
      '4★ '+(row.item.t==='4c'?'Character':'Weapon')+': '+
      esc(row.item.n)+(row.existing?'':' · Optional')+
      profileLine(row)+'</div>');
  return '<div class="ceo-roster-proposed-list">'+names.join('')+'</div>';
}
function inlineValue(display,editor) {
  return '<div class="ceo-read-value">'+display+'</div>'+
    '<div class="ceo-edit-value">'+editor+'</div>';
}
function scopeEditor(plan,directives,ring) {
  const goals=directives.goals || {};
  const target=key=>releaseRosterTargetField(plan,directives,key,TARGETS[key]);
  const choice=(key,label)=>{
    const required=requiredGoal(plan,key);
    return selectField('ceo-goal-'+key,label,required?{'1':'Required'}:
      {auto:'Manager decides','1':'Include','0':'Skip'},
      String(goals[key]??(required?1:'auto')));
  };
  switch(ring) {
    case 'features':return (plan.updateKind==='hotfix'?'':target('features'))+target('patches');
    case 'roster':return target('characters')+target('weapons')+optionalFourStarFields(plan,directives);
    case 'cosmetics':return choice(ring,'Cosmetic');
    case 'endgame':return choice(ring,'Rotation');
    case 'events':return target('events')+(requiresFlagshipEvent(plan)?
      '<small class="mu">Includes one flagship event.</small>':'');
    case 'promotions':return choice(ring,'Shop offer');
    case 'bugfix':return field('ceo-goal-bugfix','Reported bugs, up to',goals.bugfix??3,0,3);
    case 'qa':return selectField('ceo-quality','QA priority',QUALITY_POLICIES,directives.quality);
    case 'banners':{
      const min=Number(requiredGoal(plan,ring));
      const options={auto:min?'Automatic · at least 1':'Automatic'};
      for(let n=min;n<=GOAL_LIMITS.banners;n++)options[n]=String(n);
      return selectField('ceo-goal-banners','Planned banners',options,String(goals.banners??'auto'));
    }
    case 'marketing':return choice('marketing','Campaign')+choice('livestream','Watch livestream');
    default:return '';
  }
}
function proposedFeatures(state,plan,targets,managed) {
  const patches=targets.patches+(targets.patches===1?' quality patch':' quality patches');
  const summary=plan.updateKind==='hotfix'?patches:
    targets.features+(targets.features===1?' feature':' features')+' · '+patches;
  if(plan.updateKind==='hotfix')return summary;
  const quote=featureSelectionQuote(state,plan);
  const packaged=packagedFeatures(state,plan);
  const suggested=managed && plan.status==='draft'?managerFeatureChoices(state,plan,
    targets.features-packaged.length-quote.selected.length,quote.limit-quote.cost):[];
  const names=rows=>rows.map(item=>esc(item.name)+(item.technology?.length ?
    ' ('+esc(technologySummary(item.technology))+')':'')).join(' · ');
  return summary+'<div class="ceo-feature-summary">'+
    (packaged.length?'<span>In package · '+names(packaged)+'</span>':'')+
    (quote.selected.length?'<strong>'+names(quote.selected)+'</strong><span>'+
      $f(quote.cost)+' · '+Number(quote.work.toFixed(2))+' WP on approval</span>':'')+
    (suggested.length?'<span>Manager picks · '+names(suggested)+'</span>':'')+
    '</div>';
}
export function launchEventEstimate(state,order) {
  if (!state.executivePlanning?.launch?.directives?.targets?.events) return '';
  if(order===undefined)order=launchEventOrder(state,managerLaunchRosterStatus(state)?.cost);
  if (!order) return '';
  const {manager,missing,cost,remaining}=order;
  const count=missing+(missing===1?' event':' events');
  if (!manager) return '<p class="mu" data-launch-event-estimate>Commission '+count+
    ' in Events during production, or appoint a Live Operations or Development manager.</p>';
  const held=cost>remaining;
  return '<p class="'+(held?'bad':'mu')+'" data-launch-event-estimate>'+esc(manager.name)+
    ' · '+count+' · '+money(cost)+' · '+(held?'On hold. '+money(cost-remaining)+' more needed.':
    state.ph===0?'Queued when production starts.':'Awaiting commission.')+'</p>';
}
function launchRosterEstimate(state,order=managerLaunchRosterStatus(state)) {
  if (!order?.missing.length) return '';
  const {goal,cost,remaining}=order;
  const note=remaining<cost ? 'Order on hold. '+money(cost-remaining)+' more needed in the project budget or available cash.' :
    order.ready ? 'Queued when production starts.' : 'Choose a framework to queue the roster during production.';
  return '<p class="'+(remaining<cost?'bad':'mu')+'" data-launch-roster-estimate>Development manager · '+
    '5★ '+goal['5c']+' characters and '+goal['5w']+' weapons · '+
    '4★ '+goal['4c']+' characters and '+goal['4w']+' weapons · '+money(cost)+
    ' remaining. '+note+'</p>';
}
function launchMarketingRows(state,directives) {
  const {campaigns,streams}=launchMarketingChoices();
  const choice=directives.launchMarketing;
  const row=(id,label,options,value)=>'<tr data-proposal-target="'+id+'"><th scope="row">'+label+'</th><td>'+
    inlineValue(esc(options[value]),selectField('ceo-launch-'+id,label,options,value))+'</td></tr>';
  const counts={0:'None',1:'1 banner',2:'2 banners'};
  const {limited=0,weapon=0}=directives.launchBanners||{};
  const manager=managerForRing(state,'banners');
  return row('limited','Limited character banners',counts,String(limited))+
    row('weapon','Limited weapon banners',counts,String(weapon))+
    '<tr><th scope="row">After QA</th><td>'+(manager?
      esc(manager.name)+' drafts the banners. You schedule them.':'Create and schedule banners in Banner Studio.')+'</td></tr>'+
    row('campaign','Marketing campaign',campaigns,choice?.campaign||'later')+
    row('livestream','Livestream',streams,choice?.livestream?'yes':'no')+
    '<tr><th scope="row">Required for launch</th><td>Release QA · Standard banner</td></tr>';
}
function departmentUpdateProposalTable(state,plan,directives) {
  const targets=directives.targets;
  if(!plan) {
    const rows=Object.entries(TARGETS).filter(([key])=>launchTarget(key)).map(([key,definition])=>
      key==='features' ?
        '<tr data-proposal-target="features"><th scope="row">Features</th><td>'+targets.features+
        ' selected</td></tr>' :
      '<tr data-proposal-target="'+esc(key)+'"><th scope="row">'+
        esc(definition.label)+'</th><td>'+inlineValue(esc(String(targets[key]||0)),
          releaseRosterTargetField(null,directives,key,definition))+
        '</td></tr>').join('');
    return '<div class="ceo-proposal-table-scroll">'+
      '<table class="ceo-proposal-table" data-proposal-scope="launch">'+
      '<thead><tr><th scope="col">Content</th><th scope="col">Target</th>'+
      '</tr></thead><tbody>'+rows+launchMarketingRows(state,directives)+
      '</tbody></table></div>'+launchManagerPicks(state)+
      (state.ph===0?'':launchRosterEstimate(state)+launchEventEstimate(state));
  }
  const hotfix=plan.updateKind==='hotfix';
  const approved=plan.executive?.status==='approved';
  const readiness=approved?liveProjectReadiness(state):null;
  const tileById=new Map((readiness?.tiles||[]).map(tile=>[tile.id,tile]));
  const confirmed=reportedBugList(state).filter(issue=>
    issue.observed && (!issue.planId || issue.planId===plan.id));
  const goals=directives.goals||{};
  const bugs=Math.min(goals.bugfix??3,confirmed.length);
  const goal=(id,yes,fallback)=>goals[id]===0?'Not planned':goals[id]===1 ||
    requiredGoal(plan,id) || owner(id) ? yes : fallback;
  const relevant=category=>!hotfix || ['features','bugfix','qa'].includes(category);
  const owner=id=>managerForRing(state,id);
  const quantity={
    features:()=>proposedFeatures(state,plan,targets,!!owner('features')),
    roster:()=>proposedRosterNames(state,plan,directives),
    cosmetics:()=>goal('cosmetics','1 cosmetic','Optional cosmetic'),
    endgame:()=>goal('endgame','1 rotation','Optional rotation'),
    events:()=>requiresFlagshipEvent(plan) ?
      '1 flagship event (required)'+(targets.events>1?' · '+(targets.events-1)+
        (targets.events===2?' smaller event':' smaller events'):'')+(flagshipPackageStatus(state,plan).names.length ?
          ' · '+flagshipPackageStatus(state,plan).names[0] : '') :
      targets.events+(targets.events===1?' event':' events'),
    promotions:()=>goal('promotions','1 shop offer','Optional shop offer'),
    bugfix:()=>goals.bugfix===0?'Not planned':'Up to '+(goals.bugfix??3)+' reported bugs · '+confirmed.length+' available',
    qa:()=> 'Required release test · '+QUALITY_POLICIES[directives.quality],
    banners:()=>owner('banners') && goals.banners!==0 ?
      (goals.banners!=null?goals.banners+' planned · ':'')+'Manager drafts after QA · CEO schedules':
      goals.banners!=null?goals.banners+' planned after QA':
      requiredGoal(plan,'banners')?'At least 1 banner after QA':'Banner selection after QA',
    marketing:()=>[
      goals.marketing===0?'':goal('marketing','1 campaign','Optional campaign'),
      goals.livestream===0?'':goal('livestream','Watch livestream','Optional Watch livestream')
    ].filter(Boolean).join(' · ')||'Not planned'
  };
  const expected={
    features:targets.features+targets.patches>0,
    roster:targets.characters+targets.weapons>0||
      directives.rosterExtras?.characters4||directives.rosterExtras?.weapons4,
    cosmetics:true,endgame:true,events:targets.events>0,promotions:true,
    bugfix:bugs>0,qa:true,banners:true,marketing:true
  };
  const rows=RELEASE_RINGS.map(category=>{
    const id=category.id,lead=owner(id),included=relevant(id);
    const proposal=included?quantity[id]():'Not included';
    const actual=tileById.get(id);
    let stage;
    if(!included) stage='Not applicable';
    else if(approved) stage=actual?.status||'Awaiting work';
    else if(proposal==='Not planned')stage='Not planned';
    else if(id==='qa') stage='After production';
    else if(id==='banners')stage='After QA';
    else if(id==='bugfix'&&!bugs)stage='No reported bugs';
    else if(id==='endgame'&&!canDevelopLive(state,'endgame') ||
      id==='cosmetics'&&!canDevelopLive(state,'cosmetic') ||
      id==='roster'&&targets.characters&&!canDevelopLive(state,'signature'))
      stage='Research required';
    else if(!expected[id])stage='Not planned';
    else stage=lead?'On approval':'CEO-managed';
    return '<tr data-proposal-ring="'+esc(id)+'">'+
      '<th scope="row"><span class="ceo-proposal-ring">'+
      '<span aria-hidden="true">'+esc(category.icon)+'</span>'+
      '<span>'+esc(category.label)+'</span></span></th>'+
      // The roster and feature formatters escape each name before adding markup.
      '<td class="ceo-proposal-scope">'+
      (included?inlineValue(id==='roster'||id==='features'?proposal:esc(proposal),scopeEditor(plan,directives,id)):esc(proposal))+'</td>'+
      '<td class="ceo-proposal-lead">'+esc(included?(lead?.name||'CEO'):'—')+'</td>'+
      '<td class="ceo-proposal-status">'+esc(stage)+'</td>'+
      '</tr>';
  }).join('');
  return '<div class="ceo-proposal-table-scroll" tabindex="0" '+
    'aria-label="Department update proposal">'+
    '<table class="ceo-proposal-table" data-proposal-scope="live">'+
    '<thead><tr><th scope="col">Release area</th><th scope="col">Proposal</th>'+
    '<th scope="col">Lead</th><th scope="col">Status</th></tr></thead>'+
    '<tbody>'+rows+'</tbody></table></div>';
}

function versionField(plan,state) {
  if(!plan)return '';
  const range=draftWeekRange(state,plan);
  return '<div class="ceo-version-name">'+inlineValue(
    '<span class="mu">Version name</span> <strong>'+esc(plan.name)+'</strong>',
    '<label class="config-field"><span>Version name</span>'+
      '<input id="ceo-version-name" required maxlength="80" value="'+esc(plan.name)+'"></label>'+
      (range?field('ceo-release-week','Release week',plan.targetWeek,range.min,range.max):''))+'</div>';
}
function proposalButton(plan) {
  return '<button type="button" class="bt ceo-scope-toggle" aria-pressed="false" '+
    'onclick="toggleCEOProposal(this,'+planId(plan)+')">'+
    (plan && plan.status!=='draft'?'Edit name':'Edit')+'</button>';
}
function meetingCredits(auth) {
  if(!auth.pitch)return '';
  const edits=auth.pitch.filter(row=>row.edited).length;
  return '<details class="pitch-credits" data-detail-key="brief:pitches"><summary>Pitch meeting · '+
    auth.pitch.length+' departments'+(edits?' · '+edits+' edited':'')+'</summary><ul>'+
    auth.pitch.map(row=>'<li>'+esc(DEPARTMENTS.find(d=>d.id===row.id)?.name)+' · '+
      esc(row.speaker||'CEO-led')+(row.edited?' · Edited by CEO':'')+'</li>').join('')+'</ul></details>';
}
function proposalPanel(state,plan,report,managed) {
  const authorization=authorizationFor(state,plan);
  const locked=plan?plan.status!=='draft':state.ph!==0;
  const approved=authorization.status==='approved';
  const directives=report.directives;
  const tag=plan?'live':'launch';
  const names=report.management.sections.filter(section=>section.owner==='manager')
    .map(section=>section.managerName).filter(Boolean);
  const overview='<div class="ceo-manager-primary-grid">'+
    detail('Strategy',STRATEGIES[directives.strategy])+
    detail('Quality',QUALITY_POLICIES[directives.quality])+
    detail('Workload',WORKFORCE_POLICIES[directives.workforce])+
    detail('Budget',money(directives.budget))+'</div>';
  const direction='<div class="ceo-brief-core-fields">'+
    selectField('ceo-strategy','Strategy',STRATEGIES,directives.strategy)+
    (!plan?selectField('ceo-quality','Quality',QUALITY_POLICIES,directives.quality):'')+
    selectField('ceo-workforce','Workload',WORKFORCE_POLICIES,directives.workforce)+
    field('ceo-budget','Maximum budget ($)',directives.budget,1,1000000000)+'</div>';
  return '<section class="c workspace-panel '+(managed?'ceo-manager-first" data-manager-first="'+tag:
    'ceo-brief-directives')+'" data-ceo-directives="'+tag+
    '" data-proposal-editor data-editing="false" data-revision="'+authorization.revision+'">'+
    '<div class="workspace-header ceo-proposal-heading"><h3>'+(managed?'Department proposal':uiIcon('budget')+'Direction &amp; budget')+
    '</h3><span class="research-status">'+(locked?'Locked':approved?'Approved':
      authorization.status==='revision'?'Needs reapproval':'Awaiting CEO approval')+'</span>'+
    (!locked || plan ? proposalButton(plan) : '')+'</div>'+
    '<p class="bad" role="alert" data-proposal-error hidden></p>'+
    (authorization.pitch?meetingCredits(authorization):names.length?'<p class="ceo-manager-proposers mu">Prepared by '+esc(names.join(', '))+'</p>':'')+
    '<div class="ceo-brief-parameters">'+versionField(plan,state)+inlineValue(overview,direction)+'</div>'+
    '<h4 class="ceo-brief-scope-heading">'+(plan?'Proposed update scope':'Proposed launch scope')+'</h4>'+
    departmentUpdateProposalTable(state,plan,directives)+
    '</section>';
}
function executiveReportView(report, { compact = false, costView = '' } = {}) {
  const target=report.targetWeek?'Week '+report.targetWeek:'Not scheduled';
  const estimate=report.kind==='launch' ?
    report.financial.plannedInvestment==null?'Not calculated':money(report.financial.plannedInvestment) :
    report.financial.leadWeeks==null?'Not calculated':
      money(report.financial.illustrativePayroll);
  const estimateLabel=report.kind==='launch'?'Production cost':'Payroll until release';
  const scopes=compact && Object.entries(report.directives.targets)
    .filter(([key,count])=>key!=='improvements' && count>0 && (report.kind!=='launch'||launchTarget(key))).map(([key,count])=>
      '<span class="ceo-brief-scope-tag">' + esc(TARGETS[key]?.label||key) +
      ' <b>' + count + '</b></span>').join('');
  const managerCount=report.management?.sections?.filter(section=>section.owner==='manager').length||0;
  const projectName=report.name;
  const launch=report.directives.launchMarketing;
  const banners=report.directives.launchBanners;
  const {campaigns}=launchMarketingChoices();
  return '<section class="executive-report ceo-brief-report" data-executive-report="' +
    report.kind + '">' + (costView || ('<div class="workspace-header"><h4>Plan summary</h4>' +
    '<span class="research-status">' + (managerCount ?
      managerCount+' manager-led department'+(managerCount===1?'':'s') :
      'CEO-managed') + '</span></div>' +
    '<div class="ceo-brief-summary-grid">' +
    (managerCount ?
      detail('Target',target,'target') + detail(estimateLabel,estimate,'forecast') :
      detail('Project',projectName) + detail('Target',target,'target') +
      detail('Budget',money(report.financial.budget),'budget') +
      detail(estimateLabel,estimate,'forecast')) + '</div>')) +
    (!compact ? '' :
      '<div class="ceo-brief-summary-line ceo-brief-priorities"><b>Direction</b><span>' +
      '<strong>' + esc(STRATEGIES[report.directives.strategy]) + '</strong> · ' +
      '<strong>' + esc(QUALITY_POLICIES[report.directives.quality]) + '</strong> · ' +
      esc(WORKFORCE_POLICIES[report.directives.workforce]) + '</span></div>' +
      '<div class="ceo-brief-summary-line"><b>Content targets</b><div class="ceo-brief-scope-chips">' +
      (scopes || '<span class="mu">No targets yet</span>') + '</div></div>') +
    (compact && banners?'<div class="ceo-brief-summary-line"><b>Banners</b><span>1 Standard · '+
      banners.limited+' Limited character · '+banners.weapon+' Limited weapon</span></div>':'')+
    (launch && !costView?'<div class="ceo-brief-summary-line"><b>Launch marketing</b><span>'+
      esc(campaigns[launch.campaign])+(launch.livestream?' · Launch day livestream ('+money(LIVESTREAM_COST)+')':' · No livestream')+
      '</span></div>':'')+
    (report.financial.withinBudget===false ?
      '<p class="bad" role="status">The plan exceeds your CEO budget.</p>' : '') +
    (compact?'':
      (!report.management?.proposal && report.mode==='mixed' ? managerRecommendations(report) : '') +
      '<details class="ceo-brief-expand" data-detail-key="executive:forecast">' +
      '<summary>Staffing &amp; production details</summary>' +
      '<div class="ceo-brief-summary-line"><b>Workforce</b><span>' +
      report.workforce.staff + ' employees · Happiness ' + report.workforce.happiness +
      '/100 · Fatigue ' + report.workforce.fatigue + '/100</span></div>' +
      '<div class="ceo-brief-summary-line"><b>Weekly payroll &amp; benefits</b><span>' +
      money(report.workforce.weeklyPayroll) + '</span></div>' +
      '<div class="ceo-brief-summary-line"><b>Available cash</b><span>' +
      money(report.financial.cash) + '</span></div>' +
      '</details>') +
    '</section>';
}
function directivesForm(state,plan=null) {
  const auth=authorizationFor(state,plan);
  if(!auth || auth.status==='legacy')return '';
  return proposalPanel(state,plan,manualPlanningReport(state,plan),false);
}
function approvalBlockers(state,plan,report) {
  const issues=[];
  if(plan){
    const error=updateTargetError(plan,report.directives.targets);
    if(error)issues.push(error);
    const week=Math.floor(Math.max(0,state.d||0)/7)+1;
    if(!Number.isSafeInteger(plan.targetWeek) || plan.targetWeek<week)
      issues.push('Set a valid future release week in Release Planner.');
    if(plan.featurePicks?.length){
      const quote=featureSelectionQuote(state,plan);
      if(quote.error)issues.push(quote.error);
    }
    const scope=Object.values(report.directives.targets).some(n=>n>0) ||
      (plan.contentKeys||[]).length || (plan.bugFixIds||[]).length;
    if(!scope) issues.push('Set at least one content target or planned bug fix.');
    if(!validPairTargets(plan,report.directives.targets))
      issues.push('Plan 1–2 limited 5★ characters, each with a matching signature 5★ weapon (2 required for major-series updates).');
    if(plan.updateKind==='hotfix' && ['features','characters','weapons','events','improvements']
      .some(key=>report.directives.targets[key]>0))
      issues.push('Hotfixes can target quality patches and bug fixes only.');
  }else{
    if(!gameConceptStatus(state).ready)
      issues.push('Choose your game theme and mechanics in Game concept.');
    if(report.directives.launchBanners?.weapon>report.directives.targets.weapons)
      issues.push('Include one 5★ weapon for each Limited weapon banner.');
    if(report.financial.plannedInvestment===null)
      issues.push('Choose at least one feature in Release Planner.');
    else{
      const total=report.financial.plannedInvestment+report.financial.marketingCost;
      if(report.financial.marketingCost && total>Math.min(report.financial.cash,report.directives.budget))
        issues.push('Features and launch marketing need '+money(total)+'. Review the budget or choose a smaller campaign.');
      else if(total>report.financial.cash)
        issues.push('The selected features cost more than your available cash.');
      else if(total>report.directives.budget)
        issues.push('Raise the CEO budget or remove some features.');
    }
  }
  if(!report.readyToApprove && !issues.length)
    issues.push('Finish the remaining project planning requirements.');
  return issues;
}
function updateCostView(state,plan,report,proposal,scope,polish) {
  const {cash,budget,illustrativePayroll}=report.financial;
  const {targets,goals}=report.directives;
  const charge=proposal?.charge??0;
  const remaining=cash-charge;
  const links=[];
  const link=(topic,title)=>links.push('<button type="button" class="bt" onclick="if(saveUpdateEdits('+
    plan.id+'))openReleaseResearch(\''+topic+'\')">'+title+'</button>');
  if(targets.events && !canDevelopLive(state,'event'))link('events','Events');
  if(targets.characters && !canDevelopLive(state,'roster'))link('roster-expansion','Roster');
  else if(targets.characters && !canDevelopLive(state,'signature'))link('signature-weapons','Signature weapons');
  if((plan.versionBump==='major'||goals?.cosmetics===1||goals?.cosmetics!==0 && managerForRing(state,'cosmetics')) && !canDevelopLive(state,'cosmetic'))link('cosmetic-design','Cosmetics');
  if(targets.features && !canDevelopLive(state,'feature'))link('feature-lab','Features');
  if((goals?.endgame===1||goals?.endgame!==0 && managerForRing(state,'endgame')) && !canDevelopLive(state,'endgame'))link('endgame-operations','End-game');
  return '<div data-update-estimate><div class="workspace-header"><h4>Plan summary</h4>'+
    '<span class="research-status">'+(plan.versionBump==='major'?'Major':'Feature')+' update</span></div>'+
    '<div class="ceo-brief-summary-grid">'+detail('Target','Week '+plan.targetWeek,'target')+
      detail('Budget',money(budget),'budget')+
      detail('Payroll until release',money(illustrativePayroll),'forecast')+
      detail('Projected Polish',polish.score+'/100')+'</div>'+
    '<dl class="launch-ledger">'+(scope?'<div><dt>Base production · '+scope.work+' WP</dt><dd>'+
      money(scope.cost)+'</dd></div>':'')+
    '<div><dt>On approval</dt><dd>'+(proposal?.error?'Review scope':money(charge))+'</dd></div>'+
    '<div><dt>Cash after approval</dt><dd>'+(proposal?.error?'—':money(remaining))+'</dd></div></dl>'+
    '<small class="mu">Only selected features and manager orders are charged on approval. Payroll, manual work and future bookings are separate.</small>'+
    (scope && scope.cost>Math.min(budget,cash)?'<p class="bad">Base production exceeds available funds or budget by '+
      money(scope.cost-Math.min(budget,cash))+'.</p>':'')+
    (links.length?'<div class="update-research"><strong>Research needed</strong>'+links.join('')+'</div>':'')+'</div>';
}
function executiveReviewControls(state, plan, report) {
  const authorization=authorizationFor(state,plan);
  if(!authorization || authorization.status==='legacy') return '';
  const reviewable=plan?plan.status==='draft':state.ph===0;
  const estimate=!plan && reviewable ? launchEstimate(state,report) : null;
  const approved=isExecutiveAuthorized(state,plan);
  const issues=approved?[]:approvalBlockers(state,plan,report);
  const proposal=plan && !approved && !issues.length ? packagePreview(state,plan) : null;
  if(proposal?.error)issues.push(proposal.error);
  const update=plan && !approved && plan.updateKind==='major' && plan.targetWeek;
  const fresh=update && !plan.contentKeys.length && !plan.bugFixIds?.length && !plan.endgameRotationId;
  const scope=fresh?estimateUpdate(state,plan,report.directives):null;
  const model=proposal?.preview||state,draft=proposal?.draft||plan;
  const polish=plan && (scope && !draft.contentKeys.length ? scope.projected : releasePolish(model,draft));
  const costView=estimate?launchCostView(state,report,estimate)+
    launchRosterEstimate(state,estimate.managed)+launchEventEstimate(state,estimate.order):
    update ? updateCostView(state,plan,report,proposal,scope,polish) : '';
  const canApprove=reviewable&&!approved&&report.readyToApprove&&!issues.length;
  const approvalState=approved?'approved':issues.length?'blocked':
    canApprove?'ready':'pending';
  const reviewStatus=approved?'Approved':issues.length?'Needs attention':
    authorization.status==='revision'?'CEO reapproval required':'CEO approval required';
  return '<section class="c workspace-panel ceo-brief-approval" data-ceo-approval="' +
    (plan?plan.id:'launch') + '" data-approval-state="' + approvalState + '">' +
    '<div class="workspace-header"><div><h3>Review &amp; approve</h3>' +
    '</div>' +
    '<span class="ceo-review-status is-' + approvalState +
    '" role="status"><span aria-hidden="true">' +
    (approved?'✓':'!') + '</span> ' + reviewStatus + '</span></div>' +
    executiveReportView(report,{costView}) + featureScoreView(model,draft,polish) +
    (proposal && !proposal.error && (proposal.managed || !costView)?proposalView(proposal,plan.id):'') +
    (issues.length?'<div class="ceo-brief-blockers" role="status">' +
      '<b>Before approval · ' + issues.length + ' item' +
      (issues.length===1?'':'s') + ' to resolve</b><ul>' +
      issues.map(issue=>'<li>'+esc(issue)+'</li>').join('') +
      '</ul></div>':'') +
    (approved?'<div class="ceo-brief-approval-actions">' +

      (plan?'<button type="button" class="bt on" onclick="if(saveUpdateEdits('+plan.id+'))selectLiveTab(\'releases\')">Open Release Planner</button>':
        '<button type="button" class="bt on" onclick="selectDevelopmentTab(\'releases\')">Open Release Planner</button>') +
      (reviewable&&!plan?'<button type="button" class="bt" onclick="' +
        planCall('requestCEORevision',plan) + '">Revise approved plan</button>':'') +
      '</div>' :
      '<div class="ceo-brief-approval-actions"><button type="button" class="bt on ceo-brief-primary-action" onclick="' +
      planCall('approveCEOReport',plan) + '"' +
      (canApprove?'':' disabled') + '>Approve &amp; save ' +
      (plan?'update plan':'launch plan') + uiIcon('check') + '</button>' +
      (plan?'<button type="button" class="bt" onclick="if(saveUpdateEdits('+plan.id+'))selectLiveTab(\'releases\')">Open Release Planner</button>':'') +
      (proposal?'':'<small class="mu">'+(plan?'Approval unlocks production in Release Planner.':
        'Approval saves the plan. Production starts in Release Planner.')+'</small>') +
      '</div>') +
    '</section>';
}
// Outstanding scope lives with the CEO decision, not as a second summary
// on the Release Planner. Recalculate from actual packaged work on each render
// so finished manual assignments disappear without relying on stale snapshots.
function remainingAssignmentView(state,plan) {
  if (!plan || authorizationFor(state,plan)?.status!=='approved') return '';
  const content=new Set(plan.contentKeys||[]);
  const counts=updateAssignments(state,plan);
  const routes={features:'features',patches:'features',characters:'roster',characters4:'roster',
    weapons:'roster',weapons4:'roster',events:'events'};
  const label=key=>({characters4:'4★ character',weapons4:'4★ weapon'}[key]||TARGETS[key]?.label||key);
  const rows=[];
  const {targets,rosterExtras}=plan.executive.directives;
  const locked=plan.status!=='draft';
  const ordered={...targets,characters4:Number(!!rosterExtras?.characters4),weapons4:Number(!!rosterExtras?.weapons4)};
  for(const [key,target] of Object.entries(locked?{}:ordered)) {
    if(!routes[key] || plan.updateKind==='hotfix'&&key!=='patches')continue;
    if(!Number.isInteger(target)||target<=counts[key])continue;
    const ring=key==='patches'?'bugfix':routes[key];
    const manager=managerForRing(state,ring);
    const research=key==='features' && !canDevelopLive(state,'feature')?'feature-lab':
      routes[key]==='roster' && !canDevelopLive(state,'roster')?'roster-expansion':
      ['characters','weapons'].includes(key) && !canDevelopLive(state,'signature')?'signature-weapons':
      key==='events' && !canDevelopLive(state,'event')?'events':null;
    const viaPlanner=routes[key]==='features';
    rows.push({key,title:label(key),progress:counts[key]+' / '+target+' commissioned',
      note:manager ? key==='features' ? featureCommissionBlocker(state,plan) :
        'Review unfinished assignments and available budget.' :
        'No available manager. Commission manually.',
      owner:manager?.name||'CEO-managed',
      action:research ? "openReleaseResearch('"+research+"')" :
        "selectLiveTab('"+(viaPlanner?'releases':routes[key])+"')",
      actionLabel:research?'Open Research' :
        'Open '+(viaPlanner?'Release Planner':label(key))});
  }
  const optional={
    cosmetics:{title:'Cosmetics',route:'cosmetics',done:()=>
      [...content].some(key=>(state.updates||[]).some(item=>
        'u:'+item.id===key&&item.type==='cosmetic'))},
    'end-game':{title:'End-game',route:'endgame',done:()=>
      !!plan.endgameRotationId},
    promotion:{title:'Promotion',route:'promotions',done:()=>
      (state.livePromotions||[]).some(item=>item.planId===plan.id)||
      (state.economyPacks?.packs||[]).some(item=>
        item.source==='live'&&item.createdPlanId===plan.id&&item.enabled!==false)},
    marketing:{title:'Marketing',route:'marketing',done:()=>
      (state.marketingActivities?.history||[]).some(item=>item.planId===plan.id)},
    livestream:{title:'Livestream',route:'watch',done:()=>
      (state.watchChannel?.videos||[]).some(item=>
        item.planId===plan.id&&item.type==='livestream')}
  };
  const goals=plan.executive.directives.goals||{};
  const gaps=[...(plan.delegatedScope?.gaps||[])];
  for(const [key,option] of Object.entries(optional)) {
    const goal=option.route==='watch'?'livestream':option.route;
    if(goals[goal]!==1 || gaps.some(message=>message.toLowerCase().startsWith(key+':')))continue;
    gaps.push(key+': Included in the approved brief.');
  }
  for(const raw of gaps) {
    const pos=raw.indexOf(':');
    if(pos<1)continue;
    const slug=raw.slice(0,pos).trim().toLowerCase();
    if(Object.hasOwn(TARGETS,slug))continue; // live target counts already handled
    const option=optional[slug];
    if(locked && ['cosmetics','end-game'].includes(slug))continue;
    if(!option || goals[option.route==='watch'?'livestream':option.route]===0 || option.done())continue;
    const manager=managerForRing(state,option.route==='watch'?'livestream':option.route);
    const research=slug==='cosmetics'&&!canDevelopLive(state,'cosmetic')?'cosmetic-design':
      slug==='end-game'&&!canDevelopLive(state,'endgame')?'endgame-operations':null;
    rows.push({key:slug,title:option.title,progress:'Not assigned',
      note:raw.slice(pos+1).trim(),owner:manager?.name||'CEO-managed',
      action:research?"openReleaseResearch('"+research+"')":option.route==='watch'?"selectSocialTab('watch')":
        "selectLiveTab('"+option.route+"')",
      actionLabel:research?'Open Research':'Open '+(option.route==='watch'?'Watch':option.title)});
  }
  if(requiresFlagshipEvent(plan)) {
    const flagship=flagshipPackageStatus(state,plan);
    if(!flagship.ready)rows.push({key:'flagship',title:'Flagship event',
      progress:'0 / 1 packaged',
      owner:managerForRing(state,'events')?.name||'CEO-managed',
      note:'Commission and include one flagship event before Release QA.',
      action:"selectLiveTab('events')",actionLabel:'Open Events'});
  }
  return '<section class="c workspace-panel ceo-remaining-assignments" '+
    'data-ceo-remaining-assignments="'+plan.id+'">'+
    '<div class="workspace-header"><div><h3>Remaining assignments</h3>'+
    '</div><span class="research-status">'+
    (rows.length?rows.length+' area'+(rows.length===1?'':'s')+' pending':'No assignment gaps')+
    '</span></div>'+
    (rows.length?'<div class="ceo-assignment-list">'+rows.map(row=>
      '<div class="ceo-assignment-row" data-assignment-key="'+esc(row.key)+'">'+
      '<div class="ceo-assignment-info"><strong>'+esc(row.title)+'</strong>'+
      '<span class="mu">'+esc(row.progress)+' · '+esc(row.owner)+'</span>'+
      '<p class="mu">'+esc(row.note)+'</p></div>'+
      '<button type="button" class="bt" onclick="'+row.action+'">'+
      esc(row.actionLabel)+'</button></div>').join('')+'</div>':
      '<p class="mu ceo-assignment-clear">'+
      (locked?'Production locked. Review the release schedule in Release Planner.':'All planned work assigned.')+'</p>')+
    '</section>';
}

function coordinationPanel(state,plan) {
  const forecast=makeNegotiation(state,plan);
  if(!forecast)return '';
  const auth=authorizationFor(state,plan);
  const editable=plan.status==='draft' && auth &&
    ['draft','revision'].includes(auth.status);
  const cell=(text)=>'<td>'+esc(String(text))+'</td>';
  const rows=forecast.rows.map(row=>
    '<tr data-coordination-role="'+row.role+'" data-coordination-risk="'+row.severity+'">'+
    '<th scope="row">'+esc(row.label)+'</th>'+
    cell(row.backlog.toFixed(1)+' pts')+
    cell(row.capacity.toFixed(1)+' pts/week')+
    cell(row.requiredWeeks===null?'No coverage':row.requiredWeeks.toFixed(1)+' weeks')+
    cell(row.fatigue+'%')+
    '<td><span class="coordination-risk is-'+row.severity+'">'+
    esc(row.severity==='critical'?'Overloaded':row.severity==='uncovered'?'Unstaffed':
      row.severity==='tight'?'Tight':row.severity==='fatigued'?'Fatigued':'Covered')+
    '</span></td></tr>').join('');
  const route={teams:"selectTrainingTab('teams')",
    brief:"selectLiveTab('brief')",
    releases:"selectLiveTab('releases')",
    finance:"selectTab('finance')"};
  const recommendations=forecast.recommendations.map(item=>
    '<div class="ceo-brief-advice-row" data-coordination-department="'+esc(item.department)+'">'+
    '<div><b>'+esc(item.owner==='manager'?item.managerName+' · '+item.department:
      'CEO · '+item.department)+'</b>'+
    '<p>'+esc(item.title)+'</p><small class="mu">'+esc(item.detail)+'</small></div>'+
    '<button type="button" class="bt" onclick="'+route[item.route]+'">'+
    'Open</button></div>').join('');
  const status=forecast.state==='at-risk'?'Capacity at risk':
    forecast.state==='fatigued'?'Recovery recommended':'On track';
  return '<section class="c workspace-panel ceo-coordination" data-coordination-plan="'+plan.id+'">'+
    '<details class="ceo-brief-expand" data-detail-key="executive:coordination"'+
    (forecast.state!=='on-track'?' open':'')+'>'+
    '<summary><b>Department coordination</b> · '+status+'</summary>'+
    '<p class="mu">Shared production capacity · '+
    (forecast.leadWeeks===null?'Release date not set':
      forecast.leadWeeks+' weeks until planned release')+' · '+
    esc(forecast.source)+'</p>'+
    '<div class="staff-table-scroll" role="region" tabindex="0" '+
    'aria-label="Shared departmental production capacity">'+
    '<table class="staff-table"><thead><tr><th>Function</th><th>Work left</th>'+
    '<th>Weekly capacity</th><th>Minimum effort</th><th>Fatigue</th><th>Coverage</th>'+
    '</tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<div class="ceo-brief-advice-list">'+recommendations+'</div>'+
    (editable?
      '<div class="workspace-actions coordination-tradeoffs">'+
      '<button type="button" class="bt" onclick="chooseCoordinationTradeoff(\'sustainable\')">'+
      'Prioritize recovery &amp; polish</button>'+
      '<button type="button" class="bt" onclick="chooseCoordinationTradeoff(\'deadline\')">'+
      'Prioritize delivery</button></div>'+
      '<p class="mu">Changes stay in the brief until you approve them. QA is still required.</p>' :
      '')+
    '</details></section>';
}
function chooseCoordinationTradeoff(choice) {
  const state=runtime.S,plan=currentPlan(state),auth=authorizationFor(state,plan);
  if(!plan||plan.status!=='draft'||
     !auth||!['draft','revision'].includes(auth.status)||
     !['sustainable','deadline'].includes(choice))
    return status({ok:false,error:'This update is no longer editable.'},'');
  const selected=readDirectives();
  if(!selected)
    return status({ok:false,error:'Open the CEO planning form before choosing a trade-off.'},'');
  selected.workforce=choice==='sustainable'?'sustainable':'flexible';
  selected.quality=choice==='sustainable'?'polish':'speed';
  if(JSON.stringify(selected)===JSON.stringify(auth.directives))
    return status({ok:true,changed:false},'Trade-off already selected.');
  const outcome=saveExecutiveDirectives(state,selected,plan.id,$('#ceo-version-name')?.value);
  if(outcome.ok&&outcome.changed)
    recordManagementDecision(state,{kind:'coordination-tradeoff',planId:plan.id,
      summary:'CEO prioritized '+(choice==='sustainable'?'recovery and polish':'delivery')+
        ' for '+plan.name,
      details:{choice,quality:selected.quality,workforce:selected.workforce}});
  return status(outcome,outcome.ok?
    'Priority updated. Review the plan before approval.':'');
}
function executiveWorkspace(state) {
  const plan=currentPlan(state),auth=authorizationFor(state,plan);
  const feedback=(state?.ui?.executiveError?
    '<p class="bad" role="alert" data-executive-error>' +
      esc(state.ui.executiveError)+'</p>':'')+
    (state?.ui?.executiveMessage?
      '<p class="ok" role="status">'+esc(state.ui.executiveMessage)+'</p>':'');
  if(state.ph===3 && !plan)
    return '<section class="c workspace-panel"><h3>CEO Brief</h3>' +
      featureScoreView(state,null)+'<p class="mu">Start an update in CEO Office.</p>' +
      '<button type="button" class="bt" onclick="selectTab(\'ceo\')">CEO Office</button></section>' + feedback;
  if(!auth || auth.status==='legacy')
    return '<header class="workspace-header ceo-brief-heading"><h2>CEO Brief</h2>'+
      releaseTiming(state,plan)+'</header>'+launchBriefSections(state)+
      '<section class="c workspace-panel" data-proposal-editor data-editing="false">'+
      (plan?versionField(plan,state)+proposalButton(plan):'')+
      '<p class="bad" role="alert" data-proposal-error hidden></p>'+
      featureScoreView(state,plan)+'<p class="mu">Manual planning · No approval needed.</p>' +
      (!plan ? '<button type="button" class="bt on" onclick="selectDevelopmentTab(\'releases\')">Open Release Planner</button>' : '') + '</section>' + feedback;
  const report=manualPlanningReport(state,plan);
  const managed=report.management?.sections?.some(section=>section.owner==='manager');
  const proposalFirst=managed || !!report.management?.proposal?.entries?.length;
  const body=proposalPanel(state,plan,report,proposalFirst)+
    (plan?'<div class="update-decision">'+executiveReviewControls(state,plan,report)+coordinationPanel(state,plan)+'</div>':
      coordinationPanel(state,plan)+executiveReviewControls(state,plan,report));
  return '<header class="workspace-header ceo-brief-heading"><div><h2>CEO Brief</h2>' +
    '</div>' + releaseTiming(state,plan) + '</header>' +
    feedback + launchBriefSections(state) +
    (!plan?'<div class="launch-review">'+body+'</div>':'<div class="update-review">'+body+'</div>')+remainingAssignmentView(state,plan);
}
function status(result, success) {
  runtime.S.ui ||= {};
  runtime.S.ui.executiveError = result?.ok ? '' : result?.error || 'Unable to save executive decision.';
  runtime.S.ui.executiveMessage = result?.ok ? success : '';
  R();hud();
  return result?.ok === true;
}
function readDirectives() {
  const plan=currentPlan(runtime.S);
  const previous=authorizationFor(runtime.S,plan)?.directives;
  if(!previous || !$('#ceo-strategy'))return null;
  const targets={...previous.targets};
  for(const key of Object.keys(TARGETS)) {
    const input=$('#ceo-target-'+key);
    if(input)targets[key]=Number(input.value);
  }
  if(pairedRelease(plan))targets.weapons=targets.characters;
  const result={...previous,targets,
    strategy:$('#ceo-strategy').value,quality:$('#ceo-quality')?.value,
    workforce:$('#ceo-workforce')?.value,budget:Number($('#ceo-budget')?.value)};
  if(plan && plan.updateKind!=='hotfix') {
    result.rosterExtras={characters4:!!$('#ceo-characters4')?.checked,
      weapons4:!!$('#ceo-weapons4')?.checked};
  }
  if(plan) {
    const goals={...previous.goals};
    for(const key of Object.keys(GOAL_LIMITS)) {
      const input=$('#ceo-goal-'+key);
      if(!input)continue;
      const automatic=key==='bugfix'?3:null;
      if(input.value==='auto' || Number(input.value)===automatic ||
          (GOAL_LIMITS[key]===1 && requiredGoal(plan,key)))delete goals[key];
      else goals[key]=Number(input.value);
    }
    if(Object.keys(goals).length)result.goals=goals;
    else delete result.goals;
  } else {
    const campaign=$('#ceo-launch-campaign'), stream=$('#ceo-launch-livestream');
    const limited=$('#ceo-launch-limited'),weapon=$('#ceo-launch-weapon');
    if (limited && weapon) result.launchBanners={limited:Number(limited.value),weapon:Number(weapon.value)};
    if (campaign && stream) setLaunchMarketing(result,campaign.value,stream.value);
  }
  return result;
}
function saveProposal(id,editor) {
  const state=runtime.S,plan=currentPlan(state);
  const auth=authorizationFor(state,plan);
  if(planId(plan)!==id || (editor?.dataset.revision!==undefined &&
      String(auth?.revision)!==editor.dataset.revision))
    return {ok:false,error:'This brief changed. Reopen it to see the latest proposal.'};
  const name=plan?$('#ceo-version-name')?.value:undefined;
  // Renaming an active legacy or post-production plan is metadata-only.
  // Leave the approved snapshot, scheduled week, package and QA intact.
  if(plan && (!auth || plan.status!=='draft')) {
    if(!name?.trim() || name.trim().length>80)
      return {ok:false,error:'Enter a version name of 1–80 characters.'};
    const changed=plan.name!==name.trim();
    plan.name=name.trim();
    return {ok:true,changed};
  }
  const week=plan && $('#ceo-release-week');
  return saveExecutiveDirectives(state,readDirectives(),id,name,week?Number(week.value):undefined);
}
function toggleCEOProposal(button,id=null) {
  const editor=button?.closest?.('[data-proposal-editor]');
  if(!editor || !editor.isConnected || planId(currentPlan(runtime.S))!==id)return false;
  if(editor.dataset.editing!=='false')return submitCEOManagerEdits(id,editor);
  if(runtime.speed)setSpeed(0);
  const plan=currentPlan(runtime.S);
  editor.dataset.editing=plan && plan.status!=='draft'?'name':'true';
  if(!plan){
    editor.oninput=()=>previewLaunchEdits(editor);
    previewLaunchEdits(editor);
  }else if(plan.status==='draft' && plan.executive && plan.executive.status!=='legacy'){
    let timer;
    editor.oninput=event=>{
      clearTimeout(timer);
      const refresh=()=>previewUpdateEdits(editor,plan);
      if(event.target.type==='number')timer=setTimeout(refresh,120);
      else refresh();
    };
  }
  button.textContent='Save';
  button.setAttribute('aria-pressed','true');
  button.classList.add('on');
  return true;
}
// Preview the currently visible fields. Only save/approve can update the
// proposal, its revision number or a manager order.
function previewLaunchEdits(editor) {
  const state=runtime.S,auth=authorizationFor(state);
  const panel=$('[data-ceo-approval="launch"]');
  if(state.ph!==0 || !auth || !panel || editor.dataset.editing!=='true')return;
  const directives=readDirectives();
  if(!validDirectives(directives,true))return;
  const changed=JSON.stringify(directives)!==JSON.stringify(auth.directives);
  const preview={...state,executivePlanning:{...state.executivePlanning,
    launch:{...auth,directives,status:changed && auth.status==='approved'?'revision':auth.status}}};
  panel.outerHTML=executiveReviewControls(preview,null,manualPlanningReport(preview));
}
// Never mutate a live authorization while editing. Use the same validation
// as Save, then let the normal commission preview price the proposed draft.
function previewUpdateEdits(editor,plan) {
  const state=runtime.S;
  if(!editor.isConnected || editor.dataset.editing!=='true' || currentPlan(state)!==plan)return;
  const panel=$('[data-ceo-approval="'+plan.id+'"]');
  if(!panel)return;
  const draft={...plan,executive:{...plan.executive}};
  const preview={...state,releasePlans:state.releasePlans.map(row=>row===plan?draft:row)};
  const week=$('#ceo-release-week');
  const result=saveExecutiveDirectives(preview,readDirectives(),plan.id,$('#ceo-version-name')?.value,
    week?Number(week.value):undefined);
  const warning=editor.querySelector('[data-proposal-error]');
  if(warning){warning.hidden=result.ok;warning.textContent=result.error||'';}
  if(!result.ok){
    const action=panel.querySelector('.ceo-brief-primary-action');
    if(action)action.disabled=true;
    return;
  }
  panel.outerHTML=executiveReviewControls(preview,draft,manualPlanningReport(preview,draft));
}
export function saveUpdateEdits(id){
  const editor=$('[data-ceo-directives="live"][data-editing="true"]');
  return currentPlan(runtime.S)?.id===id && (!editor || submitCEOManagerEdits(id,editor));
}
function submitCEOManagerEdits(id=null,editor=$('[data-proposal-editor]')) {
  const selector=editor?.dataset.editing==='name'?'#ceo-version-name':'input,select,textarea';
  for(const field of editor?.querySelectorAll?.(selector) || [])
    if(!field.reportValidity())return false;
  const result=saveProposal(id,editor);
  const error=editor?.querySelector?.('[data-proposal-error]');
  if(!result.ok && error) {
    error.hidden=false;
    error.textContent=result.error;
    return false;
  }
  return status(result,result.changed?'Brief saved.':'');
}
function saveCEODirectives(id=null) {
  return submitCEOManagerEdits(id);
}
export function saveLaunchEdits(){
  const editor=$('[data-ceo-directives="launch"][data-editing="true"]');
  return !editor || submitCEOManagerEdits(null,editor);
}
function requestCEORevision(id = null) {
  const result = requestExecutiveRevision(runtime.S,id);
  return status(result,'Edit the brief, then approve the plan.');
}
function approveCEOReport(id = null) {
  const state=runtime.S;
  const plan=id===null?null:(state.releasePlans||[]).find(row=>row.id===id);
  const auth=authorizationFor(state,plan);
  // A single approval action uses the visible form, not a stale saved copy.
  // Existing validation and the canonical approval still own all gates.
  const editor=$('[data-proposal-editor]');
  if (editor?.dataset.editing==='true' && auth && !submitCEOManagerEdits(id,editor))return false;
  const result = approveExecutivePlan(state,id);
  if(!result.ok)return status(result,'');
  state.ui.executiveMessage='';
  state.ui.executiveError='';
  if(plan)selectLiveTab('releases');
  else selectDevelopmentTab('releases');
  return true;
}
function requestManagerProposals(id = null) {
  const result=collectManagerProposals(runtime.S,id);
  return status(result,result.ok ?
    'Manager proposals ready for review.' : '');
}
function respondManagerAdvice(id, department, key, decision) {
  const state=runtime.S;
  const plan=id===null?null:(state.releasePlans||[]).find(row=>row.id===id);
  const auth=authorizationFor(state,plan);
  const result=auth?.managerPlan ?
    decideManagerProposal(state,id,department,key,decision==='reject'?'kept':'accepted') :
    managerTargetFeedback(state,id,department,key,decision);
  return status(result,result.ok ?
    'CEO decision recorded for this manager proposal.' : '');
}
function applyManagerAlternative(id, department, key) {
  const state=runtime.S;
  const plan=id===null?null:(state.releasePlans||[]).find(row=>row.id===id);
  const auth=authorizationFor(state,plan);
  if(!auth || id!==null && !plan)
    return status({ok:false,error:'Planning report is no longer available.'},'');
  // Prior saves may predate snapshots. Capture the current manager quote ONCE,
  // then decide against that fixed value. No further current+1 recalculation.
  if(!auth.managerPlan) {
    const collected=collectManagerProposals(state,id);
    if(!collected.ok) return status(collected,'');
  }
  const result=decideManagerProposal(state,id,department,key,'accepted');
  return status(result,result.ok ?
    'Target updated. CEO approval required.' : '');
}
function openLaunchExecutiveReview() {
  const state = runtime.S;
  if (state.ph !== 0 || !state.g || !gameConceptStatus(state).ready ||
      missing().length || !invSet() || projectCash(state) < planCost())
    return false;
  const authorization = authorizationFor(state);
  if (authorization?.status !== 'legacy' && authorization?.status !== 'approved') {
    const report = manualPlanningReport(state);
    if (!report.readyToApprove) {
      state.ui ||= {};
      state.ui.executiveError = 'Review the selected features and CEO budget before production.';
      if (typeof window !== 'undefined') window.selectDevelopmentTab('brief');
      return status({ok:false,error:state.ui.executiveError},'');
    }
    modal('Confirm launch production', executiveReportView(report, {compact:true}) +
      launchRosterEstimate(state) + launchEventEstimate(state) +
      '<p class="mu">Approval starts production and charges the selected features once.</p>',
      [['Approve & Begin Production', () => {
        // Both steps are validated before the real budget/production functions
        // are called. beginProd prevents any second commission.
        const approved = approveExecutivePlan(state);
        if (!approved.ok) return status(approved,'');
        return beginProd();
      }],['Review CEO directives',()=>{
        if (typeof window !== 'undefined') window.selectDevelopmentTab('brief');
      }]], 'design-dialog config-dialog');
    return true;
  }
  return beginProd();
}
export { toggleCEOProposal, executiveWorkspace, executiveReportView, directivesForm,
  saveCEODirectives, submitCEOManagerEdits, requestCEORevision, approveCEOReport, openLaunchExecutiveReview,
  requestManagerProposals, respondManagerAdvice, applyManagerAlternative,
  chooseCoordinationTradeoff, coordinationPanel, departmentUpdateProposalTable };
