import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { socialReplyIntent, REPLY_INTENT_DATABASE } from '../src/social-reply-intents.js';
import { contextualReply, communityScene, communityPoll } from '../src/social-conversation-engine.js';
import { generatePost, automaticSocialPost, advanceSocialActivity,
  respondToSocialPost, validSocialState } from '../src/social-model.js';
import { STUDIO_COMMENT_DATABASE } from '../src/social-comment-database.js';
import { load } from '../src/storage.js';

test('a text-first intent audit distinguishes concrete topics from broad post labels', () => {
  const cases = [
    [{ topic:'banner', t:'Please rerun Aurora; I missed the last banner.' },'rerun'],
    [{ topic:'banner', t:'How does pity work with the new banner?' },'banner'],
    [{ topic:'release', t:'The rival studios have another update; competition is fierce.' },'competition'],
    [{ topic:'release', t:'Another week with no meaningful update. This content drought is getting old.' },'contentDrought'],
    [{ topic:'roster', t:'This hero kit combination needs a balancing pass.' },'characterBalance'],
    [{ topic:'roster', t:'Roster variety is poor; combat roles are underrepresented.' },'rosterDiversity'],
    [{ topic:'comm', t:'How long does the festival event last?' },'event'],
    [{ topic:'tech', t:'Controller remapping and accessibility need improvements.' },'accessibility'],
    [{ topic:'tech', t:'Frame drops and crashes are getting worse.' },'performance'],
    [{ topic:'story', t:'The chapter lore has a mystery in the ending.' },'story'],
    [{ topic:'audio', t:'The new soundtrack music is lovely.' },'audio'],
    [{ topic:'art', t:'Visuals and character models need more polish.' },'art'],
    [{ topic:'roster', t:'Which teams fit this character build and rotation?' },'characterBuild'],
    [{ topic:'roster', t:'New hero spotlight and character reveal!' },'characterPreview'],
    [{ sys:1,postType:'teaser',topic:'roster',t:'A new weapon showcase is coming.' },'weapon'],
    [{ sys:1,postType:'teaser',topic:'release',t:'A teaser clip with gameplay footage is here.' },'footage'],
    [{ sys:1,postType:'announcement',topic:'release',t:'The next update is planned for Week 30.' },'upcoming'],
    [{ sys:1,postType:'announcement',topic:'release',t:'Version 1.2.0 is live right now!' },'released'],
    [{ sys:1,postType:'teaser',topic:'gameplay',t:'New adventures are coming soon. Stay tuned!' },'upcoming']
  ];
  for (const [post,intent] of cases)
    assert.equal(socialReplyIntent(post), intent, post.t);
});

test('rerun requests receive rerun discussion, never generic banner pity advice', t => {
  const {state}=gameFixture(t,3);
  state.d=90;
  const post=generatePost(state,
    'Please rerun Solara! I missed the last banner and have been saving.',
    1,'banner',{rerunItemId:22,rerunKind:'limited'});
  assert.equal(socialReplyIntent(post),'rerun');
  while(post.replies.length<12)post.replies.push(contextualReply(state,post,post.replies.length));
  assert.ok(post.replies.every(reply=>REPLY_INTENT_DATABASE.rerun.includes(reply.text)));
  assert.equal(new Set(post.replies.map(reply=>reply.text)).size,post.replies.length);
  assert.equal(validSocialState(state),true);
  const before=structuredClone(state);
  assert.equal(load(JSON.stringify(state)),true);
  assert.deepEqual(state,before,'render and validation do not rewrite existing saved discussions');
});

test('custom studio text controls comments even when its publication category is misleading',t=>{
  const {state}=gameFixture(t,3);
  state.d=42;
  const post=generatePost(state,'Our patch is improving crashes and performance on older devices.',
    0,'roster',{system:true,engagement:true,postType:'character'});
  assert.equal(socialReplyIntent(post),'performance');
  assert.ok(post.replies.length>0);
  assert.ok(post.replies.every(reply=>REPLY_INTENT_DATABASE.performance.includes(reply.text)));
  assert.ok(post.replies.every(reply=>/device|graphics|hardware|frame|patch|stability|performance|settings|reports|reliable|bug|technical/i.test(reply.text)));
  const banner=automaticSocialPost(state,'hype','banner-alert',
    'Something exciting is coming to the summoning lineup: Aurora!', 'banner');
  assert.equal(banner.postType,'teaser');
  assert.ok(banner.replies.every(reply=>REPLY_INTENT_DATABASE.banner.includes(reply.text)));
  const vague=generatePost(state,'Here is a detailed look at what our studio has been working on this week.',
    1,'roster',{system:true,engagement:true,postType:'character'});
  assert.equal(socialReplyIntent(vague),'devlog');
  assert.ok(vague.replies.every(reply=>REPLY_INTENT_DATABASE.devlog.includes(reply.text)),
    'a message about development work must not receive character-pull replies');
});

test('unfilmed upcoming teasers cannot attract footage-specific replies',t=>{
  const {state}=gameFixture(t,3);
  state.d=26;
  const preview=automaticSocialPost(state,'teaser','future-preview',
    'A new update is in development and more details are coming soon.','release');
  assert.ok(preview.replies.every(reply=>REPLY_INTENT_DATABASE.upcoming.includes(reply.text)));
  const clip=automaticSocialPost(state,'teaser','actual-footage',
    'Here is a teaser clip with gameplay footage from our next update.','release');
  assert.ok(clip.replies.every(reply=>REPLY_INTENT_DATABASE.footage.includes(reply.text)));
});

test('polls on generated player posts match the same discussion subject',t=>{
  const {state}=gameFixture(t,3);
  state.d=50;
  const generated=advanceSocialActivity(state);
  assert.ok(generated.length>0);
  const posts=state.posts.filter(post=>post.poll);
  for(const post of posts){
    const matched=communityPoll(post.topic,state,'check');
    assert.ok(matched,'each topic that receives a poll must support that poll');
    assert.equal(post.poll.question,matched.question);
    assert.deepEqual(post.poll.options.map(x=>x.label),matched.options.map(x=>x.label));
  }
  assert.equal(validSocialState(state),true);
});

test('event conversations retain their event category, reactions and poll eligibility',t=>{
  const {state}=gameFixture(t,3);
  state.d=84;
  state.updates=[{id:1,type:'event',done:1,completed:Math.floor(state.d/7)+1}];
  let found=false;
  for(let slot=0;slot<180;slot++){
    const scene=communityScene(state,slot,'weekly');
    if(scene.topic==='event'){
      found=true;
      const post=generatePost(state,scene.text,scene.sentiment,scene.topic,{author:scene.author});
      assert.equal(post.topic,'event');
      assert.ok(post.replies.every(reply=>REPLY_INTENT_DATABASE.event.includes(reply.text)));
      assert.ok(communityPoll('event',state,'event-test'));
      break;
    }
  }
  assert.equal(found,true);
});

test('live-pressure complaints receive reactions about the actual complaint',t=>{
  const {state}=gameFixture(t,3);
  const cases=[
    ['Another week with no meaningful update and this content drought is frustrating.','release','contentDrought'],
    ['The role and weapon pairing for this hero does not work for my team.','roster','characterBalance'],
    ['Our roster variety is weak and team roles are underrepresented.','roster','rosterDiversity']
  ];
  for(const [text,topic,intent] of cases){
    const post=generatePost(state,text,-1,topic);
    assert.equal(socialReplyIntent(post),intent);
    assert.ok(post.replies.every(reply=>REPLY_INTENT_DATABASE[intent].includes(reply.text)));
  }
});

test('studio replies address accessibility and rerun feedback rather than an unrelated topic',t=>{
  const {state}=gameFixture(t,3);
  state.d=90;
  const accessibility=generatePost(state,'Can we get accessibility settings and controller remapping?',-1,'tech');
  assert.equal(respondToSocialPost(state,accessibility.id,'acknowledge'),true);
  assert.match(accessibility.replies.find(x=>x.author==='studio').text,/accessibility concerns/);
  const rerun=generatePost(state,'Please rerun Solara! I missed the last banner.',1,'banner',
    {rerunItemId:5,rerunKind:'limited'});
  assert.equal(respondToSocialPost(state,rerun.id,'ask'),true);
  assert.match(rerun.replies.find(x=>x.author==='studio').text,/previous banner/);
});
