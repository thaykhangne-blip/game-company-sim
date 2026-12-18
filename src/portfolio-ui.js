import { runtime } from './state.js';
import { PHASES } from './config.js';
import { $, n, $f, esc } from './utils.js';
import { setSpeed } from './simulation.js';
import { resetSchedulePage } from './schedule-calendar.js';
import { selectTrainingTab } from './navigation.js';
import { R, hud, modal, mclose } from './ui.js';
import { otherTitle, swapTitles } from './portfolio-state.js';
import { canExpand, moveEmployee, transferBlocker } from './game-portfolio.js';
import { pendingDecision } from './pending-decision.js';
import { staffSummary, STAFF_ROLES } from './studio-staff.js';

const titles = state => [state,otherTitle(state)].sort((a,b)=>a.gameId-b.gameId);
const teamName = game => esc(game.g.logo || '🎮')+' '+esc(game.g.n);

export function portfolioPanel(state) {
  if (canExpand(state)) return '<section class="c workspace-panel portfolio-start">'+
    '<div><h3>Second game</h3><small>Build a new team while '+esc(state.g.n)+
    ' stays live. Both games share cash and research.</small></div>'+
    '<button type="button" class="bt" onclick="setup(true)">+ Start second game</button></section>';
  if (!state.otherGame) return '';
  return '<section class="c workspace-panel portfolio-panel"><header><h3>Games</h3>'+
    '<button type="button" class="bt" onclick="openGameTeams()">Manage teams</button></header>'+
    '<div class="portfolio-grid">'+titles(state).map(game=>{
      const current=state===game, live=game.ph===3;
      const plan=game.releasePlans.find(p=>['draft','qa','ready'].includes(p.status));
      const version=game.releases.at(-1)?.version || '1.0.0';
      const status=live ? 'Live · v'+esc(version) : PHASES[game.ph];
      const next=live ? (plan ? esc(plan.name)+(plan.targetWeek ? ' · Week '+plan.targetWeek : '') : 'No update scheduled') :
        game.lw ? 'Launch · Week '+game.lw : 'Launch date open';
      const pending=pendingDecision(game);
      return '<article class="portfolio-game'+(current?' selected':'')+'">'+
        '<header><strong>'+teamName(game)+'</strong>'+(current?'<span>Selected</span>':
          '<button type="button" class="bt" onclick="switchGame()">Switch</button>')+'</header>'+
        '<small>'+status+' · '+game.staff.employees.length+' staff</small>'+
        '<div class="portfolio-stats">'+(live?'<span><b>'+n(game.mau)+'</b> players</span>'+
          '<span><b>'+$f(game.drev)+'</b> today</span>':'<span><b>'+$f(staffSummary(game).payroll)+
          '</b> weekly payroll</span>')+'</div>'+
        (pending?'<small class="portfolio-alert">! '+esc(pending.message)+'</small>':'<small>'+next+'</small>')+'</article>';
    }).join('')+'</div></section>';
}

export function switchGame() {
  const state=runtime.S;
  if (!state?.otherGame || runtime.modalOpen || state.over) return false;
  setSpeed(0);
  resetSchedulePage(state);
  swapTitles(state);
  runtime.tab=state.ui.tab || 'ceo';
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
  if (runtime.S.gameId!==id) switchGame();
  selectTrainingTab('recruitment');
}
