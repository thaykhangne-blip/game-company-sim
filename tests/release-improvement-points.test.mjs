import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { gameWeek, aspectQualityLoss, releasePolish } from '../src/update-timing.js';
import { createUpdatePlan, saveReleasePlan, completeReleaseContent, startReleaseQA,
  completeReleaseQA, publishReleasePlan, processScheduledReleases, releaseReadiness } from '../src/release-planning.js';
import { finishReleaseQATest } from '../src/quality.js';
import { featureScorePreview } from '../src/feature-score-ui.js';
import { releaseResultMarkup } from '../src/release-results-ui.js';
import { parseGameSave } from '../src/storage.js';
import { liveScreen } from '../src/live-ui.js';

function readyPatch(s,weeks) {
  const created=createUpdatePlan(s,'Maintenance','hotfix','minor',gameWeek(s)+weeks);
  assert.ok(created.ok,created.error);
  const plan=created.plan;
  const id=s.updateId=(s.updateId||0)+1;
  const key='u:'+id;
  s.updates??=[];
  s.updates.push({id,type:'patch',name:'Fix '+id,bonus:3,done:false,commissionPlanId:plan.id});
  const job=s.jobs[key]={need:10,prog:10,stages:[{role:'eng',name:'Test',approved:true,need:10}],roles:['eng'],lb:'Fix '+id,designGroup:'update:patch',releaseManaged:true};
  const saved=saveReleasePlan(s,{name:plan.name,notes:'',contentKeys:[key]},plan.id);
  assert.ok(saved.ok,saved.error);
  assert.ok(completeReleaseContent(s,key,job));
  const started=startReleaseQA(s,plan.id);
  assert.ok(started.ok,started.error);
  const qa=s.jobs['releaseqa:'+plan.id];
  qa.prog=qa.need;
  assert.equal(finishReleaseQATest(s,plan.id,{roll:1}).status,'passed');
  const final=completeReleaseQA(s,plan.id);
  assert.ok(final.ok,final.error);
  return plan;
}

test('quality loss is smaller for better polish and a perfect update still leaves room',()=>{
  assert.deepEqual([0,20,40,60,80,100].map(aspectQualityLoss),[.6,.5,.4,.3,.2,.1]);
  assert.equal(aspectQualityLoss(undefined),0);
});
test('a successful update changes all six areas once and a second version uses its own polish',t=>{
  const {state:s}=gameFixture(t);
  for (const k of Object.keys(s.q)) s.q[k]=5;
  const first=readyPatch(s,18), before=structuredClone(s.q);
  const forecast=releasePolish(s,first);
  s.ui.liveTab='brief';
  const {rows}=featureScorePreview(s,first);
  assert.match(liveScreen(),/data-quality-forecast/);
  assert.equal(publishReleasePlan(s,first.id).ok,false);
  assert.deepEqual(processScheduledReleases(s),[]);
  assert.deepEqual(s.q,before);
  s.d=(first.targetWeek-1)*7;
  const readiness=releaseReadiness(s,first);
  assert.ok(readiness.ready,readiness.reason);
  const [published]=processScheduledReleases(s);
  assert.ok(published?.ok,first.autoPublishError);
  assert.equal(published.release.polishScore,forecast.score);
  const loss=aspectQualityLoss(forecast.score);
  assert.equal(published.release.aspectQualityLoss,loss);
  assert.match(releaseResultMarkup(s,published),/Quality per area/);
  for(const [key,value] of Object.entries(s.q)) {
    assert.equal(value,5-loss);
    assert.equal(rows.find(row=>row.key===key).projected,value);
  }
  const snapshot=structuredClone(s.q);
  assert.deepEqual(processScheduledReleases(s),[]);
  assert.equal(publishReleasePlan(s,first.id).ok,false);
  assert.deepEqual(s.q,snapshot);
  assert.deepEqual(parseGameSave(JSON.stringify(s)).q,snapshot);
  const second=readyPatch(s,6);
  s.d=(second.targetWeek-1)*7;
  s.q.audio=.05;
  s.q.tech=0;
  const result=publishReleasePlan(s,second.id);
  assert.ok(result.ok,result.error);
  assert.equal(s.q.audio,0);
  assert.equal(s.q.tech,0);
  assert.equal(s.q.story,Number((snapshot.story-result.release.aspectQualityLoss).toFixed(2)));
  assert.equal(result.release.aspectQualityLoss,aspectQualityLoss(result.release.polishScore));
  assert.deepEqual(parseGameSave(JSON.stringify(s)).q,s.q);
});
