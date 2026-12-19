// Forecast each project independently. Stable game order keeps the plan identical
// whichever workspace the CEO last opened.
import { resourceRows } from './company-resources.js';

export const ALLOCATION = 'allocate-resources';
export const controlsAllocation = game => {
  const policy=game?.departmentAutomation?.policies?.finance;
  return !!policy && policy.mode!=='manual' && policy.permissions.includes(ALLOCATION);
};
export const allocationGames = state => [state,state.otherGame].sort((a,b)=>a.gameId-b.gameId);

function demand(game,week) {
  const staff=game.staff.employees;
  const payroll=staff.reduce((sum,e)=>sum+e.salary,0);
  const launch=game.ph!==3;
  const plan=game.releasePlans?.find(p=>['draft','qa','ready'].includes(p.status));
  const jobs=Object.entries(game.jobs || {}).filter(([,job])=>job?.prog<job?.need);
  const testing=jobs.some(([id])=>id==='qa'||id.startsWith('releaseqa:'));
  const deadline=launch ? game.lw : plan?.targetWeek;
  const urgent=deadline>0 && deadline<=week+3;
  const workload=(launch?3:plan?2:0)+Math.min(3,jobs.length)+(urgent?2:0);
  const needStaff=launch ? ['des','art','eng','cm','tester'].filter(role=>
    !staff.some(e=>e.role===role)).length : 0;
  const training=staff.filter(e=>!e.training && e.skill<5).length;
  const mentors=staff.filter(e=>['des','art','eng','cm','tester','ops','marketing'].includes(e.role)).length;
  const preparingQA=(game.ph===2 && !game.qa) || plan?.status==='qa';
  return {
    bills:Math.max(payroll,game.lc||0),
    cash:payroll*2+10000+workload*12000+needStaff*2000,
    research:launch?0:1+workload,
    office:needStaff+workload,
    interns:Math.min(mentors,workload),
    training:Math.min(6,training),
    qa:testing ? 8 : preparingQA ? 5 : workload ? (urgent ? 3 : 1) : 0
  };
}

// Leave a common buffer and round only once per row. No spending, hires,
// employee transfers, research purchases or changes to active courses.
export function forecastReservations(state) {
  if (!state?.otherGame || !state.studioResources || state.over) return null;
  const needs=allocationGames(state).map(g=>demand(g,Math.floor(state.d/7)+1));
  const bills=needs[0].bills+needs[1].bills;
  const result={1:{},2:{}};
  for (const {key,total,used} of resourceRows(state)) {
    const free=Math.max(0,total-used[0]-used[1]);
    const weight=needs[0][key]+needs[1][key];
    const seats=['office','interns','training'].includes(key);
    let budget=0;
    if (weight && free>0) {
      if (key==='cash') budget=Math.min(weight,free*.65,Math.max(0,free-2*bills));
      else if (seats) budget=Math.min(weight,free*.6);
      else budget=free*(key==='qa' ? .8 : .6);
    }
    budget=Math.floor(budget);
    const first=weight?Math.round(budget*needs[0][key]/weight):0;
    [first,budget-first].forEach((amount,i)=>{
      // A reservation is a floor including existing occupants.
      result[i+1][key]=amount ? used[i]+amount : 0;
    });
  }
  return result;
}
