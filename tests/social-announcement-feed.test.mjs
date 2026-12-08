import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { tick } from '../src/simulation.js';
import { generatePost, automaticSocialPost, advanceSocialActivity, validSocialState, socialPostTypeSelection } from '../src/social-model.js';
import { feedOrder, socialTimeline } from '../src/social-timeline-ui.js';
import { refreshSocialTimeline } from '../src/social-ui.js';
import { load } from '../src/storage.js';
import { recordRelease } from '../src/releases.js';
import { communityPoll } from '../src/social-conversation-engine.js';

test('the latest 30 posts mix official announcements and player polls but exclude system logs', t => {
  const { state }=gameFixture(t,3);
  generatePost(state,'✔ QA completed',0,undefined,{system:true});
  generatePost(state,'A random review of equipment',-1,'tech');
  assert.deepEqual(feedOrder(state).map(post=>post.sys),[0],
    'players are included while production log entries remain hidden');
  for(let index=0;index<42;index++){
    state.d=72+index;
    const kind=index%3===0?'hype':index%3===1?'teaser':'release';
    const post=automaticSocialPost(state,kind,'test:'+index,'Announcement '+index,'release');
    assert.ok(post);
  }
  state.d=114;
  const player=generatePost(state,'Which role would you like next?',0,'roster',
    {poll:communityPoll('roster',state,'latest:poll')});
  const before=structuredClone(state);
  const listed=feedOrder(state);
  assert.equal(listed.length,30);
  assert.equal(listed[0].id,player.id,'new player poll appears first');
  assert.deepEqual(listed.slice(1).map(post=>post.autoKey),
    Array.from({length:29},(_,i)=>'test:'+(41-i)));
  const html=socialTimeline(state);
  assert.equal((html.match(/class="x-post"/g)||[]).length,30);
  assert.match(html,/Showing 30 of the 30 most recent posts/);
  assert.match(html,/Community poll/);
  assert.match(html,/Which role would you like next/);
  assert.doesNotMatch(html,/QA completed|A random review of equipment|studio-post-draft/);
  assert.match(html,/class="x-left-rail"/);
  assert.match(html,/class="x-right-rail"/);
  assert.match(html,/x-brand-mark/);
  for (const kind of ['hype','teaser','release']) {
    assert.match(html,new RegExp('x-post-type-tag x-post-type-'+kind));
    assert.match(html,new RegExp('data-post-type="'+kind+'"'));
  }
  assert.match(html,/Announcement 41/);
  assert.doesNotMatch(html,/Announcement 0</);
  assert.deepEqual(state,before,'rendering never creates posts');
  assert.equal(validSocialState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
});

test('post-type tags filter only the latest 30 saved announcements', t => {
  const { state } = gameFixture(t,3);
  for (let index = 0; index < 36; index++) {
    state.d = 50 + index;
    const type = index % 3 === 0 ? 'hype' : index % 3 === 1 ? 'teaser' : 'release';
    automaticSocialPost(state,type,'tag:'+index,'Post '+index);
  }
  assert.equal(feedOrder(state).length,30);
  assert.equal(socialPostTypeSelection(state,'hype'),true);
  const selected=feedOrder(state);
  assert.equal(selected.length,10);
  assert.ok(selected.every(post => post.autoKind === 'hype'));
  assert.ok(selected.every(post => Number(post.autoKey.split(':')[1]) >= 6),
    'the tag cannot reveal posts older than the global 30-post window');
  const html=socialTimeline(state);
  assert.match(html,/Showing 10 of the 30 most recent posts · Hype/);
  assert.match(html,/data-post-type="hype" class="active" aria-pressed="true"/);
  assert.match(html,/onclick="setSocialPostType\('hype'\)"/);
  assert.doesNotMatch(html,/Post 0<|Post 1</);
  assert.equal(socialPostTypeSelection(state,'invalid'),false);
  assert.equal(state.ui.socialPostType,'hype');
  assert.equal(load(JSON.stringify(state)),true);
  assert.equal(runtime.S.ui.socialPostType,'hype');
  assert.equal(socialPostTypeSelection(runtime.S,'all'),true);
  assert.equal(feedOrder(runtime.S).length,30);
});

test('game day generates contextual official teasers and release posts without duplicates', t => {
  const { state }=gameFixture(t,3);
  state.d=72;
  const first=advanceSocialActivity(state);
  assert.ok(first.length>=2);
  assert.equal(first.find(post=>post.sys===1)?.autoKind,'hype');
  assert.ok(first.some(post=>post.sys===0),'daily player discussions are restored');
  const before=structuredClone(state);
  assert.deepEqual(advanceSocialActivity(state),[]);
  assert.deepEqual(state,before);
  state.d=76;
  state.releasePlans=[{id:1,status:'draft',name:'Moonfall',targetWeek:18,contentKeys:[]}];
  const teased=advanceSocialActivity(state);
  assert.ok(teased.some(post=>post.autoKind==='teaser'));
  assert.match(teased.find(post=>post.autoKind==='teaser').t,/Moonfall/);
  state.d=77;
  state.releases.push({id:1,key:'plan:1',name:'Moonfall',type:'feature',
    day:77,version:'1.2.0',week:12});
  const announced=advanceSocialActivity(state);
  assert.ok(announced.some(post=>post.autoKind==='release'));
  assert.match(announced.find(post=>post.autoKind==='release').t,/1\.2\.0 is live/);
  assert.deepEqual(advanceSocialActivity(state),[]);
});

test('manual publication produces an immediate release announcement exactly once', t => {
  const { state }=gameFixture(t,3);
  const announced=recordRelease(state,{key:'manual:feature',type:'feature',name:'Skybound'});
  assert.ok(announced);
  assert.equal(feedOrder(state).length,1);
  assert.equal(feedOrder(state)[0].autoKind,'release');
  assert.match(socialTimeline(state),/Skybound/);
  assert.equal(recordRelease(state,{key:'manual:feature',type:'feature',name:'Skybound'}),null);
  const created=advanceSocialActivity(state);
  assert.ok(created.every(post=>post.autoKind!=='release'),
    'the daily tick cannot duplicate a release announcement');
  assert.equal(state.posts.filter(post=>post.autoKind==='release').length,1);
  assert.deepEqual(advanceSocialActivity(state),[], 'daily player discussion runs only once');
});

test('Social announcement panel refreshes in-place on the daily clock and keeps scroll', t => {
  const { state,fields }=gameFixture(t,3);
  state.ui.tab='social';
  state.ui.socialTab='media';
  runtime.tab='social';
  const panel={innerHTML:'old timeline',scrollTop:82,querySelector:()=>null};
  const main=fields.get('#main');
  main.scrollTop=145;
  fields.set('#social-panel',panel);
  state.d=70;
  tick();
  assert.equal(state.d,71);
  assert.match(panel.innerHTML,/announcements/i);
  assert.match(panel.innerHTML,/data-post-id="/);
  assert.equal(panel.scrollTop,82);
  assert.equal(main.scrollTop,145);
  const firstId=feedOrder(state)[0].id;
  state.d=71;
  tick();
  assert.equal(state.d,72);
  assert.ok(feedOrder(state)[0].id>firstId,'subsequent in-game days append new announcements');
  assert.match(panel.innerHTML,/Showing 4 of the 30/);
  runtime.tab='dev';
  assert.equal(refreshSocialTimeline(state),false,'off-page updates do not touch the feed');
});
