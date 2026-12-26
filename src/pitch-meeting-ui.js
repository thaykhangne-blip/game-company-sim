import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { modal } from './ui.js';
import { uiIcon } from './ui-icons.js';
import { pitchAgenda, pitchProblem, preparePitch, pitchEstimate } from './pitch-meeting.js';
import { nextVersion } from './releases.js';
import { crewCost } from './game-portfolio.js';

let room=null;
const icons={development:'catalog',operations:'planner',marketing:'marketing',qa:'qa',hr:'people',finance:'budget'};
const edited=(area,agenda)=>area.fields.some(({key})=>agenda.values[key]!==agenda.defaults[key]);
function editor({key,label,options,min,max},value) {
  const id='pitch-'+key;
  const control=options?'<select id="'+id+'">'+Object.entries(options).map(([id,text])=>
    '<option value="'+esc(id)+'"'+(id===value?' selected':'')+'>'+esc(text)+'</option>').join('')+'</select>':
    '<input id="'+id+'" type="number" step="1" min="'+min+'" max="'+max+'" value="'+value+'">';
  return '<label class="pitch-field"><span>'+esc(label)+'</span>'+control+'</label>';
}
const action=(id,verb,label,attrs='')=>'<button type="button" class="bt" data-pitch-action="'+verb+
  '" onclick="pitchAction(\''+verb+'\',\''+id+'\')" '+attrs+'>'+label+'</button>';

function pitchRow(area,agenda,results=false) {
  const {id,label,speaker,fields}=area;
  const open=!results && agenda.editing===id;
  const accepted=agenda.accepted.has(id);
  return '<article class="pitch-row" data-pitch="'+id+'" data-agreed="'+accepted+'">'+
    '<span class="pitch-avatar" aria-hidden="true">'+(speaker?esc(speaker.split(/\s+/).slice(0,2).map(s=>s[0]).join('')):uiIcon(icons[id]))+'</span>'+
    '<div class="pitch-body"><h4>'+esc(label)+'</h4><span class="pitch-by">'+esc(speaker||'CEO-led')+'</span>'+
    '<p>'+esc(area.say(agenda.values))+'</p></div>'+
    (results?'<small>'+(edited(area,agenda)?'Edited':'Agreed')+'</small>':
      '<div class="pitch-controls">'+(open?action(id,'save','Save')+action(id,'discard','Undo'):
        action(id,'ok',accepted?'✓ OK':'OK','aria-pressed="'+accepted+'" aria-label="OK, '+esc(label)+'"')+
        action(id,'edit','Edit','aria-label="Edit '+esc(label)+'"'))+'</div>')+
    (open?'<div class="pitch-editor">'+fields.map(f=>editor(f,agenda.values[f.key])).join('')+
      '<p id="pitch-field-error" class="bad" role="alert"></p></div>':'')+'</article>';
}
const rows=agenda=>agenda.areas.map(area=>pitchRow(area,agenda)).join('');
function draw(agenda,focus) {
  const list=$('#pitch-list');
  if(list) {
    list.removeAttribute?.('data-motion-direction');
    list.innerHTML=rows(agenda);
  }
  if(focus) {
    const target=$(focus);
    target?.focus?.();
    if(target?.getAttribute?.('aria-pressed')==='true') target.classList.add('motion-approved');
  }
}
function readEditor(agenda) {
  if(!agenda.editing)return true;
  const area=agenda.areas.find(a=>a.id===agenda.editing);
  const next={...agenda.values};
  for(const {key,options} of area.fields) {
    const value=$('#pitch-'+key)?.value;
    next[key]=options?value:value?.trim()?Number(value):NaN;
  }
  const invalid=pitchProblem(area,next);
  if(invalid) {
    const error=$('#pitch-field-error');
    if(error)error.textContent=invalid.error;
    queueMicrotask(()=>$('#pitch-'+invalid.key)?.focus?.());
    return false;
  }
  agenda.values=next;
  agenda.accepted.add(area.id);
  agenda.editing=null;
  room?.onScope?.(agenda);
  return true;
}
function current(session) {
  return session && room===session && runtime.MB[0]===session.submit && runtime.S===session.state &&
    runtime.S.g===session.game && runtime.S.gameId===session.gameId && runtime.S.d===session.day &&
    runtime.S.cash===session.cash && runtime.S.ph===session.phase && !runtime.S.over;
}
export function pitchAction(verb,id) {
  if(!current(room))return false;
  if(verb==='revise') {
    room.result=null;
    showStep(room);
    return true;
  }
  if(room.result)return false;
  const {agenda}=room;
  const area=agenda.areas.find(row=>row.id===id);
  if(!area)return false;
  if(verb==='discard')agenda.editing=null;
  else if(!readEditor(agenda))return false;
  if(verb==='ok') {
    if(agenda.accepted.has(id))agenda.accepted.delete(id);
    else agenda.accepted.add(id);
  }
  if(verb==='edit')agenda.editing=id;
  draw(agenda,verb==='edit'?'#pitch-'+area.fields[0].key:
    '[data-pitch="'+id+'"] [data-pitch-action="'+(verb==='ok'?'ok':'edit')+'"]');
  return true;
}
function newAgenda(session,series) {
  const agenda=pitchAgenda(session.state,session.mode,series,session===room?Number($('#new-live-release-week')?.value)||session.week:session.week);
  agenda.accepted=new Set();
  return agenda;
}
// Keep independent proposals when the CEO compares a feature and a major version.
export function changePitchSeries(series) {
  if(!current(room)||room.mode!=='update'||room.result||!['major','minor'].includes(series))return false;
  if(series===room.agenda.series)return true;
  if(!readEditor(room.agenda))return false;
  room.agenda=room.agendas[series]??=newAgenda(room,series);
  draw(room.agenda);
  room.onScope?.(room.agenda);
  $('#pitch-list')?.setAttribute?.('data-motion-direction',series==='major'?'forward':'back');
  return true;
}
function resultsMarkup(session) {
  const {plan,details,next,quote}=session.result;
  const title=plan?plan.name:next.g.n;
  const estimate=plan?pitchEstimate(session.state,session.agenda,plan.targetWeek):null;
  const facts=plan?[next.g.n,'v'+nextVersion(next,plan.versionBump==='major'?'major':'event'),'Week '+plan.targetWeek,
    estimate.count+' planned items',estimate.work+' WP', $f(estimate.cost)+' estimated production',
    'Projected polish '+estimate.projected.score+'/100']:
    [next.studio?.name,next.studio?.ceo?'CEO '+next.studio.ceo:'',quote.work+' WP', $f(quote.cost)+' in features',
      details.hire?'Hire 5 employees · '+$f(crewCost):'',details.assign?'Assign staff after creation':''];
  const picks=quote?.areas.flatMap(a=>a.selected.map(item=>item.label))||[];
  return '<header class="pitch-report"><span>CEO Brief · Draft</span><h3>'+esc(title)+'</h3>'+
    '<p>'+esc(facts.filter(Boolean).join(' · '))+'</p>'+
    (estimate?'<p class="mu">'+(estimate.cost>session.agenda.values.budget ?
      'Base production exceeds the budget by '+$f(estimate.cost-session.agenda.values.budget)+'. ' : '')+
      'Review costs and assignments in the CEO Brief. Nothing is commissioned yet.</p>':'')+
    (picks.length?'<p>'+esc(picks.join(' · '))+'</p>':'')+'</header>'+
    session.agenda.areas.map(area=>pitchRow(area,session.agenda,true)).join('')+
    action('','revise','Edit meeting');
}
function showStep(session) {
  const review=!!session.result;
  const form=$('#pitch-room'), summary=$('#pitch-results'),button=$('#md .modal-actions button');
  if(form)form.hidden=review;
  if(summary) {
    summary.hidden=!review;
    summary.innerHTML=review?resultsMarkup(session):'';
  }
  (review?summary:form)?.setAttribute?.('data-motion-direction',review?'forward':'back');
  const heading=$('#modal-title');
  if(heading)heading.textContent=review?'Meeting results':session.title;
  if(button)button.textContent=review?(session.result.details.hire?'Hire crew & create CEO Brief':'Create CEO Brief'):'OK all & review';
  queueMicrotask(()=>{
    if(!current(session))return;
    const panel=$('#md > .pitch-dialog');
    if(panel)panel.scrollTop=0;
    if(heading){heading.tabIndex=-1;heading.focus?.();}
  });
}
function issue(message) {
  const error=$('#pitch-error');
  if(error) {
    error.textContent=message;
    queueMicrotask(()=>error.focus?.());
  }
  return false;
}
function advance(session) {
  if(!current(session))return issue('The project changed. Cancel and reopen the meeting.');
  const error=$('#pitch-error');
  if(error)error.textContent='';
  if(!session.result) {
    if(!readEditor(session.agenda))return false;
    const details=session.read();
    if(!details)return false;
    if(details.series && !changePitchSeries(details.series))return false;
    draw(session.agenda);
    const staged=preparePitch(session.state,session.agenda,details);
    if(staged.error)return issue(staged.error);
    session.result=staged;
    showStep(session);
    session.result={details};
    return false; // mc keeps the dialog open, with the original inputs intact.
  }
  // Revalidate on the latest state. Do not roll back settings, saves or
  // activity outside the dialog, or overwrite a newly created release.
  const result=preparePitch(session.state,session.agenda,session.result.details);
  if(result.error)return issue(result.error);
  room=null;
  runtime.MB=[];
  const state=session.state;
  for(const key of Object.keys(state))if(!Object.hasOwn(result.next,key))delete state[key];
  Object.assign(state,result.next);
  session.finish(result);
  return true;
}
export function openPitchMeeting({title,form,mode,week,read,finish,cancel,initialAgenda,onScope}) {
  const state=runtime.S;
  const session={state,game:state.g,gameId:state.gameId,day:state.d,cash:state.cash,phase:state.ph,
    title:'Pitch meeting · '+title,mode,week,read,finish,onScope,agendas:{}};
  session.agenda=session.agendas.minor=initialAgenda||newAgenda(session,'minor');
  session.agenda.accepted=new Set();
  session.submit=()=>advance(session);
  room=session;
  const body='<div id="pitch-room"><div class="pitch-layout"><section class="pitch-project">'+
    '<h3>'+uiIcon('brief')+(mode==='update'?'Release proposal':'Game proposal')+'</h3>'+form+
    '</section><section aria-label="Department pitches"><h3>'+uiIcon('departments')+'Department pitches</h3>'+
    '<div id="pitch-list">'+rows(session.agenda)+'</div></section></div></div>'+
    '<section id="pitch-results" hidden></section><p id="pitch-error" role="alert" class="bad" tabindex="-1"></p>';
  modal(esc(session.title),body,[['OK all &amp; review',session.submit],['Cancel',()=>{
    if(room===session){room=null;runtime.MB=[];}
    cancel?.();
  }]],'pitch-dialog '+(mode==='update'?'config-dialog':'studio-create-dialog'));
  return session.submit;
}
