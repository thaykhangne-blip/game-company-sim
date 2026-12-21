import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { releaseResultMarkup, showReleaseResults } from '../src/release-results-ui.js';
import { work } from '../src/simulation.js';
import { liveUpdateRoleCapacity, roleCapacity } from '../src/studio-staff.js';
import { bugFixJob } from '../src/live-bugfixes.js';
import { createUpdatePlan, saveReleasePlan } from '../src/release-planning.js';
import { REQUIREMENTS } from '../src/release-scope.js';
import { pendingDecision } from '../src/pending-decision.js';
import { releasePlannerScreen } from '../src/release-planning-ui.js';

test('published updates have a launch-style results modal with actual QA, satisfaction and research', t => {
  const { state, fields } = gameFixture(t, 3);
  const release = { id: 3, version: '2.0.0', name: 'The <Golden> Era', day: state.d,
    week: 11, polishScore: 84, satisfactionGain: 4.8, researchPoints: 45,
    livestream: true, livestreamViewers: 12000 };
  const plan = { id: 2, contentKeys: ['u:1', 'r:1'], contents: [
    { type: 'feature', name: 'Chapter One' }, { type: 'character', name: 'Aster' }],
    fixedIssueIds: [5, 6], bannerIds: [7] };
  state.reviews.push({ id: 5, key: 'release:test', version: '2.0.0',
    rating: 5, day: state.d, week: 11, author: 'Demo', text: 'Nice work!' });
  const result = { ok: true, plan, release };
  const html = releaseResultMarkup(state, result);
  assert.match(html, /UPDATE RELEASED/);
  assert.match(html, /2\.0\.0 · The &lt;Golden&gt; Era/);
  assert.match(html, /New content/);
  assert.match(html, /Bugs fixed/);
  assert.match(html, /Research earned/);
  assert.match(html, /First player reviews/);
  assert.match(html, /12,000 viewers/);
  assert.equal(showReleaseResults(state, result), true);
  assert.equal(runtime.modalOpen, true);
  assert.match(fields.get('#md').innerHTML, /release-result-dialog/);
  assert.equal(showReleaseResults(state, { ok: false }), false);
});

test('reported bugs get the same live-team throughput as updates and urgent repairs finish faster', t => {
  const { state } = gameFixture(t, 3);
  const issue = { id: 1, type: 'crashes', severity: 3, introducedDay: 1, observedDay: 2 };
  state.liveHealth = { version: 1, lastDay: state.d, nextId: 1, issues: [issue] };
  state.jobs['bugfix:1'] = { ...bugFixJob(issue), need: 240, releaseManaged: undefined };
  state.jobs['u:90'] = { need: 240, prog: 0, roles: ['eng'], lb: 'Other live feature', releaseManaged: true };
  const baseline = roleCapacity(state, 'eng');
  const sprint = liveUpdateRoleCapacity(state, 'eng');
  assert.ok(sprint > baseline, 'live production receives a skill-and-team sprint multiplier');
  const startBug = state.jobs['bugfix:1'].prog, startFeature = state.jobs['u:90'].prog;
  work();
  const bugGain = state.jobs['bugfix:1'].prog - startBug;
  const featureGain = state.jobs['u:90'].prog - startFeature;
  assert.ok(bugGain > featureGain, 'urgent bug fix receives a larger share of engineering');
  assert.ok(bugGain > baseline / 2, 'legacy bug jobs are no longer limited to launch-era pace');
  assert.ok(bugGain + featureGain <= sprint + .001, 'no engineering work is fabricated');
  assert.ok(bugGain + featureGain >= sprint - .001, 'available engineering work is fully used');
});

test('the entire planned major package is required before the clock can start', t => {
  const { state } = gameFixture(t, 3);
  const plan = createUpdatePlan(state, 'Version 3.0', 'major', 'major').plan;
  assert.ok(plan);
  // An existing confirmed blueprint must retain its original eight-feature target.
  plan.planningRequired=true;
  plan.majorCheckpointPlan={confirmed:true,confirmedDay:state.d,
    targets:Object.fromEntries(REQUIREMENTS.map(rule=>[rule.key,rule.key==='features'?8:rule.minimum]))};
  assert.equal(pendingDecision(state).kind,'major-package');
  state.updates=[{id:1,type:'patch',name:'Maintenance',done:false}];
  state.jobs['u:1']={need:10,prog:0,roles:['eng'],lb:'Maintenance',releaseManaged:true};
  const edit=saveReleasePlan(state,{name:plan.name,contentKeys:['u:1']},plan.id);
  assert.equal(edit.ok,true,edit.error);
  const decision = pendingDecision(state);
  assert.equal(decision.kind, 'major-package');
  assert.match(decision.message, /New features 0\/8/);
  assert.match(decision.message, /Edit package/);
  assert.match(releasePlannerScreen(), /aria-label="Release package needs content"/);
});
