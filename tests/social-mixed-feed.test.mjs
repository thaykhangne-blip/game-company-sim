import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { load } from '../src/storage.js';
import { quoteStudioPost, studioPostPreview, publishStudioPost,
  socialPublicityStatus, STUDIO_POST_TYPES } from '../src/social-publicity.js';
import { generatePost, advanceSocialActivity, voteSocialPoll, reactToPost,
  toggleSocialReplies, respondToSocialPost, socialPostTypeSelection,
  MAX_POSTS, validSocialState } from '../src/social-model.js';
import { feedOrder, socialTimeline } from '../src/social-timeline-ui.js';

test('studio can publish automatic contextual hype with a single action and no typed caption',t=>{
  const {state}=gameFixture(t,3);
  state.g.n='Starlight Odyssey';
  const rng=state.rs,cash=state.cash;
  const caption=studioPostPreview(state,'hype');
  assert.match(caption,/Starlight Odyssey/);
  assert.equal(typeof caption,'string');
  assert.ok(caption.length>=10&&caption.length<=280);
  const quote=quoteStudioPost(state,'hype');
  assert.equal(quote.ok,true);
  assert.equal(quote.content,caption);
  const initial=structuredClone(state);
  const page=socialTimeline(state);
  assert.match(page,/data-studio-post-composer="true"/);
  assert.match(page,/data-studio-post-type="hype"/);
  assert.match(page,/onclick="submitStudioPost\(\)"/);
  assert.match(page,/generated automatically/);
  assert.match(page,/x-studio-post-preview/);
  assert.doesNotMatch(page,/<textarea|contenteditable|type="text"/);
  assert.deepEqual(state,initial,'preview is pure and cannot grant hype');
  const published=publishStudioPost(state,'hype');
  assert.equal(published.ok,true,published.error);
  assert.equal(published.post.autoKind,'hype');
  assert.equal(published.post.postType,'teaser','comment pool stays topical');
  assert.equal(published.post.sys,1);
  assert.equal(published.post.t,caption);
  assert.ok(published.post.replies.length>0);
  assert.ok(published.gain>0);
  assert.ok(published.reach>100);
  assert.equal(state.cash,cash);
  assert.equal(state.rs,rng,'social simulation cannot consume game RNG');
  assert.equal(socialPublicityStatus(state).daysRemaining,3);
  assert.equal(publishStudioPost(state,'teaser').ok,false,'cooldown applies across types');
  assert.match(socialTimeline(state),/x-post-type-hype/);
  assert.match(socialTimeline(state),/Publish post<\/button>/);
  assert.match(socialTimeline(state),/Available in 3 game days/);
  assert.equal(validSocialState(state),true);
  assert.equal(load(JSON.stringify(state)),true,'studio campaign is saved');
  assert.equal(runtime.S.posts[0].autoKind,'hype');
});

test('teasers, developer diaries, character spotlights and release announcements remain differentiated',t=>{
  const {state}=gameFixture(t,3);
  assert.deepEqual(STUDIO_POST_TYPES.map(row=>row.id),
    ['hype','teaser','devlog','character','announcement']);
  state.g.n='Tales of Moonfall';
  state.releasePlans=[{id:4,name:'Nightfall 2.0',status:'draft',targetWeek:40}];
  state.items=[{id:1,n:'Lumi',t:'5c',r:5,done:1}];
  state.d=80;
  const outputs=[];
  for(const [i,type] of ['teaser','devlog','character','announcement'].entries()){
    state.d=80+i*3;
    const preview=studioPostPreview(state,type);
    assert.ok(preview.length>10);
    const result=publishStudioPost(state,type);
    assert.equal(result.ok,true,result.error);
    assert.equal(result.post.t,preview);
    outputs.push(result.post);
  }
  assert.match(outputs[0].t,/Nightfall 2.0/);
  assert.match(outputs[2].t,/Lumi|heroes/);
  assert.equal(outputs[3].autoKind,'release');
  assert.equal(outputs[0].autoKind,'teaser');
  assert.equal(outputs[1].postType,'devlog');
  assert.equal(outputs[2].postType,'character');
  const html=socialTimeline(state);
  assert.match(html,/Development diary|Character spotlight/);
  assert.match(html,/Release announcement/);
  assert.match(html,/Show|Filter/);
  assert.equal(socialPostTypeSelection(state,'release'),true);
  assert.deepEqual(feedOrder(state).map(post=>post.postType),['announcement']);
  assert.equal(socialPostTypeSelection(state,'teaser'),true);
  assert.equal(feedOrder(state).length,3);
});

test('the daily social engine restores player posts and saved polls alongside official announcements',t=>{
  const {state}=gameFixture(t,3);
  state.mau=14000;
  const rng=state.rs,cash=state.cash,sat=state.sat;
  for(let day=70;day<105;day++){
    state.d=day;
    const created=advanceSocialActivity(state);
    assert.ok(created.some(post=>post.sys===0),'player discussion every day '+day);
    assert.deepEqual(advanceSocialActivity(state),[],'idempotent tick '+day);
  }
  const recent=feedOrder(state);
  assert.equal(recent.length,30);
  assert.ok(recent.some(post=>post.sys===0));
  assert.ok(recent.some(post=>post.sys===1));
  assert.ok(recent.some(post=>post.poll),'player polls appear');
  assert.ok(recent.every(post=>post.socialVersion===1));
  assert.ok(state.posts.length<=MAX_POSTS);
  assert.equal(state.rs,rng);
  assert.equal(state.cash,cash);
  assert.equal(state.sat,sat);
  assert.equal(validSocialState(state),true);
  const player=feedOrder(state).find(post=>post.sys===0);
  assert.ok(player&&toggleSocialReplies(state,player.id));
  const saved=structuredClone(state);
  const html=socialTimeline(state);
  assert.match(html,/Community poll/);
  assert.match(html,/x-post-type-players/);
  assert.match(html,/x-post-type-polls/);
  assert.match(html,/onclick="voteSocialPoll\(/);
  assert.match(html,/data-post-type="players"/);
  assert.match(html,/data-post-type="polls"/);
  assert.match(html,/Respond as the studio|x-studio-response/);
  assert.deepEqual(state,saved,'rendering should never generate engagement');
  assert.equal(socialPostTypeSelection(state,'players'),true);
  assert.ok(feedOrder(state).every(post=>post.sys===0));
  assert.equal(socialPostTypeSelection(state,'polls'),true);
  const polls=feedOrder(state);
  assert.ok(polls.length>0&&polls.every(post=>post.poll));
  const post=polls[0],votes=post.poll.options[0].votes;
  assert.equal(voteSocialPoll(state,post.id,0),true);
  assert.equal(voteSocialPoll(state,post.id,0),false);
  assert.equal(post.poll.options[0].votes,votes+1);
  assert.equal(reactToPost(state,post.id,'like'),true);
  assert.equal(toggleSocialReplies(state,post.id),true);
  assert.ok(socialTimeline(state).includes('Your vote is saved'));
  assert.equal(respondToSocialPost(state,post.id,'thank'),true);
  assert.equal(load(JSON.stringify(state)),true);
  assert.ok(runtime.S.posts.find(row=>row.id===post.id)?.poll.voted===0);
});

test('filters cannot surface older posts outside the common 30-post window and system logs stay hidden',t=>{
  const {state}=gameFixture(t,3);
  generatePost(state,'Invisible work log',0,undefined,{system:true});
  generatePost(state,'The <script>alert(1)</script> poll needs votes',0,'comm');
  for(let n=0;n<45;n++){
    state.d=100+n;
    const post=generatePost(state,'Player conversation '+n,n%3-1,'story');
    assert.ok(post);
  }
  assert.equal(feedOrder(state).length,30);
  assert.ok(feedOrder(state).every(post=>post.t.startsWith('Player conversation')));
  const html=socialTimeline(state);
  assert.doesNotMatch(html,/Invisible work log|<script>/);
  assert.doesNotMatch(html,/The &lt;script&gt;/);
  assert.equal(socialPostTypeSelection(state,'release'),true);
  assert.equal(feedOrder(state).length,0);
  assert.equal(socialPostTypeSelection(state,'players'),true);
  assert.equal(feedOrder(state).length,30);
  assert.equal(socialPostTypeSelection(state,'polls'),true);
  assert.equal(feedOrder(state).length,0,'the old player poll cannot be surfaced by filtering');
});
