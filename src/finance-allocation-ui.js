import { runtime } from './state.js';
import { $, $f, esc } from './utils.js';
import { setSpeed } from './simulation.js';
import { R, hud, modal } from './ui.js';
import { otherTitle } from './portfolio-state.js';
import { managementCoverage } from './department-managers.js';
import { managerHeadFor } from './organization-model.js';
import { delegateFinanceAllocation, policyFor, stopFinanceAllocation } from './department-automation.js';
import { ALLOCATION, allocationGames, controlsAllocation, forecastReservations } from './finance-allocation.js';
import { poolRemaining, resourceRows, setReservations } from './company-resources.js';

const teamName = game => esc(game.g.logo || '🎮')+' '+esc(game.g.n);
const modes={assisted:'Suggestions',supervised:'CEO approval',autonomous:'Automatic'};
const number=n=>n.toLocaleString('en-US');
const show=(key,n)=>key==='cash'?$f(n):number(n)+(key==='qa'?'%':key==='research'?' RP':'');
const labels={cash:'Cash',research:'Research',office:'Office seats',training:'Training slots',
  interns:'Internships',qa:'QA lab time'};

function allocationTable(state,data) {
  const games=allocationGames(state);
  return '<div class="finance-reserves"><div class="reserve-line reserve-labels"><b>Studio pool</b>'+
    games.map(g=>'<b>'+teamName(g)+'</b>').join('')+'<b>Free</b></div>'+
    resourceRows(state).map(({key,total,used})=>{
      const planned=games.map(g=>data[g.gameId][key]);
      const occupied=planned.map((n,i)=>Math.max(n,used[i]));
      const free=poolRemaining(total,used,planned);
      const share=n=>total?100*n/Math.max(total,occupied[0]+occupied[1]):0;
      return '<div class="reserve-line"><div><b>'+labels[key]+'</b><small>'+show(key,total)+' total</small></div>'+
        planned.map((n,i)=>'<div title="'+number(n)+' reserved"><b>'+show(key,n)+'</b>'+
          (used[i]?'<small>'+number(used[i])+' used</small>':'')+'</div>').join('')+
        '<b>'+show(key,free)+'</b><div class="reserve-bar" aria-hidden="true">'+
        occupied.map(n=>'<i style="width:'+share(n)+'%"></i>').join('')+'</div></div>';
    }).join('')+'</div>';
}

// Keep the free balance current as daily sales land, without replacing the
// manager buttons or any edits in the allocation dialog.
export function refreshFinanceResources(state) {
  const table=$('#main .finance-allocation .finance-reserves');
  if (table && state.otherGame && state.studioResources)
    table.outerHTML=allocationTable(state,state.studioResources);
}

function financeManagers(state) {
  return [state,otherTitle(state)].sort((a,b)=>a.gameId-b.gameId).map(game=>{
    const head=managerHeadFor(game,'finance'), policy=policyFor(game,'finance');
    const coverage=managementCoverage(game,'finance');
    const last=game.departmentAutomation?.audit?.findLast(row=>row.action===ALLOCATION &&
      ['executed','approved'].includes(row.outcome));
    return {game,head,policy,coverage,last,owner:controlsAllocation(game)};
  });
}

export function financeResources(state) {
  if (!state?.otherGame || !state.studioResources) return '';
  const managers=financeManagers(state), owner=managers.find(m=>m.owner);
  const lead=owner?.head?.employee;
  const automatic=owner && owner.policy.mode==='autonomous';
  const status=owner ? (owner.coverage.available ? modes[owner.policy.mode] : 'Paused') : 'Manual';
  const info=owner ? (lead?esc(lead.name)+' · ':'')+(owner.coverage.available ?
    (automatic?'Rebalances each week':'Submits a weekly proposal') : esc(owner.coverage.reason))+
    (owner.last?' · Last applied in week '+(Math.floor(owner.last.day/7)+1):'') :
    'Both games can use the unreserved balance.';
  return '<section class="c workspace-panel finance-allocation"><div class="workspace-header">'+
    '<div><h3>Resource allocation</h3><p class="mu">'+info+'</p></div>'+
    '<div class="workspace-actions"><span class="research-status">'+status+'</span>'+
    (owner?'<button class="bt" onclick="takeOverAllocation()">Stop delegation</button>':'')+
    '<button class="bt on" onclick="openStudioResources()">Allocate resources</button></div></div>'+
    allocationTable(state,state.studioResources)+
    '<p class="mu">Each game’s column shows its reserve. Occupied places count toward that reserve.</p></section>'+
    '<section class="c workspace-panel finance-delegation"><div class="workspace-header"><div><h3>Finance managers</h3>'+
    '<p class="mu">One manager can balance both games using payroll, staffing needs and upcoming releases.</p></div></div>'+
    '<div class="portfolio-grid">'+managers.map(({game,coverage,owner,head,policy})=>{
      const local=game.gameId===state.gameId;
      const active=owner && policy.mode==='autonomous';
      return '<article class="config-frame"><div><small>'+teamName(game)+'</small>'+
        '<b>'+esc(head?.employee.name || 'No Finance manager')+'</b>'+
        (head && !coverage.available ? '<small>'+esc(coverage.reason)+'</small>' : '')+'</div>'+
        '<div class="workspace-actions">'+
        (active ? '<span class="research-status">'+(coverage.available?'Delegated':'Paused')+'</span>' :
          coverage.available?'<button type="button" class="bt on" onclick="reviewFinanceDelegation('+game.gameId+')">Delegate weekly</button>':'')+
        (local?'<button type="button" class="bt" onclick="selectManagerDepartment(\'finance\')">'+
          (head?'Permissions':'Appoint manager')+'</button>':'')+'</div></article>';
    }).join('')+'</div></section>';
}

export function takeOverAllocation() {
  const state=runtime.S;
  if (!state?.otherGame || state.over) return;
  stopFinanceAllocation(state);
  stopFinanceAllocation(otherTitle(state));
  R();hud();
}

export function reviewFinanceDelegation(id) {
  const state=runtime.S;
  if (!state?.otherGame || state.over || runtime.modalOpen) return;
  const manager=financeManagers(state).find(m=>m.game.gameId===id);
  if (!manager?.coverage.available) return;
  setSpeed(0);
  const policy=manager.policy;
  const extra=policy.mode!=='autonomous' && policy.permissions.includes('work-recovery');
  modal('Delegate weekly allocation','<p><b>'+esc(manager.head.employee.name)+'</b> will set these reserves now and rebalance both games every week.</p>'+
    allocationTable(state,forecastReservations(state))+
    '<p class="mu">This replaces current reserves. Hiring, transfers and purchases stay separate.</p>'+
    (extra?'<p>Autonomous mode will also enable the existing Finance workload permission.</p>':'')+
    '<div role="alert" class="bad"></div>',
    [['Delegate weekly',()=>{
      if (runtime.S!==state) return;
      const result=delegateFinanceAllocation(state,id);
      if (!result.ok) {
        $('#md [role=alert]').textContent=result.error;
        return false;
      }
      R();hud();
    }],['Cancel',()=>{}]],'game-team-dialog finance-preview');
}

export function openStudioResources() {
  const state=runtime.S;
  if (!state?.otherGame || state.over) return;
  setSpeed(0);
  const games=allocationGames(state), rows=resourceRows(state);
  const delegated=games.some(controlsAllocation);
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
    takeOverAllocation();
  }
  modal('Allocate resources',content+(delegated?'<p>Saving stops weekly delegation.</p>':''),
    [[delegated?'Save &amp; take over':'Save allocation',apply],['Cancel',()=>{}]],'game-team-dialog resource-dialog');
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
