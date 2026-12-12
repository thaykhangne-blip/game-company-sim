import { runtime } from './state.js';
import { esc } from './utils.js';
import { ROLE } from './config.js';
import { staffEffects } from './studio-staff.js';
import { frameworkIconLabel } from './roster-framework-icons.js';
import { qualityPolicyForPriority, qualityRiskForPriority, qualitySummary, rosterComposition } from './quality.js';
import { liveRosterSnapshot } from './live-roster-snapshot.js';

const count = (value, digits = 1) => (Number.isFinite(value) ? Math.max(0, value) : 0).toLocaleString('en-US', { maximumFractionDigits: digits });
const metric = (label, value) => '<div><span class="mu">' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
const signed = value => (value >= 0 ? '+' : '') + value.toFixed(2);
const week = day => Math.floor(day / 7) + 1;

function qualityPriorityPreview(job, priorityId) {
  if (job?.qualityManaged !== true) return '';
  const policy = qualityPolicyForPriority(priorityId), bonus = staffEffects(runtime.S).qualityBonus;
  const risk = qualityRiskForPriority(priorityId, { qualityBonus: bonus / 100 });
  return '<p class="mu"><b>Testing: ' + esc(policy.name) + '</b> · current defect risk <b>' + count(risk * 100, 0) +
    '%</b> (base ' + count(policy.risk * 100, 0) + '%; QA lab reduction ' + count(bonus, 0) +
    ' percentage points; 1% minimum). This priority includes the review pass. A failed test can add up to 6 repair work points, with no extra approval charge.</p>';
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
      ' Current defect risk: ' + count(risk * 100, 0) + '%. Testing starts when work is done. If issues are found, the team fixes them.</p></div>';
  }
  const policy = qualityPolicyForPriority(test.priorityId), repaired = test.status === 'passed' && test.defects > 0;
  return '<div class="config-frame"><div class="workspace-header"><b>' + esc(policy.name) + '</b><span class="' + (test.status === 'rework' ? 'bad' : 'ok') + '">' +
    (test.status === 'rework' ? 'Findings · repairs in progress' : repaired ? 'Repairs verified · passed' : 'Testing passed') + '</span></div>' +
    '<p class="mu">Saved test in week ' + week(test.testedDay) + ' · defect risk at test time: ' + count(test.risk * 100, 1) + '% · findings: ' + count(test.defects, 0) +
    ' · added repair work: ' + count(test.reworkWork, 2) + ' pts.</p>' +
    (test.status === 'rework' ? '<p class="mu">The team must finish repairs before continuing.</p>' : '') +
    (test.history?.length ? '<p class="mu">' + test.history.length + ' earlier approval test' + (test.history.length === 1 ? '' : 's') +
      ' retained · total repair work across revisions: ' + count(test.totalReworkWork, 2) + ' pts.</p>' : '') + '</div>';
}

function qualityOverview() {
  const state = runtime.S;
  if (!state?.g) return '';
  const summary = qualitySummary(state), bonus = staffEffects(state).qualityBonus;
  return '<section class="c"><div class="workspace-header"><div><h3>Quality and testing ' + '' + '</h3></div></div>' +
    '<div class="workspace-stats">' + metric('Managed pipelines', count(summary.managedJobs, 0)) + metric('Retained test reports', count(summary.tested, 0)) +
    metric('Passed tests', count(summary.passed, 0)) + metric('Findings discovered', count(summary.findings, 0)) + metric('Added repair workload', count(summary.rework, 2) + ' pts') + '</div>' +
    '<div class="workspace-grid">' + summary.policies.map(policy => '<article class="config-frame"><h4>' + esc(policy.name) + '</h4><p class="mu">' +
      esc(policy.description) + '</p><p>Current defect risk: <b>' + count(qualityRiskForPriority(policy.id === 'smoke' ? 'fast-delivery' : policy.id === 'thorough' ? 'player-care' : 'balanced', { qualityBonus: bonus / 100 }) * 100, 0) + '%</b> · base ' + count(policy.risk * 100, 0) + '%.</p></article>').join('') + '</div>' +
    '' +
    (summary.repairs.length ? '<h4>Repairs in progress</h4><div class="workspace-grid">' + summary.repairs.map(repair => '<article class="config-frame"><h4>' +
      esc(repair.name) + '</h4><p>' + esc(repair.stageName) + '</p><p class="bad">' + count(repair.defects, 0) + ' findings · ' + count(repair.remaining, 2) +
      ' work points remain.</p><p class="mu">' + esc(ROLE[repair.role] || repair.role) + ' is also working on other projects.</p></article>').join('') + '</div>' :
      '<p class="mu">No repairs needed.</p>') +
    (summary.history.length ? '<details class="config-frame" data-detail-key="quality:history"><summary>Recent quality reports (' + summary.history.length + ')</summary><p class="mu">Recent ' +
      summary.limit + ' tests, newest first.</p><div class="release-list">' +
      [...summary.history].reverse().map(entry => '<article class="release-plan-item"><div class="workspace-header"><b>' + esc(entry.label) + '</b><span class="' +
        (entry.status === 'passed' ? 'ok' : 'bad') + '">' + (entry.status === 'passed' ? 'Passed' : 'Repair required') + '</span></div><p class="mu">' +
        esc(entry.stageName) + ' · week ' + week(entry.testedDay) + ' · ' + count(entry.defects, 0) + ' findings · ' + count(entry.reworkWork, 2) +
        ' added repair points.</p></article>').join('') + '</div></details>' : '') + '</section>';
}

function rosterCompositionCard() {
  const state = runtime.S;
  if (!state?.g) return '';
  const composition = rosterComposition(state);
  const names = {
    'character-roles': 'Combat roles',
    'character-elements': 'Elements',
    'character-types': 'Hero weapons',
    'weapon-functions': 'Weapon effects',
    'weapon-types': 'Weapon types'
  };
  const coverage = composition.coverage === null ? '—' : count(composition.coverage * 100, 0) + '%';
  const rows = composition.categories.map(category => {
    const percent = category.total ? Math.round(category.covered / category.total * 100) : 0;
    const missingCount = category.missing.length;
    const status = !category.total ? 'Not set' : missingCount ?
      'Missing ' + missingCount + ' ' + (missingCount === 1 ? 'category' : 'categories') :
      'All represented';
    const planned = (state.items || []).filter(item => !item.done && !item.releasePending &&
      item.t?.[1] === (category.kind === 'character' ? 'c' : 'w'));
    const field = category.id === 'character-elements' ? 'element' :
      category.id.endsWith('types') ? 'type' : 'role';
    const missingTags = missingCount ?
      '<div class="roster-missing-categories" data-roster-missing-count="' + missingCount + '">' +
      '<strong>Missing ' + missingCount + ': </strong>' +
      category.missing.map(name => {
        const queued = planned.filter(item => item[field] === name).length;
        return '<span class="roster-missing-tag" data-missing-category="' + esc(name) + '">' +
          esc(frameworkIconLabel(state.framework, category.id === 'character-elements' ? 'elements' : category.id.endsWith('types') ? 'types' : 'roles', name)) + (queued ? ' · ' + queued + ' in production' : ' · none ready') +
          '</span>';
      }).join('') + '</div>' : '';
    return '<div class="roster-coverage-row" data-coverage-group="' + esc(category.id) + '">' +
      '<div class="roster-coverage-title"><span>' + esc(names[category.id] || category.name) +
        '</span><b>' + category.covered + ' / ' + category.total + '</b></div>' +
      '<div class="roster-coverage-bar" aria-hidden="true"><i style="width:' + percent + '%"></i></div>' +
      '<small class="' + (category.total && !missingCount ? 'ok' : 'mu') +
        '">' + esc(status) + '</small>' + missingTags + '</div>';
  }).join('');
  const breakdown = composition.categories.map(category =>
    '<div class="roster-coverage-breakdown"><b>' + esc(names[category.id] || category.name) + '</b>' +
    (category.total ? '<p class="mu">' + category.counts.map(entry =>
      esc(frameworkIconLabel(state.framework, category.id === 'character-elements' ? 'elements' : category.id.endsWith('types') ? 'types' : 'roles', entry.name)) + ': ' + count(entry.count, 0)).join(' · ') + '</p>' +
      (category.missing.length ? '<small class="mu">Missing: ' +
        category.missing.map(esc).join(', ') + '</small>' : '') :
      '<p class="mu">Not defined in the framework.</p>') + '</div>').join('');
  return '<section class="c roster-composition-card">' +
    '<div class="workspace-header"><h3>Roster composition</h3>' +
      '<span class="research-status">' + coverage + ' coverage</span></div>' +
    '<p class="mu roster-panel-note">Released characters and weapons count toward coverage. Missing categories appear below, with upcoming work marked separately.</p>' +
    '<div class="roster-composition-stats">' +
      metric('Characters', count(composition.characters, 0)) +
      metric('Weapons', count(composition.weapons, 0)) +
    '</div>' +
    '<div class="roster-coverage-list">' + rows + '</div>' +
    '<details class="roster-composition-details">' +
      '<summary>Coverage details &amp; effects</summary>' +
      '<div class="roster-composition-impact">' +
        metric('Satisfaction', signed(composition.satisfactionDelta) + ' pts') +
        metric('Purchase interest', composition.demandMultiplier.toFixed(3) + '×') +
      '</div><div class="roster-coverage-breakdowns">' + breakdown + '</div>' +
      '<p class="mu roster-composition-formula">' + esc(composition.formula) + '</p>' +
    '</details></section>';
}

// A separate Live Operations view: the current collection is cumulative
// across all published versions. Circles show released counts, with pending
// commissions listed separately so players can spot real gaps before ordering.
function liveRosterCompositionCard() {
  const state = runtime.S;
  if (!state?.g) return '';
  const snapshot = liveRosterSnapshot(state);
  const countCircle = (released, queued, label, extraClass = '', accessibleLabel = label) =>
    '<div class="live-roster-count-item ' + extraClass + '" aria-label="' +
      esc(accessibleLabel) + ': ' + released + ' released, ' + queued + ' in development or awaiting release">' +
      '<div class="live-roster-count-circle' + (released ? '' : ' is-missing') +
      '" data-live-roster-count="' + released + '"><strong>' + released + '</strong></div>' +
      '<b class="live-roster-count-label">' + esc(label) + '</b>' +
      '<small class="live-roster-count-queued">' +
      (queued ? '+' + queued + ' upcoming' : released ? 'Released' : 'Not represented') +
      '</small></div>';
  const rarity = snapshot.rarities.map(item =>
    '<div class="live-roster-rarity-cell" data-live-roster-rarity="' + item.id + '">' +
      countCircle(item.released,item.queued,item.name,
        'rarity-' + item.rarity) + '</div>').join('');
  const dimensions = snapshot.dimensions.map(dimension =>
    '<section class="live-roster-dimension" data-live-roster-dimension="' + esc(dimension.id) + '">' +
      '<div class="live-roster-dimension-heading"><h4>' + esc(dimension.name) + '</h4>' +
      '<small>' + dimension.covered + ' of ' + dimension.total + ' represented</small></div>' +
      (dimension.counts.length ?
        '<div class="live-roster-count-grid">' + dimension.counts.map(item =>
          '<div data-live-roster-category="' + esc(dimension.id) +
          '" data-live-roster-value="' + esc(item.name) + '">' +
          countCircle(item.released,item.queued,frameworkIconLabel(state.framework,dimension.id === 'character-elements' ? 'elements' : dimension.id.endsWith('types') ? 'types' : 'roles',item.name),'',item.name) + '</div>').join('') +
        '</div>' :
        '<p class="mu">No categories defined in the combat framework.</p>') +
      '</section>').join('');
  const next = snapshot.gaps.filter(entry => entry.queued === 0).slice(0,6);
  return '<section class="c live-roster-composition" data-live-roster-composition="current">' +
    '<div class="workspace-header"><div><h3>Roster composition</h3>' +
    '<p class="mu">Your released roster across every version, including the original launch. ' +
    'Circles show how many members belong to each category.</p></div>' +
    '<span class="research-status">' +
    (snapshot.coverage === null ? 'Coverage not configured' :
      count(snapshot.coverage*100,0) + '% category coverage') +
    '</span></div>' +
    '<div class="live-roster-overview">' +
      metric('Released characters', count(snapshot.releasedCharacters,0)) +
      metric('Released weapons', count(snapshot.releasedWeapons,0)) +
      metric('Characters in pipeline', count(snapshot.queuedCharacters,0)) +
      metric('Weapons in pipeline', count(snapshot.queuedWeapons,0)) +
    '</div>' +
    '<h4 class="live-roster-section-heading">By rarity</h4>' +
    '<div class="live-roster-rarity-grid">' + rarity + '</div>' +
    '<div class="live-roster-dimensions">' + dimensions + '</div>' +
    '<div class="live-roster-gaps"><h4>What to develop next</h4>' +
      (next.length ?
        '<p class="mu">Consider creating something for these missing categories:</p>' +
        '<div class="live-roster-gap-tags">' + next.map(entry =>
          '<span class="live-roster-gap-tag">' + esc(entry.name) +
          '<small>' + esc(entry.dimension) + '</small></span>').join('') + '</div>' :
        '<p class="mu">All categories are covered or in progress.</p>') +
    '</div><p class="mu live-roster-legend">Circles count released members. ' +
    '<b>+ upcoming</b> shows members still in development or awaiting release.</p>' +
    '</section>';
}

export { qualityPriorityPreview, stageQualityFeedback, qualityOverview, rosterCompositionCard, liveRosterCompositionCard };
