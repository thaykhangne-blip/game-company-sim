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
    { id: 'schedule', label: 'Release time', percent: hasSchedule ? 100 : 0, secondary:
      hasSchedule ? 'Week ' + plan.targetWeek : 'Choose a release week',
      onclick: plan ? 'openReleaseSchedule(' + plan.id + ')' : "selectLiveTab('releases')" },
    { id: 'stream', label: 'Livestream', percent: plan?.livestream ? 100 : 0, secondary:
      plan?.livestream ? 'Planned · optional' : 'Off · optional',
      onclick: plan ? 'openReleasePlanEditor(' + plan.id + ')' : "selectLiveTab('releases')" }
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
    '<p class="mu">Like pre-release development: make content, package it, run QA, pick the release week and decide whether to livestream.</p>' +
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
