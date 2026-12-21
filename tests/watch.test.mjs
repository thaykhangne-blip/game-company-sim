import test from 'node:test';
import assert from 'node:assert/strict';
import {gameFixture} from './helpers/game-fixture.mjs';
import {runtime} from '../src/state.js';
import {createUpdatePlan,releaseReadiness} from '../src/release-planning.js';
import {pendingDecision} from '../src/pending-decision.js';
import {validWatchState,videoForPlan,planWatchLivestream,watchPlanningNeeded,
  premiereWindow,advanceWatch,nextWatchPremiere,acknowledgePremiere,videoMetrics,
  premiereScenes,createShowcase} from '../src/watch-model.js';
import {socialScreen} from '../src/social-ui.js';
import {LIVESTREAM_HYPE,SHOWCASE_HYPE,livestreamQuote,hostReleaseLivestream,grantLivestreamHype,grantShowcaseHype} from '../src/release-livestream.js';
import {marketingHype} from '../src/marketing-activities.js';
import {load,save} from '../src/storage.js';

function createStreamPlan(state){
  const result=createUpdatePlan(state,'A new era','major','minor',Math.floor(state.d/7)+9);
  assert.equal(result.ok,true,result.error);
  result.plan.livestream=true;
  return result.plan;
}

test('a release livestream requires Watch planning before game time can advance', t=>{
  const {state}=gameFixture(t,3);
  const plan=createStreamPlan(state);
  assert.equal(watchPlanningNeeded(state,plan),true);
  const decision=pendingDecision(state);
  assert.equal(decision?.kind,'watch-livestream');
  assert.equal(decision?.area,'watch');
  state.ui.socialTab='watch';
  const html=socialScreen();
  assert.match(html,/data-watch-channel="true"/);
  assert.match(html,/data-watch-livestream-required="/);
  assert.match(html,/watch-tab-alert/);
  const range=premiereWindow(state,plan);
  assert.equal(range.release,(plan.targetWeek-1)*7);
  assert.equal(planWatchLivestream(state,plan.id,{
    title:'Too late',day:range.max+1,highlights:[]}).ok,false);
  const scheduled=planWatchLivestream(state,plan.id,{
    title:'A new era · Developer Program',day:range.release,highlights:[]});
  assert.equal(scheduled.ok,true,scheduled.error);
  assert.equal(watchPlanningNeeded(state,plan),false);
  assert.notEqual(pendingDecision(state)?.kind,'watch-livestream');
  assert.equal(validWatchState(state),true);
  assert.equal(save({force:true}),true,'Watch plan is safe to autosave');
  assert.equal(load(JSON.stringify(state)),true,'saved livestream restores without data repair');
  assert.equal(videoForPlan(runtime.S,plan.id)?.title,'A new era · Developer Program');
});

test('package highlights appear first while remaining release content is mentioned',t=>{
  const {state}=gameFixture(t,3);
  const plan=createStreamPlan(state);
  plan.contentKeys=['u:17','u:18','u:19'];
  state.updates=[
    {id:17,type:'feature',name:'Exploration expansion',done:false},
    {id:18,type:'feature',name:'New soundtrack',done:false},
    {id:19,type:'feature',name:'New combat system',done:false}
  ];
  const schedule=planWatchLivestream(state,plan.id,{
    title:'Content showcase',day:premiereWindow(state,plan).release,
    highlights:['u:17']});
  assert.equal(schedule.ok,true,schedule.error);
  const scenes=premiereScenes(state,schedule.video);
  assert.ok(scenes.some(s=>s.title==='FEATURED HIGHLIGHT'&&s.detail==='Exploration expansion'));
  assert.ok(scenes.some(s=>s.title==='Other update additions'&&
    s.detail.includes('New soundtrack')&&s.detail.includes('New combat system')));
  const duplicate=planWatchLivestream(state,plan.id,{
    title:'Invalid',day:premiereWindow(state,plan).release,
    highlights:['u:17','u:17']});
  assert.equal(duplicate.ok,false);
});

test('a scheduled Watch premiere turns into a video with chat and a one-time invitation',t=>{
  const {state}=gameFixture(t,3);
  const plan=createStreamPlan(state);
  const range=premiereWindow(state,plan);
  const {video}=planWatchLivestream(state,plan.id,{title:'Premiere',day:range.release,highlights:[]});
  assert.equal(videoMetrics(state,video).views,0);
  state.d=video.day-1;
  assert.deepEqual(advanceWatch(state),[]);
  state.d=video.day;
  assert.deepEqual(advanceWatch(state).map(v=>v.id),[video.id]);
  assert.deepEqual(advanceWatch(state),[],'a premiere is emitted only once');
  const metrics=videoMetrics(state,video);
  assert.ok(metrics.views>0 && metrics.likes>0 && metrics.comments.length>0);
  assert.equal(nextWatchPremiere(state)?.id,video.id);
  assert.equal(acknowledgePremiere(state,video.id),true);
  assert.equal(nextWatchPremiere(state),null);
  state.d+=4;
  assert.ok(videoMetrics(state,video).views>=metrics.views);
  assert.equal(validWatchState(state),true);
});

test('character showcase remains optional and independent of release package',t=>{
  const {state}=gameFixture(t,3);
  state.items.push({id:51,t:'5c',n:'Solara',r:5,done:1});
  const result=createShowcase(state,51,'Solara · Gameplay trailer',state.d+7);
  assert.equal(result.ok,true,result.error);
  state.ui.socialTab='watch';
  assert.match(socialScreen(),/Solara · Gameplay trailer/);
  assert.equal(validWatchState(state),true);
});


test('Watch uses a video-first browse layout with collapsible channel and Studio menus',t=>{
  const {state}=gameFixture(t,3);
  state.ui.socialTab='watch';
  const html=socialScreen();
  assert.match(html,/data-watch-channel="true"/);
  assert.match(html,/class="watch-topbar"/);
  assert.match(html,/class="watch-search-form"/);
  assert.match(html,/class="watch-left-nav"/);
  assert.match(html,/watch-menu-group" open/);
  assert.match(html,/Your channel/);
  assert.match(html,/Creator Studio/);
  assert.match(html,/Latest videos/);
  assert.match(html,/onclick="watchNavigate\('studio'\)"/);
});

test('Watch browse, channel, player and Studio views preserve simulated video data',t=>{
  const {state}=gameFixture(t,3);
  state.ui.socialTab='watch';
  state.items.push({id:71,t:'5c',n:'Sakura',r:5,done:1});
  const result=createShowcase(state,71,'Sakura Showcase',state.d);
  assert.equal(result.ok,true);
  state.ui.watchFilter='showcase';
  let html=socialScreen();
  assert.match(html,/watch-filter-chip is-active/);
  assert.match(html,/Sakura Showcase/);
  state.ui.watchView='channel';
  html=socialScreen();
  assert.match(html,/watch-channel-banner/);
  assert.match(html,/Manage videos/);
  state.ui.watchView='player';
  state.ui.watchSelectedId=result.video.id;
  html=socialScreen();
  assert.match(html,/watch-view-page/);
  assert.match(html,/watch-player/);
  assert.match(html,/watch-comments/);
  state.ui.watchView='studio';
  state.ui.watchStudioPanel='showcase';
  html=socialScreen();
  assert.match(html,/Channel dashboard/);
  assert.match(html,/watch-studio-accordion/);
  assert.match(html,/watch-showcase-item/);
  assert.equal(validWatchState(state),true);
  assert.equal(save({force:true}),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(runtime.S.watchChannel.videos[0].title,'Sakura Showcase');
});

test('Watch still provides a direct route to mandatory livestream planning',t=>{
  const {state}=gameFixture(t,3);
  const plan=createStreamPlan(state);
  state.ui.socialTab='watch';
  let html=socialScreen();
  assert.match(html,/data-watch-livestream-required="/);
  assert.doesNotMatch(html,/Game paused ·|Action required · Game paused/);
  state.ui.watchView='studio';
  html=socialScreen();
  assert.match(html,/watch-studio-accordion" open/);
  assert.match(html,/id="watch-title"/);
  assert.match(html,/id="watch-day"/);
  assert.match(html,/watch-highlight/);
  assert.equal(watchPlanningNeeded(state,plan),true);
});


test('Watch planning keeps a single global pause message and highlights the correct sidebar item', t=>{
  const {state}=gameFixture(t,3);
  createStreamPlan(state);
  state.ui.socialTab='watch';
  state.ui.watchView='studio';
  state.ui.watchStudioPanel='livestream';
  let html=socialScreen();
  assert.doesNotMatch(html,/watch-studio-alert|TIME PAUSED|ACTION REQUIRED|Required to resume time/);
  assert.match(html,/class="watch-nav-link is-active" aria-current="page" onclick="openWatchPlanner\('livestream'\)"/);
  assert.doesNotMatch(html,/class="watch-nav-link is-active"[^>]*onclick="watchNavigate\('studio'\)"/);
  assert.equal((html.match(/data-watch-livestream-required=/g)||[]).length,1);
  state.ui.watchStudioPanel='showcase';
  html=socialScreen();
  assert.match(html,/class="watch-nav-link is-active" aria-current="page" onclick="openWatchPlanner\('showcase'\)"/);
  assert.doesNotMatch(html,/class="watch-nav-link is-active"[^>]*onclick="openWatchPlanner\('livestream'\)"/);
  state.ui.watchStudioPanel=null;
  html=socialScreen();
  assert.match(html,/class="watch-nav-link is-active"[^>]*onclick="watchNavigate\('studio'\)"/);
});


test('Watch uses matching Operations SVG chevrons for channel and planning dropdowns',t=>{
  const {state}=gameFixture(t,3);
  state.ui.socialTab='watch';
  state.ui.watchView='studio';
  const html=socialScreen();
  assert.equal((html.match(/class="watch-chevron" width="14" height="14" viewBox="0 0 16 16"/g)||[]).length,2);
  assert.equal((html.match(/class="watch-accordion-chevron" width="14" height="14" viewBox="0 0 16 16"/g)||[]).length,2);
  assert.equal((html.match(/<path d="M4 6l4 4 4-4"\/>/g)||[]).length,4);
  assert.match(html, /<\/svg><\/summary><div class="watch-accordion-body">/);
});


test('livestream highlights use a searchable compact picker with a visible four-slot selection',t=>{
  const {state}=gameFixture(t,3);
  const plan=createStreamPlan(state);
  const names=['Quality patch','Story chapter','Map expansion','Flagship event','Co-op challenge','Cosmetic pack'];
  plan.contentKeys=names.map((_,i)=>'u:'+(i+100));
  state.updates=names.map((name,i)=>({id:i+100,type:'feature',name,done:false}));
  state.ui.socialTab='watch';
  state.ui.watchView='studio';
  state.ui.watchStudioPanel='livestream';
  const html=socialScreen();
  assert.match(html,/id="watch-highlight-count"[^>]*>1 \/ 4 selected/);
  assert.match(html,/id="watch-selected-highlights"/);
  assert.match(html,/id="watch-highlight-search"/);
  assert.match(html,/oninput="filterWatchHighlights\(\)"/);
  assert.match(html,/class="watch-highlight-options"/);
  assert.match(html,/onchange="updateWatchHighlights\(this\)"/);
  assert.match(html,/onclick="clearWatchHighlights\(\)"/);
  assert.match(html,/onclick="removeWatchHighlight\(0\)"/);
  assert.equal((html.match(/class="watch-highlight-option"/g)||[]).length,6);
  assert.equal((html.match(/class="watch-highlight" value=/g)||[]).length,6);
  assert.equal((html.match(/class="watch-selected-chip"/g)||[]).length,1);
  assert.match(html,/Schedule premiere/);
});


test('nested Watch navigation highlights remain constrained inside sidebar', async()=>{
  const fs=await import('node:fs');
  const css=fs.readFileSync(new URL('../src/social-theme.css',import.meta.url),'utf8');
  assert.match(css,/\.watch-menu-children\{[^}]*width:calc\(100% - 8px\)/);
  assert.match(css,/\.watch-menu-children \.watch-nav-link\{[^}]*max-width:100%/);
  assert.match(css,/\.watch-menu-children \.watch-nav-label\{[^}]*text-overflow:ellipsis/);
});


test('scheduled Watch premiere has a centered 16:9 player and metadata directly below it',t=>{
  const {state}=gameFixture(t,3);
  const plan=createStreamPlan(state);
  const scheduled=planWatchLivestream(state,plan.id,{
    title:'Upcoming update reveal',day:premiereWindow(state,plan).release,highlights:[]
  });
  assert.equal(scheduled.ok,true,scheduled.error);
  state.ui.socialTab='watch';
  state.ui.watchView='player';
  state.ui.watchSelectedId=scheduled.video.id;
  const html=socialScreen();
  assert.match(html,/class="watch-player watch-player-countdown" data-watch-countdown="/);
  assert.match(html,/class="watch-countdown-content"/);
  assert.match(html,/class="watch-countdown-clock"/);
  assert.match(html,/UPCOMING PREMIERE/);
  assert.match(html,/watch-countdown-content[\s\S]*?<\/div><\/div><h1>Upcoming update reveal<\/h1>/);
  assert.doesNotMatch(html,/class="watch-player-countdown" data-watch-countdown="/,
    'countdown must use the shared player class');
  state.d=scheduled.video.day;
  const premiere=socialScreen();
  assert.match(premiere,/data-watch-player="/);
  assert.doesNotMatch(premiere,/class="watch-player watch-player-countdown"/);
});

test('scheduled Watch player shares common box styling and responsive dimensions',async()=>{
  const fs=await import('node:fs');
  const css=fs.readFileSync(new URL('../src/social-theme.css',import.meta.url),'utf8');
  assert.match(css,/\.watch-view-primary \.watch-player-countdown\{[^}]*display:flex;[^}]*align-items:center;[^}]*justify-content:center/);
  assert.match(css,/\.watch-countdown-content\{[^}]*max-width:520px/);
  assert.match(css,/\.watch-view-primary \.watch-player,\.watch-view-primary \.watch-player-countdown\{[^}]*aspect-ratio:16\/9/);
});


test('replay chat is in the right rail, outside the player and above Up next',t=>{
  const {state}=gameFixture(t,3);
  const plan=createStreamPlan(state);
  const result=planWatchLivestream(state,plan.id,{
    title:'Program replay',day:premiereWindow(state,plan).release,highlights:[]
  });
  assert.equal(result.ok,true,result.error);
  state.d=result.video.day+1;
  state.ui.socialTab='watch';
  state.ui.watchView='player';
  state.ui.watchSelectedId=result.video.id;
  const html=socialScreen();
  const primary=html.slice(html.indexOf('<div class="watch-view-primary">'),
    html.indexOf('<aside class="watch-recommendations">'));
  const side=html.slice(html.indexOf('<aside class="watch-recommendations">'));
  assert.match(primary,/data-watch-player=/);
  assert.doesNotMatch(primary,/class="watch-live-chat"/);
  assert.match(side,/class="watch-live-chat"/);
  assert.match(side,/class="watch-chat-messages"/);
  assert.match(side,/Premiere chat replay/);
  assert.doesNotMatch(side,/Up next/);
  assert.match(side,/class="watch-chat-line"/);
  assert.match(side,/class="watch-chat-foot"/);
});

test('upcoming video does not show chat, and premiere gets live chat on the right',t=>{
  const {state}=gameFixture(t,3);
  const plan=createStreamPlan(state);
  const result=planWatchLivestream(state,plan.id,{
    title:'Next program',day:premiereWindow(state,plan).release,highlights:[]
  });
  assert.equal(result.ok,true,result.error);
  state.ui.socialTab='watch';
  state.ui.watchView='player';
  state.ui.watchSelectedId=result.video.id;
  assert.doesNotMatch(socialScreen(),/class="watch-live-chat"/);
  state.d=result.video.day;
  const html=socialScreen();
  const side=html.slice(html.indexOf('<aside class="watch-recommendations">'));
  assert.match(side,/aria-label="Live chat"/);
});

test('chat layout contains overflowing content and stacks below video on narrow screens',async()=>{
  const fs=await import('node:fs');
  const css=fs.readFileSync(new URL('../src/social-theme.css',import.meta.url),'utf8');
  assert.match(css,/\.watch-chat-messages\{[^}]*padding:8px 14px/);
  assert.match(css,/\.watch-chat-line span\{[^}]*min-width:0;overflow-wrap:anywhere/);
  assert.match(css,/@media\(max-width:900px\)\{\.watch-view-page\{grid-template-columns:minmax\(0,1fr\)/);
});


test('Watch video removes Up next and preserves premiere chat only when available',t=>{
  const {state}=gameFixture(t,3);
  const plan=createStreamPlan(state);
  const result=planWatchLivestream(state,plan.id,{
    title:'Next studio program',day:premiereWindow(state,plan).release,highlights:[]
  });
  assert.equal(result.ok,true,result.error);
  state.ui.socialTab='watch';
  state.ui.watchView='player';
  state.ui.watchSelectedId=result.video.id;
  let html=socialScreen();
  assert.match(html,/watch-view-no-chat/);
  assert.doesNotMatch(html,/Up next|watch-recommendations|More videos will appear/);
  state.d=result.video.day+1;
  html=socialScreen();
  assert.doesNotMatch(html,/Up next|More videos will appear/);
  assert.match(html,/watch-recommendations/);
  assert.match(html,/Premiere chat replay/);
});


test('a Watch livestream grants capped public hype and is safe to save and reload',t=>{
  const {state}=gameFixture(t,3);
  state.socialPublicity={hype:92,lastPostDay:null,lastDecayDay:null,totalPosts:0,
    lastGain:0,lastReach:0};
  const quote=livestreamQuote(state,true);
  const gain=grantLivestreamHype(state,quote.viewers);
  assert.equal(gain,8);
  assert.equal(marketingHype(state),100);
  assert.equal(state.socialPublicity.lastGain,8);
  assert.equal(state.socialPublicity.lastDecayDay,state.d);
  assert.equal(state.socialPublicity.lastReach,quote.viewers);
  assert.equal(save({force:true}),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(marketingHype(runtime.S),100);
});

test('paid livestream hosting gives one hype reward and still charges its standard cost',t=>{
  const {state}=gameFixture(t,3);
  state.socialPublicity={hype:20,lastPostDay:null,lastDecayDay:null,totalPosts:0,
    lastGain:0,lastReach:0};
  const initialCash=state.cash;
  const result=hostReleaseLivestream(state,{name:'New World',version:'2.0.0'});
  assert.ok(result);
  assert.equal(result.hype,LIVESTREAM_HYPE);
  assert.equal(marketingHype(state),34);
  assert.equal(state.cash,initialCash-result.cost);
  assert.equal(state.socialPublicity.totalPosts,1);
});

test('unfunded premiere earns hype once when Watch marks the video premiered',t=>{
  const {state}=gameFixture(t,3);
  const plan=createStreamPlan(state);
  const {video}=planWatchLivestream(state,plan.id,{
    title:'Community reveal',day:premiereWindow(state,plan).release,highlights:[]
  });
  state.cash=0;
  state.d=video.day;
  const quote=livestreamQuote(state,true);
  assert.equal(hostReleaseLivestream(state,{name:plan.name,version:'2.0.0'}),null);
  const first=advanceWatch(state);
  assert.deepEqual(first.map(v=>v.id),[video.id]);
  if(first.length)grantLivestreamHype(state,quote.viewers);
  assert.equal(marketingHype(state),LIVESTREAM_HYPE);
  assert.deepEqual(advanceWatch(state),[]);
  assert.equal(marketingHype(state),LIVESTREAM_HYPE,
    'rendering/revisiting a premiere never awards another bonus');
  assert.equal(state.socialPublicity.lastDecayDay,state.d);
  assert.equal(validWatchState(state),true);
  assert.equal(save({force:true}),true);
});


test('Watch character and weapon showcases build smaller premiere hype without repeat gains',t=>{
  const {state}=gameFixture(t,3);
  state.socialPublicity={hype:10,lastPostDay:null,lastDecayDay:null,totalPosts:0,
    lastGain:0,lastReach:0};
  state.items.push({id:82,t:'5c',n:'Ember',r:5,done:1});
  state.items.push({id:83,t:'5w',n:'Ember Sword',r:5,done:1});
  const character=createShowcase(state,82,'Ember Showcase',state.d+2);
  const weapon=createShowcase(state,83,'Ember Sword Showcase',state.d+3);
  assert.equal(character.ok,true,character.error);
  assert.equal(weapon.ok,true,weapon.error);
  assert.equal(marketingHype(state),10,'scheduling does not grant hype');
  state.d+=2;
  const first=advanceWatch(state);
  assert.deepEqual(first.map(v=>v.id),[character.video.id]);
  assert.equal(grantShowcaseHype(state,videoMetrics(state,first[0]).views),SHOWCASE_HYPE);
  assert.equal(marketingHype(state),10+SHOWCASE_HYPE);
  assert.deepEqual(advanceWatch(state),[],'revisiting video does not create another premiere');
  state.d++;
  const second=advanceWatch(state);
  assert.deepEqual(second.map(v=>v.id),[weapon.video.id]);
  grantShowcaseHype(state,videoMetrics(state,second[0]).views);
  assert.equal(marketingHype(state),10+2*SHOWCASE_HYPE);
  assert.equal(state.socialPublicity.lastDecayDay,state.d);
  assert.equal(validWatchState(state),true);
  assert.equal(save({force:true}),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(marketingHype(runtime.S),10+2*SHOWCASE_HYPE);
});

test('Watch showcase hype is capped at 100 and does not use paid marketing',t=>{
  const {state}=gameFixture(t,3);
  state.socialPublicity={hype:97,lastPostDay:null,lastDecayDay:null,totalPosts:0,
    lastGain:0,lastReach:0};
  const cash=state.cash;
  assert.equal(grantShowcaseHype(state,2400),3);
  assert.equal(marketingHype(state),100);
  assert.equal(state.cash,cash);
  assert.equal(state.socialPublicity.lastReach,2400);
  assert.equal(state.socialPublicity.lastGain,3);
  assert.equal(SHOWCASE_HYPE<LIVESTREAM_HYPE,true);
});
