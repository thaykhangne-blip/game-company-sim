import { poolRemaining, resourceRows, setReservations } from './company-resources.js';
import { runtime } from './state.js';
import { pendingReleasePlan } from './release-planning.js';
import { $, $f, esc } from './utils.js';
import { setSpeed } from './simulation.js';
import { resetSchedulePage } from './schedule-calendar.js';
import { selectTab, selectTrainingTab } from './navigation.js';
import { R, hud, modal, mclose } from './ui.js';
import { otherTitle, swapTitles } from './portfolio-state.js';
import { moveEmployee, transferBlocker } from './game-portfolio.js';
import { staffSummary, STAFF_ROLES } from './studio-staff.js';

const titles = state => [state,otherTitle(state)].sort((a,b)=>a.gameId-b.gameId);
const teamName = game => esc(game.g.logo || '🎮')+' '+esc(game.g.n);

// Select by game ID, since two games can both have a plan numbered 1.
// Switch the state before navigating, without rendering an intermediate view.
function focusGame(id) {
  const state=runtime.S;
  if (!state?.g || runtime.modalOpen || state.over) return false;
  if (id===(state.gameId || 1)) return true;
  if (!state.otherGame || id!==state.otherGame.gameId) return false;
  setSpeed(0);
  resetSchedulePage(state);
  swapTitles(state);
  runtime.tab=state.ui.tab || 'ceo';
  return true;
}

export function openGameOffice(id) {
  if (!focusGame(id)) return false;
  selectTab('ceo');
  return true;
}

export function openGameWorkspace(id,planId) {
  const state=runtime.S;
  const game=state?.gameId===id ? state : state?.otherGame;
  if (!game || game.gameId!==id || (pendingReleasePlan(game)?.id || 0)!==planId) return false;
  if (!focusGame(id)) return false;
  if (planId) state.ui.activeReleasePlanId=planId;
  selectTab(state.ph===3?'live':'dev');
  return true;
}

export function switchGame() {
  if (!runtime.S?.otherGame || !focusGame(runtime.S.otherGame.gameId)) return false;
  R();hud();
  return true;
}

function teamColumn(game,destination,team,other) {
  return '<section><h3>'+teamName(game)+'</h3><small>'+team.headcount+
    ' staff · '+$f(team.payroll)+' / week</small>'+
    '<button type="button" class="bt" onclick="recruitForGame('+game.gameId+')">+ Recruit</button>'+
    (team.employees.map(person=>{
      const blocker=transferBlocker(game,destination,person,other);
      const role=STAFF_ROLES.find(r=>r.id===person.role)?.name;
      return '<div class="game-person"><div><b>'+esc(person.name)+'</b><small>'+esc(role)+
        ' · Skill '+person.skill+'</small></div>'+(blocker ? '<small>'+esc(blocker)+'</small>' :
        '<button type="button" class="bt" aria-label="Move '+esc(person.name)+' to '+esc(destination.g.n)+
        '" onclick="transferGameStaff('+game.gameId+','+person.id+')">Move '+(game.gameId===1?'→':'←')+
        '</button>')+'</div>';
    }).join('') || '<p class="mu">No employees yet</p>')+'</section>';
}

export function openGameTeams(message='') {
  if (!runtime.S?.otherGame || runtime.S.over) return;
  setSpeed(0);
  const [first,second]=titles(runtime.S), a=staffSummary(first), b=staffSummary(second);
  const top=$('#md .game-team-list')?.scrollTop || 0;
  const filter=$('#md .assignment-tools input')?.value || '';
  modal('Assign staff','<p class="mu">'+(a.headcount+b.headcount)+' / '+a.headcountLimit+
    ' studio employees · '+$f(a.payroll+b.payroll)+' / week</p>'+
    '<div class="assignment-tools"><input type="search" placeholder="Find a name or role" aria-label="Find a name or role">'+
    '<button class="bt" type="button" onclick="openStudioResources()">Allocate resources</button></div>'+
    '<div role="status">'+esc(message)+'</div><div class="portfolio-grid game-team-list">'+
    teamColumn(first,second,a,b)+teamColumn(second,first,b,a)+'</div>',
    [['Done',()=>{}]],'game-team-dialog');
  const list=$('#md .game-team-list');
  if (!list) return;
  const search=$('#md .assignment-tools input');
  search.oninput=()=>{
    const value=search.value.trim().toLowerCase();
    for (const person of list.querySelectorAll('.game-person'))
      person.hidden=!person.firstElementChild.textContent.toLowerCase().includes(value);
  };
  search.value=filter;
  search.oninput();
  list.scrollTop=top;
}

export function transferGameStaff(from,id) {
  if (!runtime.modalOpen || !runtime.S?.otherGame) return;
  const state=runtime.S;
  const [source,destination]=state.gameId===from ? [state,state.otherGame] : [state.otherGame,state];
  const person=source.staff.employees.find(e=>e.id===id);
  const problem=moveEmployee(state,from,id);
  if (!problem) R();
  openGameTeams(problem || person.name+' joined '+destination.g.n+'.');
}

export function recruitForGame(id) {
  if (!runtime.S?.otherGame || ![1,2].includes(id)) return;
  mclose();
  if (focusGame(id)) selectTrainingTab('recruitment');
}

export function manageGameStaff(id) {
  if (focusGame(id)) selectTrainingTab('staff');
}

export function openStudioResources() {
  const state=runtime.S;
  if (!state?.otherGame || state.over) return;
  setSpeed(0);
  const games=titles(state), rows=resourceRows(state);
  const number=value=>value.toLocaleString('en-US');
  const content='<p class="mu">Reserve a minimum for each game. Both games can use the rest.</p>'+
    '<div class="resource-grid"><div class="resource-row resource-head"><b>Studio pool</b>'+
    games.map(g=>'<b>'+teamName(g)+'</b>').join('')+'<b>Free</b></div>'+
    rows.map(({key,label,total,used})=>'<div class="resource-row" data-pool="'+key+'">'+
      '<div><b>'+label+'</b><small>'+number(total)+' total</small></div>'+
      games.map((g,i)=>'<label data-title="'+esc(g.g.n)+'"><input type="number" min="0" step="1" inputmode="numeric" max="'+total+
        '" data-game="'+g.gameId+'" aria-label="'+esc(g.g.n)+' · '+label+'" value="'+state.studioResources[g.gameId][key]+'">'+
        (key==='training'||key==='interns'||key==='office'?'<small>'+used[i]+' used</small>':'')+'</label>').join('')+
      '<output></output></div>').join('')+'</div>'+
    '<div class="resource-footer"><small>Occupied seats count first. Spending uses the game’s reserve first. Payroll and bills always get paid.</small>'+
    '<button class="bt" type="button" data-clear>Clear reserves</button></div>'+
    '<div class="bad" role="alert"></div>';
  function readForm() {
    const values={1:{},2:{}};
    for (const {key,total,used} of rows) {
      const row=dialog.querySelector('[data-pool="'+key+'"]');
      const amounts=games.map(({gameId})=>values[gameId][key]=row.querySelector('[data-game="'+gameId+'"]').valueAsNumber);
      const free=poolRemaining(total,used,amounts);
      const valid=amounts.every(n=>Number.isSafeInteger(n) && n>=0) && free>=0;
      row.classList.toggle('bad',!valid);
      row.querySelector('output').textContent=Number.isFinite(free)?number(free):'—';
    }
    return values;
  }
  function apply() {
    if (runtime.S!==state || !state.otherGame) return;
    const issue=setReservations(state,readForm());
    if (issue) {
      dialog.querySelector('[role=alert]').textContent=issue;
      return false;
    }
    R();hud();
  }
  modal('Allocate resources',content,[['Save allocation',apply],['Cancel',()=>{}]],'game-team-dialog resource-dialog');
  const dialog=$('#md .resource-dialog');
  function refresh() {
    dialog.querySelector('[role=alert]').textContent='';
    readForm();
  }
  dialog.oninput=refresh;
  dialog.querySelector('[data-clear]').onclick=()=>{
    for (const input of dialog.querySelectorAll('input')) input.value=0;
    refresh();
  };
  refresh();
}
