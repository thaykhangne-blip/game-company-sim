import { runtime } from './state.js';
import { esc } from './utils.js';
import { pendingReleasePlan, toggleReleaseBugFix } from './release-planning.js';
import { reportedBugList, bugKey } from './live-bugfixes.js';
import { R, hud } from './ui.js';

function bugFixingScreen(state=runtime.S) {
  const active=pendingReleasePlan(state),rows=reportedBugList(state).filter(issue=>issue.observed);
  const selected=new Set(active?.bugFixIds||[]);
  const colors={Critical:'bad',High:'bad',Medium:'warning',Low:'mu'};
  const count=rows.filter(issue=>issue.priority==='Critical'||issue.priority==='High').length;
  return '<section class="c bug-fixing-screen" data-live-bug-fixing="true">'+
    '<div class="workspace-header"><div><h3>Bug Fixing</h3>'+
      '<p class="mu">Player-reported issues · Most urgent first</p></div>'+
    '<span class="research-status">'+rows.length+' open reports'+
      (count?' · '+count+' high priority':'')+'</span></div>'+
    (!active?'<p class="workspace-notice">Create an update in Overview to assign fixes.</p>':
      '<p class="mu">Current release: <b>'+esc(active.name)+'</b> · '+
        selected.size+' selected · Choosing Work on this update adds an Engineering job to the production queue.</p>')+
    (state.ui?.bugFixMessage ? '<p class="ok" role="status">'+esc(state.ui.bugFixMessage)+'</p>' : '')+
    (state.ui?.bugFixError ? '<p class="bad" role="alert">'+esc(state.ui.bugFixError)+'</p>' : '')+
    (rows.length?'<div class="bug-table-scroll"><table class="feature-table bug-fixing-table">'+
      '<thead><tr><th>Priority</th><th>Player feedback</th><th>Reports</th>'+
      '<th>Work</th><th>Release</th><th>Actions</th></tr></thead><tbody>'+
      rows.map(issue=>{
        const job=state.jobs?.[bugKey(issue.id)];
        const done=job&&job.prog>=job.need;
        const percentage=job&&job.need?Math.min(100,Math.round(job.prog/job.need*100)):0;
        const assigned=selected.has(issue.id);
        return '<tr data-bug-id="'+issue.id+'" data-bug-priority="'+issue.priority+'">'+
          '<td><strong class="'+(colors[issue.priority]||'mu')+'">'+issue.priority+'</strong>'+
            '<small>Severity '+issue.severity+'/3</small></td>'+
          '<td><b>'+esc(issue.title)+'</b>'+
            '<small>'+esc(issue.description)+'</small>'+
            '<small>Reported '+issue.age+' day'+(issue.age===1?'':'s')+' ago</small></td>'+
          '<td>'+issue.reports.toLocaleString('en-US')+'<small>Estimated complaints</small></td>'+
          '<td>'+(!assigned?'—':done?'<span class="ok">Ready for QA</span>':
              '<span>'+percentage+'%</span><div class="live-work-bar"><i style="width:'+
              percentage+'%"></i></div>')+'</td>'+
          '<td>'+(assigned?'<span class="ok">In this update</span>':'<span class="mu">Not assigned</span>')+'</td>'+
          '<td><button class="bt'+(assigned?'':' on')+'" type="button" '+
            'onclick="toggleBugFixAssignment('+issue.id+','+(!assigned)+')"'+
            (!active?' disabled':'')+'>'+(assigned?'Remove from queue':'Work this update')+'</button></td></tr>';
      }).join('')+'</tbody></table></div>':
      '<div class="empty-state"><h4>No reported bugs</h4>'+
        '<p>Player reports will appear here as issues are discovered after release.</p></div>')+
    '</section>';
}
function toggleBugFixAssignment(id,selected) {
  const result=toggleReleaseBugFix(runtime.S,id,selected);
  runtime.S.ui ||= {};
  runtime.S.ui.bugFixError=result.ok?'':result.error||'Could not update bug fixes.';
  runtime.S.ui.bugFixMessage=result.ok?(selected?
    'Bug added to this update and the Engineering production queue.' :
    'Bug removed from this update and its production queue.'):'';
  runtime.S.ui.releasePlanError=result.ok?'':runtime.S.ui.bugFixError;
  R();hud();
  return result.ok===true;
}
export {bugFixingScreen,toggleBugFixAssignment};
