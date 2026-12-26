import test from 'node:test';
import assert from 'node:assert/strict';
import {gameFixture} from './helpers/game-fixture.mjs';
import {migrateStaffState} from '../src/studio-staff.js';
import {migrateOrganizationState,managerHeadFor} from '../src/organization-model.js';
import {appointManager} from '../src/department-managers.js';
import {initializeNewExecutivePlanning} from '../src/executive-planning.js';
import {setLaunchSelection,launchQuote} from '../src/launch-features.js';
import {launchFeatureProposal,applyLaunchFeatureProposal} from '../src/manager-launch-features.js';
import {launchManagerPicks} from '../src/launch-feature-ui.js';
import {managerFeatureChoices,liveFeatureQuote,featureBlocker} from '../src/live-feature-plan.js';

function studio(t,ph) {
  const {state:s}=gameFixture(t,ph);
  migrateStaffState(s);
  migrateOrganizationState(s);
  s.g.mechanics='adventure-rpg';
  const employee=s.staff.employees.find(e=>e.role==='des');
  assert.ok(appointManager(s,'development',employee.id).ok);
  return s;
}
function train(s){
  const {employee,profile}=managerHeadFor(s,'development');
  employee.skill=5;
  Object.assign(profile,{management:5,expertise:5,leadership:5});
}
test('launch planning follows the concept, protects the CEO selection and charges only on production',t=>{
  const s=studio(t,0);
  initializeNewExecutivePlanning(s);
  setLaunchSelection(s,['bosses']);
  const junior=launchFeatureProposal(s);
  train(s);
  const before=JSON.stringify(s);
  const expert=launchFeatureProposal(s);
  assert.ok(expert.picks.includes('journal') && expert.picks.includes('offline'));
  assert.ok(expert.picks.includes('bosses'));
  assert.ok(expert.picks.includes('aspect-story-world-sidequests'));
  assert.ok(expert.picks.length>junior.picks.length);
  assert.match(launchManagerPicks(s),/Add manager picks/);
  assert.equal(JSON.stringify(s),before);
  s.executivePlanning.launch.directives.budget=30000;
  assert.equal(launchFeatureProposal(s),null);
  s.executivePlanning.launch.directives.budget=1000000;
  const cash=s.cash;
  assert.equal(applyLaunchFeatureProposal(s),true);
  assert.deepEqual(s.launchFeatures,expert.picks);
  assert.equal(launchQuote(s).cost,expert.cost);
  assert.equal(s.cash,cash);
  assert.equal(applyLaunchFeatureProposal(s),false);
  s.executivePlanning.launch.status='approved';
  assert.equal(launchFeatureProposal(s),null);
});
test('expert update picks cover the weak area, vary the package and respect CEO picks, budget and locks',t=>{
  const s=studio(t,3);
  s.research.unlocked['feature-lab']=true;
  s.q.art=0;
  const plan={id:1,updateKind:'major',status:'draft',contentKeys:[],featurePicks:['photo-mode'],
    executive:{directives:{strategy:'roster',quality:'balanced'}}};
  const choose=budget=>managerFeatureChoices(s,plan,3,budget);
  const junior=choose(300000);
  train(s);
  const before=JSON.stringify(s);
  const picks=choose(300000);
  assert.notDeepEqual(picks.map(f=>f.id),junior.map(f=>f.id));
  assert.ok(picks.some(f=>f.group==='art'));
  assert.ok(new Set(picks.map(f=>f.group)).size>1);
  assert.ok(picks.every(f=>!featureBlocker(s,plan,f) && !plan.featurePicks.includes(f.id)));
  assert.deepEqual(picks,choose(300000));
  assert.ok(choose(50000).reduce((sum,f)=>sum+liveFeatureQuote(s,f).cost,0)<=50000);
  assert.equal(JSON.stringify(s),before);
  s.research.unlocked['feature-lab']=false;
  assert.deepEqual(choose(300000),[]);
});
