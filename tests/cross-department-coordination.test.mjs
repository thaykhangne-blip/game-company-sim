import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { staffPayroll, migrateStaffState } from '../src/studio-staff.js';
import { migrateOrganizationState } from '../src/organization-model.js';
import { migrateEmployeeWellbeing } from '../src/employee-wellbeing.js';
import { migrateWorkforce } from '../src/workforce-teams.js';
import { remainingByRole, makeNegotiation, workPriorityWeight } from '../src/cross-department-coordination.js';
import { departmentUpdateProposalTable, coordinationPanel } from '../src/executive-directives-ui.js';
import { executiveReleaseReviewScreen } from '../src/executive-release-review-ui.js';
import { compileExecutiveReleaseReview, validExecutiveReleaseReview,
  executiveReleaseHistory, reviewLesson } from '../src/executive-release-review.js';

function setup(t){
  const {state}=gameFixture(t,3);
  migrateStaffState(state);migrateOrganizationState(state);
  migrateEmployeeWellbeing(state);migrateWorkforce(state);
  return state;
}
const GOALS={features:2,patches:1,characters:1,weapons:1,events:1,improvements:0};
function draft(state,id=19){
  return {id,name:'Annual feature update',status:'draft',updateKind:'major',
    versionBump:'minor',targetWeek:13,createdWeek:11,
    contentKeys:[],bugFixIds:[],bannerIds:[],
    executive:{status:'draft',directives:{
      strategy:'balanced',quality:'balanced',workforce:'sustainable',
      budget:200000,notes:'',targets:{...GOALS},rosterExtras:{characters4:false,weapons4:false}
    }}};
}
test('CEO forecast counts both payrolls and warns about sequential roster stages',t=>{
  const state=setup(t),plan=draft(state);
  plan.targetWeek=plan.createdWeek+8;
  const local=staffPayroll(state);
  state.cash=local*14;
  const solo=makeNegotiation(state,plan);
  assert.equal(solo.runwayPressure,false);
  assert.equal(solo.minimumLead,10);
  assert.equal(solo.scheduleRisk,true);
  assert.match(coordinationPanel(state,plan),/At least 10 weeks/);
  state.otherGame=structuredClone(state);
  state.otherGame.gameId=2;
  const portfolio=makeNegotiation(state,plan);
  assert.equal(portfolio.payroll,2*local);
  assert.equal(portfolio.runwayPressure,true);
  assert.ok(portfolio.recommendations.some(r=>r.department==='finance'));
  assert.deepEqual(portfolio.rows,solo.rows,'second team cannot supply project capacity');
  plan.targetWeek+=2;
  assert.equal(makeNegotiation(state,plan).scheduleRisk,false);
});

test('department proposal renders owned roster markup rather than literal HTML tags',t=>{
  const state=setup(t),plan=draft(state);
  const markup=departmentUpdateProposalTable(state,plan,plan.executive.directives);
  assert.match(markup,/data-proposal-ring="roster"/);
  assert.match(markup,/class="ceo-proposal-scope"><(?:div|span)/);
  assert.doesNotMatch(markup,/&lt;(?:span|div) class=&quot;ceo-roster/);
  assert.match(markup,/<table class="ceo-proposal-table"/);
});
test('staged work is allocated once, excluding completed stages and duplicate role claims',()=>{
  const job={need:100,prog:35,stages:[
    {role:'des',need:20},{role:'art',need:30},{role:'eng',need:50}]};
  const remaining=remainingByRole('u:1',job);
  assert.equal(remaining.des,0);
  assert.equal(remaining.art,15);
  assert.equal(remaining.eng,50);
  assert.equal(Object.values(remaining).reduce((a,b)=>a+b,0),65);
  const shared=remainingByRole('u:2',{need:80,prog:20,roles:['des','eng','eng']});
  assert.equal(shared.des,30);
  assert.equal(shared.eng,30);
});
test('CEO coordination sees an overloaded shared department with no capacity duplication',t=>{
  const state=setup(t),plan=draft(state);
  state.releasePlans=[plan];
  state.jobs['u:200']={need:1100,prog:100,releaseManaged:true,stages:[
    {need:300,role:'des'},{need:300,role:'art'},{need:500,role:'eng'}]};
  const before=JSON.stringify(state);
  const first=makeNegotiation(state,plan);
  const second=makeNegotiation(state,plan);
  assert.deepEqual(first,second);
  assert.equal(first.source,'Commissioned work (remaining)');
  assert.ok(first.rows.some(row=>row.backlog>0 && row.severity==='critical'));
  assert.ok(first.recommendations.some(row=>row.department==='development'));
  assert.equal(JSON.stringify(state),before,'forecast cannot mutate hiring, finance or jobs');
  const markup=coordinationPanel(state,plan);
  assert.match(markup,/Department coordination/);
  assert.match(markup,/Prioritize recovery/);
});
test('founder path and early uncommissioned plans retain non-spending estimates',t=>{
  const state=setup(t),plan=draft(state);
  state.releasePlans=[plan];
  const before=JSON.stringify(state);
  const report=makeNegotiation(state,plan);
  assert.equal(report.source,'Proposed scope (estimate)');
  assert.equal(report.activeJobs,0);
  assert.equal(report.rows.length,4);
  assert.ok(report.rows.reduce((sum,row)=>sum+row.backlog,0)>0);
  assert.equal(JSON.stringify(state),before);
});
test('publication snapshots compare approved scope to real five-star roster and preserve date differences',t=>{
  const state=setup(t);
  state.items=[{id:2,t:'5c',r:5,n:'Hero'}, {id:3,t:'4w',r:4,n:'Rare weapon'}];
  const plan={id:20,name:'Spring story',status:'published',version:'2.2.0',
    publishedDay:state.d,publishedWeek:Math.floor(state.d/7)+1,
    originalTargetWeek:9,delayCount:1,delayPenaltyTotal:3.2,
    bannerIds:[5],fixedIssueIds:[1],qa:{status:'passed'},
    polishScore:82,satisfactionGain:3.5,
    contents:[{type:'feature',key:'update:1',name:'Feature'},
      {type:'character',key:'roster:2',name:'Hero'},
      {type:'weapon',key:'roster:3',name:'Rare weapon'}],
    executive:{approvedReport:{version:1,targetWeek:9,
      financial:{budget:200000,cash:1000000},
      directives:{quality:'polish',workforce:'sustainable',targets:{...GOALS}},
      management:{sections:[{owner:'manager'},{owner:'ceo'}]}}}};
  state.releasePlans=[plan];
  const review=compileExecutiveReleaseReview(state,plan,true);
  assert.equal(review.actual.features,1);
  assert.equal(review.actual.characters,1);
  assert.equal(review.actual.weapons,0,'a 4-star is not a planned 5-star');
  assert.equal(review.objectives.weapons,1);
  assert.equal(review.managerDepartments,1);
  assert.equal(review.cashAtPublication,state.cash);
  assert.equal(validExecutiveReleaseReview(review,plan,state),true);
  plan.executiveReview=review;
  assert.equal(executiveReleaseHistory(state)[0].review,review);
  assert.match(executiveReleaseReviewScreen(state),/Below target/);
  assert.match(reviewLesson(review),/time/);
  const damaged=structuredClone(review);damaged.actual.features=-1;
  assert.equal(validExecutiveReleaseReview(damaged,plan,state),false);
  assert.equal(validExecutiveReleaseReview(undefined,plan,state),true,
    'older published plans are still accepted without fabricated approvals');
});
test('historic published releases never manufacture an approved CEO objective',t=>{
  const state=setup(t),plan={
    id:42,name:'Old update',status:'published',publishedDay:state.d,
    publishedWeek:Math.floor(state.d/7)+1,qa:{status:'passed'},
    bannerIds:[],contents:[],fixedIssueIds:[]};
  state.releasePlans=[plan];
  const review=compileExecutiveReleaseReview(state,plan);
  assert.equal(review.objectives,null);
  assert.equal(review.cashAtPublication,null);
  assert.equal(review.approvedBudget,null);
  assert.equal(validExecutiveReleaseReview(undefined,plan,state),true);
  assert.match(executiveReleaseReviewScreen(state),/older update has no recorded CEO objective/);
});

test('near-deadline release jobs receive more of the same capacity only after CEO approval',t=>{
  const state=setup(t),plan=draft(state);
  plan.executive.status='approved';
  plan.targetWeek=12;
  state.jobs['u:200']={need:100,prog:0,releaseManaged:true,roles:['eng']};
  state.jobs['u:201']={need:100,prog:0,releaseManaged:true,roles:['eng']};
  state.updates=[{id:200,commissionPlanId:plan.id}];
  assert.equal(workPriorityWeight(state,plan,'u:200'),1.7);
  assert.equal(workPriorityWeight(state,plan,'u:201'),1);
  const total=8,w1=workPriorityWeight(state,plan,'u:200');
  const w2=workPriorityWeight(state,plan,'u:201');
  assert.ok(Math.abs(total*w1/(w1+w2)+total*w2/(w1+w2)-total)<1e-12,
    'priority redistributes the same weekly capacity');
  plan.executive.status='draft';
  assert.equal(workPriorityWeight(state,plan,'u:200'),1);
  plan.executive.status='approved';
  plan.targetWeek=25;
  assert.equal(workPriorityWeight(state,plan,'u:200'),1.08);
});
