import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { R, hud } from './ui.js';
import { validStaffState } from './studio-staff.js';
import { TEAM_ROLES, INTERNSHIP_WEEKS, INTERN_STIPEND,
  validWorkforce, workforceSummary, hireIntern, endInternship,
  setTeamRotation, setOutsourcing } from './workforce-teams.js';

const NAMES={
  des:'Design',art:'Art & Animation',eng:'Engineering',cm:'Community',
  tester:'QA',ops:'Live Operations',marketing:'Marketing'
};
const formatNames=workers=>workers.length ?
  workers.map(person=>esc(person.name)).join(', ') : '<span class="mu">No staff</span>';
function teamRows(summary) {
  return summary.roles.map(row=>{
    const active=row.active==='All' ? 'All available' : 'Team '+row.active;
    const reserve=row.reserve?'Team '+row.reserve+' · light duty':'No rotation';
    return '<tr><th scope="row">'+esc(NAMES[row.role]||row.role)+'</th>' +
      '<td><strong>'+active+'</strong><small>'+reserve+'</small></td>' +
      '<td>'+formatNames(row.teams.A)+'</td>' +
      '<td>'+formatNames(row.teams.B)+'</td>' +
      '<td>'+row.interns.length+'</td>' +
      '<td>'+(row.outsourced?row.outsourced.toFixed(1)+' pts':'—')+'</td>' +
      '<td><button type="button" class="bt" onclick="hireWorkforceIntern(\''+
        row.role+'\')"'+(summary.internCount>=summary.internLimit||
          !(row.teams.A.length+row.teams.B.length)?' disabled':'')+
        '>Hire intern</button></td></tr>';
  }).join('');
}
function internshipRows(summary) {
  const interns=summary.roles.flatMap(row=>row.interns.map(intern=>({
    intern,role:row.role
  })));
  if(!interns.length)return '<p class="mu">No current internships.</p>';
  return '<div class="staff-table-scroll" role="region" aria-label="Current internships" tabindex="0">'+
    '<table class="staff-table"><thead><tr><th>Name</th><th>Function</th>'+
    '<th>Squad</th><th>Level</th><th>Fatigue</th><th>Ends</th><th>Weekly pay</th>'+
    '<th></th></tr></thead><tbody>'+interns.map(({intern,role})=>
      '<tr><th scope="row">'+esc(intern.name)+'</th><td>'+esc(NAMES[role])+'</td>'+
      '<td>Team '+intern.team+'</td><td>'+intern.skill+' / 2</td>'+
      '<td>'+intern.fatigue+'%</td><td>Week '+intern.endWeek+'</td>'+
      '<td>'+$f(intern.stipend)+'</td><td><button class="bt" type="button" '+
      'onclick="endWorkforceIntern('+intern.id+')">End contract</button></td></tr>').join('')+
    '</tbody></table></div>';
}
function workforceTeamsScreen(state=runtime.S) {
  if(!state?.g)return '<section class="c empty-state">Create a game to organize teams.</section>';
  const data=workforceSummary(state),notice=state.ui?.workforceError||state.ui?.workforceMessage;
  return (state.otherGame?'<section class="c workspace-panel portfolio-start"><h3>'+esc(state.g.n)+
    '</h3><button type="button" class="bt" onclick="openGameTeams()">Move staff between games</button>'+
    '<button type="button" class="bt" onclick="openStudioResources()">Allocate resources</button></section>':'')+
    '<section class="c workspace-panel"><div class="workspace-header"><div>'+
    '<h3>Functional teams</h3><p class="mu">Squads alternate active and lighter-duty weeks within each specialty. Reserve staff keep 45% throughput while recovering fatigue.</p></div>'+
    '<button class="bt" type="button" onclick="selectTrainingTab(\'recruitment\')">Recruit staff</button></div>'+
    (notice?'<p class="'+(state.ui.workforceError?'bad':'ok')+'">'+esc(notice)+'</p>':'')+
    '<div class="workspace-grid"><label class="config-frame"><b>Team schedule</b>'+
    '<select aria-label="Team schedule" onchange="changeWorkforceRotation(this.value)">'+
    '<option value="automatic"'+(data.rotation==='automatic'?' selected':'')+'>Rotate A / B weekly</option>'+
    '<option value="all-hands"'+(data.rotation==='all-hands'?' selected':'')+'>All hands every week</option>'+
    '</select></label><label class="config-frame"><b>Overflow outsourcing</b>'+
    '<select aria-label="Overflow outsourcing" onchange="changeWorkforceOutsourcing(this.value)">'+
    '<option value="auto"'+(data.outsourcing==='auto'?' selected':'')+'>Auto-cover projected bottlenecks</option>'+
    '<option value="off"'+(data.outsourcing==='off'?' selected':'')+'>Disabled</option>'+
    '</select></label></div>'+
    '<div class="workspace-stats">'+
    '<div><small>'+(state.otherGame?'Assigned staff':'Permanent staff')+'</small><strong>'+((state.staff?.employees||[]).length)+'</strong></div>'+
    '<div><small>Internships</small><strong>'+data.internCount+' / '+data.internLimit+'</strong></div>'+
    '<div><small>Outsource cost this week</small><strong>'+
       $f(data.lastOutsourcing?.week===data.week ? data.lastOutsourcing.cost:0)+'</strong></div>'+
    '<div><small>Active squad</small><strong>'+
      (data.rotation==='automatic'?'A / B':'All')+'</strong></div></div>'+
    '<div class="staff-table-scroll" role="region" aria-label="Functional team roster" tabindex="0">'+
    '<table class="staff-table"><thead><tr><th>Function</th><th>Schedule</th>'+
    '<th>Team A</th><th>Team B</th><th>Interns</th><th>Overflow</th><th></th>'+
    '</tr></thead><tbody>'+teamRows(data)+'</tbody></table></div></section>'+
    '<section class="c workspace-panel"><div class="workspace-header"><div><h3>Internships</h3>'+
    '<p class="mu">'+INTERNSHIP_WEEKS+'-week paid contracts · $600 recruitment, '+
    $f(INTERN_STIPEND)+'/week · lower capacity than permanent specialists.</p></div></div>'+
    internshipRows(data)+'</section>';
}
function resultNotice(result, success) {
  runtime.S.ui ||= {};
  runtime.S.ui.workforceError=result.ok?'':result.error||'Team action unavailable.';
  runtime.S.ui.workforceMessage=result.ok?success:'';
  R();hud();return result.ok;
}
function ready() {
  return runtime.S?.g&&validStaffState(runtime.S)&&validWorkforce(runtime.S);
}
function hireWorkforceIntern(role) {
  if(!ready())return resultNotice({ok:false,error:'Workforce records need recovery.'},'');
  const result=hireIntern(runtime.S,role);
  return resultNotice(result,result.ok?result.intern.name+' hired for Team '+
    result.intern.team+'. Contract ends in Week '+result.intern.endWeek+'.':'');
}
function endWorkforceIntern(id) {
  if(!ready())return resultNotice({ok:false,error:'Workforce records need recovery.'},'');
  const result=endInternship(runtime.S,id);
  return resultNotice(result,result.ok?result.intern.name+' finished their internship.':'');
}
function changeWorkforceRotation(mode) {
  if(!ready())return resultNotice({ok:false,error:'Workforce records need recovery.'},'');
  const result=setTeamRotation(runtime.S,mode);
  return resultNotice(result,result.ok?'Team rotation updated.':'');
}
function changeWorkforceOutsourcing(mode) {
  if(!ready())return resultNotice({ok:false,error:'Workforce records need recovery.'},'');
  const result=setOutsourcing(runtime.S,mode);
  return resultNotice(result,result.ok?'Outsourcing policy updated.':'');
}
export {workforceTeamsScreen,hireWorkforceIntern,endWorkforceIntern,
  changeWorkforceRotation,changeWorkforceOutsourcing};
