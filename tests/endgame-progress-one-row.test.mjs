import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameFixture } from './helpers/game-fixture.mjs';
import { createUpdatePlan } from '../src/release-planning.js';
import { beginEndgameRotation, skipEndgameRotation } from '../src/live-endgame.js';
import { endgameScreen } from '../src/live-endgame-ui.js';
import { liveProjectDashboard } from '../src/live-ui.js';

function versionWithEndgame(t) {
  const {state}=gameFixture(t,3);
  state.research.unlocked['endgame-operations']=true;
  const plan=createUpdatePlan(state,'Version 2.3.0','major','minor');
  assert.equal(plan.ok,true,plan.error);
  const added=beginEndgameRotation(state);
  assert.equal(added.ok,true,added.error);
  const job=state.jobs['endgame:'+added.rotation.id];
  assert.ok(job?.need>0);
  return {state,plan:plan.plan,rotation:added.rotation,job};
}

test('End-game tab shows the same live production bar at 0%, mid-production and 100%',t=>{
  const {state,rotation,job}=versionWithEndgame(t);
  for(const ratio of [0,.5,.84,1]){
    job.prog=job.need*ratio;
    const expected=Math.round(ratio*100);
    const before=JSON.stringify(state);
    const html=endgameScreen(state);
    assert.match(html,/class="live-work-progress-card endgame-production-progress"/);
    assert.match(html,new RegExp('data-live-work-key="endgame:'+rotation.id+'"'));
    assert.match(html,new RegExp('data-endgame-progress="'+expected+'"'));
    assert.match(html,new RegExp('role="progressbar"[^>]*aria-valuenow="'+expected+'"'));
    assert.match(html,new RegExp('style="width:'+expected+'%"'));
    assert.match(html,new RegExp('>'+expected+'%<\\/span>'));
    assert.match(html,ratio===1?/Production complete · Ready for Release QA/:/In production/);
    assert.equal(JSON.stringify(state),before,'rendering cannot modify job progress or save data');
  }
});

test('End-game tab does not invent progress when no rotation is commissioned or one is skipped',t=>{
  const {state}=gameFixture(t,3);
  state.research.unlocked['endgame-operations']=true;
  const plan=createUpdatePlan(state,'Next major','major','minor');
  assert.equal(plan.ok,true,plan.error);
  assert.doesNotMatch(endgameScreen(state),/endgame-production-progress|role="progressbar"/);
  const started=beginEndgameRotation(state);
  assert.equal(started.ok,true,started.error);
  assert.match(endgameScreen(state),/data-endgame-progress="0"/);
  const skipped=skipEndgameRotation(state);
  assert.equal(skipped.ok,true,skipped.error);
  assert.doesNotMatch(endgameScreen(state),/endgame-production-progress|role="progressbar"/);
});

test('eleven release readiness rings fit the desktop row and wrap by phase on phones',t=>{
  const {state}=gameFixture(t,3);
  const html=liveProjectDashboard(state);
  assert.equal((html.match(/class="readiness-circle-tile/g)||[]).length,11);
  assert.match(html,/class="readiness-circle-scroll" tabindex="0" role="region"/);
  assert.match(html,/aria-label="Production readiness categories"/);
  const css=readFileSync(new URL('../src/workspace.css',import.meta.url),'utf8');
  assert.match(css,/\.live-release-readiness \.readiness-circle-grid\s*\{\s*grid-template-columns:repeat\(11,minmax\(0,1fr\)\)/);
  const mobile=readFileSync(new URL('../src/launch.css',import.meta.url),'utf8');
  assert.match(mobile,/@media\(max-width:1020px\)[\s\S]*?\.live-release-readiness\) \.readiness-circle-grid \{display:flex;flex-direction:column/);
  assert.doesNotMatch(css,/min-width:1460px/);
  assert.match(css,/\.live-release-readiness \.readiness-circle-scroll\{[^}]*overflow-x:auto/);
  assert.doesNotMatch(css,/\.live-release-readiness \.readiness-circle-grid\s*\{[^}]*repeat\(10,/,
    'stale ten-column layout must not push Marketing to the next line');
});
