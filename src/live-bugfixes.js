import { scopeLocked, scopeLockMessage } from './production-phase.js';
// Automatically discovered live issues ranked by recorded player feedback.
// The existing liveHealth issue ledger remains the single source of truth.
const TYPES = Object.freeze({
  crashes: ['Game crashes','Crash reports interrupting play'],
  lag: ['Performance slowdown','Frame drops and unstable performance'],
  disconnects: ['Connection failures','Interrupted sessions and disconnects'],
  combat: ['Combat defects','Battle mechanics not behaving as expected'],
  interface: ['Interface defects','Controls and menus causing player complaints'],
  progression: ['Progression blockers','Quest, reward and progression problems']
});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const validId=id=>Number.isSafeInteger(id)&&id>0;
const bugKey=id=>'bugfix:'+id;
function issueOf(state,id) {
  return validId(id) ? (state?.liveHealth?.issues||[]).find(x=>x.id===id)||null : null;
}
function bugPriority(state,issue) {
  const day=Math.max(0,Math.floor(Number(state?.d)||0));
  const observed=Number.isSafeInteger(issue.observedDay);
  const age=observed ? Math.max(0,day-issue.observedDay) : 0;
  // Reach is inferred from MAU and the severity of reported bugs; technical
  // feedback and unresolved report age increase the priority, deterministically.
  const audience=clamp(Number(state?.mau)||0,0,1e9);
  const feedback=Math.max(0,Number(state?.cmp?.tech)||0);
  const reports=observed ? Math.max(1,Math.round(Math.sqrt(audience)*issue.severity/28+
    Math.min(40,feedback/Math.max(1,Math.sqrt(audience))))) : 0;
  const score=observed ? issue.severity*30+reports*.75+Math.min(28,age*.65) : issue.severity*5;
  const priority=!observed?'Unconfirmed':score>=106?'Critical':score>=72?'High':
    score>=45?'Medium':'Low';
  return {score:Number(score.toFixed(2)),reports,age,priority,observed};
}
function reportedBugList(state) {
  return (state?.liveHealth?.issues||[]).filter(issue=>validId(issue?.id)&&TYPES[issue?.type])
    .map(issue=>{
      const feedback=bugPriority(state,issue);
      const [title,description]=TYPES[issue.type];
      const plan=(state.releasePlans||[]).find(p=>['draft','qa','ready'].includes(p.status)&&
        p.bugFixIds?.includes(issue.id));
      const job=state.jobs?.[bugKey(issue.id)];
      return {...issue,...feedback,title,description,planId:plan?.id||null,
        work:job?.need||Math.max(8,12+issue.severity*12),
        progress:job?.prog||0,ready:!!job&&job.prog>=job.need};
    })
    .sort((a,b)=>b.score-a.score||b.reports-a.reports||
      b.severity-a.severity||a.introducedDay-b.introducedDay||a.id-b.id);
}
// Bug triage is separate from development. The shortlist is a persistent
// player choice; only selecting a shortlisted issue in Edit package creates
// an Engineering production job and starts its actual work.
function shortlistedBugIds(state) {
  return Array.isArray(state?.ui?.bugFixCandidates) ?
    state.ui.bugFixCandidates.filter(id => validId(id) &&
      Number.isSafeInteger(issueOf(state,id)?.observedDay)) : [];
}
function shortlistBugFix(state, id, selected) {
  if (state?.ph !== 3 || !validId(id) || typeof selected !== 'boolean')
    return { ok: false, error: 'Choose a valid reported bug.' };
  const activePlan = (state.releasePlans || []).find(plan =>
    ['draft', 'qa', 'ready'].includes(plan?.status));
  if (scopeLocked(activePlan)) return { ok:false, error:scopeLockMessage };
  if (!activePlan)
    return { ok: false, error: 'Plan the next update before shortlisting bugs.' };
  const reported = reportedBugList(state).find(issue => issue.id === id && issue.observed);
  if (!reported) return { ok: false, error: 'That bug has no confirmed player reports.' };
  const current = shortlistedBugIds(state);
  if (!selected && reported.planId)
    return { ok: false, error: 'Remove this bug from Edit package before removing it from your shortlist.' };
  const next = selected ? [...new Set([...current,id])] : current.filter(value => value !== id);
  state.ui ||= {};
  state.ui.bugFixCandidates = next;
  return { ok: true, id, selected };
}

function plannedBugIds(plan) {
  return Array.isArray(plan?.bugFixIds)?plan.bugFixIds:[];
}
function bugFixJob(issue) {
  return {need:12+12*issue.severity,prog:0,roles:['eng'],
    lb:'Bug fix: '+TYPES[issue.type][0],planId:null,releaseManaged:true};
}
export {TYPES,bugKey,issueOf,bugPriority,reportedBugList,shortlistedBugIds,shortlistBugFix,plannedBugIds,bugFixJob,validId};
