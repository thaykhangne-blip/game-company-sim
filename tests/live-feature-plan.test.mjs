import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { ASP, LIVE_FEATURES, LIVE_FEATURE_GROUPS } from '../src/config.js';
import { launchQuote, setLaunchSelection } from '../src/launch-features.js';
import { availableManagerFeatures, featureBlocker, featureHistory, featureSelectionQuote,
  liveFeatureById, liveFeatureQuote, toggleFeaturePick } from '../src/live-feature-plan.js';
import { migrateExecutivePlanning, approveExecutivePlan, saveExecutiveDirectives } from '../src/executive-planning.js';
import { createUpdatePlan, validReleasePlanningState, completeReleaseContent,
  saveReleasePlan, cancelReleasePlan, startReleaseQA, completeReleaseQA, publishReleasePlan } from '../src/release-planning.js';
import { finishStageTest, finishReleaseQATest } from '../src/quality.js';
import { reconcileApprovedManagerScope } from '../src/manager-release-commission.js';
import { featureScorePreview } from '../src/feature-score-ui.js';
import { executiveWorkspace } from '../src/executive-directives-ui.js';
import { liveAttentionTabs, liveProjectReadiness } from '../src/live-project-readiness.js';
import { liveScreen } from '../src/live-ui.js';
import { featureCards } from '../src/updates-ui.js';
import { commissionUpdate } from '../src/simulation.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';

function studio(t,launch=['bosses','voices'],kind='major'){
  const {state}=gameFixture(t,0);
  assert.ok(setLaunchSelection(state,launch));
  state.ph=3;
  state.ui.tab='live';
  state.ui.liveTab='features';
  state.research.unlocked={events:true,'feature-lab':true};
  migrateExecutivePlanning(state);
  const {plan}=createUpdatePlan(state,'The next adventure',kind,'minor',21);
  const pick=id=>toggleFeaturePick(state,plan,id);
  const approve=()=>approveExecutivePlan(state,plan.id);
  return {state,plan,pick,approve};
}

test('update draft shows picks in Release Planner and waits for approval before scoring the package',t=>{
  const {state,plan,pick,approve}=studio(t);
  state.ui.liveTab='releases';
  assert.equal(pick('boss-rematches').ok,true);
  const before=JSON.stringify(state);
  const brief=executiveWorkspace(state);
  assert.equal((brief.match(/data-feature-score="/g)||[]).length,6);
  assert.doesNotMatch(brief,/ceo-target-improvements|data-proposal-ring="improvements"/);
  assert.match(brief,/Boss rematches/);
  assert.doesNotMatch(brief,/selectLiveTab\('features'\)|Open catalog|Edit features/);
  assert.match(brief,/selectLiveTab\('releases'\)/);
  const planner=liveScreen();
  assert.equal((planner.match(/data-open-catalog="live"/g)||[]).length,1);
  assert.match(planner,/Open catalog/);
  assert.match(planner,/Boss rematches/);
  assert.ok(planner.includes(featureSelectionQuote(state,plan).work+' WP on approval'));
  assert.doesNotMatch(planner,/0 \/ 0 ready|Projected Polish|Too little content|Publish release|Start release QA/);
  assert.equal(liveProjectReadiness(state).groups.qa.length,0);
  assert.deepEqual(Object.keys(liveAttentionTabs(state)),['brief']);
  assert.equal(JSON.stringify(state),before);
  assert.equal(approve().ok,true);
  const approved=liveScreen();
  assert.match(approved,/Projected Polish/);
  assert.match(approved,/data-release-plan-qa=/);
  assert.match(approved,/data-edit-ceo-brief=/);
  assert.doesNotMatch(approved,/data-release-draft=/);
  assert.ok(liveAttentionTabs(state).events);
});

test('every launch choice has a single live identity, a next step and a matching category',t=>{
  const {state,plan}=studio(t,[]);
  const basics=LIVE_FEATURES.filter(item=>item.launchId);
  assert.equal(basics.length,24);
  assert.deepEqual(LIVE_FEATURE_GROUPS.map(group=>group.name),ASP.map(area=>area[1]));
  assert.equal(new Set(LIVE_FEATURES.map(item=>item.id)).size,LIVE_FEATURES.length);
  for(const area of launchQuote(state).areas){
    for(const option of area.options){
      const entry=basics.find(item=>item.launchId===option.id);
      assert.equal(entry.group,area.key);
      assert.equal(entry.name,option.label);
      assert.equal(featureBlocker(state,plan,entry),'');
      assert.equal(liveFeatureQuote(state,entry).cost,area.next.cost);
      const branch=LIVE_FEATURES.find(feature=>feature.buildsOn===entry.id);
      assert.ok(branch,option.label+' has an upgrade');
      assert.match(featureBlocker(state,plan,branch),/Release .* first/);
    }
  }
  for(const item of LIVE_FEATURES){
    const seen=new Set();
    for(let row=item;row?.buildsOn;row=liveFeatureById(row.buildsOn)){
      assert.equal(seen.has(row.id),false,'no dependency cycle');
      seen.add(row.id);
      assert.equal(liveFeatureById(row.buildsOn)?.group,item.group);
    }
    if(item.stages)assert.equal(item.stages.reduce((sum,stage)=>sum+stage[2],0),100);
  }
});

test('launch choices cannot be purchased twice, including old aliases, while research stays separate',t=>{
  const {state,plan,pick,approve}=studio(t,['friends','loadouts','bond-stories']);
  const before=state.cash;
  const history=featureHistory(state);
  assert.deepEqual([...history.launch].sort(),['character-stories','friend-requests','team-loadouts']);
  for(const id of history.launch)assert.equal(pick(id).ok,false);
  assert.equal(pick('bond-stories').ok,false);
  state.research.unlocked['character-bonds']=true;
  assert.equal(pick('bond-stories').ok,true);
  assert.equal(pick('bond-stories').ok,true);
  assert.ok(approve().ok);
  for(const id of history.launch)assert.equal(commissionUpdate('feature',id),false);
  assert.equal(commissionUpdate('feature','boss-rematches'),false);
  assert.equal(commissionUpdate('feature','quality-patch'),false);
  assert.equal(state.cash,before);
  assert.equal(plan.contentKeys.length,0);
  const row=featureCards().match(/<article data-live-feature="team-loadouts"[\s\S]*?<\/article>/)[0];
  assert.match(row,/Team presets/);
  assert.match(row,/Launch/);
  assert.match(row,/In game/);
  assert.doesNotMatch(row,/button|commissionUpdate|data-pick-feature/);
});

test('draft picks survive reload and approval charges and packages exactly once without managers',t=>{
  const {state,plan,pick}=studio(t);
  state.research.unlocked['production-tooling']=true;
  state.research.unlocked['adaptive-toolchains']=true;
  const before=state.cash;
  assert.ok(pick('boss-rematches').ok);
  assert.ok(pick('party-banter').ok);
  assert.ok(pick('journal').ok);
  assert.equal(pick('boss-rush').ok,false);
  const quote=featureSelectionQuote(state,plan);
  assert.equal(quote.cost,99045);
  assert.equal(quote.work,87.4);
  assert.equal(plan.executive.directives.targets.features,3);
  assert.match(executiveWorkspace(state),/Boss rematches · Party banter · Quest journal/);
  assert.equal(state.cash,before);
  assert.equal(liveProjectReadiness(state).tiles[0].count,3);
  assert.equal(load(JSON.stringify(state)),true);
  const restored=runtime.S, draft=restored.releasePlans[0];
  assert.deepEqual(draft.featurePicks,plan.featurePicks);
  const result=approveExecutivePlan(restored,draft.id);
  assert.ok(result.ok,result.error);
  assert.deepEqual(restored.updates.map(item=>item.featureId),plan.featurePicks);
  assert.equal(restored.cash,before-quote.cost);
  assert.deepEqual(draft.contentKeys,['u:1','u:2','u:3']);
  assert.deepEqual(draft.featurePicks,[]);
  assert.equal(liveProjectReadiness(restored).tiles[0].pending,0);
  assert.ok(draft.contentKeys.every(key=>restored.jobs[key].stages.every(stage=>stage.approved)));
  assert.equal(restored.jobs['u:2'].stages[0].role,'art');
  restored.jobs['u:3'].prog=restored.jobs['u:3'].need;
  assert.equal(liveProjectReadiness(restored).tiles[0].percent,21);
  restored.jobs['u:3'].prog=0;
  assert.ok(!approveExecutivePlan(restored,draft.id).ok);
  assert.ok(reconcileApprovedManagerScope(restored).ok);
  assert.equal(restored.cash,before-quote.cost);
  assert.ok(load(JSON.stringify(restored)));
  assert.equal(runtime.S.cash,restored.cash);
});

test('shipping a skipped basic after launch opens its upgrade only on delivery',t=>{
  const {state,plan,pick,approve}=studio(t);
  assert.ok(pick('help').ok);
  assert.ok(approve().ok);
  const key=plan.contentKeys[0],job=state.jobs[key];
  for(let i=0;i<job.stages.length;i++){
    const stage=job.stages[i];
    stage.approved=true;
    stage.choice='Balanced production';
    job.prog+=stage.need;
    assert.equal(finishStageTest(state,key,i,{roll:1}).status,'passed');
  }
  job.prog=job.need;
  assert.ok(completeReleaseContent(state,key,job));
  assert.equal(pick('support-tickets').ok,false);
  assert.ok(cancelReleasePlan(state,plan.id).ok);
  // Move the completed job to a standalone package. Even passing release QA
  // must not count as shipping the feature to players.
  const input={name:'Support',contentKeys:[key]};
  const release=saveReleasePlan(state,input).plan;
  assert.ok(startReleaseQA(state,release.id).ok);
  const qa=state.jobs['releaseqa:'+release.id];
  qa.prog=qa.need;
  assert.equal(finishReleaseQATest(state,release.id,{roll:1}).status,'passed');
  assert.ok(completeReleaseQA(state,release.id).ok);
  assert.ok(saveReleasePlan(state,{...input,bannerChoice:false,targetWeek:11},release.id).ok);
  assert.equal(featureHistory(state).shipped.has('help'),false);
  const published=publishReleasePlan(state,release.id);
  assert.ok(published.ok,published.error);
  assert.ok(load(JSON.stringify(state)));
  const restored=runtime.S;
  const next=createUpdatePlan(restored,'More support','major','minor',23).plan;
  assert.equal(toggleFeaturePick(restored,next,'help').ok,false);
  assert.equal(toggleFeaturePick(restored,next,'ticket-alerts').ok,false);
  assert.equal(toggleFeaturePick(restored,next,'support-tickets').ok,true);
  assert.equal(featureHistory(restored).launch.has('help'),false);
  assert.match(featureCards(),/Builds on In-game help center/);
});

test('budget, research, duplicate IDs, invalid saves and closed phases cannot start jobs',t=>{
  const {state,plan,pick,approve}=studio(t);
  const before=state.cash;
  state.research.unlocked['feature-lab']=false;
  assert.equal(pick('party-banter').ok,false);
  state.research.unlocked['feature-lab']=true;
  assert.ok(pick('party-banter').ok);
  const directives=plan.executive.directives;
  assert.equal(saveExecutiveDirectives(state,{...directives,targets:{...directives.targets,features:0}},plan.id).ok,false);
  directives.budget=10;
  assert.equal(approve().ok,false);
  assert.equal(state.cash,before);
  assert.deepEqual(state.jobs,{});
  for(const invalid of [['bad'],['party-banter','party-banter'],['story-chapter'],'voices']){
    const copy=structuredClone(state);
    copy.releasePlans[0].featurePicks=invalid;
    assert.equal(validReleasePlanningState(copy),false);
    assert.equal(load(JSON.stringify(copy)),false);
    assert.equal(runtime.S,state);
  }
  plan.status='qa';
  assert.equal(pick('journal').ok,false);
  plan.status='published';
  assert.equal(pick('journal').ok,false);
});

test('managers favor shipped branches and RPG mechanics, never duplicate a launch or unfinished job',t=>{
  const {state,plan,pick,approve}=studio(t,['bosses','tutorial','journal']);
  state.g.mechanics='adventure-rpg';
  const first=()=>availableManagerFeatures(state,plan)[0].id;
  assert.equal(first(),'quest-tracking');
  state.g.mechanics='action-rpg';
  assert.equal(first(),'boss-rematches');
  assert.ok(pick('boss-rematches').ok);
  assert.ok(approve().ok);
  assert.equal(first(),'training-arena');
  assert.ok(availableManagerFeatures(state,plan).every(row=>!['bosses','boss-rush','boss-rematches'].includes(row.id)));
  assert.ok(pick('prologue').ok);
  assert.equal(plan.executive.status,'revision');
  const cash=state.cash;
  assert.ok(approve().ok);
  assert.equal(state.cash,cash-liveFeatureQuote(state,liveFeatureById('prologue')).cost);
  assert.deepEqual(plan.contentKeys,['u:1','u:2']);
});

test('a bugfix plan keeps its quality patch pipeline and blocks all feature picks',t=>{
  const {state,pick}=studio(t,['tutorial'],'hotfix');
  const cash=state.cash;
  assert.equal(pick('training-arena').ok,false);
  assert.match(featureCards(),/commissionUpdate\('patch'\)/);
  assert.doesNotMatch(featureCards(),/data-pick-feature/);
  assert.equal(state.cash,cash);
});

test('aspect features carry over, cost more in developed areas and award points only at publication',async t=>{
  const {aspectScore,aspectSelections}=await import('../src/aspect-features.js');
  const owned='aspect-gameplay-action-combat';
  const {state,plan,pick,approve}=studio(t,[owned]);
  for(const path of ['aspect-gameplay-1','aspect-story-3'])
    for(const tier of [1,2,3])state.research.unlocked[path+'-'+tier]=true;
  const picks=['aspect-gameplay-rhythm-combos','aspect-gameplay-tactical-grid','aspect-story-choice-quests'];
  const before=structuredClone(state.q), cash=state.cash;
  assert.equal(pick(owned).ok,false);
  const freshPrice=liveFeatureQuote({...state,launchFeatures:[]},liveFeatureById(picks[0]));
  const withCombat=liveFeatureQuote(state,liveFeatureById(picks[0]));
  assert.ok(withCombat.cost>freshPrice.cost && withCombat.need>freshPrice.need);
  for(const id of picks)assert.ok(pick(id).ok);
  const quote=featureSelectionQuote(state,plan);
  const reversed=featureSelectionQuote(state,{...plan,featurePicks:[...picks].reverse()});
  assert.equal(reversed.cost,quote.cost);
  assert.equal(reversed.work,quote.work);
  assert.equal(state.cash,cash);
  assert.ok(approve().ok);
  assert.equal(state.cash,cash-quote.cost);
  assert.equal(plan.contentKeys.length,picks.length);
  for(const key of plan.contentKeys){
    const job=state.jobs[key];
    for(const [index,stage] of job.stages.entries()){
      assert.ok(stage.approved);
      job.prog+=stage.need;
      assert.equal(finishStageTest(state,key,index,{roll:1}).status,'passed');
    }
    job.prog=job.need;
    assert.ok(completeReleaseContent(state,key,job));
  }
  const input={name:'Combat and quests',contentKeys:[...plan.contentKeys]};
  assert.ok(cancelReleasePlan(state,plan.id).ok);
  const release=saveReleasePlan(state,input).plan;
  assert.ok(startReleaseQA(state,release.id).ok);
  const qa=state.jobs['releaseqa:'+release.id];
  qa.prog=qa.need;
  assert.equal(finishReleaseQATest(state,release.id,{roll:1}).status,'passed');
  assert.ok(completeReleaseQA(state,release.id).ok);
  assert.ok(saveReleasePlan(state,{...input,bannerChoice:false,targetWeek:11},release.id).ok);
  assert.deepEqual(state.q,before);
  const projected=featureScorePreview(state,release);
  const result=publishReleasePlan(state,release.id);
  assert.ok(result.ok,result.error);
  for(const row of projected.rows)assert.equal(row.projected,state.q[row.key]);
  const record=state.releases.at(-1);
  for(const area of ['gameplay','story']){
    const quality=aspectScore(before[area],aspectSelections(picks,area));
    assert.equal(record.aspectFeatureGains[area],Number((quality-before[area]).toFixed(2)));
    assert.equal(state.q[area],Number((quality-(record.aspectQualityLoss||0)).toFixed(2)));
  }
  const final=structuredClone(state.q);
  assert.equal(publishReleasePlan(state,release.id).ok,false);
  assert.ok(load(JSON.stringify(state)),runtime.lastLoadError?.message);
  assert.deepEqual(runtime.S.q,final);
  for(const id of picks)assert.ok(featureHistory(runtime.S).shipped.has(id));
});

test('features, upgrades and technology affect the same six bars in drafts and packaged work',t=>{
  const {state,plan,pick,approve}=studio(t,['bosses','tutorial']);
  state.q.gameplay=1;
  state.q.tech=1;
  const before=structuredClone(state.q);
  for(const id of ['boss-rematches','training-arena','graphics'])assert.ok(pick(id).ok,id);
  const draft=featureScorePreview(state,plan,{score:100});
  assert.ok(draft.rows.find(row=>row.key==='gameplay').delta>0);
  assert.ok(draft.rows.find(row=>row.key==='tech').delta>0);
  assert.equal(draft.rows.find(row=>row.key==='story').delta,-.1);
  assert.ok(approve().ok);
  assert.deepEqual(featureScorePreview(state,plan,{score:100}),draft);
  assert.deepEqual(state.q,before);
});
