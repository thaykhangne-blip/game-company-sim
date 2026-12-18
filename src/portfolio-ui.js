import { runtime } from './state.js';
import { pendingReleasePlan } from './release-planning.js';
import { $, $f, esc } from './utils.js';
import { setSpeed } from './simulation.js';
import { resetSchedulePage } from './schedule-calendar.js';
import { selectCEOTab, selectTab, selectTrainingTab } from './navigation.js';
import { R, hud, modal, mclose } from './ui.js';
import { otherTitle, swapTitles } from './portfolio-state.js';
import { canExpand, moveEmployee, transferBlocker } from './game-portfolio.js';
import { staffSummary, STAFF_ROLES } from './studio-staff.js';

const titles = state => [state,otherTitle(state)].sort((a,b)=>a.gameId-b.gameId);
const teamName = game => esc(game.g.logo || '🎮')+' '+esc(game.g.n);

export function portfolioPanel(state) {
  if (canExpand(state)) return '<button type="button" class="bt office-create" onclick="setup(true)">+ Create new game</button>';
  return state.otherGame ? '<button type="button" class="bt" onclick="openGameTeams()">Manage teams</button>' : '';
}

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
  return focusGame(id) && selectCEOTab('overview');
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
  return '<section><h3>'+teamName(game)+'</h3><small>'+team.headcount+' / '+team.headcountLimit+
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
  modal('Game teams','<p class="mu">Move staff between games. Skill, salary and career progress stay with them.</p>'+
    '<div role="status">'+esc(message)+'</div><div class="portfolio-grid game-team-list">'+
    teamColumn(first,second,a,b)+teamColumn(second,first,b,a)+'</div>',
    [['Done',()=>{}]],'game-team-dialog');
  const list=$('#md .game-team-list');
  if (list) list.scrollTop=top;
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
