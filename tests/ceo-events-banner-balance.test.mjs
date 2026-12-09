import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { pendingDecision } from '../src/pending-decision.js';
import { tick, setSpeed } from '../src/simulation.js';
import { migrateStaffState, validStaffState } from '../src/studio-staff.js';
import { runPlayerEconomyDay } from '../src/player-economy.js';
import { validCEOEvents, initialCEOEvents, advanceCEOEvents, resolveCEOEvent,
  pendingCEOEvent, ceoSalesMultiplier, ceoTemplate } from '../src/ceo-events.js';
import { renderAdvisorChat, openStudioChat, selectChatChannel,
  respondCEOEvent } from '../src/advisor-chat-view.js';
import { R } from '../src/ui.js';
import { load } from '../src/storage.js';

function bannerState(t) {
  const { state } = gameFixture(t, 3);
  state.d = 70;
  state.mau = 20000;
  state.sat = 75;
  state.items = [
    { id: 1, t: '5c', r: 5, n: 'Launch permanent', done: 1, pw: 85 },
    { id: 2, t: '5c', r: 5, n: 'Version limited', done: 1, pw: 65 }
  ];
  state.bans = [
    { id: 1, item: 1, pool: [1], kind: 'standard', name: 'Standard', s: 1, w: null, rate: .8 },
    { id: 2, item: 2, pool: [2], kind: 'limited', name: 'Limited', s: 11, w: 4, rate: .8 }
  ];
  return state;
}

test('a featured limited banner has higher funded pull demand than an old standard banner', t => {
  const state = bannerState(t);
  const first = structuredClone(state);
  let featured = 0, permanent = 0, purchases = 0;
  for (let day = 70; day < 84; day++) {
    state.d = day;
    const report = runPlayerEconomyDay(state);
    assert.equal(report.processed, true);
    const standard = report.banners.find(row => row.kind === 'standard');
    const limited = report.banners.find(row => row.kind === 'limited');
    assert.ok(limited.attraction > standard.attraction * 10, 'new featured pool dominates spending interest');
    permanent += report.byBanner.find(row => row.kind === 'standard').revenue;
    featured += report.byBanner.find(row => row.kind === 'limited').revenue;
    purchases += report.revenue;
    assert.ok(Math.abs(report.revenue - report.byBanner.reduce((sum, row) => sum + row.revenue, 0)) < 1e-6);
  }
  assert.ok(purchases > 0, 'funded simulated sales are genuine');
  assert.ok(featured > permanent, 'limited versions make more money than the permanent launch pool');
  const standardOnly = structuredClone(first);
  standardOnly.bans = [standardOnly.bans[0]];
  const only = runPlayerEconomyDay(standardOnly);
  const paired = runPlayerEconomyDay({ ...first, playerEconomy: undefined });
  assert.ok(only.banners[0].attraction > paired.banners.find(row => row.kind === 'standard').attraction,
    'the standard banner recovers player interest when no limited banner is running');
  assert.equal(only.banners[0].kind, 'standard');
});

test('periodic CEO events are bounded, saved and cannot spawn twice while unanswered', t => {
  const { state } = gameFixture(t, 3);
  migrateStaffState(state);
  state.d = 21;
  const entry = advanceCEOEvents(state);
  assert.ok(entry);
  assert.equal(entry.status, 'pending');
  assert.equal(validCEOEvents(state), true);
  assert.equal(pendingCEOEvent(state).id, entry.id);
  assert.equal(pendingDecision(state).kind, 'ceo-event');
  assert.equal(advanceCEOEvents(state), null);
  const template = ceoTemplate(entry.templateId);
  const response = resolveCEOEvent(state, entry.id, template.choices.at(-1).id);
  assert.equal(response.ok, true);
  assert.match(response.entry.result, /./);
  assert.equal(pendingCEOEvent(state), null);
  assert.ok(state.ceoEvents.nextDay >= state.d + 21);
  assert.equal(validCEOEvents(state), true);
  assert.equal(resolveCEOEvent(state, entry.id, template.choices.at(-1).id).ok, false,
    'a CEO response cannot be replayed for money or skill');
  const serialized = JSON.stringify(state);
  assert.equal(load(serialized), true, 'CEO event history passes normal save/import validation');
  assert.equal(runtime.S.ceoEvents.entries.at(-1).status, 'resolved');
});

test('office decisions can increase a named employee skill with correct salary and lasting outcome', t => {
  const { state } = gameFixture(t, 3);
  migrateStaffState(state);
  const worker = state.staff.employees[0];
  const original = { skill: worker.skill, salary: worker.salary, cash: state.cash, sat: state.sat };
  state.ceoEvents = { ...initialCEOEvents(state), nextId: 2, nextDay: state.d,
    entries: [{ id: 1, day: state.d, templateId: 'mentorship', channel: 'employees',
      sender: worker.name, employeeId: worker.id, status: 'pending' }] };
  assert.equal(validCEOEvents(state), true);
  assert.equal(resolveCEOEvent(state, 1, 'invest').ok, true);
  assert.equal(worker.skill, original.skill + 1);
  assert.ok(worker.salary > original.salary);
  assert.equal(state.cash, original.cash - 4000);
  assert.equal(state.sat, original.sat + 1);
  assert.equal(validStaffState(state), true);
  assert.match(state.ceoEvents.entries[0].result, /skill \+1/);
  assert.equal(load(JSON.stringify(state)), true, 'the employee skill change survives saved-game validation');
  assert.equal(runtime.S.staff.employees[0].skill, worker.skill);
});

test('external press decisions produce tracked sales boosts, satisfaction effects and visible results', t => {
  const { state } = gameFixture(t, 3);
  state.ceoEvents = { ...initialCEOEvents(state), nextId: 2,
    entries: [{ id: 1, day: state.d, templateId: 'press-rumor', channel: 'press',
      sender: 'The Gaming Ledger', status: 'pending' }] };
  const previous = { cash: state.cash, sat: state.sat };
  assert.equal(resolveCEOEvent(state, 1, 'clarify').ok, true);
  assert.equal(state.cash, previous.cash - 3000);
  assert.equal(state.sat, previous.sat + 2);
  assert.equal(ceoSalesMultiplier(state), 1.07);
  assert.equal(state.ceoEvents.salesUntil, state.d + 27);
  assert.match(state.ceoEvents.entries[0].result, /Sales demand \+7%/);
  state.d += 28;
  assert.equal(ceoSalesMultiplier(state), 1, 'temporary event demand expires without phantom sales');
});

test('a CEO message pauses the actual simulation clock and highlights the correct Chat channel', t => {
  const { state, fields } = gameFixture(t, 3);
  fields.set('#advisor-chat-root', { innerHTML: '' });
  migrateStaffState(state);
  state.d = 20;
  state.ceoEvents = initialCEOEvents(state);
  state.ceoEvents.nextDay = 21;
  runtime.speed = 1; // The time progression loop is running.
  tick();
  assert.equal(state.d, 21);
  assert.equal(runtime.speed, 0);
  assert.equal(pendingDecision(state)?.kind, 'ceo-event');
  renderAdvisorChat(true);
  assert.match(fields.get('#advisor-chat-root').innerHTML, /studio-chat-bang/);
  assert.match(fields.get('#advisor-chat-root').innerHTML, /<small>Chat<\/small>/);
  assert.equal(openStudioChat(), true);
  const entry = pendingCEOEvent(state);
  assert.match(fields.get('#advisor-chat-root').innerHTML, /CEO decision required/);
  assert.match(fields.get('#advisor-chat-root').innerHTML, /studio-chat-choices/);
  assert.match(fields.get('#advisor-chat-root').innerHTML, /studio-chat-tab/);
  assert.equal(selectChatChannel('advisor'), true, 'advisor keeps a separate chat tab');
  assert.equal(selectChatChannel(entry.channel), true);
  const response = ceoTemplate(entry.templateId).choices.at(-1);
  assert.equal(respondCEOEvent(entry.id, response.id), true);
  assert.equal(pendingCEOEvent(state), null);
  assert.equal(runtime.speed, 0, 'the CEO intentionally resumes time using 1x or 3x');
  assert.match(fields.get('#advisor-chat-root').innerHTML, /Decision:/);
  assert.doesNotMatch(fields.get('#advisor-chat-root').innerHTML, /studio-chat-bang/);
  assert.equal(setSpeed(0), true);
});
