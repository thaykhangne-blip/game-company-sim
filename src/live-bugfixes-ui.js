import { runtime } from './state.js';
import { esc } from './utils.js';
import { pendingReleasePlan } from './release-planning.js';
import { checkpointReady } from './release-scope.js';
import { reportedBugList, bugKey, shortlistedBugIds, shortlistBugFix } from './live-bugfixes.js';
import { R, hud } from './ui.js';

// Bug Fixing is an issue-triage catalog, not a second release-package editor.
// Selecting here shortlists an issue; checking it in Edit package creates
// the Engineering job. Packaged work is displayed with a normal progress bar.
function bugFixingScreen(state = runtime.S) {
  const plan = pendingReleasePlan(state);
  const canPackage = !!plan && checkpointReady(plan);
  const canShortlist = !!plan;
  const rows = reportedBugList(state).filter(issue => issue.observed);
  const shortlist = new Set(shortlistedBugIds(state));
  const selected = new Set(plan?.bugFixIds || []);
  const high = rows.filter(issue => ['Critical','High'].includes(issue.priority)).length;
  const colors = {Critical:'bad',High:'bad',Medium:'warning',Low:'mu'};
  return '<section class="c bug-fixing-screen" data-live-bug-fixing="true">' +
    '<div class="workspace-header"><div><h3>Bug Fixing</h3>' +
      '<p class="mu">' + (canShortlist ?
        'Shortlist reported bugs, then include them in Edit package to begin repairs.' :
        'Plan the next update before shortlisting reported bugs.') + '</p></div>' +
      '<span class="research-status">' + rows.length + ' open reports' +
      (high ? ' · ' + high + ' high priority' : '') + '</span></div>' +
    '<div class="bug-fixing-flow"><span><b>1</b> Shortlist bugs</span>' +
      '<span><b>2</b> Include in Edit package</span>' +
      '<span><b>3</b> Fix and test</span></div>' +
    '<div class="workspace-header bug-fixing-controls"><p class="mu">' +
      shortlist.size + ' shortlisted · ' + selected.size + ' in the current package' +
      (plan ? ' · <b>' + esc(plan.name) + '</b>' : ' · Create an update first') +
      '</p><button type="button" class="bt on" onclick="' +
      (canPackage ? 'openReleasePlanEditor(' + plan.id + ')' :
        plan ? 'selectLiveTab(\'releases\')' : 'openNewLiveUpdate()') + '">' +
      (canPackage ? 'Open Edit package' : plan ? 'Finish release checkpoints' :
        'Create new update') + '</button></div>' +
    (state.ui?.bugFixError ? '<p class="bad" role="alert">' + esc(state.ui.bugFixError) + '</p>' : '') +
    (state.ui?.bugFixMessage ? '<p class="ok" role="status">' + esc(state.ui.bugFixMessage) + '</p>' : '') +
    (rows.length ? '<div class="bug-table-scroll"><table class="feature-table bug-fixing-table">' +
      '<thead><tr><th>Priority</th><th>Player feedback</th><th>Reports</th>' +
      '<th>Production</th><th>Actions</th></tr></thead><tbody>' +
      rows.map(issue => {
        const inPackage = selected.has(issue.id) || !!issue.planId;
        const shortlisted = shortlist.has(issue.id) || inPackage;
        const job = state.jobs?.[bugKey(issue.id)];
        const percent = job?.need ? Math.min(100,Math.round(job.prog/job.need*100)) : 0;
        return '<tr data-bug-id="' + issue.id + '" data-bug-priority="' + issue.priority + '">' +
          '<td><strong class="' + (colors[issue.priority]||'mu') + '">' + issue.priority + '</strong>' +
            '<small>Severity ' + issue.severity + '/3</small></td>' +
          '<td><b>' + esc(issue.title) + '</b><small>' + esc(issue.description) + '</small>' +
            '<small>Reported ' + issue.age + ' day' + (issue.age === 1 ? '' : 's') + ' ago</small></td>' +
          '<td>' + issue.reports.toLocaleString('en-US') + '<small>Estimated complaints</small></td>' +
          '<td>' + (inPackage ?
            '<span class="' + (job && percent === 100 ? 'ok' : 'mu') + '">' +
              (job && percent === 100 ? 'Ready for Release QA' : 'Engineering · ' + percent + '%') +
              '</span><div class="live-work-bar" role="progressbar" aria-label="' +
              esc(issue.title) + ' production progress" aria-valuenow="' + percent +
              '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + percent +
              '%"></i></div><small>' + Math.round(job?.prog||0) + ' / ' +
              Math.round(job?.need||issue.work) + ' work points</small>' :
            shortlisted ? '<span class="mu">Shortlisted · not yet in production</span>' :
              '<span class="mu">Not started</span>') + '</td>' +
          '<td>' + (inPackage ?
            '<span class="ok">In release package</span><small>Remove through Edit package</small>' :
            '<button type="button" class="bt ' + (shortlisted ? '' : 'on') +
            '" onclick="toggleBugFixShortlist(' + issue.id + ',' + (!shortlisted) + ')"' +
            (canShortlist ? '' : ' disabled title="Plan the next update first"') + '>' +
            (shortlisted ? 'Remove shortlist' : 'Shortlist') + '</button>') +
            '</td></tr>';
      }).join('') + '</tbody></table></div>' :
      '<div class="empty-state"><h4>No reported bugs</h4>' +
        '<p>Player-reported problems will appear here after your live game develops issues.</p></div>') +
    '</section>';
}
function toggleBugFixShortlist(id, selected) {
  const result = shortlistBugFix(runtime.S, id, selected);
  runtime.S.ui ||= {};
  runtime.S.ui.bugFixError = result.ok ? '' : result.error;
  runtime.S.ui.bugFixMessage = result.ok ?
    selected ? 'Bug shortlisted. Select it in Edit package to create an Engineering job.' :
      'Bug removed from the shortlist. Existing packaged repairs were not changed.' : '';
  R(); hud();
  return result.ok === true;
}
export {bugFixingScreen,toggleBugFixShortlist};
