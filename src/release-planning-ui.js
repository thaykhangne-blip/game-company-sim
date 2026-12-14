import { runtime, wk } from './state.js';
import { $, esc, $f } from './utils.js';
import { RELEASE_REWARDS } from './releases.js';
import { livestreamQuote } from './release-livestream.js';
import { videoForPlan } from './watch-model.js';
import { releasePackageEditor } from './release-package-ui.js';
import { PROMOTION_PRESETS, removePromotion } from './live-promotions.js';
import { endgameForPlan, endgameProgress, skipEndgameRotation } from './live-endgame.js';
import { reportedBugList, shortlistedBugIds, bugKey } from './live-bugfixes.js';
import { researchProductionQuote } from './research-progression.js';
import { bannerState } from './banners.js';
import { selectLiveTab } from './navigation.js';
import { unpackagedReleaseContent } from './pending-decision.js';
import {
  availableReleaseContent, previewReleaseVersion, releaseReadiness,
  saveReleasePlan as savePlan, setReleaseBannerChoice as chooseBanners, setReleaseLivestream as setStream, hasPackagedScope,
  setMajorCheckpointTarget as setCheckpointTarget, confirmMajorCheckpointPlan as confirmCheckpointPlan,
  cancelReleasePlan as cancelPlan,
  startReleaseQA as beginQA, publishReleasePlan as publishPlan
} from './release-planning.js';
import { bars, modal, mclose, R, hud } from './ui.js';
import { showReleaseResults } from './release-results-ui.js';
import { stageQualityFeedback } from './quality-ui.js';
import { authorizationFor, isExecutiveAuthorized, STRATEGIES, QUALITY_POLICIES, WORKFORCE_POLICIES, TARGETS, saveExecutiveDirectives, approveExecutivePlan, returnReleaseToCEOBrief } from './executive-planning.js';
import { releasePolish, productionWindow, gameWeek } from './update-timing.js';
import { checkpointPlanningStatus,checkpointReady,majorScopeStatus } from './release-scope.js';

const CONTENT_TYPES = { patch: 'Quality patch', event: 'Event', chapter: 'Story chapter', feature: 'Feature',
  character: 'Character', weapon: 'Weapon', improvement: 'Aspect improvement', cosmetic: 'Cosmetic', bugfix: 'Bug fix' };
const activePlan = plan => plan && !['published', 'cancelled'].includes(plan.status);
const plansOf = state => Array.isArray(state.releasePlans) ? state.releasePlans : [];
const amount = value => Number.isFinite(value) ? Math.max(0, value) : 0;
const work = value => Number(amount(value).toFixed(1));
const sameSelection = (left = [], right = []) => left.length === right.length && left.every(value => right.includes(value));
function deadlinePolishNotice(polish) {
  const shortage = Math.max(0, polish.productionWeeks - polish.leadWeeks);
  if (!shortage) return '';
  return '<div class="release-scope-overload" role="alert" data-polish-deadline-shortfall="' +
    shortage + '"><strong>⚠ Your team needs about ' + shortage +
    ' more week' + (shortage === 1 ? '' : 's') + '.</strong>' +
    '<p>Planned: ' + polish.leadWeeks + ' weeks · Estimated: ' + polish.productionWeeks +
    '. Delays reduce satisfaction.</p></div>';
}
function packagePolishNotice(polish) {
  if (!polish.scopeRangeApplies) return '';
  const count = polish.scopeCount;
  const range = polish.scopeMinimum + '–' + polish.scopeMaximum;
  if (polish.scopeShortfall) return '<div class="release-scope-overload" role="alert" data-polish-underfill="' +
    polish.scopeShortfall + '"><strong>⚠ Too little content: ' + count + ' added · aim for ' +
    range + '.</strong><p>Polish -' + polish.underfillPenalty + ' · Expected: <b>' +
    polish.score + '/100</b>.</p></div>';
  if (polish.scopeExcess && !polish.excessFeatures)
    return '<div class="release-scope-overload" role="alert" data-polish-package-overload="' +
      polish.scopeExcess + '"><strong>⚠ Too much content: ' + count + ' added · aim for ' +
      range + '.</strong><p>Polish -' + polish.scopeOverloadPenalty +
      ' · Expected: <b>' + polish.score + '/100</b>.</p></div>';
  return '<p class="mu release-package-scope-summary" data-polish-package-count="' + count +
    '">Content: ' + count + ' · target ' + range + '.</p>';
}
function polishBudgetNotice(polish) {
  if (!polish.excessFeatures) return '';
  return '<div class="release-scope-overload" role="alert" data-feature-polish-warning="' +
    polish.featureCount + '"><strong>⚠ Too many features: ' + polish.featureCount +
    ' · aim for ' + polish.featureThreshold + ' or fewer.</strong>' +
    '<p>Polish -' + polish.overloadPenalty + ' · Expected: <b>' +
    polish.score + '/100</b>. Save extra features for the next update.</p></div>';
}
let releaseModalSession = null;
let releaseModalSequence = 0;

function contentRoute(content) {
  return content.type === 'promotion' ? 'promotions' :
    content.type === 'endgame' ? 'endgame' : content.type === 'bugfix' ? 'bugfix' :
    content.itemId ? 'roster' : content.aspect ? 'improvements' :
    content.type === 'event' ? 'events' : content.type === 'cosmetic' ? 'cosmetics' : 'features';
}

// Production is grouped by discipline; navigation is shared for each group.
const PRODUCTION_GROUPS = [
  { id: 'features', label: 'Features' },
  { id: 'roster', label: 'Characters & Weapons' },
  { id: 'improvements', label: 'Improvements' },
  { id: 'cosmetics', label: 'Cosmetics' },
  { id: 'events', label: 'Events' },
  { id: 'bugfix', label: 'Bug Fixing' },
  { id: 'promotions', label: 'Promotions' },
  { id: 'endgame', label: 'End-game' }
];

function contentSummary(content, key = '') {
  if (content.type === 'promotion') return '<div class="release-plan-item" data-release-package-promotion="' +
    content.id + '"><div class="release-plan-item-heading"><b>' + esc(content.name) +
    '</b><span class="ok">Scheduled</span></div><small>' + esc(content.details) +
    ' · Included in this version</small></div>';
  const complete = content.ready === true;
  return '<div class="release-plan-item"' +
    (content.type === 'bugfix' ? ' data-release-bug-progress="' + content.id + '"' : '') +
    '><div class="release-plan-item-heading"><b>' + esc(content.name || content.key) + '</b><span class="' +
    (complete ? 'ok' : 'mu') + '">' + (complete ? 'Production complete' : work(content.prog) + ' / ' + work(content.need) + ' work points') + '</span></div>' +
    bars(complete ? 1 : content.prog, complete ? 1 : content.need, key) + '<small>' + esc(CONTENT_TYPES[content.type] || 'Content') +
    (complete ? ' · held for publication' : content.remaining <= 1e-8 ?
      ' · Finalizing production QA' : ' · ' + work(content.remaining) + ' work points remain') + '</small>' +
    '</div>';
}

function productionGroups(content, planId) {
  if (!content.length) return '';
  const byArea = new Map(PRODUCTION_GROUPS.map(group => [group.id, []]));
  for (const item of content) byArea.get(contentRoute(item)).push(item);
  return PRODUCTION_GROUPS.filter(group => byArea.get(group.id).length).map(group => {
    const items = byArea.get(group.id);
    const ready = items.filter(item => item.ready === true).length;
    const remaining = items.reduce((sum,item) => sum + Math.max(0, item.remaining || 0), 0);
    return '<section class="release-production-group" data-release-production-group="' + group.id + '">' +
      '<header class="release-production-group-header">' +
      '<div class="release-production-group-heading"><h4>' + esc(group.label) + '</h4>' +
      '<small>' + ready + ' / ' + items.length + ' ready · ' + work(remaining) +
      ' work points remain</small></div>' +
      (ready < items.length ?
        '<button type="button" class="bt release-production-open" onclick="selectLiveTab(\'' +
        group.id + '\')">Open production</button>' :
        '<span class="ok release-production-complete">✓ All ready</span>') + '</header>' +
      '<div class="release-production-group-items">' +
      items.map(item => contentSummary(item, 'release-plan:' + planId + ':' + item.key)).join('') +
      '</div></section>';
  }).join('');
}

// CEO authorization is the release blueprint. It populates the planner as
// approved target quantities, while actual content remains commissioned through
// each production subtab. Never fabricate jobs or spend cash at approval.
function approvedBlueprint(state,plan) {
  const auth=authorizationFor(state,plan);
  if (!auth || ['legacy','draft'].includes(auth.status)) return '';
  const directives=auth.directives;
  const premiere=videoForPlan(state,plan.id);
  const editable=plan.status==='draft' && auth.status==='approved';
  const packageItems=(plan.contentKeys||[]).map(key=>({
    key,content:(state.updates||[]).find(item=>'u:'+item.id===key),
    roster:(state.items||[]).find(item=>'r:'+item.id===key)
  }));
  const counts={features:0,patches:0,characters:0,weapons:0,events:0,improvements:0};
  for(const item of packageItems) {
    const type=item.content?.type;
    if(type==='feature') counts.features++;
    else if(type==='patch') counts.patches++;
    else if(type==='event') counts.events++;
    else if(type==='improvement') counts.improvements++;
    else if(item.roster?.t?.endsWith('c')) counts.characters++;
    else if(item.roster?.t?.endsWith('w')) counts.weapons++;
    else if(item.key.startsWith('improvement:')) counts.improvements++;
  }
  const targetRows=Object.entries(TARGETS).filter(([key])=>
    plan.updateKind!=='hotfix'||key==='patches').map(([key,rule])=>
    '<div class="release-blueprint-target"><span>'+esc(rule.label)+'</span>'+
    '<strong>'+directives.targets[key]+'</strong>'+
    '<small class="mu">'+counts[key]+' / '+directives.targets[key]+' in package</small></div>').join('');
  const select=(id,label,choices,value)=>
    '<label class="config-field"><span>'+esc(label)+'</span><select id="bp-'+id+'">'+
    Object.entries(choices).map(([key,name])=>'<option value="'+esc(key)+'"'+
      (key===value?' selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label>';
  const form='<div class="release-blueprint-editor" data-release-blueprint-editor="'+plan.id+'">'+
    '<div class="ceo-brief-core-fields">'+
    select('strategy','Strategy',STRATEGIES,directives.strategy)+
    select('quality','Quality',QUALITY_POLICIES,directives.quality)+
    select('workforce','Workload',WORKFORCE_POLICIES,directives.workforce)+
    '<label class="config-field"><span>Maximum planning budget ($)</span>'+
    '<input type="number" min="1" max="1000000000" step="1" id="bp-budget" value="'+directives.budget+'"></label></div>'+
    '<h4>Content targets</h4><div class="ceo-brief-target-grid">'+
    Object.entries(TARGETS).filter(([key])=>plan.updateKind!=='hotfix'||key==='patches')
    .map(([key,rule])=>'<label class="config-field"><span>'+esc(rule.label)+'</span>'+
    '<input id="bp-target-'+key+'" type="number" min="0" max="'+rule.max+
    '" step="1" value="'+directives.targets[key]+'"></label>').join('')+
    '</div><label class="config-field release-blueprint-notes"><span>Department instructions</span>'+
    '<textarea id="bp-notes" maxlength="240" rows="3">'+esc(directives.notes)+'</textarea></label>'+
    '<div class="workspace-actions"><button class="bt on" type="button" onclick="saveReleaseBlueprint('+plan.id+')">'+
    'Save planning changes</button></div></div>';
  return '<section class="release-blueprint config-frame" data-release-blueprint="'+plan.id+'">'+
    '<div class="workspace-header"><div><b>Approved production plan</b>'+
    '<p class="mu">Approved targets and manager-commissioned projects appear here. The CEO can oversee progress or complete any unassigned scope manually.</p></div>'+
    '<span class="'+(auth.status==='approved'?'ok':'bad')+'">'+
    (auth.status==='approved'?'CEO approved':'Reapproval required')+'</span></div>'+
    '<div class="release-blueprint-policies"><span><b>Strategy</b> '+esc(STRATEGIES[directives.strategy])+'</span>'+
    '<span><b>Quality</b> '+esc(QUALITY_POLICIES[directives.quality])+'</span>'+
    '<span><b>Workload</b> '+esc(WORKFORCE_POLICIES[directives.workforce])+'</span>'+
    '<span><b>Budget</b> '+$f(directives.budget)+'</span></div>'+
    '<div class="release-blueprint-targets">'+targetRows+'</div>'+
    (plan.delegatedScope ? '<p class="mu" data-delegated-production-summary>'+
      'Managers commissioned '+Object.values(plan.delegatedScope.counts||{}).reduce((sum,count)=>sum+count,0)+
      ' planned items · '+$f(plan.delegatedScope.spent||0)+' production investment.</p>'+
      ((plan.delegatedScope.gaps||[]).length ?
        '<p class="bad" role="status" data-delegated-scope-gaps>'+
        'Remaining assignments: '+esc(plan.delegatedScope.gaps.join(' · '))+
        '</p>':''):'')+
    (premiere?'<p class="mu" data-automatic-livestream>'+
      'Watch premiere scheduled · Week '+(Math.floor(premiere.day/7)+1)+
      ', day '+(premiere.day%7+1)+' · '+esc(premiere.title)+
      ' <button type="button" class="bt" onclick="selectSocialTab(\'watch\')">Open Watch</button></p>':'')+
    (directives.notes?'<p class="mu">'+esc(directives.notes)+'</p>':'')+
    (editable?'<details class="ceo-brief-expand release-blueprint-edit"><summary>Edit production plan</summary>'+
      '<p class="mu">Changes made here are CEO-authorized and update the production targets. Existing QA and production safeguards still apply.</p>'+
      form+'</details>':'')+'</section>';
}
function saveReleaseBlueprint(id) {
  const state=runtime.S;
  const plan=plansOf(state).find(row=>row.id===id&&row.status==='draft');
  const auth=plan&&authorizationFor(state,plan);
  if(!plan||auth?.status!=='approved')
    return planFeedback({ok:false,error:'Only an approved draft may be edited here. Review CEO Brief if authorization is pending.'},'');
  const targets=Object.fromEntries(Object.keys(TARGETS).map(key=>[
    key,plan.updateKind==='hotfix'&&key!=='patches'?0:
      Number($('#bp-target-'+key)?.value)
  ]));
  const data={strategy:$('#bp-strategy')?.value,quality:$('#bp-quality')?.value,
    workforce:$('#bp-workforce')?.value,budget:Number($('#bp-budget')?.value),
    notes:$('#bp-notes')?.value||'',targets};
  if(JSON.stringify(data)===JSON.stringify(auth.directives))
    return planFeedback({ok:true},'No production planning changes.');
  const saved=saveExecutiveDirectives(state,data,id);
  if(!saved.ok)return planFeedback(saved,'');
  const approved=approveExecutivePlan(state,id);
  return planFeedback(approved,approved.ok?
    'Planning changes approved and applied to Release Planner.':'');
}

function planCard(plan) {
  const state = runtime.S, readiness = releaseReadiness(state, plan), qa = readiness.qa || { status: 'idle', need: 0, prog: 0 };
  const content = readiness.content || [], missing = readiness.missing || [];
  const issues = reportedBugList(state);
  const bugContent = (readiness.bugIds || []).map(id => {
    const report = issues.find(issue => issue.id === id);
    const job = state.jobs?.[bugKey(id)];
    const need = Math.max(0, job?.need || report?.work || 0);
    const prog = Math.min(need, Math.max(0, job?.prog || 0));
    return { type:'bugfix', id, key:'bugfix:' + id,
      name:report?.title || 'Unavailable report #' + id,
      need, prog, remaining:Math.max(0,need-prog),
      ready:!!job && job.need > 0 && job.prog >= job.need };
  });
  const promotionContent = (state.livePromotions || []).filter(promo => promo.planId === plan.id)
    .map(promo => {
      const preset = PROMOTION_PRESETS.find(item => item.id === promo.presetId);
      const pack = state.economyPacks?.packs?.find(item => item.id === promo.packId);
      return { type: 'promotion', id: promo.id, key: 'promotion:' + promo.id,
        name: preset?.name || 'Promotion', ready: true, remaining: 0,
        details: (pack?.name || 'All players') + ' · Week ' + promo.startWeek };
    });
  const rotation = readiness.endgame?.rotation;
  const endgameJob = readiness.endgame?.job;
  const endgameContent = rotation ? [{ type: 'endgame', key: 'endgame:' + rotation.id,
    name: rotation.name, ready: readiness.endgameReady,
    need: endgameJob?.need || 0, prog: endgameJob?.prog || 0,
    remaining: Math.max(0,(endgameJob?.need || 0)-(endgameJob?.prog || 0)) }] : [];
  const packageContent = [...content,...bugContent,...promotionContent,...endgameContent];
  const canQA = readiness.contentReady &&
    isExecutiveAuthorized(state, plan) && !readiness.qaPassed && qa.status !== 'running';
  const packageEmpty=!hasPackagedScope(plan);
  const executive = authorizationFor(state, plan);
  const needsApproval = executive && !isExecutiveAuthorized(state, plan);
  const unpackaged = unpackagedReleaseContent(state, plan);
  const scheduled = Number.isSafeInteger(plan.targetWeek) && plan.targetWeek > 0;
  const stream = livestreamQuote(state, plan.livestream === true);
  const delayed = (plan.delayCount || 0) > 0;
  const canPublish = !delayed && readiness.ready && readiness.due && scheduled && (!stream.enabled || state.cash >= stream.cost);
  const plannedVersion = plan.status === 'published' ? plan.version : previewReleaseVersion(state, plan.contentKeys, plan.updateKind, plan.versionBump);
  const polish = releasePolish(state, plan);
  const label = !readiness.planningReady ? 'Choose content' : packageEmpty ? 'Choose package content' : qa.status === 'running' ? 'Release QA' : readiness.qaPassed ? !readiness.bannersReady || !readiness.eventsReady ? 'Finish release setup' : !scheduled ? 'QA passed' :
    plan.autoPublish === true ? 'Auto-release queued' : !readiness.due ? 'Scheduled' : 'Ready to publish' :
    readiness.contentReady ? 'Ready for QA' : 'In development';
  const statusClass = readiness.qaPassed ? scheduled && !readiness.due ? 'is-scheduled' : 'is-ready' : '';
  const banners = (Array.isArray(state.bans) ? state.bans : []).filter(banner => plan.bannerIds?.includes(banner.id));
  return '<article class="c release-plan-card"><div class="workspace-header"><div><h3>' + esc(plan.name) + '</h3><p class="mu">Update #' + plan.id +
    ' · v' + esc(plannedVersion) + (plan.updateKind ? ' · ' + (plan.updateKind === 'hotfix' ? 'Small hotfix' : 'Major update') : '') + '</p></div><span class="release-plan-status ' + statusClass + '">' + label + '</span></div>' +
    (executive ? '<section class="config-frame" data-release-executive="' + plan.id + '">' +
      '<div class="workspace-header"><b>Executive production approval</b>' +
      '<span class="' + (needsApproval ? 'bad' : 'ok') + '">' +
      (needsApproval ? 'CEO decision required' : 'Approved') + '</span></div>' +
      '<button type="button" class="bt ' + (needsApproval ? 'on' : '') + '" ' +
      'onclick="selectLiveTab(\'brief\')">' +
      (needsApproval ? 'Review & approve plan' : 'Review approved directives') +
      '</button>' +
      (needsApproval ? '<p class="mu">Complete the CEO production brief before commissioning. ' +
        'After scope amendments, approve the revised report to resume time.</p>' : '') +
      '</section>' : '') +
    approvedBlueprint(state,plan) +
    '<div class="release-plan-meta"><span>' + packageContent.filter(item => item.ready).length + ' / ' + packageContent.length + ' ready</span><span>' +
    work(readiness.remaining) + ' work points left</span><span>' + (scheduled ?
      'Release week ' + plan.targetWeek + (plan.autoPublish === true ? ' · Automatic' : ' · Manual') :
      'Release week not set') + '</span></div>' +
    (plan.delayCount ? '<p class="bad" role="status" data-release-delay-count="' + plan.delayCount +
      '">Production extended ' + plan.delayCount + ' time' + (plan.delayCount===1?'':'s') +
      ' · Original Week ' + plan.originalTargetWeek + ' · Current Week ' + plan.targetWeek +
      ' · -' + (plan.delayPenaltyTotal || 0) + ' satisfaction from delays. ' +
      'Automatic publication is locked to Week ' + plan.targetWeek + ' after final Release QA and event/banner setup.</p>' : '') +
    '<div class="release-plan-polish" data-release-polish-score="' + polish.score + '">' +
      '<span>Projected Polish <strong>' + polish.score + '/100</strong></span>' +
      '<small>Recommended: ' + polish.recommendedWeeks + ' weeks · ' +
      (polish.satisfaction >= 0 ? '+' : '') + polish.satisfaction.toFixed(2) + ' satisfaction · ' +
      (polish.salesMultiplier >= 1 ? '+' : '') + Math.round((polish.salesMultiplier - 1) * 100) + '% sales</small>' +
      (polish.initialScore !== null ? '<small>At creation: ' + polish.initialScore +
        '/100' + (polish.score < polish.initialScore ? ' · down ' +
          (polish.initialScore - polish.score) + ' points' : '') + '</small>' : '') +
      '<small>QA team bonus: +' + (polish.qaBonus || 0) +
        ' Polish · Recruit and train Testers in HR to improve release quality.</small>' +
      '<small data-polish-research-bonus="' + polish.researchBonus +
        '">Research bonus: +' + polish.researchBonus + ' Polish · Level ' +
        polish.researchLevel + '/4</small>' +
    '</div>' + packagePolishNotice(polish) + polishBudgetNotice(polish) + deadlinePolishNotice(polish) +
    bars(readiness.prog, readiness.need, 'release-plan:' + plan.id + ':content') +
    (plan.notes ? '<p class="release-plan-notes">' + esc(plan.notes) + '</p>' : '') +
    '<div class="release-plan-content-list" aria-label="Release production by category">' +
    productionGroups(packageContent,plan.id) +
    '</div>' +
    (missing.length ? '<p class="bad">Unavailable content: ' + missing.map(entry => esc(typeof entry === 'string' ? entry : entry.name || entry.key)).join(', ') +
      '. Choose other content.</p>' : '') +
    (banners.length ? '<p class="mu"><b>Linked banners:</b> ' + banners.map(banner => esc(banner.name || 'Banner #' + banner.id)).join(' · ') +
      '.</p>' : '') +
    '<section class="release-plan-qa" data-release-plan-qa="' + plan.id + '"><div class="release-plan-item-heading"><b>Release QA' +
    (readiness.contentReady && !readiness.qaPassed && qa.status === 'idle' ? ' <span class="pending-design-mark" aria-label="QA approval pending">!</span>' : '') +
    '</b><span class="' + (readiness.qaPassed ? 'ok' : 'mu') + '">' +
    (readiness.qaPassed ? 'Passed' : qa.status === 'running' ? 'In progress' : 'Not started') + '</span></div>' +
    (qa.status === 'running' || readiness.qaPassed ? bars(readiness.qaPassed ? 1 : qa.prog, readiness.qaPassed ? 1 : qa.need, 'release-plan:' + plan.id + ':qa') : '') +
    stageQualityFeedback(state.jobs['releaseqa:' + plan.id] || (plan.qa?.quality ? { qualityManaged: true, qualityTest: plan.qa.quality } : null), -1) +
    (!readiness.qaPassed && qa.status !== 'running' ? '<button class="bt" onclick="startReleasePlanQA(' + plan.id + ')"' + (canQA ? '' : ' disabled') + '>Start release QA</button>' : '') +
    (qa.status === 'running' && !state.st?.eng ? '<p class="bad">Hire engineers in Overview to progress release QA.</p>' : '') + '</section>' +
    (readiness.qaPassed ?
      '<section class="release-plan-setup" aria-label="Post-QA release setup">' +
      '<h4>Release setup ' + '' + ' <span class="ok">· QA passed</span></h4>' +
      (plan.updateKind === 'hotfix' ? '<p class="mu">No banner required.</p>' :
      '<div class="release-banner-task" data-required-banner-setup="' + plan.id + '">' +
      '<p class="' + (readiness.bannersReady ? 'ok' : 'bad') + '"><b>' +
      (readiness.bannersReady ? '✓ Banner lineup complete' : '! Banner lineup required') +
      '</b> · ' + banners.length + ' linked</p>' +
      '<button type="button" class="bt on" onclick="selectLiveTab(\'banners\')">' +
      (readiness.bannersReady ? 'Review Banners' : 'Open Banners') + '</button></div>') +
      (readiness.eventSchedule?.count ?
        '<section class="release-event-setup" data-release-event-setup="' + plan.id + '">' +
        '<div class="release-plan-item-heading"><b>Schedule packaged events' +
        (!readiness.eventsReady ? ' <span class="pending-design-mark" aria-label="Event scheduling required">!</span>' : '') +
        '</b><span class="' + (readiness.eventsReady ? 'ok' : 'bad') + '">' +
        readiness.eventSchedule.scheduled + ' / ' + readiness.eventSchedule.count + ' scheduled</span></div>' +
        '' +
        '<button type="button" class="bt ' + (readiness.eventsReady ? '' : 'on') +
        '" onclick="selectLiveTab(\'events\')">Open Events calendar</button></section>' : '') +
      '<div class="release-plan-actions">' +
      // New updates already chose their release date at creation.
      // Keep the scheduling control only for legacy, undated plans.
      (!plan.minimumReleaseWeek ? '<button class="bt" onclick="openReleaseSchedule(' + plan.id +
        ')">' + (scheduled ? 'Change release week' : 'Choose release week') + '</button>' : '') +
      (plan.updateKind === 'hotfix' ? '' : '<div class="release-livestream-summary">' +
      '<b>Developer livestream</b><span>' +
      (stream.enabled ? 'Included · ' + $f(stream.cost) + ' on publication · +' + stream.hype + ' hype' :
        'Not included') +
      ' · Configure in Edit package</span></div>') + '</div>' +
      (stream.enabled && state.cash < stream.cost ?
        '<p class="bad">Insufficient livestream funds.</p>' : '') +
      (plan.autoPublishError ? '<p class="bad" role="alert">Auto-release waiting: ' + esc(plan.autoPublishError) + '</p>' : '') +
      '</section>' :
      // Do not ask for a date again in pre-QA for already scheduled updates.
      (plan.minimumReleaseWeek ? '' :
        '<section class="release-plan-setup is-locked"><h4>Release setup <span class="mu">· Locked</span></h4>' +
        '<button class="bt" type="button" disabled>Choose release week</button></section>')) +
    '<div class="release-plan-actions"><button class="bt" onclick="openReleasePlanEditor(' + plan.id + ')"' +
    (!readiness.planningReady ? ' disabled' : '') + '>Edit package' +
    (readiness.planningReady && (packageEmpty ||
      readiness.majorScope?.required && !readiness.scopeReady) ?
      ' <span class="pending-design-mark" aria-label="Release package needs content">!</span>' : '')+
    '</button>' +
    (delayed ? '<span class="release-auto-locked" role="status">Auto-release · Week ' + plan.targetWeek + '</span>' :
      '<button class="bt on" onclick="publishReleasePlanNow(' + plan.id + ')"' +
      (canPublish ? '' : ' disabled') + '>Publish release</button>') +
    (executive && plan.status==='draft' ?
      '<button class="bt" data-return-ceo-brief="'+plan.id+'" onclick="reopenReleaseCEOBrief(' +
      plan.id + ')">Cancel approval · Back to CEO Brief</button>' : '') +
    '<button class="bt" onclick="cancelReleasePlanDraft(' + plan.id + ')">Discard update entirely · keep work</button></div>' +
    '</article>';
}

function releasePlannerScreen() {
  const state = runtime.S;
  if (!state.g || state.ph !== 3) return '<section class="c release-planner empty-state"><h3>Release planning opens after launch</h3></section>';
  const plans = plansOf(state), active = plans.filter(activePlan),
    published = plans.filter(plan => plan.status === 'published').slice().reverse();
  return '<section class="release-planner">' +
    // Keep actionable feedback without retaining the redundant summary card.
    (state.ui?.releasePlanError ?
      '<p class="bad release-plan-message" role="alert">' + esc(state.ui.releasePlanError) + '</p>' : '') +
    (state.ui?.releasePlanMessage ?
      '<p class="ok release-plan-message" role="status">' + esc(state.ui.releasePlanMessage) + '</p>' : '') +
    (active.length ? '<div class="release-plan-grid">' + active.map(planCard).join('') + '</div>' : '<div class="c empty-state"><h3>No active update</h3><p class="mu">Create an update from CEO Office to open its own project workspace.</p><button class="bt on" onclick="selectTab(\'ceo\')">Go to CEO Office</button></div>') +
    (published.length ? '<div class="release-history-shortcut">' +
      '<span class="mu">' + published.length + ' previously published version' +
      (published.length === 1 ? '' : 's') + ' · full notes and ratings live in the App Store</span>' +
      '<button type="button" class="bt" onclick="openStoreVersionHistory()">App Store version history</button>' +
      '</div>' : '') + '</section>';
}

function planFeedback(result, successMessage) {
  runtime.S.ui ||= {};
  runtime.S.ui.releasePlanError = result?.ok ? '' : result?.error || 'This release action could not be completed.';
  runtime.S.ui.releasePlanMessage = result?.ok ? successMessage : '';
  R(); hud();
  return result?.ok === true;
}

function modalError(message) {
  const error = $('#release-plan-error');
  if (error) error.textContent = message;
  return false;
}

function currentSession(mode, token, submitting = false) {
  const session = releaseModalSession;
  if (!session || session.mode !== mode || session.state !== runtime.S || runtime.MB[0] !== session.submit ||
      (!runtime.modalOpen && !(submitting && session.submitting)) || (token !== undefined && String(token) !== session.token) ||
      (session.plan && (!plansOf(runtime.S).includes(session.plan) || !activePlan(session.plan)))) return null;
  const form = $('#' + (mode === 'plan' ? 'release-plan-editor' : 'release-schedule-editor'));
  return form?.dataset?.releaseSession === session.token ? session : null;
}

function makeSession(mode, plan) {
  const session = { mode, state: runtime.S, plan, token: String(++releaseModalSequence), submitting: false, submit: null };
  session.submit = () => {
    if (releaseModalSession !== session) return;
    session.submitting = true;
    try { return mode === 'plan' ? saveReleasePlanEditor() : saveReleaseSchedule(); }
    finally { session.submitting = false; }
  };
  releaseModalSession = session;
  return session;
}

function editablePlan(id) {
  if (runtime.S.ph !== 3 || !runtime.S.g) return { ok: false, error: 'Release planning opens after launch.' };
  const plan = id == null ? null : Number.isSafeInteger(id) ? plansOf(runtime.S).find(entry => entry.id === id) : null;
  if (id != null && !plan) return { ok: false, error: 'This release plan is no longer available.' };
  if (plan && !activePlan(plan)) return { ok: false, error: 'Published and canceled release plans are locked.' };
  return { ok: true, plan };
}

function readPlanDraft(session) {
  const name = $('#rp-name')?.value, notes = $('#rp-notes')?.value;
  if (typeof name !== 'string' || typeof notes !== 'string') return null;
  return { name, notes, livestream: session.plan?.updateKind === 'hotfix' ? false :
    $('#rp-livestream')?.checked === true,
    contentKeys: session.content.filter((_, index) => $('#rp-content-' + index)?.checked)
      .map(content => content.key),
    bugFixIds: session.bugs.filter((_, index) => $('#rp-bug-' + index)?.checked)
      .map(issue => issue.id),
    promotionIds: (session.promotions || []).filter((_, index) =>
      $('#rp-promotion-' + index)?.checked === true).map(item => item.id),
    includeEndgame: session.rotation ? $('#rp-endgame')?.checked === true : false };
}

function openReleasePlanEditor(id, selectedKey) {
  const checked = editablePlan(id);
  if (!checked.ok) return planFeedback(checked, '');
  if (checked.plan && !checkpointReady(checked.plan))
    return planFeedback({ok:false,error:'Confirm your major update plan before editing its contents.'},'');
  const state = runtime.S, plan = checked.plan, session = makeSession('plan', plan);
  const candidates = availableReleaseContent(state).filter(content =>
    plan?.updateKind !== 'hotfix' || content.type === 'patch');
  const selected = plan?.contentKeys || (typeof selectedKey === 'string' &&
    candidates.some(content => content.key === selectedKey) ? [selectedKey] : []);
  session.content = [...candidates, ...selected.filter(key => !candidates.some(content => content.key === key)).map(key =>
    ({ key, name: key, type: 'missing', ready: false, remaining: 0, need: 0, prog: 0, reservedBy: plan.id, missing: true }))];
  const selectedBugs = plan?.bugFixIds || [];
  const shortlist = new Set([...shortlistedBugIds(state),...selectedBugs]);
  const reported = reportedBugList(state);
  session.bugs = [...reported.filter(issue => issue.observed && shortlist.has(issue.id)),
    ...selectedBugs.filter(id => !reported.some(issue => issue.id === id && issue.observed))
      .map(id => ({ id, title: 'Issue #' + id, priority: 'Unavailable', severity: 0,
        reports: 0, work: 0, progress: 0, missing: true }))];
  session.promotions = (state.livePromotions || []).filter(promotion => promotion.planId === plan?.id);
  session.shopPacks = plan ? (state.economyPacks?.packs || []).filter(pack =>
    pack.source === 'live' && pack.createdPlanId === plan.id && pack.enabled !== false) : [];
  session.rotation = plan ? endgameForPlan(state, plan) : null;
  const refresh = 'refreshReleasePlanEditor(\'' + session.token + '\')';
  const contentOptions = session.content.map((content, index) => {
    const reserved = content.reservedBy != null && content.reservedBy !== plan?.id;
    const owner = reserved ? plansOf(state).find(entry => entry.id === content.reservedBy) : null;
    return '<label class="release-selection-option" for="rp-content-' + index + '"><input id="rp-content-' + index + '" type="checkbox"' +
      (selected.includes(content.key) ? ' checked' : '') + (reserved ? ' disabled' : '') + ' onchange="' + refresh + '"><span><b>' + esc(content.name) +
      '</b><span class="release-selection-meta"><span>' + esc(CONTENT_TYPES[content.type] || 'Unavailable content') + '</span><span>' +
      (content.missing ? 'Remove this missing selection' : content.ready ? 'Production complete' :
        content.remaining <= 1e-8 ? 'Finalizing production QA' : work(content.remaining) + ' work points remain') + '</span></span>' +
      (reserved ? '<small>Reserved by ' + esc(owner?.name || 'another release plan') + '.</small>' : '') + '</span></label>';
  }).join('');
  const bugOptions = session.bugs.map((issue, index) =>
    '<label class="release-selection-option" for="rp-bug-' + index + '">' +
      '<input id="rp-bug-' + index + '" type="checkbox"' +
      (selectedBugs.includes(issue.id) ? ' checked' : '') +
      ' onchange="' + refresh + '"><span><b>' + esc(issue.title) + '</b>' +
      '<span class="release-selection-meta"><span>' + esc(issue.priority) +
      (issue.missing ? '' : ' · ' + issue.reports + ' player reports') + '</span>' +
      '<span>' + (issue.missing ? 'Remove unavailable issue from package' :
        work(issue.progress) + ' / ' + work(issue.work) + ' Engineering work points') +
      '</span></span></span></label>').join('');
  const promotionOptions = session.promotions.map((promotion, index) => {
    const preset = PROMOTION_PRESETS.find(item => item.id === promotion.presetId);
    const pack = state.economyPacks?.packs?.find(item => item.id === promotion.packId);
    return '<label class="release-selection-option" for="rp-promotion-' + index + '">' +
      '<input id="rp-promotion-' + index + '" type="checkbox" checked onchange="' + refresh + '">' +
      '<span><b>' + esc(preset?.name || 'Promotion') + '</b><span class="release-selection-meta">' +
      '<span>' + esc(pack?.name || 'All players') + '</span><span>Week ' + promotion.startWeek +
      ' · Scheduled, budget ' + $f(promotion.cost) + '</span></span></span></label>';
  }).join('');
  const newPackOptions = session.shopPacks.map(pack =>
    '<div class="release-selection-option" data-release-package-shop-pack="' + esc(pack.id) +
    '"><span class="release-package-pack-icon">🎁</span><span><b>' + esc(pack.name) +
    '</b><span class="release-selection-meta"><span>New shop pack</span>' +
    '<span>Included automatically · Edit in Promotion</span></span></span></div>').join('');
  const rotationEditable = plan?.status === 'draft' && plan?.qa?.status === 'idle';
  const endgameOption = session.rotation ? '<label class="release-selection-option" for="rp-endgame">' +
    '<input id="rp-endgame" type="checkbox" checked' + (rotationEditable ? '' : ' disabled') +
    ' onchange="' + refresh + '"><span><b>' + esc(session.rotation.name) +
    '</b><span class="release-selection-meta"><span>End-game rotation</span><span>' +
    Math.round(endgameProgress(state, plan).percent) + '% produced' +
    (rotationEditable ? '' : ' · Locked after QA begins') +
    '</span></span></span></label>' : '';
  const body = releasePackageEditor({
    plan, token: session.token, refresh, contentOptions, bugOptions,
    promotionOptions: promotionOptions + newPackOptions, endgameOption,
    version: previewReleaseVersion(state, selected, plan?.updateKind, plan?.versionBump),
    livestreamCost: $f(livestreamQuote(state, true).cost)
  });
  modal(plan ? 'Edit release plan' : 'Draft a release', body, [['Save draft', session.submit], ['Cancel', () => {
    if (releaseModalSession === session) releaseModalSession = null;
  }]], 'design-dialog config-dialog');
  refreshReleasePlanEditor(session.token);
  return true;
}

function refreshReleasePlanEditor(token) {
  const session = currentSession('plan', token);
  if (!session) return false;
  const draft = readPlanDraft(session);
  if (!draft) return false;
  const selected = session.content.filter(content => draft.contentKeys.includes(content.key));
  const chosenBugs = session.bugs.filter(issue => draft.bugFixIds.includes(issue.id));
  const chosenPromotions = (session.promotions || []).filter(item => draft.promotionIds.includes(item.id));
  const chosenPromotionCount = chosenPromotions.length + (session.shopPacks || []).length;
  const chosenEndgame = !!session.rotation && draft.includeEndgame;
  const rotationJob = chosenEndgame ? endgameProgress(runtime.S, session.plan).job : null;
  const remaining = selected.reduce((sum, content) => sum + amount(content.remaining), 0) +
    chosenBugs.reduce((sum, issue) => sum + Math.max(0, amount(issue.work) - amount(issue.progress)), 0) +
    (rotationJob ? Math.max(0, amount(rotationJob.need) - amount(rotationJob.prog)) : 0);
  const rewards = selected.reduce((sum, content) => sum + (RELEASE_REWARDS[content.type] || 0), 0) +
    Math.min(20, chosenBugs.length * 4);
  const qaReset = !!session.plan && (!sameSelection(draft.contentKeys, session.plan.contentKeys) ||
    !sameSelection(draft.bugFixIds, session.plan.bugFixIds || []));
  const qaNeed = session.plan && !qaReset && !(session.rotation && !chosenEndgame) ?
    releaseReadiness(runtime.S, session.plan).qa.need :
    researchProductionQuote(runtime.S, 'release-qa', 0, 8 + 2 * (selected.length + chosenBugs.length) +
      (chosenEndgame ? 4 : 0)).need;
  // Forecast the exact workload that saveReleasePlan would snapshot, without
  // mutating the existing plan or changing its original release date.
  const prospective = { ...(session.plan || { updateKind: 'major', createdWeek: gameWeek(runtime.S) }),
    contentKeys: [...draft.contentKeys], bugFixIds: [...draft.bugFixIds] };
  if (!chosenEndgame) delete prospective.endgameRotationId;
  if (qaReset && prospective.updateKind)
    prospective.polishWorkWeeks = productionWindow(runtime.S, prospective.updateKind, prospective).weeks;
  const polish = releasePolish(runtime.S, prospective);
  // Preview the package after optional commercial selections are removed.
  // The real model is untouched until Save draft is confirmed.
  const previewState = { ...runtime.S,
    livePromotions: (runtime.S.livePromotions || []).filter(item =>
      item.planId !== session.plan?.id || draft.promotionIds.includes(item.id)) };
  const majorPackage = majorScopeStatus(previewState, prospective, draft.contentKeys);
  const version = previewReleaseVersion(runtime.S, draft.contentKeys, session.plan?.updateKind, session.plan?.versionBump);
  const numberLabel = $('#rp-auto-version');
  if (numberLabel) numberLabel.textContent = 'v' + version;
  const preview = $('#release-plan-preview');
  if (preview) preview.innerHTML = '<h3>Release package · v' + esc(version) + '</h3><div class="design-quote-metrics"><div><span>Content ready</span><strong>' + selected.filter(content => content.ready).length +
    ' / ' + selected.length + '</strong></div><div><span>Production remaining</span><strong>' + work(remaining) + ' pts</strong></div><div><span>Release QA</span><strong>' +
    work(qaNeed) + ' pts</strong></div><div><span>Research on publication</span><strong>+' + rewards + ' RP</strong></div>' +
    '<div><span>Bug fixes</span><strong>' + chosenBugs.length + ' selected</strong></div>' +
    '<div><span>Promotions</span><strong>' + chosenPromotionCount + ' included</strong></div>' +
    '<div><span>End-game</span><strong>' + (chosenEndgame ?
      Math.round(endgameProgress(runtime.S, session.plan).percent) + '% complete' : 'Not included') +
      '</strong></div>' +
    '<div><span>Projected Polish</span><strong>' + polish.score + '/100</strong></div>' +
    '<div><span>Research Polish</span><strong>+' + polish.researchBonus + ' · Level ' +
      polish.researchLevel + '/4</strong></div>' +
    '<div><span>Livestream</span><strong>' + (draft.livestream ? 'Yes · '+$f(livestreamQuote(runtime.S,true).cost) : 'No') + '</strong></div></div>' +
    '<p class="mu" data-feature-polish-budget="' + polish.featureCount + '">New features: ' +
    polish.featureCount + ' · Aim for ' + polish.featureThreshold + ' or fewer.' +
    (polish.atFeatureThreshold ? ' One more will lower Polish.' : '') + '</p>' +
    packagePolishNotice(polish) + polishBudgetNotice(polish) + deadlinePolishNotice(polish) +
    (majorPackage.required && majorPackage.missing.length ?
      '<p class="mu" data-major-package-preview="true">Package gaps: ' +
        majorPackage.missing.map(row => esc(row.label) + ' ' + row.count + '/' + row.minimum).join(' · ') +
        '</p>' : '') +
    (qaReset ? '<p class="bad">Changes reset QA.</p>' : '') +
    (session.rotation && !chosenEndgame ?
      '<p class="bad">Saving will cancel this End-game rotation and its outstanding production. The commission cost is not refunded.</p>' : '') +
    ((session.promotions || []).length > chosenPromotions.length ?
      '<p class="mu">Unselected promotions will be canceled and refunded when you save.</p>' : '');
  modalError('');
  return true;
}

function saveReleasePlanEditor() {
  const session = currentSession('plan', undefined, true);
  if (!session) return false;
  const input = readPlanDraft(session);
  if (!input) return modalError('The release form is incomplete. Reopen this draft and try again.');
  const removedPromotions = (session.promotions || []).filter(item => !input.promotionIds.includes(item.id));
  const removeEndgame = !!session.rotation && !input.includeEndgame;
  if (removeEndgame && (session.plan?.status !== 'draft' || session.plan?.qa?.status !== 'idle'))
    return modalError('End-game cannot be removed after Release QA starts.');
  if (removedPromotions.some(item => item.planId !== session.plan?.id ||
    !(runtime.S.livePromotions || []).includes(item)))
    return modalError('The promotion list changed. Reopen Edit package.');
  const result = savePlan(runtime.S, input, session.plan?.id);
  if (!result.ok) return modalError(result.error || 'This release draft could not be saved.');
  // These are bound to a single version. Deselecting a promotion must refund
  // the unused budget rather than leave an invisible scheduled discount;
  // removing End-game uses its normal cancellation and job-cleanup path.
  for (const item of removedPromotions) {
    const removal = removePromotion(runtime.S, item.id);
    if (!removal.ok) return modalError(removal.error);
  }
  if (removeEndgame) {
    const removal = skipEndgameRotation(runtime.S);
    if (!removal.ok) return modalError(removal.error);
  }
  releaseModalSession = null;
  mclose();
  return planFeedback(result, 'Saved. Finish your content, then start QA.');
}

function openReleaseSchedule(id) {
  const checked = editablePlan(id);
  if (!checked.ok || !checked.plan) return planFeedback(checked.ok ? { ok: false, error: 'Choose an existing release plan.' } : checked, '');
  if (!checked.plan.minimumReleaseWeek && !releaseReadiness(runtime.S, checked.plan).qaPassed)
    return planFeedback({ ok: false, error: 'Pass release QA before setting a release week.' }, '');
  const session = makeSession('schedule', checked.plan), plan = checked.plan;
  const body = '<div id="release-schedule-editor" class="config-form" data-release-session="' + session.token + '"><p class="design-brief">' + esc(plan.name) +
    '</p><fieldset class="config-frame"><legend>Publication week</legend><label class="config-field" for="release-target-week"><span>Target week</span><input id="release-target-week" type="number" min="' +
    Math.max(wk(), plan.minimumReleaseWeek || 1) + '" step="1" value="' + (plan.targetWeek || wk() + 1) + '"><small>' +
    (plan.minimumReleaseWeek ? 'Earliest release: week ' + plan.minimumReleaseWeek + '.' : 'Current week: ' + wk() + '.') + '</small></label></fieldset>' +
    '<fieldset class="config-frame"><legend>Publication mode</legend>' +
    '<label class="release-stream-toggle" for="release-auto-publish"><input id="release-auto-publish" type="checkbox"' +
    (plan.minimumReleaseWeek || plan.autoPublish === true || !plan.targetWeek ? ' checked' : '') +
    (plan.minimumReleaseWeek ? ' disabled' : '') + '><span><b>Publish automatically on the scheduled week</b>' +
    '<small>Publishes once release requirements are met.</small></span></label></fieldset>' +
    '' +
    '<p id="release-plan-error" class="bad" role="alert"></p></div>';
  modal('Schedule release', body, [['Save release week', session.submit], ['Cancel', () => {
    if (releaseModalSession === session) releaseModalSession = null;
  }]], 'design-dialog config-dialog');
  return true;
}

function saveReleaseSchedule() {
  const session = currentSession('schedule', undefined, true);
  if (!session) return false;
  const field = $('#release-target-week');
  const targetWeek = typeof field?.value === 'string' && field.value.trim() ? Number(field.value) : null;
  const autoPublish = session.plan.minimumReleaseWeek ? true : $('#release-auto-publish')?.checked === true;
  if (targetWeek == null) return modalError('Choose a target week before saving the schedule.');
  const plan = session.plan;
  const result = savePlan(runtime.S, { name: plan.name, notes: plan.notes,
    livestream: plan.livestream === true, contentKeys: [...plan.contentKeys],
    bannerIds: [...(plan.bannerIds || [])], targetWeek, autoPublish }, plan.id);
  if (!result.ok) return modalError(result.error || 'This release week could not be saved.');
  releaseModalSession = null;
  mclose();
  return planFeedback(result, autoPublish ? 'Automatic release queued for week ' + targetWeek + '. It will publish when the week arrives and all requirements are met.' :
    'Manual release week saved. Use Publish release when the selected week arrives.');
}

function chooseReleaseBanners(id, include) {
  const result = chooseBanners(runtime.S, id, include);
  if (!planFeedback(result, include ? 'Banner setup selected. Create and link your lineup before release.' :
    'Banners skipped. Set a release week before publishing.')) return false;
  if (include) {
    runtime.S.ui ||= {};
    runtime.S.ui.releaseBannerPlanId = id;
    selectLiveTab('banners');
  } else if (runtime.S.ui?.releaseBannerPlanId === id) delete runtime.S.ui.releaseBannerPlanId;
  return true;
}

function toggleReleaseLivestream(id, enabled) {
  return planFeedback(setStream(runtime.S, id, enabled),
    enabled ? 'Livestream selected for release.' : 'Livestream turned off.');
}

function startReleasePlanQA(id) {
  return planFeedback(beginQA(runtime.S, id), 'QA started. Your engineers are testing this update.');
}

function publishReleasePlanNow(id) {
  const plan = runtime.S.releasePlans?.find(entry=>entry.id===id);
  if ((plan?.delayCount || 0) > 0) return planFeedback({ok:false,error:
    'This update is delayed and locked to Week ' + plan.targetWeek + '. It will publish automatically; manual release is disabled.'});
  const result = publishPlan(runtime.S, id);
  if (!planFeedback(result, result.ok ? 'Release published.' : '')) return false;
  showReleaseResults(runtime.S, result);
  return true;
}

function reopenReleaseCEOBrief(id) {
  const result=returnReleaseToCEOBrief(runtime.S,id);
  if (!result.ok) return planFeedback(result,'');
  runtime.S.ui ||= {};
  runtime.S.ui.releasePlanError='';
  runtime.S.ui.releasePlanMessage='';
  runtime.S.ui.executiveError='';
  runtime.S.ui.executiveMessage='The update is back in CEO planning. Your release date, planned content and existing work are preserved. Reapprove to resume production.';
  selectLiveTab('brief');
  R(); hud();
  return true;
}

function cancelReleasePlanDraft(id) {
  return planFeedback(cancelPlan(runtime.S, id), 'Update canceled. Your finished work can be used in another update.');
}

function setMajorCheckpointChoice(id,key,value) {
  const quantity=value===''?NaN:Number(value);
  const result=setCheckpointTarget(runtime.S,id,key,quantity);
  return planFeedback(result,result.ok?'Saved. Choose the remaining categories to continue.':'');
}
function approveMajorCheckpointPlan(id) {
  const result=confirmCheckpointPlan(runtime.S,id);
  return planFeedback(result,result.ok?
    'Plan confirmed. Create everything you chose before starting QA.':'');
}

export { setMajorCheckpointChoice, approveMajorCheckpointPlan,
  releasePlannerScreen, openReleasePlanEditor, refreshReleasePlanEditor, saveReleasePlanEditor,
  startReleasePlanQA, openReleaseSchedule, saveReleaseSchedule, chooseReleaseBanners,
  toggleReleaseLivestream, publishReleasePlanNow, cancelReleasePlanDraft,
  reopenReleaseCEOBrief, saveReleaseBlueprint };
