import { runtime } from './state.js';
import { esc } from './utils.js';
import { ROLE } from './config.js';
import { staffEffects } from './studio-staff.js';
import { qualityPolicyForPriority, qualityRiskForPriority, qualitySummary } from './quality.js';
export { rosterCompositionCard, liveRosterCompositionCard } from './roster-composition-ui.js';

const count = (value, digits = 1) => (Number.isFinite(value) ? Math.max(0, value) : 0).toLocaleString('en-US', { maximumFractionDigits: digits });
const metric = (label, value) => '<div><span class="mu">' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
const week = day => Math.floor(day / 7) + 1;

function qualityPriorityPreview(job, priorityId) {
  if (job?.qualityManaged !== true) return '';
  const policy = qualityPolicyForPriority(priorityId), bonus = staffEffects(runtime.S).qualityBonus;
  const risk = qualityRiskForPriority(priorityId, { qualityBonus: bonus / 100 });
  return '<p class="mu"><b>' + esc(policy.name) +
    '</b> · Current defect risk: <b>' + count(risk * 100, 0) +
    '%</b>' + (bonus > 0 ? ' (base ' + count(policy.risk * 100, 0) + '% before QA lab and testers)' : '') +
    '. Failed tests may add repair work.</p>';
}

function stageQualityFeedback(job, index) {
  const stage = Number.isInteger(index) && index >= 0 ? job?.stages?.[index] : job;
  if (!stage || job?.qualityManaged !== true && !stage.qualityTest) return '';
  const test = stage.qualityTest;
  if (!test) {
    if (!stage.approved && stage !== job) return '';
    const policy = qualityPolicyForPriority(stage.design?.priorityId);
    const risk = qualityRiskForPriority(stage.design?.priorityId, { qualityBonus: staffEffects(runtime.S).qualityBonus / 100 });
    return '<div class="config-frame"><b>' + esc(policy.name) + '</b><p class="mu">' + esc(policy.description) +
      ' Current defect risk: ' + count(risk * 100, 0) + '%.</p></div>';
  }
  const policy = qualityPolicyForPriority(test.priorityId), repaired = test.status === 'passed' && test.defects > 0;
  return '<div class="config-frame"><div class="workspace-header"><b>' + esc(policy.name) + '</b><span class="' + (test.status === 'rework' ? 'bad' : 'ok') + '">' +
    (test.status === 'rework' ? 'Findings · repairs in progress' : repaired ? 'Repairs verified · passed' : 'Testing passed') + '</span></div>' +
    '<p class="mu">Saved test in week ' + week(test.testedDay) + ' · defect risk at test time: ' + count(test.risk * 100, 1) + '% · findings: ' + count(test.defects, 0) +
    ' · added repair work: ' + count(test.reworkWork, 2) + ' pts.</p>' +

    (test.history?.length ? '<p class="mu">' + test.history.length + ' earlier approval test' + (test.history.length === 1 ? '' : 's') +
      ' retained · total repair work across revisions: ' + count(test.totalReworkWork, 2) + ' pts.</p>' : '') + '</div>';
}

function qualityOverview() {
  const state = runtime.S;
  if (!state?.g) return '';
  const summary = qualitySummary(state), bonus = staffEffects(state).qualityBonus;
  return '<section class="c"><div class="workspace-header"><div><h3>Quality and testing</h3></div></div>' +
    '<div class="workspace-stats">' + metric('Managed pipelines', count(summary.managedJobs, 0)) + metric('Retained test reports', count(summary.tested, 0)) +
    metric('Passed tests', count(summary.passed, 0)) + metric('Findings discovered', count(summary.findings, 0)) + metric('Added repair workload', count(summary.rework, 2) + ' pts') + '</div>' +
    '<div class="workspace-grid">' + summary.policies.map(policy => '<article class="config-frame"><h4>' + esc(policy.name) + '</h4><p class="mu">' +
      esc(policy.description) + '</p><p>Current defect risk: <b>' + count(qualityRiskForPriority(policy.id === 'smoke' ? 'fast-delivery' : policy.id === 'thorough' ? 'player-care' : 'balanced', { qualityBonus: bonus / 100 }) * 100, 0) + '%</b> · base ' + count(policy.risk * 100, 0) + '%.</p></article>').join('') + '</div>' +
    '' +
    (summary.repairs.length ? '<h4>Repairs in progress</h4><div class="workspace-grid">' + summary.repairs.map(repair => '<article class="config-frame"><h4>' +
      esc(repair.name) + '</h4><p>' + esc(repair.stageName) + '</p><p class="bad">' + count(repair.defects, 0) + ' findings · ' + count(repair.remaining, 2) +
      ' work points remain.</p></article>').join('') + '</div>' :
      '<p class="mu">No repairs needed.</p>') +
    (summary.history.length ? '<details class="config-frame" data-detail-key="quality:history"><summary>Recent quality reports (' + summary.history.length + ')</summary><p class="mu">Recent ' +
      summary.limit + ' tests, newest first.</p><div class="release-list">' +
      [...summary.history].reverse().map(entry => '<article class="release-plan-item"><div class="workspace-header"><b>' + esc(entry.label) + '</b><span class="' +
        (entry.status === 'passed' ? 'ok' : 'bad') + '">' + (entry.status === 'passed' ? 'Passed' : 'Repair required') + '</span></div><p class="mu">' +
        esc(entry.stageName) + ' · week ' + week(entry.testedDay) + ' · ' + count(entry.defects, 0) + ' findings · ' + count(entry.reworkWork, 2) +
        ' added repair points.</p></article>').join('') + '</div></details>' : '') + '</section>';
}

export { qualityPriorityPreview, stageQualityFeedback, qualityOverview };
