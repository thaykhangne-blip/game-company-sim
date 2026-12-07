import { esc } from './utils.js';
import { availableReleaseContent, releaseReadiness, previewReleaseVersion } from './release-planning.js';
import { currentGameVersion } from './releases.js';

const clamp = value => Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)));
function liveReleaseDashboard(state) {
  const plans = (Array.isArray(state.releasePlans) ? state.releasePlans : [])
    .filter(plan => ['draft','qa','ready'].includes(plan.status));
  const plan = plans[0] || null;
  const content = availableReleaseContent(state);
  const inProduction = content.filter(item => !item.ready);
  const packaged = plan ? content.filter(item => plan.contentKeys?.includes(item.key)) : [];
  const available = content.filter(item => item.reservedBy == null);
  const readiness = plan ? releaseReadiness(state, plan) : null;
  const all = packaged.length ? packaged : available;
  const work = all.reduce((sum, item) => sum + (item.need || 0), 0);
  const done = all.reduce((sum, item) => sum + (item.prog || 0), 0);
  const workPct = work ? clamp(done / work * 100) : 0;
  const qa = readiness?.qa || { status:'idle', need:0, prog:0 };
  const qaPct = readiness?.qaPassed ? 100 : qa.status === 'running' && qa.need ?
    clamp(qa.prog / qa.need * 100) : 0;
  const version = plan ? previewReleaseVersion(state, plan.contentKeys) :
    previewReleaseVersion(state, []);
  const hasSchedule = !!plan?.targetWeek;
  const qaPassed = readiness?.qaPassed === true;
  const steps = [
    { id: 'content', label: 'Develop content', percent: workPct, secondary:
      (packaged.length || available.length) + ' available or selected',
      onclick: "selectLiveTab('projects')" },
    { id: 'package', label: 'Package version', percent: plan ? 100 : 0, secondary:
      plan ? plan.contentKeys.length + ' items · ' + esc(plan.name) : 'Choose features and name your update',
      onclick: plan ? 'openReleasePlanEditor(' + plan.id + ')' : 'openReleasePlanEditor()',
      disabled: !plan && !available.length },
    { id: 'qa', label: 'Release QA', percent: qaPct, secondary:
      readiness?.qaPassed ? 'Passed' : qa.status === 'running' ? 'In progress' : 'Not started',
      onclick: "selectLiveTab('releases')" },
    { id: 'banners', label: 'Banners', percent: qaPassed && readiness.bannersReady ? 100 : 0,
      secondary: !qaPassed ? 'Locked until QA passes' : readiness.bannerChoice === null ?
        'Choose Yes or No' : readiness.bannerChoice === true ?
          readiness.bannersReady ? plan.bannerIds.length + ' linked' : 'Banner setup required' :
          'Skipped · no banners',
      onclick: "selectLiveTab('releases')", disabled: !qaPassed },
    { id: 'schedule', label: 'Release time', percent: qaPassed && hasSchedule ? 100 : 0,
      secondary: !qaPassed ? 'Locked until QA passes' : hasSchedule ? 'Week ' + plan.targetWeek : 'Choose a release week',
      onclick: qaPassed && plan ? 'openReleaseSchedule(' + plan.id + ')' : "selectLiveTab('releases')",
      disabled: !qaPassed },
    { id: 'stream', label: 'Livestream', percent: qaPassed && plan?.livestream ? 100 : 0,
      secondary: !qaPassed ? 'Locked until QA passes' : plan?.livestream ? 'Planned · optional' : 'Off · optional',
      onclick: "selectLiveTab('releases')", disabled: !qaPassed }
  ];
  const stepUi = steps.map(step => '<button type="button" class="live-release-step"' +
    (step.disabled ? ' disabled' : '') + ' onclick="' + step.onclick + '">' +
    '<span class="live-release-ring" style="--release-pct:' + step.percent +
    '%" role="progressbar" aria-label="' + esc(step.label) + ' progress" ' +
    'aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + step.percent +
    '"><span>' + step.percent + '%</span></span>' +
    '<b>' + esc(step.label) + '</b><small>' + step.secondary + '</small></button>').join('');
  return '<section class="c live-next-version"><div class="workspace-header">' +
    '<div><small class="live-next-eyebrow">NEXT VERSION</small>' +
    '<h3>v' + esc(version) + ' · ' + esc(plan?.name || 'Create your next update') + '</h3>' +
    '<p class="mu">Complete content and QA first; then choose whether to include banners, schedule publication and decide on a livestream.</p>' +
    '</div><span class="research-status">Current game v' + esc(currentGameVersion(state)) + '</span></div>' +
    '<div class="live-release-flow" role="group" aria-label="Next version production readiness">' +
      stepUi + '</div>' +
    '<div class="workspace-actions"><button type="button" class="bt on" onclick="' +
      (plan ? 'openReleasePlanEditor(' + plan.id + ')' : 'openReleasePlanEditor()') + '"' +
      (!plan && !available.length ? ' disabled' : '') + '>' +
      (plan ? 'Edit next version package' : 'Package next version') + '</button>' +
      '<button type="button" class="bt" onclick="selectLiveTab(\'projects\')">Develop more content</button>' +
      '<button type="button" class="bt" onclick="selectLiveTab(\'releases\')">Release QA &amp; publish</button></div>' +
    (!plan && !content.length ?
      '<p class="mu">No content is ready to package. Start a feature, patch, event, chapter or roster project first.</p>' :
      inProduction.length ? '<p class="mu">' + inProduction.length +
        ' production item(s) in progress. They can be bundled before they are finished.</p>' : '') +
    '</section>';
}
export { liveReleaseDashboard };
