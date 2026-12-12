import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { migrateStaffState, hireBaselineEmployee } from '../src/studio-staff.js';
import { advisorStatus, recommendResearch } from '../src/advisor-engine.js';
import { latestPublishedVersion, recommendResearchNext } from '../src/advisor-research.js';
import { marketTrend } from '../src/market-model.js';
import { recordRelease } from '../src/releases.js';
import { recordLiveAnalyticsDay, liveVersionAnalytics, validLiveAnalyticsState } from '../src/live-analytics.js';
import { inlineAdvisor, askStudioAdvisor } from '../src/advisor-ui.js';
import { advisorMessages, validAdvisorChat } from '../src/advisor-chat.js';
import { advisorChatJump, sendAdvisorChatMessage } from '../src/advisor-chat-view.js';
import { RESEARCH } from '../src/research.js';
import { load } from '../src/storage.js';

function studio(t, day = 28) {
  const fixture = gameFixture(t, 3);
  const {state, fields} = fixture;
  state.d = day;
  state.st = {des:1,art:1,eng:1,cm:1};
  migrateStaffState(state);
  const hire = hireBaselineEmployee(state,'advisor');
  assert.equal(hire.ok,true,hire.error);
  fields.set('#advisor-chat-root',{innerHTML:''});
  state.ui.tab = 'research';
  runtime.tab = 'research';
  return {...fixture,advisor:hire.employee};
}

test('Research advisor gives an exact affordable next unlock and real market reason',t=>{
  const {state}=studio(t,28); // Current simulated audience favors events.
  state.research.points=40;
  const snapshot=JSON.stringify(state);
  const result=recommendResearch(state);
  assert.equal(marketTrend(state.d).content,'event');
  assert.equal(result.id,'events');
  assert.equal(result.name,'Live event development');
  assert.equal(result.cost,20);
  assert.equal(result.goalId,'events');
  assert.equal(result.available,true);
  assert.match(result.reason,/No published update metrics are available yet/);
  assert.match(result.reason,/Fresh limited-time events/);
  assert.match(result.details,/Next unlock: Live event development · 20 RP · Balance: 40 RP/);
  assert.match(result.steps[0],/R&D Lab → Research → Live operations/i);
  assert.match(result.steps[1],/Unlock Live event development \(20 RP\) now/);
  assert.equal(result.nextTab,'research');
  assert.deepEqual(recommendResearchNext(state),result,'no random advice or gameplay RNG');
  assert.equal(JSON.stringify(state),snapshot,'asking for research advice never mutates save state');
});

test('Low polish on latest update prioritizes direct four-level Polish research',t=>{
  const {state}=studio(t,28);
  state.research.points=15;
  state.releases=[{id:5,key:'plan:5',day:21,version:'1.2.0',
    planId:5,type:'character',name:'New Dawn',polishScore:48,satisfactionGain:-5}];
  const next=recommendResearch(state);
  assert.equal(latestPublishedVersion(state).version,'1.2.0');
  assert.equal(next.id,'release-polish-methods');
  assert.equal(next.goalId,'release-polish-methods');
  assert.match(next.reason,/v1\.2\.0/);
  assert.match(next.reason,/polish 48\/100/);
  assert.match(next.reason,/release satisfaction −5\.0 pts/);
  assert.match(next.reason,/Fresh limited-time events/);
  assert.match(next.reason,/adds \+2 Polish/);
  assert.match(next.reason,/Post-release revenue and retention are not yet tracked/);
  assert.match(next.details,/Need 25 more RP/);
  assert.match(next.steps[1],/Earn 25 more RP/);
  assert.match(next.steps[2],/Use the unlocked capability/);
});

function recordDay(state,day,gross,satisfaction) {
  state.d=day;
  state.mau=10100;
  state.sat=satisfaction;
  return recordLiveAnalyticsDay(state,{
    beforePlayers:10000,acquiredPlayers:50,lostPlayers:20,
    baseRevenue:gross,gachaRevenue:0,
    economyReport:{processed:true,day,profiles:[],orders:[],banners:[],byBanner:[]}
  });
}

test('Version revenue decline shifts research focus from cheap events to engagement content',t=>{
  const {state}=studio(t,6);
  state.research.points=200;
  state.research.unlocked.events=true;
  state.research.unlocked['event-operations']=true;
  const first=recordRelease(state,{key:'launch',type:'launch',name:'Opening'});
  assert.ok(first);
  for(let day=7;day<=14;day++)assert.equal(recordDay(state,day,600,72),true);
  state.d=28;
  const update=recordRelease(state,{key:'plan:8',type:'feature',name:'Second Chapter'});
  assert.ok(update);
  update.polishScore=91;
  update.satisfactionGain=3;
  for(let day=29;day<=36;day++)assert.equal(recordDay(state,day,300,72),true);
  assert.equal(validLiveAnalyticsState(state),true);
  assert.equal(marketTrend(state.d).content,'event');
  const result=recommendResearch(state);
  assert.equal(result.version,update.version);
  assert.equal(result.goalId,'cooperative-operations');
  assert.equal(result.id,'feature-lab','the exact prerequisite needed for cooperative raids is suggested first');
  assert.match(result.reason,/Last published update: v1\.1\.0/);
  assert.match(result.reason,/8 tracked days/);
  assert.match(result.reason,/gross revenue\/day \$300/);
  assert.match(result.reason,/revenue\/day −\$300 vs previous tracked version/);
  assert.match(result.reason,/Latest tracked sales or player retention weakened/);
  assert.match(result.steps.join(' '),/Cooperative live content/);
  const stable=structuredClone(state);
  stable.liveAnalytics.eras.at(-1).baseRevenue=8*700;
  stable.liveAnalytics.eras.at(-1).grossRevenue=8*700;
  assert.equal(validLiveAnalyticsState(stable),true);
  const noDecline=recommendResearchNext(stable);
  assert.equal(noDecline.goalId,'event-orchestration',
    'stronger revenue makes cost-efficient event technology the better next unlock');
  assert.equal(noDecline.id,'event-orchestration');
});

test('Missing analytics never fabricates update sales, and completed research returns no stale purchase',t=>{
  const {state}=studio(t,84);
  state.releases=[{id:5,key:'plan:5',day:80,version:'1.3.0',planId:5,
    type:'feature',name:'Major update',polishScore:85,satisfactionGain:4}];
  const advice=recommendResearch(state);
  assert.match(advice.reason,/Post-release revenue and retention are not yet tracked/);
  assert.doesNotMatch(advice.reason,/gross revenue\/day|daily player survival/);
  assert.equal(advice.goalId,'feature-lab');
  state.research.unlocked=Object.fromEntries(RESEARCH.map(topic=>[topic.id,true]));
  const done=recommendResearch(state);
  assert.equal(done.complete,true);
  assert.equal(done.name,null);
  assert.match(done.reason,new RegExp('All '+RESEARCH.length+' technologies have already been researched'));
  assert.doesNotMatch(done.steps.join(' '),/Unlock /);
});

test('Research advisor gives exactly three distinct, clearly separated picks without RP instructions',t=>{
  const {state,fields}=studio(t,28);
  state.research.points=state.research.earned=55;
  assert.equal(advisorStatus(state).hired,true);
  assert.match(inlineAdvisor('research'),/Recommend next research/);
  const advice=recommendResearch(state);
  assert.deepEqual(advice.picks.map(pick=>pick.name),
    ['Live event development','Production tooling','Roster expansion']);
  assert.equal(new Set(advice.picks.map(pick=>pick.id)).size,3);
  for(const pick of advice.picks) {
    const topic=RESEARCH.find(item=>item.id===pick.id);
    assert.ok(topic);
    assert.equal(topic.requires.every(id=>state.research.unlocked[id]===true),true,
      'all displayed research must have satisfied prerequisites');
  }
  assert.equal(askStudioAdvisor('research'),true);
  const original=advisorMessages(state).at(-1);
  assert.equal(original.title,'Research picks');
  assert.equal(original.text,'Based on the current market, research next:');
  assert.deepEqual(original.steps,advice.picks.map(pick=>pick.name));
  assert.equal(original.details,undefined);
  assert.equal(original.actionTab,undefined);
  const html=fields.get('#advisor-chat-root').innerHTML;
  assert.match(html,/advisor-research-picks/);
  assert.match(html,/Live event development/);
  assert.match(html,/Production tooling/);
  assert.match(html,/Roster expansion/);
  assert.doesNotMatch(html,/What to do next|Open Research|Remaining path|Next unlock:|more RP/);
  assert.equal(validAdvisorChat(state),true);
  assert.equal(sendAdvisorChatMessage('What should I research next based on the market and last update?'),false);
  const reply=advisorMessages(state).at(-1);
  assert.equal(reply.title,'Research picks');
  assert.deepEqual(reply.steps,advice.picks.map(pick=>pick.name));
  assert.equal(reply.actionTab,undefined);
  assert.equal(validAdvisorChat(state),true);
  assert.equal(load(JSON.stringify(state)),true,'saved concise research picks remain recoverable');
  assert.deepEqual(advisorMessages(runtime.S).at(-1).steps,reply.steps);
});

test('Research advisor shows latest-update context and changes three picks when quality falls',t=>{
  const {state}=studio(t,28);
  state.d=21;
  const release=recordRelease(state,{key:'plan:5',type:'feature',name:'Update'});
  assert.ok(release);
  release.polishScore=40;
  release.satisfactionGain=-5;
  state.d=28;
  const advice=recommendResearch(state);
  assert.equal(advice.picks.length,3);
  assert.equal(advice.picks[0].id,'release-polish-methods');
  assert.equal(new Set(advice.picks.map(pick=>pick.id)).size,3);
  assert.equal(askStudioAdvisor('research'),true);
  const answer=advisorMessages(state).at(-1);
  assert.equal(answer.text,'Based on your latest update and market, research next:');
  assert.equal(answer.steps.length,3);
  assert.doesNotMatch(answer.text,/polish|revenue|retention|RP/i,
    'last-update analysis must remain internal rather than cluttering the message');
});

test('Research advisor handles fewer than three remaining technologies without repeats',t=>{
  const {state}=studio(t,28);
  state.research.unlocked=Object.fromEntries(RESEARCH.map(topic=>[topic.id,true]));
  delete state.research.unlocked['branching-narratives'];
  const advice=recommendResearch(state);
  assert.equal(advice.complete,false);
  assert.deepEqual(advice.picks.map(pick=>pick.id),['branching-narratives']);
  state.research.unlocked['branching-narratives']=true;
  const done=recommendResearch(state);
  assert.equal(done.complete,true);
  assert.deepEqual(done.picks,[]);
  assert.equal(askStudioAdvisor('research'),true);
  const reply=advisorMessages(state).at(-1);
  assert.equal(reply.title,'Research complete');
  assert.equal(reply.text,'All technologies are unlocked.');
  assert.equal(reply.steps,undefined);
});

test('Research advisor requires a hired Game advisor',t=>{
  const {state}=gameFixture(t,3);
  assert.equal(recommendResearch(state),null);
});
