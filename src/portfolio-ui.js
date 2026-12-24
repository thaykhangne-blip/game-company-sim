import { runtime } from './state.js';
import { pendingReleasePlan } from './release-planning.js';
import { $, $f, esc } from './utils.js';
import { setSpeed } from './simulation.js';
import { resetSchedulePage } from './schedule-calendar.js';
import { selectTab, selectTrainingTab, selectSocialTab } from './navigation.js';
import { R, hud, modal, mclose } from './ui.js';
import { pendingDecision } from './pending-decision.js';
import { otherTitle, swapTitles } from './portfolio-state.js';
import { moveEmployee, otherDecision, transferBlocker } from './game-portfolio.js';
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

export function switchSocialGame(id) {
  const state=runtime.S;
  if (!state?.otherGame || id!==state.otherGame.gameId) return false;
  const tab=state.ui.socialTab;
  if (!focusGame(id)) return false;
  selectSocialTab(tab);
  const main=$('#main');
  if (main) main.scrollTop=0;
  return true;
}

export function switchGame() {
  if (!runtime.S?.otherGame || !focusGame(runtime.S.otherGame.gameId)) return false;
  R();hud();
  return true;
}

// A notice can outlive its task. Never dispatch a stale shortcut into another
// project, even when both games have a release with the same plan ID.
export function switchToPendingGame(id,kind,area,planId) {
  const state=runtime.S;
  if (!state?.otherGame || runtime.speed || runtime.modalOpen || state.otherGame.gameId!==id ||
      state.salesReports?.pending?.length || pendingDecision(state)) return false;
  const task=otherDecision(state);
  if (!task || task.kind!==kind || task.area!==area || (task.planId || 0)!==planId) return false;
  return switchGame();
}

function teamColumn(game,destination,team,other) {
  return '<section><h3>'+teamName(game)+'</h3><small>'+team.headcount+
    ' staff · '+$f(team.payroll)+' / week</small>'+
    '<button type="button" class="bt" onclick="recruitForGame('+game.gameId+')">+ Recruit</button>'+
    (team.employees.map(person=>{
      const blocker=transferBlocker(game,destination,person,other);
      const role=person.role==='advisor' ? 'Game advisor · Both games' : STAFF_ROLES.find(r=>r.id===person.role)?.name;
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
    '<div class="assignment-tools"><input type="search" placeholder="Find a name or role" aria-label="Find a name or role"></div>'+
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
