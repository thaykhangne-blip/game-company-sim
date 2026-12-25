import { hasStudio } from './studio-identity.js';
import { internshipSeats, projectCash, projectSeats } from './company-resources.js';
// Functional team rotations, paid internships and bounded overflow contractors.
// Kept independent from the production engine and compatible with old saves.
import { recordFinance } from './finance-model.js';

const TEAM_ROLES = Object.freeze(['des','art','eng','cm','tester','ops','marketing']);
const PRODUCTION_ROLES = Object.freeze(['des','art','eng','cm']);
const RESERVE_SHARE = .45;
const INTERNSHIP_WEEKS = 12;
const INTERN_STIPEND = 400;
const INTERN_FEE = 600;
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => integer(value) && value > 0;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const weekOf = state => Math.floor(Math.max(0, state?.d || 0) / 7) + 1;
const staffFor = (state,role) => (state?.staff?.employees || [])
  .filter(employee => employee.role === role).sort((a,b) => a.id-b.id);
const internshipLimit = state => projectSeats(state,'interns',internshipSeats(state?.staff?.facilities?.office || 0));
const internNames = ['Ari Vale','Mina Park','Kai Rowan','Lena Hart','Niko Lin','Rin Moon',
  'Sora Reed','Jun Stone','Ada Mori','Theo Lake','Iris Lane','Maya Aster'];

function initialWorkforce(state) {
  return {version:1,rotation:'automatic',outsourcing:'auto',assignments:{},
    interns:[],nextInternId:1,completedInternships:0,
    lastWeek:Math.max(0,weekOf(state)-1),
    lastOutsourcing:{week:0,cost:0,capacity:{}}};
}
function migrateWorkforce(state) {
  if(!object(state))return state;
  if(state.workforce===undefined)state.workforce=initialWorkforce(state);
  const w=state.workforce;
  if(!object(w)||w.version!==1||!object(w.assignments))return state;
  const employees=(state.staff?.employees||[]).filter(e=>TEAM_ROLES.includes(e.role));
  const validIds=new Set(employees.map(e=>String(e.id)));
  for(const id of Object.keys(w.assignments))
    if(!validIds.has(id))delete w.assignments[id];
  for(const role of TEAM_ROLES){
    const workers=employees.filter(e=>e.role===role).sort((a,b)=>a.id-b.id);
    let a=workers.filter(e=>w.assignments[e.id]==='A').length;
    let b=workers.filter(e=>w.assignments[e.id]==='B').length;
    for(const employee of workers){
      if(['A','B'].includes(w.assignments[employee.id]))continue;
      w.assignments[employee.id]=a<=b?'A':'B';
      if(w.assignments[employee.id]==='A')a++;else b++;
    }
    // Never leave a whole functional role resting on alternate weeks.
    if(workers.length>1 && (!a||!b)){
      const moved=workers[workers.length-1];
      w.assignments[moved.id]=a?'B':'A';
    }
  }
  return state;
}
function validWorkforce(state) {
  if(state?.workforce===undefined)return true;
  const w=state.workforce,week=weekOf(state);
  if(!object(w)||w.version!==1||!['automatic','all-hands'].includes(w.rotation)||
     !['auto','off'].includes(w.outsourcing)||!object(w.assignments)||
     !Array.isArray(w.interns)||w.interns.length>24||!positive(w.nextInternId)||
     !integer(w.completedInternships)||!integer(w.lastWeek)||w.lastWeek>week||
     !object(w.lastOutsourcing)||!integer(w.lastOutsourcing.week)||
     w.lastOutsourcing.week>week||!integer(w.lastOutsourcing.cost)||
     !object(w.lastOutsourcing.capacity)||
     !Object.entries(w.lastOutsourcing.capacity).every(([role,value])=>
       PRODUCTION_ROLES.includes(role)&&finite(value)&&value>=0&&value<=100))return false;
  const employees=(state?.staff?.employees||[]).filter(e=>TEAM_ROLES.includes(e.role));
  if(Object.keys(w.assignments).length!==employees.length ||
     !Object.entries(w.assignments).every(([id,team])=>
       /^[1-9]\d*$/.test(id)&&['A','B'].includes(team)&&
       employees.some(employee=>employee.id===Number(id))))return false;
  const used=new Set();
  return w.interns.every(intern=>{
    if(!object(intern)||!positive(intern.id)||intern.id>=w.nextInternId||
       used.has(intern.id)||typeof intern.name!=='string'||!intern.name.trim()||
       intern.name.length>40||!TEAM_ROLES.includes(intern.role)||
       !['A','B'].includes(intern.team)||!integer(intern.skill)||
       intern.skill<1||intern.skill>2||!positive(intern.startWeek)||
       intern.startWeek>week||intern.endWeek!==intern.startWeek+INTERNSHIP_WEEKS-1||
       intern.endWeek<week-1||intern.stipend!==INTERN_STIPEND||
       !integer(intern.fatigue)||intern.fatigue>100)return false;
    used.add(intern.id);return true;
  });
}
function teamOf(state, employee) {
  if(!TEAM_ROLES.includes(employee?.role))return null;
  const assigned=state?.workforce?.assignments?.[employee.id];
  if(assigned==='A'||assigned==='B')return assigned;
  const index=staffFor(state,employee.role).findIndex(e=>e.id===employee.id);
  return index<0?null:(index%2?'B':'A');
}
function activeTeam(week){return week%2===0?'A':'B';}
function teamWorkFraction(state, employee, week=weekOf(state)) {
  // Unmigrated and frozen legacy previews retain their original throughput.
  if(!state?.workforce||state.workforce.rotation==='all-hands'||
     !TEAM_ROLES.includes(employee?.role))return 1;
  const team=teamOf(state,employee);
  if(!team)return 1;
  const peers=staffFor(state,employee.role);
  if(peers.length<2||!peers.some(e=>teamOf(state,e)!==team))return 1;
  return team===activeTeam(week)?1:RESERVE_SHARE;
}
function internWorkFraction(state, intern, week=weekOf(state)) {
  if(state?.workforce?.rotation==='all-hands')return 1;
  const peers=staffFor(state,intern.role);
  if(peers.length<2||!peers.some(e=>teamOf(state,e)==='A')||
     !peers.some(e=>teamOf(state,e)==='B'))return 1;
  return intern.team===activeTeam(week)?1:RESERVE_SHARE;
}
function internCapacity(state,role,week=weekOf(state)) {
  return (state?.workforce?.interns||[]).filter(i=>i.role===role&&
    i.startWeek<=week&&i.endWeek>=week)
    .reduce((sum,i)=>sum+(i.skill===2?2.2:1.5)*internWorkFraction(state,i,week),0);
}
function outsourcedCapacity(state,role,week=weekOf(state)){
  const contract=state?.workforce?.lastOutsourcing;
  return contract?.week===week ? contract.capacity?.[role]||0 : 0;
}
function hireIntern(state,role) {
  if(!hasStudio(state)||!TEAM_ROLES.includes(role))return {ok:false,error:'Choose an available internship function.'};
  migrateWorkforce(state);
  if(!validWorkforce(state))return {ok:false,error:'Team records need recovery.'};
  const w=state.workforce;
  if(!staffFor(state,role).length)
    return {ok:false,error:'Hire a permanent specialist in this function to mentor interns first.'};
  if(w.interns.length>=internshipLimit(state))return {ok:false,error:'Internship places are full. Upgrade the studio office.'};
  if(!finite(state.cash)||projectCash(state)<INTERN_FEE+INTERN_STIPEND)return {ok:false,error:'Not enough funds for an intern.'};
  if(!positive(w.nextInternId+1))return {ok:false,error:'Internship IDs exhausted.'};
  const current=weekOf(state),id=w.nextInternId++;
  const count=side=>w.interns.filter(i=>i.role===role&&i.team===side).length+
    staffFor(state,role).filter(e=>teamOf(state,e)===side).length;
  const team=count('A')<=count('B')?'A':'B';
  const intern={id,name:internNames[(id-1)%internNames.length]+
      (id>internNames.length?' '+id:''),role,team,skill:1,
    startWeek:current,endWeek:current+INTERNSHIP_WEEKS-1,
    stipend:INTERN_STIPEND,fatigue:10};
  w.interns.push(intern);
  state.cash-=INTERN_FEE;
  recordFinance(state,-INTERN_FEE,'expense','Internship recruitment','Internship placement for '+intern.name);
  return {ok:true,intern,cost:INTERN_FEE};
}
function endInternship(state,id) {
  const w=state?.workforce,intern=w?.interns?.find(i=>i.id===id);
  if(!intern)return {ok:false,error:'Internship is no longer active.'};
  w.interns=w.interns.filter(i=>i.id!==id);w.completedInternships++;
  return {ok:true,intern};
}
function setTeamRotation(state,rotation) {
  migrateWorkforce(state);
  if(!['automatic','all-hands'].includes(rotation)||!validWorkforce(state))
    return {ok:false,error:'Choose an available rotation policy.'};
  state.workforce.rotation=rotation;
  return {ok:true,rotation};
}
function setOutsourcing(state,outsourcing) {
  migrateWorkforce(state);
  if(!['auto','off'].includes(outsourcing)||!validWorkforce(state))
    return {ok:false,error:'Choose an available outsourcing policy.'};
  state.workforce.outsourcing=outsourcing;
  return {ok:true,outsourcing};
}
function roleBacklog(state,role) {
  let demand=0;
  for(const [key,job] of Object.entries(state?.jobs||{})){
    if(!job||!finite(job.need)||!finite(job.prog)||job.prog>=job.need)continue;
    if(key==='qa'&&state.ph<2)continue;
    if(key.startsWith('i:')&&state.ph!==3)continue;
    if(key.startsWith('u:')&&state.ph!==3&&job.launchEvent!==true)continue;
    if(job.releaseManaged!==true && !key.startsWith('bugfix:'))continue;
    if(Array.isArray(job.stages)&&job.stages.length){
      let end=0;
      for(const stage of job.stages){
        end+=stage.need||0;
        if(job.prog>=end)continue;
        if(stage.role===role&&stage.approved!==false)
          demand+=Math.max(0,Math.min(end,job.need)-job.prog);
        break;
      }
    }else if(Array.isArray(job.roles)&&job.roles.includes(role)){
      demand+=job.need-job.prog;
    }
  }
  return demand;
}
function prepareWorkforceWeek(state,capacities={}) {
  migrateWorkforce(state);
  if(!validWorkforce(state))return {ok:false,error:'Team records need recovery.'};
  const w=state.workforce,week=weekOf(state);
  if(w.lastWeek>=week)return {ok:true,changed:false,cost:0,outsourced:0,completed:[]};
  let cost=0,outsourced=0;
  const capacity={};
  // Contractors supplement only a demonstrated bottleneck, never unapproved work.
  // Only committed Live update work can trigger paid outsourcing.
  // An unrelated launch/legacy job must not silently purchase contractors.
  const plan=(state.releasePlans||[]).find(p=>['draft','qa','ready'].includes(p.status));
  if(w.outsourcing==='auto'&&state.ph===3&&plan){
    const weeksLeft=plan.targetWeek?Math.max(1,plan.targetWeek-week):4;
    const horizon=Math.max(1,Math.min(4,weeksLeft));
    for(const role of PRODUCTION_ROLES){
      const backlog=roleBacklog(state,role);
      const base=capacities[role]?.base||0;
      const live=capacities[role]?.live||base;
      if(!base||!backlog)continue;
      const multiplier=state.ph===3&&live>base?live/base:1;
      const normal=state.ph===3?live:base;
      const shortfall=backlog/horizon-normal*1.12;
      if(shortfall<=0)continue;
      const extra=Math.round(Math.min(18,Math.max(2,base*.85),
        shortfall/multiplier)*100)/100;
      if(extra<1)continue;
      const price=Math.ceil(1000+extra*650);
      // Protect liquidity: no infinite emergency hiring or debt-funded contracts.
      if(projectCash(state)-cost-price<20000||price>projectCash(state)*.06)continue;
      capacity[role]=extra;cost+=price;outsourced++;
    }
  }
  const active=w.interns.filter(i=>i.startWeek<=week&&i.endWeek>=week);
  const stipends=active.length*INTERN_STIPEND;
  if(stipends){
    state.cash-=stipends;
    recordFinance(state,-stipends,'expense','Internship stipends',
      active.length+' active paid internship'+(active.length===1?'':'s'));
  }
  if(cost){
    state.cash-=cost;
    recordFinance(state,-cost,'expense','Outsourced production',
      'Temporary specialist coverage for '+Object.keys(capacity).join(', '));
  }
  for(const intern of active){
    const light=internWorkFraction(state,intern,week)<1;
    intern.fatigue=Math.max(0,Math.min(100,intern.fatigue+(light?-12:4)));
    if((week-intern.startWeek)>0&&(week-intern.startWeek)%4===0)
      intern.skill=Math.min(2,intern.skill+1);
  }
  // Interns contribute through their final contracted week. Their records
  // move to completed only when the next weekly production cycle begins.
  const completed=w.interns.filter(i=>i.endWeek<week);
  w.interns=w.interns.filter(i=>i.endWeek>=week);
  w.completedInternships+=completed.length;
  w.lastWeek=week;
  w.lastOutsourcing={week,cost,capacity};
  return {ok:true,changed:true,cost:cost+stipends,outsourcingCost:cost,
    stipends,outsourced,capacity,completed};
}
function workforceSummary(state) {
  const w=state?.workforce||initialWorkforce(state);
  const week=weekOf(state);
  const roles=TEAM_ROLES.map(role=>{
    const people=staffFor(state,role);
    const a=people.filter(e=>teamOf(state,e)==='A'),b=people.filter(e=>teamOf(state,e)==='B');
    const interns=(w.interns||[]).filter(i=>i.role===role);
    const active=activeTeam(week);
    const balanced=a.length>0&&b.length>0&&w.rotation==='automatic';
    return {role,teams:{A:a,B:b},interns,active:balanced?active:'All',
      reserve:balanced?(active==='A'?'B':'A'):null,
      outsourced:outsourcedCapacity(state,role,week)};
  });
  return {week,rotation:w.rotation,outsourcing:w.outsourcing,
    internCount:w.interns?.length||0,internLimit:internshipLimit(state),
    completed:w.completedInternships||0,lastOutsourcing:w.lastOutsourcing,roles};
}
export {TEAM_ROLES,PRODUCTION_ROLES,RESERVE_SHARE,INTERNSHIP_WEEKS,INTERN_STIPEND,
  initialWorkforce,migrateWorkforce,validWorkforce,teamOf,activeTeam,
  teamWorkFraction,internWorkFraction,internCapacity,outsourcedCapacity,
  hireIntern,endInternship,setTeamRotation,setOutsourcing,roleBacklog,
  prepareWorkforceWeek,workforceSummary};
