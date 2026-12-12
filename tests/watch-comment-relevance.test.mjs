import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { createUpdatePlan } from '../src/release-planning.js';
import { createShowcase, planWatchLivestream, premiereWindow, premiereScenes,
  videoMetrics, validWatchState } from '../src/watch-model.js';
import { load } from '../src/storage.js';
import { watchVideoComments } from '../src/watch-comments.js';

function makeStream(state) {
  const result=createUpdatePlan(state,'Dream Festival','major','minor',Math.floor(state.d/7)+9);
  assert.equal(result.ok,true,result.error);
  const plan=result.plan;plan.livestream=true;
  plan.contentKeys=['u:701','u:702'];
  state.updates=[
    {id:701,type:'feature',name:'New soundtrack',done:false},
    {id:702,type:'feature',name:'Map expansion',done:false}
  ];
  const scheduled=planWatchLivestream(state,plan.id,{
    title:'Dream Festival Developer Program',
    day:premiereWindow(state,plan).release,highlights:['u:701']
  });
  assert.equal(scheduled.ok,true,scheduled.error);
  return {plan,video:scheduled.video};
}

test('character showcases only talk about the featured character and character gameplay',t=>{
  const {state}=gameFixture(t,3);
  state.items.push({id:451,t:'5c',r:5,n:'Solara',done:1,role:'Support',element:'Flame',type:'Sword'});
  const result=createShowcase(state,451,'Solara: Official Gameplay Showcase',state.d);
  assert.equal(result.ok,true,result.error);
  const video=result.video, before=structuredClone(state);
  const first=videoMetrics(state,video);
  assert.equal(first.comments.length,8);
  assert.ok(first.comments.some(x=>x.text.includes('Solara')));
  assert.ok(first.comments.every(x=>/Solara|character|team|build|ability|kit|combat|gameplay|rotation|support|roster|trial|mechanics|testing|play|investment/i.test(x.text)));
  assert.ok(first.comments.every(x=>!/banner!|pity|saving every pull|developer program|new soundtrack/i.test(x.text)));
  assert.equal(premiereScenes(state,video)[0].title,'Official character showcase');
  assert.deepEqual(videoMetrics(state,video),first,'comments do not change on re-render');
  assert.deepEqual(state,before,'rendering comments cannot change the saved game');
});

test('weapon showcases discuss equipment rather than a character reveal or banner',t=>{
  const {state}=gameFixture(t,3);
  state.items.push({id:452,t:'5w',r:5,n:'Solar Edge',done:1,role:'Damage',type:'Sword'});
  const result=createShowcase(state,452,'Solar Edge Weapon Demo',state.d);
  assert.equal(result.ok,true,result.error);
  const video=result.video,comments=videoMetrics(state,video).comments;
  assert.ok(comments.some(x=>x.text.includes('Solar Edge')));
  assert.ok(comments.every(x=>/Solar Edge|weapon|equipment|gear|characters|build|investment|effect|rotation|mechanics|equip|playstyles/i.test(x.text)));
  assert.ok(comments.every(x=>!/pulls|pity|new character reveal|developer program/i.test(x.text)));
  assert.equal(premiereScenes(state,video)[0].title,'Official weapon showcase');
  assert.equal(premiereScenes(state,video)[1].title,'Weapon gameplay');
});

test('developer livestream comments follow its scheduled update and named package content',t=>{
  const {state}=gameFixture(t,3);
  const {video}=makeStream(state);
  assert.equal(video.contentNames['u:701'],'New soundtrack');
  assert.equal(video.contentNames['u:702'],'Map expansion');
  state.d=video.day;
  const comments=videoMetrics(state,video).comments;
  assert.equal(comments.length,8);
  assert.ok(comments.slice(0,3).every(c=>c.text.includes('Dream Festival')||/update|livestream|developer|release|Q&A|official|version|rollout|recap|show|notes|changes|details/i.test(c.text)));
  assert.ok(comments.some(c=>c.text.includes('New soundtrack')),
    'commentary refers to the featured item, not an unrelated banner');
  assert.ok(comments.some(c=>c.text.includes('Map expansion')),
    'comments can also cover other actual release additions');
  assert.ok(comments.every(c=>!/saving every pull|current banner|new character reveal|signature weapon/i.test(c.text)));
  assert.equal(validWatchState(state),true);
});

test('archived videos retain highlight names without a release plan or source record',t=>{
  const {state}=gameFixture(t,3);
  const {video}=makeStream(state);
  state.d=video.day+2;
  const before=videoMetrics(state,video).comments;
  state.releasePlans=[];
  state.releaseContent={};
  state.updates=[];
  const after=videoMetrics(state,video).comments;
  assert.deepEqual(after,before,'saved snapshot keeps comments stable after source content disappears');
  assert.ok(after.some(c=>c.text.includes('New soundtrack')));
  assert.ok(premiereScenes(state,video).some(scene=>scene.detail==='New soundtrack'));
  assert.equal(validWatchState(state),true);
  assert.equal(video.updateName,'Dream Festival');
  // Deliberately removed source records are not a valid full release-planning
  // fixture; the snapshot and model validators are verified directly here.
});

test('livestreams with no selected content do not invent heroes, banners or features',t=>{
  const {state}=gameFixture(t,3);
  const result=createUpdatePlan(state,'Community status','major','minor',Math.floor(state.d/7)+9);
  assert.equal(result.ok,true,result.error);
  const plan=result.plan;plan.livestream=true;plan.contentKeys=[];
  const scheduled=planWatchLivestream(state,plan.id,{
    title:'Community status stream',day:premiereWindow(state,plan).release,highlights:[]
  });
  assert.equal(scheduled.ok,true,scheduled.error);
  state.d=scheduled.video.day;
  const comments=videoMetrics(state,scheduled.video).comments;
  assert.equal(comments.length,8);
  assert.ok(comments.every(c=>!/banner|weapon|hero|soundtrack|map expansion|character pull/i.test(c.text)));
  assert.equal(validWatchState(state),true);
});

test('old Watch videos without content snapshot still validate and load',t=>{
  const {state}=gameFixture(t,3);
  const result=createUpdatePlan(state,'Legacy program','major','minor',Math.floor(state.d/7)+9);
  assert.equal(result.ok,true,result.error);
  result.plan.livestream=true;
  const scheduled=planWatchLivestream(state,result.plan.id,{
    title:'Legacy developer program',day:premiereWindow(state,result.plan).release,highlights:[]
  });
  assert.equal(scheduled.ok,true,scheduled.error);
  const video=scheduled.video;
  delete video.contentNames;
  delete video.updateName;
  const savedDay=state.d;
  state.d=video.day;
  assert.equal(validWatchState(state),true);
  const comments=videoMetrics(state,video).comments;
  assert.ok(comments.length>0);
  assert.ok(comments.every(c=>typeof c.text==='string'&&c.text.length>10));
  state.d=savedDay;
  assert.equal(load(JSON.stringify(state)),true,
    'the still-scheduled legacy video remains compatible with the save validator');
});

test('unknown legacy highlight IDs are not spoken as technical record keys',()=>{
  const state={d:100,items:[],updates:[],releaseContent:{},releasePlans:[]};
  const video={id:5,type:'livestream',day:90,title:'Old video',
    highlights:['u:999'],others:['r:123']};
  const comments=watchVideoComments(state,video,10,{});
  assert.equal(comments.length,10);
  assert.ok(comments.every(c=>!/u:999|r:123|banner|hero pull/i.test(c.text)));
  assert.equal(new Set(comments.map(c=>c.author)).size,10);
});
