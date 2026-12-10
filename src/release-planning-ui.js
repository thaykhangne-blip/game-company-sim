import { runtime, wk } from './state.js';
import { $, esc, $f } from './utils.js';
import { RELEASE_REWARDS } from './releases.js';
import { livestreamQuote } from './release-livestream.js';
import { releasePackageEditor } from './release-package-ui.js';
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
    '. Running late means a two-week delay and lower satisfaction. QA must still pass.</p></div>';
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
    '">Content: ' + count + ' items · aim for ' + range + '.</p>';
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

// New major series get a genuine pre-production step. These are planned
// quotas, not prematurely created characters/events or completed work.
function majorCheckpointSection(plan,polish) {
  const status=checkpointPlanningStatus(plan);
  if(!status.required)return '';
  const rows=status.requirements.map(rule=>{
    const values=Array.from({length:rule.maximum-rule.minimum+1},(_,index)=>{
      const count=rule.minimum+index;
      return '<option value="'+count+'"'+(rule.target===count?' selected':'')+
        '>'+count+(count===rule.minimum?' · required minimum':'')+'</option>';
    }).join('');
    return '<label class="major-checkpoint-target" for="major-checkpoint-'+rule.key+'"><span>'+
      esc(rule.label)+'<small>Minimum '+rule.minimum+
      (rule.maximum===rule.minimum?' required':'')+'</small></span>'+
      (status.ready?'<strong>'+rule.target+' chosen</strong>':
      '<select id="major-checkpoint-'+rule.key+'" data-checkpoint-target="'+rule.key+'"'+
      ' onchange="setMajorCheckpointChoice('+plan.id+',\''+rule.key+'\',this.value)">'+
      '<option value="">Choose amount</option>'+values+'</select>')+'</label>';
  }).join('');
  const full=status.progress===status.total;
  return '<section class="release-major-planning" data-major-checkpoint-plan="'+plan.id+
    '" data-checkpoint-phase="'+(status.ready?'production':'planning')+'">'+
    '<div class="workspace-header"><div><h4>Plan your major update</h4>'+
    '<p class="mu">Choose what to make before starting. Everything you pick must be ready for release.</p></div>'+
    '<span class="research-status">'+(status.ready?'✓ Ready to create':
      status.progress+'/'+status.total+' chosen')+'</span></div>'+
    '<div class="major-checkpoint-grid">'+rows+'</div>'+
    (status.ready?'<p class="ok">Plan confirmed. Create your content, then add it to this update.</p>':
      '<div class="release-checkpoint-actions">'+
      '<p class="mu">'+(full?'Review your choices, then confirm.':
        'Choose an amount for every category to continue.')+'</p>'+
      '<button type="button" class="bt on" onclick="approveMajorCheckpointPlan('+plan.id+')"'+
        (full?'':' disabled')+'>Confirm plan · Start creating</button></div>')+
    (status.requirements.find(rule=>rule.key==='features')?.target>8?
      '<p class="mu">More than 8 features lowers Polish.</p>':'')+
    '</section>';
}
function contentRoute(content) {
  return content.type === 'bugfix' ? 'bugfix' :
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
  { id: 'bugfix', label: 'Bug Fixing' }
];

function contentSummary(content, key = '') {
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
  const packageContent = [...content,...bugContent];
  const canQA = readiness.contentReady && readiness.marketingReady &&
    !readiness.qaPassed && qa.status !== 'running';
  const packageEmpty=!hasPackagedScope(plan);
  const unpackaged = unpackagedReleaseContent(state, plan);
  const scheduled = Number.isSafeInteger(plan.targetWeek) && plan.targetWeek > 0;
  const stream = livestreamQuote(state, plan.livestream === true);
  const canPublish = readiness.ready && readiness.due && scheduled && (!stream.enabled || state.cash >= stream.cost);
  const plannedVersion = plan.status === 'published' ? plan.version : previewReleaseVersion(state, plan.contentKeys, plan.updateKind, plan.versionBump);
  const polish = releasePolish(state, plan);
  const label = !readiness.planningReady ? 'Choose content' : packageEmpty ? 'Choose package content' : qa.status === 'running' ? 'Release QA' : readiness.qaPassed ? !readiness.bannersReady || !readiness.eventsReady ? 'Finish release setup' : !scheduled ? 'QA passed' :
    plan.autoPublish === true ? 'Auto-release queued' : !readiness.due ? 'Scheduled' : 'Ready to publish' :
    readiness.contentReady ? 'Ready for QA' : 'In development';
  const statusClass = readiness.qaPassed ? scheduled && !readiness.due ? 'is-scheduled' : 'is-ready' : '';
  const banners = (Array.isArray(state.bans) ? state.bans : []).filter(banner => plan.bannerIds?.includes(banner.id));
  return '<article class="c release-plan-card"><div class="workspace-header"><div><h3>' + esc(plan.name) + '</h3><p class="mu">Update #' + plan.id +
    ' · v' + esc(plannedVersion) + (plan.updateKind ? ' · ' + (plan.updateKind === 'hotfix' ? 'Small hotfix' : 'Major update') : '') + '</p></div><span class="release-plan-status ' + statusClass + '">' + label + '</span></div>' +
    '<div class="release-plan-meta"><span>' + packageContent.filter(item => item.ready).length + ' / ' + packageContent.length + ' ready</span><span>' +
    work(readiness.remaining) + ' work points left</span><span>' + (scheduled ?
      'Release week ' + plan.targetWeek + (plan.autoPublish === true ? ' · Automatic' : ' · Manual') :
      'Release week not set') + '</span></div>' +
    (plan.delayCount ? '<p class="bad" role="status" data-release-delay-count="' + plan.delayCount +
      '">Production extended ' + plan.delayCount + ' time' + (plan.delayCount===1?'':'s') +
      ' · Original Week ' + plan.originalTargetWeek + ' · Current Week ' + plan.targetWeek +
      ' · -' + (plan.delayPenaltyTotal || 0) + ' satisfaction from delays. ' +
      'Automatic publication follows final Release QA and event/banner setup.</p>' : '') +
    '<div class="release-plan-polish" data-release-polish-score="' + polish.score + '">' +
      '<span>Projected Polish <strong>' + polish.score + '/100</strong></span>' +
      '<small>Recommended: ' + polish.recommendedWeeks + ' weeks · ' +
      (polish.satisfaction >= 0 ? '+' : '') + polish.satisfaction.toFixed(2) + ' satisfaction · ' +
      (polish.salesMultiplier >= 1 ? '+' : '') + Math.round((polish.salesMultiplier - 1) * 100) + '% sales</small>' +
      (polish.initialScore !== null ? '<small>At creation: ' + polish.initialScore +
        '/100' + (polish.score < polish.initialScore ? ' · down ' +
          (polish.initialScore - polish.score) + ' points' : '') + '</small>' : '') +
    '</div>' + majorCheckpointSection(plan,polish) + packagePolishNotice(polish) + polishBudgetNotice(polish) + deadlinePolishNotice(polish) +
    bars(readiness.prog, readiness.need, 'release-plan:' + plan.id + ':content') +
    (plan.notes ? '<p class="release-plan-notes">' + esc(plan.notes) + '</p>' : '') +
    (readiness.planningReady && unpackaged.length && !packageEmpty ?
      '<p class="bad release-package-gate-note" role="alert" data-release-unpackaged="' + plan.id +
      '"><b>! ' + unpackaged.length + ' commissioned project' +
      (unpackaged.length === 1 ? '' : 's') +
      ' not in Edit package.</b> Add every newly commissioned project to the release package before time can resume.</p>' : '') +
    (readiness.planningReady && packageEmpty && !readiness.majorScope?.required ?
      '<p class="bad release-package-gate-note" role="alert" data-release-package-empty="'+plan.id+
      '"><b>! ' + (plan.updateKind === 'hotfix' ? 'Minor update' : 'Feature update') +
      ' needs content in Edit package.</b> ' +
      (plan.updateKind === 'hotfix' ? 'Add a bug fix or Quality patch' :
        'Choose content and add it to the package') + ' to resume time.</p>' : '') +
    (readiness.planningReady && readiness.majorScope?.required && !readiness.scopeReady ?
      '<p class="bad release-package-gate-note" role="alert" data-major-package-gate="'+plan.id+
      '"><b>! Add all planned content to Edit package to resume time.</b> Missing: ' +
      readiness.majorScope.missing.map(rule => esc(rule.label) + ' ' + rule.count + '/' + rule.minimum).join(' · ') +
      '. Create missing content first.' +
      (readiness.majorScope.missing.some(rule => rule.key === 'promotions') ?
        ' Add promotions in Promotion.' : '') + '</p>' : '') +
    (readiness.marketing?.required ?
      '<section class="release-plan-qa" data-release-marketing="' + plan.id +
      '"><div class="release-plan-item-heading"><b>Release Marketing</b><span class="' +
      (readiness.marketingReady ? 'ok' : 'mu') + '">' +
      esc(readiness.marketing.status) + '</span></div>' +
      '<p class="mu">Complete at least one campaign for this update before Release QA.</p>' +
      '<button type="button" class="bt" onclick="selectLiveTab(\'marketing\')">Open Marketing</button></section>' : '') +
    '<div class="release-plan-content-list" aria-label="Release production by category">' +
    productionGroups(packageContent,plan.id) +
    '</div>' +
    (readiness.majorScope?.required ? '<section class="release-major-checklist" data-major-requirements="true">'+
      '<div class="release-plan-item-heading"><b>Major version requirements</b><strong>'+
      (readiness.scopeReady?'Complete':'Incomplete')+'</strong></div>'+
      '<div class="release-major-requirements">'+readiness.majorScope.requirements.map(rule=>
        '<button type="button" class="bt '+(rule.ready?'is-complete':'is-pending')+
        '" onclick="selectLiveTab(\''+rule.tab+'\')"><span>' +
        (rule.ready?'✓':'!')+' '+rule.label+'</span><b>'+rule.count+'/'+rule.minimum+
        '</b></button>').join('')+'</div>'+
      '<small>' + (!readiness.scopeReady ? 'Complete the missing items and add them in Edit package.' :
        'Aim for 8+ features for better reviews.') + '</small>'+
      '</section>' : '') +
    (missing.length ? '<p class="bad">Unavailable content: ' + missing.map(entry => esc(typeof entry === 'string' ? entry : entry.name || entry.key)).join(', ') +
      '. Choose other content to continue.</p>' : '') +
    (banners.length ? '<p class="mu"><b>Linked banners:</b> ' + banners.map(banner => esc(banner.name || 'Banner #' + banner.id)).join(' · ') +
      '.</p>' : '') +
    '<section class="release-plan-qa" data-release-plan-qa="' + plan.id + '"><div class="release-plan-item-heading"><b>Release QA' +
    (readiness.contentReady && !readiness.qaPassed && qa.status === 'idle' ? ' <span class="pending-design-mark" aria-label="QA approval pending">!</span>' : '') +
    '</b><span class="' + (readiness.qaPassed ? 'ok' : 'mu') + '">' +
    (readiness.qaPassed ? 'Passed' : qa.status === 'running' ? 'In progress' : 'Not started') + '</span></div>' +
    (qa.status === 'running' || readiness.qaPassed ? bars(readiness.qaPassed ? 1 : qa.prog, readiness.qaPassed ? 1 : qa.need, 'release-plan:' + plan.id + ':qa') : '') +
    (qa.status === 'running' ? '<p class="mu">' + work(qa.prog) + ' / ' + work(qa.need) + ' work points</p>' : '') +
    '' +
    stageQualityFeedback(state.jobs['releaseqa:' + plan.id] || (plan.qa?.quality ? { qualityManaged: true, qualityTest: plan.qa.quality } : null), -1) +
    (!readiness.qaPassed && qa.status !== 'running' ? '<button class="bt" onclick="startReleasePlanQA(' + plan.id + ')"' + (canQA ? '' : ' disabled') + '>Start release QA</button>' : '') +
    (qa.status === 'running' && !state.st?.eng ? '<p class="bad">Hire engineers in Overview to progress release QA.</p>' : '') + '</section>' +
    (readiness.qaPassed ?
      '<section class="release-plan-setup" aria-label="Post-QA release setup">' +
      '<h4>Release setup ' + '' + ' <span class="ok">· QA passed</span></h4>' +
      (plan.updateKind === 'hotfix' ? '<p class="mu">Bugfix-only update</p>' :
      '<fieldset class="config-frame release-banner-choice"><legend>Include banners with this release?</legend>' +
      '<label class="release-choice-option" for="release-banners-yes-' + plan.id + '">' +
      '<input id="release-banners-yes-' + plan.id + '" type="radio" name="release-banners-' + plan.id +
      '" ' + (readiness.bannerChoice === true ? 'checked ' : '') +
      'onchange="chooseReleaseBanners(' + plan.id + ',true)"><span>Yes, include banners</span></label>' +
      '<label class="release-choice-option" for="release-banners-no-' + plan.id + '">' +
      '<input id="release-banners-no-' + plan.id + '" type="radio" name="release-banners-' + plan.id +
      '" ' + (readiness.bannerChoice === false ? 'checked ' : '') +
      'onchange="chooseReleaseBanners(' + plan.id + ',false)"><span>No banners</span></label>' +
      (readiness.bannerChoice === null ? '<p class="bad">Choose whether this update includes banners.</p>' : '') +
      (readiness.bannerChoice === true ?
        '<div class="release-banner-task"><p class="' + (readiness.bannersReady ? 'ok' : 'bad') + '"><b>' +
        (readiness.bannersReady ? '✓ Banner setup complete' : '! Banner setup pending') +
        '</b> · ' + banners.length + ' linked banner' + (banners.length === 1 ? '' : 's') +
        '. Add at least one banner to continue.</p>' +
        '<button type="button" class="bt ' + (readiness.bannersReady ? '' : 'on') +
        '" onclick="selectLiveTab(\'banners\')">Open Banners to ' +
        (readiness.bannersReady ? 'edit lineup' : 'complete setup') + '</button></div>' : '') +
      '</fieldset>') +
      (readiness.eventSchedule?.count ?
        '<section class="release-event-setup" data-release-event-setup="' + plan.id + '">' +
        '<div class="release-plan-item-heading"><b>Schedule packaged events' +
        (!readiness.eventsReady ? ' <span class="pending-design-mark" aria-label="Event scheduling required">!</span>' : '') +
        '</b><span class="' + (readiness.eventsReady ? 'ok' : 'bad') + '">' +
        readiness.eventSchedule.scheduled + ' / ' + readiness.eventSchedule.count + ' scheduled</span></div>' +
        (readiness.eventsReady ? '<p class="ok">Event schedule complete.</p>' :
          '<p class="bad">Schedule each event before release: ' +
          readiness.eventSchedule.missing.map(event => esc(event.name)).join(', ') + '.</p>') +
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
        '<p class="bad">Insufficient funds for the livestream. Add funds or switch it off.</p>' : '') +
      (scheduled && plan.autoPublish === true ? '<p class="ok">Auto-release · Week ' + plan.targetWeek + '</p>' : '') +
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
    '<button class="bt on" onclick="publishReleasePlanNow(' + plan.id + ')"' +
    (canPublish ? '' : ' disabled') + '>Publish release</button>' +
    '<button class="bt" onclick="cancelReleasePlanDraft(' + plan.id + ')">Cancel plan · keep work</button></div>' +
    (!readiness.ready && readiness.reason ? '<p class="mu release-plan-message">' + esc(readiness.reason) + '</p>' : '') +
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
    (active.length ? '<div class="release-plan-grid">' + active.map(planCard).join('') + '</div>' : '<div class="c empty-state"><h3>No active update</h3><button class="bt on" onclick="openNewLiveUpdate()">Create new update</button></div>') +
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
      .map(issue => issue.id) };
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
  const body = releasePackageEditor({
    plan, token: session.token, refresh, contentOptions, bugOptions,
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
  const remaining = selected.reduce((sum, content) => sum + amount(content.remaining), 0) +
    chosenBugs.reduce((sum, issue) => sum + Math.max(0, amount(issue.work) - amount(issue.progress)), 0);
  const rewards = selected.reduce((sum, content) => sum + (RELEASE_REWARDS[content.type] || 0), 0) +
    Math.min(20, chosenBugs.length * 4);
  const qaReset = !!session.plan && (!sameSelection(draft.contentKeys, session.plan.contentKeys) ||
    !sameSelection(draft.bugFixIds, session.plan.bugFixIds || []));
  const qaNeed = session.plan && !qaReset ? releaseReadiness(runtime.S, session.plan).qa.need :
    researchProductionQuote(runtime.S, 'release-qa', 0, 8 + 2 * (selected.length + chosenBugs.length) +
      (session.plan?.endgameRotationId ? 4 : 0)).need;
  // Forecast the exact workload that saveReleasePlan would snapshot, without
  // mutating the existing plan or changing its original release date.
  const prospective = { ...(session.plan || { updateKind: 'major', createdWeek: gameWeek(runtime.S) }),
    contentKeys: [...draft.contentKeys], bugFixIds: [...draft.bugFixIds] };
  if (qaReset && prospective.updateKind)
    prospective.polishWorkWeeks = productionWindow(runtime.S, prospective.updateKind, prospective).weeks;
  const polish = releasePolish(runtime.S, prospective);
  const majorPackage = majorScopeStatus(runtime.S, prospective, draft.contentKeys);
  const version = previewReleaseVersion(runtime.S, draft.contentKeys, session.plan?.updateKind, session.plan?.versionBump);
  const numberLabel = $('#rp-auto-version');
  if (numberLabel) numberLabel.textContent = 'v' + version;
  const preview = $('#release-plan-preview');
  if (preview) preview.innerHTML = '<h3>Release package · v' + esc(version) + '</h3><div class="design-quote-metrics"><div><span>Content ready</span><strong>' + selected.filter(content => content.ready).length +
    ' / ' + selected.length + '</strong></div><div><span>Production remaining</span><strong>' + work(remaining) + ' pts</strong></div><div><span>Release QA</span><strong>' +
    work(qaNeed) + ' pts</strong></div><div><span>Research on publication</span><strong>+' + rewards + ' RP</strong></div>' +
    '<div><span>Bug fixes</span><strong>' + chosenBugs.length + ' selected</strong></div>' +
    '<div><span>Projected Polish</span><strong>' + polish.score + '/100</strong></div>' +
    '<div><span>Livestream</span><strong>' + (draft.livestream ? 'Yes · '+$f(livestreamQuote(runtime.S,true).cost) : 'No') + '</strong></div></div>' +
    '<p class="mu" data-feature-polish-budget="' + polish.featureCount + '">New features: ' +
    polish.featureCount + ' · Aim for ' + polish.featureThreshold + ' or fewer.' +
    (polish.atFeatureThreshold ? ' One more will lower Polish.' : '') + '</p>' +
    packagePolishNotice(polish) + polishBudgetNotice(polish) + deadlinePolishNotice(polish) +
    (majorPackage.required && majorPackage.missing.length ?
      '<p class="bad" role="status" data-major-package-preview="true"><b>! Add all planned content before resuming time.</b> Missing: ' +
        majorPackage.missing.map(row => esc(row.label) + ' ' + row.count + '/' + row.minimum).join(' · ') +
        '</p>' : majorPackage.required ?
      '<p class="ok" data-major-package-preview="true">All planned content added. Time can resume.</p>' : '') +
    (qaReset ? '<p class="bad">Changes mean repeating QA and release setup.</p>' : '');
  modalError('');
  return true;
}

function saveReleasePlanEditor() {
  const session = currentSession('plan', undefined, true);
  if (!session) return false;
  const input = readPlanDraft(session);
  if (!input) return modalError('The release form is incomplete. Reopen this draft and try again.');
  const result = savePlan(runtime.S, input, session.plan?.id);
  if (!result.ok) return modalError(result.error || 'This release draft could not be saved.');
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
  const result = publishPlan(runtime.S, id);
  if (!planFeedback(result, result.ok ? 'Release published.' : '')) return false;
  showReleaseResults(runtime.S, result);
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
  toggleReleaseLivestream, publishReleasePlanNow, cancelReleasePlanDraft };
