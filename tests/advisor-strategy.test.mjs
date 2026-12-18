import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { STAFF_ROLES, migrateStaffState, hireBaselineEmployee, refreshCandidates, recruitEmployee,
  trainEmployee, advanceStaffWeek, validStaffState } from '../src/studio-staff.js';
import { marketTrend } from '../src/market-model.js';
import { STAGE_DESIGNS } from '../src/design-catalog.js';
import { ROSTER_PIPELINES } from '../src/roster-catalog.js';
import { advisorStatus, judgement, recommendStage, recommendRosterStage,
  recommendRosterPlan, recommendConcept, recommendInvestment, recommendGacha,
  recommendFramework, recommendCampaign, recommendUpdate, recommendPacks,
  recommendSavings } from '../src/advisor-engine.js';
import { advisorModalContext, advisorToolbar, inlineAdvisor,
  askStudioAdvisor } from '../src/advisor-ui.js';
import { readinessSnapshot } from '../src/readiness-dashboard.js';
import { R, openReadinessQA, modal } from '../src/ui.js';
import { load } from '../src/storage.js';

function staffed(t, phase = 1) {
  const fixture = gameFixture(t, phase);
  const state = fixture.state;
  state.st = { des: 1, art: 1, eng: 1, cm: 1 };
  migrateStaffState(state);
  const hire = hireBaselineEmployee(state, 'advisor');
  assert.equal(hire.ok, true);
  assert.equal(hire.employee.skill, 1);
  return { ...fixture, advisor: hire.employee };
}
function skilled(state, advisor, skill) {
  advisor.skill = skill;
  advisor.salary = 800 + (skill - 1) * 200;
  return advisor;
}
test('Advisor department must be hired before strategy consultations can run', t => {
  const { state, fields } = gameFixture(t, 1);
  const money = state.cash, snapshot = structuredClone(state);
  assert.equal(advisorStatus(state).hired, false);
  assert.equal(recommendStage(state, 'gameplay:0'), null);
  assert.equal(recommendRosterPlan(state, 'character'), null);
  assert.equal(recommendConcept(state, 'theme'), null);
  assert.match(advisorToolbar('stage'), /Hire a Game advisor/);
  assert.match(inlineAdvisor('theme'), /askStudioAdvisor/);
  const html = modal('Configure', '<div id="stage-config"></div>', [['Cancel', () => {}]]);
  assert.match(fields.get('#md').innerHTML, /advisor-toolbar/);
  assert.equal(advisorModalContext('<div id="stage-config"></div>'), 'stage');
  assert.equal(advisorModalContext('<div id="roster-draft"></div>'), 'roster');
  assert.equal(advisorModalContext('<div id="banner-editor"></div>'), 'banner');
  assert.equal(advisorModalContext('<div id="release-plan-editor"></div>'), 'release');
  assert.equal(advisorModalContext('<div id="gc"></div>'), 'gacha');
  assert.equal(advisorModalContext('<div id="framework-package"></div>'), 'framework');
  assert.equal(advisorModalContext('<div class="economy-pack-editor-grid"></div>'), 'packs');
  assert.equal(advisorModalContext('<p>Dismiss employee</p>'), null);
  assert.deepEqual(state, snapshot);
  assert.equal(state.cash, money);
});

test('Hiring advisor consumes normal staffing limits, wages and saves without changing production counts', t => {
  const { state, advisor } = staffed(t);
  assert.equal(validStaffState(state), true);
  assert.equal(advisorStatus(state).hired, true);
  assert.equal(advisorStatus(state).skill, 1);
  assert.equal(state.st.advisor, undefined, 'advisor gives advice but does not work in production');
  assert.equal(advisor.role, 'advisor');
  assert.equal(advisor.salary, 800);
  assert.equal(refreshCandidates(state).ok, true);
  assert.equal(state.staff.candidates.filter(candidate => candidate.role === 'advisor').length, 3);
  assert.equal(state.staff.candidates.length, STAFF_ROLES.length * 3);
  const data = structuredClone(state);
  assert.equal(load(JSON.stringify(data)), true);
  assert.equal(advisorStatus(runtime.S).skill, 1);
  assert.equal(runtime.S.staff.employees.filter(employee => employee.role === 'advisor').length, 1);
});

test('Training advisor improves advice quality and temporarily lowers current judgement', t => {
  const { state, advisor } = staffed(t);
  assert.equal(trainEmployee(state, advisor.id).ok, true);
  assert.equal(advisorStatus(state).skill, 1);
  state.d += 14;
  assert.equal(advanceStaffWeek(state).ok, true);
  assert.equal(advisor.skill, 2);
  assert.equal(advisorStatus(state).skill, 2);
  skilled(state, advisor, 5);
  assert.equal(advisorStatus(state).skill, 5);
  advisor.training = { id: 99, startedWeek: 11, finishWeek: 13,
    fromSkill: 5, toSkill: 5, cost: 0 };
  assert.equal(advisorStatus(state).skill, 4);
  delete advisor.training;
  assert.equal(advisorStatus(state).skill, 5);
});

test('Expert makes the strongest modelled stage choice, junior can misjudge, and advice is deterministic', t => {
  const { state, advisor } = staffed(t);
  const before = JSON.stringify(state);
  for (let day = 0; day < 300; day += 28) {
    state.d = day;
    skilled(state, advisor, 5);
    for (const key of ['gameplay:0', 'story:0', 'tech:3', 'qa:0']) {
      const choice = recommendStage(state, key);
      assert.ok(choice);
      assert.equal(choice.accurate, true, 'expert ranks the deterministic option utility maximally');
      assert.equal(choice.value, choice.bestValue);
      assert.ok(STAGE_DESIGNS[key].options.some(option => option.id === choice.optionId));
      assert.ok(choice.cost <= state.cash);
      assert.deepEqual(recommendStage(state, key), choice, 'no gameplay RNG consumed');
    }
  }
  state.d = 70;
  skilled(state, advisor, 1);
  const weak = recommendStage(state, 'gameplay:0');
  skilled(state, advisor, 5);
  const strong = recommendStage(state, 'gameplay:0');
  assert.ok(strong.value >= weak.value);
  assert.equal(strong.skill, 5);
  assert.equal(weak.skill, 1);
  assert.ok(Math.abs(judgement(state, 'any-key', 5)) < 1e-10);
  assert.ok(Math.abs(judgement(state, 'any-key', 1)) <= 13.01);
  // The state only changes where this test intentionally adjusted day/skill.
  assert.equal(state.cash, JSON.parse(before).cash);
});

test('Advisor can recommend every roster stage and a complete affordable plan', t => {
  const { state, advisor } = staffed(t);
  skilled(state, advisor, 5);
  for (const kind of ['character', 'weapon']) {
    const plan = recommendRosterPlan(state, kind, 12000);
    assert.ok(plan);
    assert.equal(plan.stages.length, ROSTER_PIPELINES[kind].length);
    assert.ok(plan.extraCost <= 12000);
    assert.equal(plan.extraCost, plan.stages.reduce((sum, x) => sum + x.cost, 0));
    for (let i = 0; i < plan.stages.length; i++) {
      assert.deepEqual(plan.stages[i], recommendRosterStage(state, kind, i,
        (12000 - plan.stages.slice(0, i).reduce((sum, x) => sum + x.cost, 0)) /
          (plan.stages.length - i)));
      assert.ok(ROSTER_PIPELINES[kind][i].options.some(option => option.id === plan.stages[i].optionId));
    }
    assert.equal(recommendRosterStage(state, kind, 99), null);
  }
  assert.equal(recommendRosterPlan(state, 'weapon', 0).extraCost, 0);
});

test('Advice matches market interests and recommends valid strategy configurations', t => {
  const { state, advisor } = staffed(t, 0);
  state.g = { ...state.g, theme: null, mechanics: null };
  skilled(state, advisor, 5);
  const trend = marketTrend(state.d);
  assert.equal(recommendConcept(state, 'theme').id, trend.theme);
  assert.equal(recommendConcept(state, 'mechanics').id, trend.mechanics);
  skilled(state, advisor, 1);
  assert.notEqual(recommendConcept(state, 'theme').id, trend.theme);
  skilled(state, advisor, 5);
  assert.ok([0,1,2,3].includes(recommendInvestment(state, 'story').index));
  assert.equal(recommendInvestment(state, 'nonexistent'), null,
    'unrecognized investment areas cannot receive a recommendation or Apply action');
  const gacha = recommendGacha(state);
  assert.ok(gacha.rate >= .3 && gacha.rate <= 2);
  assert.ok(gacha.mid >= 1 && gacha.mid <= 30);
  assert.ok(gacha.pity >= 0 && gacha.pity <= 200);
  assert.ok(recommendFramework(state).id);
  assert.equal(recommendUpdate(state).id, trend.content);
  const savings = recommendSavings(state);
  assert.ok(savings.amount >= 0 && savings.amount < state.cash);
  const packs = recommendPacks(state, [{ id: 'starter', price: 4.99 }, { id: 'large', price: 29.99 }]);
  assert.equal(packs.choices.length, 2);
  assert.ok(packs.choices.every(choice => Number.isInteger(choice.units) && choice.units > 0));
  const campaign = recommendCampaign({ ...state, ph: 2 });
  assert.ok(campaign);
  assert.ok(campaign.cost <= state.cash);
});

test('Production Readiness QA circle opens the QA subtab while retaining actual progress', t => {
  const { state, fields } = gameFixture(t, 2);
  state.qa = 0;
  state.jobs.qa = { need: 30, prog: 12, stages: [
    { name: 'Final testing', role: 'eng', need: 30, approved: true }] };
  state.ui = { tab: 'dev', devTab: 'overview', socialTab: 'media' };
  R();
  const before = JSON.stringify(state.jobs.qa);
  assert.match(fields.get('#main').innerHTML, /data-readiness-tab="qa"/);
  assert.match(fields.get('#main').innerHTML, /onclick="selectDevelopmentTab\('qa'\)"/);
  assert.equal(readinessSnapshot(state).tiles.find(tile => tile.id === 'qa').percent, 40);
  assert.equal(openReadinessQA(), true);
  assert.equal(state.ui.devTab, 'qa');
  assert.match(fields.get('#main').innerHTML, /data-qa-section="launch-qa"/);
  assert.equal(JSON.stringify(state.jobs.qa), before);
  state.ph = 3;
  assert.equal(openReadinessQA(), false);
});
