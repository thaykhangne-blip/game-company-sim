import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { setLaunchSelection } from '../src/launch-features.js';
import { featureCatalog } from '../src/launch-feature-ui.js';
import { featureCards } from '../src/live-feature-ui.js';
import { liveScreen, openLiveProject } from '../src/live-ui.js';
import { migrateExecutivePlanning, approveExecutivePlan } from '../src/executive-planning.js';
import { createUpdatePlan } from '../src/release-planning.js';
import { toggleFeaturePick } from '../src/live-feature-plan.js';

function catalog(t){
  const {state}=gameFixture(t,0);
  assert.ok(setLaunchSelection(state,['tutorial','aspect-gameplay-action-combat']));
  const launch=featureCatalog(state);
  state.ph=3;
  state.ui.tab='live';
  state.ui.liveTab='features';
  state.research.unlocked={events:true,'feature-lab':true,'aspect-gameplay-1-1':true};
  migrateExecutivePlanning(state);
  const {plan}=createUpdatePlan(state,'New ways to play','major','minor',21);
  return {state,launch,plan};
}

test('all 30 aspect groups and 3 technology groups share an icon, badge, preview and action',t=>{
  const {state,launch,plan}=catalog(t);
  for(const html of [launch,featureCards()]){
    const headings=[...html.matchAll(/<details [^>]*data-(aspect|tech)-track="([^"]+)"[^>]*><summary>(.*?)<\/summary>/g)];
    assert.equal(headings.length,33);
    for(const [,,key,header] of headings){
      assert.match(header,/class="ui-icon ui-icon-/,key);
      assert.match(header,/<em>[^<]+<\/em>/,key);
      assert.match(header,/<small>[^<]+<\/small>/,key);
      assert.match(header,/Configure.*rnd-nav-chevron/,key);
    }
    const comm=html.slice(html.indexOf('id="catalog-comm"'));
    assert.ok(comm.indexOf('aspect-score')<comm.indexOf('data-tech-track="languages"'));
    assert.match(comm,/Player feedback<em>Tier I<\/em>/);
  }
  assert.match(launch,/Combat modes<em>Tier I<\/em>.*?1 selected/);
  assert.match(featureCards(),/Combat modes<em>Tier I<\/em>.*?1 in game/);
  assert.ok(toggleFeaturePick(state,plan,'aspect-gameplay-tactical-grid').ok);
  assert.match(featureCards(),/Combat modes<em>Tier I<\/em>.*?1 in game · 1 selected/);
});

test('grouped choices replace the status table and retain every production action',t=>{
  const {state,plan}=catalog(t);
  assert.ok(toggleFeaturePick(state,plan,'aspect-gameplay-tactical-grid').ok);
  assert.ok(toggleFeaturePick(state,plan,'training-arena').ok);
  assert.ok(approveExecutivePlan(state,plan.id).ok);
  const job=state.jobs['u:1'];
  job.prog=job.need/2;
  state.updates[1].ready=true;
  delete state.jobs['u:2'];
  const before=JSON.stringify(state);
  const html=liveScreen();
  const gameplay=()=>featureCards().split('id="catalog-gameplay"')[1].split('id="catalog-story"')[0];
  const rows=gameplay();
  assert.doesNotMatch(html,/feature-table|feature-toolbar|data-feature-filter|data-feature-kind/);
  assert.match(rows,/data-feature-collection="core"/);
  assert.match(rows,/data-feature-collection="upgrades"/);
  assert.match(rows,/data-feature-collection="recurring"/);
  assert.equal(JSON.stringify(state),before);
  assert.doesNotMatch(html,/live-shipped|live-work-progress-card|<h3>In production<\/h3>/);
  assert.match(rows,/data-live-feature="aspect-gameplay-tactical-grid" data-feature-state="production"/);
  assert.match(rows,/aria-valuenow="50"/);
  assert.match(rows,/In package/);
  assert.match(rows,/data-live-feature="training-arena" data-feature-state="ready"/);
  assert.match(rows,/Ready for release/);
  assert.match(rows,/data-live-feature="aspect-gameplay-action-combat" data-feature-state="shipped"/);
  assert.match(rows,/data-pick-feature=/);
  assert.equal((rows.match(/data-live-project-detail="1"/g)||[]).length,1);
  state.ui.featureFilters={gameplay:'advanced'};
  state.ui.featureStatuses={gameplay:'orders'};
  assert.equal(gameplay(),rows,'stale filters in older saves cannot hide content');
  state.ui.featureArea='comm';
  openLiveProject('update',1);
  assert.equal(state.ui.featureArea,'gameplay');
  assert.match(gameplay(),/data-live-project-detail="1"/);
});

test('repeated orders keep individual progress and one repeat action',t=>{
  const {state}=catalog(t);
  state.updates=[];
  for(const id of [1,2]){
    state.updates.push({type:'patch',name:'Quality patch',id,done:false});
    state.jobs['u:'+id]={prog:5*id,need:20};
  }
  const html=featureCards();
  assert.equal((html.match(/data-live-feature="quality-patch"/g)||[]).length,1);
  assert.equal((html.match(/data-repeat-of="quality-patch"/g)||[]).length,1);
  assert.equal((html.match(/commissionUpdate\('patch'\)/g)||[]).length,1);
  assert.match(html,/data-live-project-detail="1".*?aria-valuenow="25"/);
  assert.match(html,/data-live-project-detail="2".*?aria-valuenow="50"/);
});
