import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { tick } from '../src/simulation.js';
import { generatePost, automaticSocialPost, advanceSocialActivity, validSocialState } from '../src/social-model.js';
import { feedOrder, socialTimeline } from '../src/social-timeline-ui.js';
import { refreshSocialTimeline } from '../src/social-ui.js';
import { load } from '../src/storage.js';
import { recordRelease } from '../src/releases.js';

test('only hype, teasers and release announcements appear in the last 30 feed', t => {
  const { state }=gameFixture(t,3);
  generatePost(state,'✔ QA completed',0,undefined,{system:true});
  generatePost(state,'A random review of equipment',-1,'tech');
  assert.deepEqual(feedOrder(state),[],'simulation logs and generic chatter are hidden');
  for(let index=0;index<42;index++){
    state.d=72+index;
    const kind=index%3===0?'hype':index%3===1?'teaser':'release';
    const post=automaticSocialPost(state,kind,'test:'+index,'Announcement '+index,'release');
    assert.ok(post);
  }
  const before=structuredClone(state);
  const listed=feedOrder(state);
  assert.equal(listed.length,30);
  assert.deepEqual(listed.map(post=>post.autoKey),
    Array.from({length:30},(_,i)=>'test:'+(41-i)));
  const html=socialTimeline(state);
  assert.equal((html.match(/class="x-post"/g)||[]).length,30);
  assert.match(html,/Showing 30 of the 30 most recent announcements/);
  assert.doesNotMatch(html,/QA completed|A random review of equipment|studio-post-draft|x-left-rail|x-right-rail/);
  assert.match(html,/Announcement 41/);
  assert.doesNotMatch(html,/Announcement 0</);
  assert.deepEqual(state,before,'rendering never creates posts');
  assert.equal(validSocialState(state),true);
  assert.equal(load(JSON.stringify(state)),true);
});

test('game day generates contextual official teasers and release posts without duplicates', t => {
  const { state }=gameFixture(t,3);
  state.d=72;
  const first=advanceSocialActivity(state);
  assert.equal(first.length,1);
  assert.equal(first[0].sys,1);
  assert.equal(first[0].autoKind,'hype');
  const before=structuredClone(state);
  assert.deepEqual(advanceSocialActivity(state),[]);
  assert.deepEqual(state,before);
  state.d=76;
  state.releasePlans=[{id:1,status:'draft',name:'Moonfall',targetWeek:18,contentKeys:[]}];
  const teased=advanceSocialActivity(state);
  assert.equal(teased.length,1);
  assert.equal(teased[0].autoKind,'teaser');
  assert.match(teased[0].t,/Moonfall/);
  state.d=77;
  state.releases.push({id:1,key:'plan:1',name:'Moonfall',type:'feature',
    day:77,version:'1.2.0',week:12});
  const announced=advanceSocialActivity(state);
  assert.equal(announced.length,1);
  assert.equal(announced[0].autoKind,'release');
  assert.match(announced[0].t,/1\.2\.0 is live/);
  assert.deepEqual(advanceSocialActivity(state),[]);
});

test('manual publication produces an immediate release announcement exactly once', t => {
  const { state }=gameFixture(t,3);
  const announced=recordRelease(state,{key:'manual:feature',type:'feature',name:'Skybound'});
  assert.ok(announced);
  assert.equal(feedOrder(state).length,1);
  assert.equal(feedOrder(state)[0].autoKind,'release');
  assert.match(socialTimeline(state),/Skybound/);
  const before=state.posts.length;
  assert.equal(recordRelease(state,{key:'manual:feature',type:'feature',name:'Skybound'}),null);
  assert.deepEqual(advanceSocialActivity(state),[],
    'the daily tick cannot duplicate a release announcement');
  assert.equal(state.posts.length,before);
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
  assert.match(panel.innerHTML,/Announcements/);
  assert.match(panel.innerHTML,/data-post-id="/);
  assert.equal(panel.scrollTop,82);
  assert.equal(main.scrollTop,145);
  const firstId=feedOrder(state)[0].id;
  state.d=71;
  tick();
  assert.equal(state.d,72);
  assert.ok(feedOrder(state)[0].id>firstId,'subsequent in-game days append new announcements');
  assert.match(panel.innerHTML,/Showing 2 of the 30/);
  runtime.tab='dev';
  assert.equal(refreshSocialTimeline(state),false,'off-page updates do not touch the feed');
});
