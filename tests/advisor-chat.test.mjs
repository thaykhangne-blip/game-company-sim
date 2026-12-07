import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { migrateStaffState, hireBaselineEmployee } from '../src/studio-staff.js';
import { advisorStatus } from '../src/advisor-engine.js';
import { appendAdvisorChat, advisorMessages, advisorDate, validAdvisorChat,
  ADVISOR_CHAT_LIMIT } from '../src/advisor-chat.js';
import { askStudioAdvisor, applyStudioAdvisor } from '../src/advisor-ui.js';
import { renderAdvisorChat, openAdvisorChat, closeAdvisorChat, sendAdvisorChatMessage } from '../src/advisor-chat-view.js';
import { R } from '../src/ui.js';
import { load } from '../src/storage.js';

function advisorFixture(t, phase = 0) {
  const fixture = gameFixture(t, phase);
  fixture.state.d = 0;
  fixture.state.st = { des: 1, art: 1, eng: 1, cm: 1 };
  migrateStaffState(fixture.state);
  const hire = hireBaselineEmployee(fixture.state, 'advisor');
  assert.equal(hire.ok, true);
  fixture.fields.set('#advisor-chat-root', { innerHTML: '' });
  R();
  return { ...fixture, advisor: hire.employee };
}

test('Year and Week timestamps are derived from saved simulation days', () => {
  assert.equal(advisorDate(0), 'Year 1 · Week 1');
  assert.equal(advisorDate(6), 'Year 1 · Week 1');
  assert.equal(advisorDate(7), 'Year 1 · Week 2');
  assert.equal(advisorDate(335), 'Year 1 · Week 48');
  assert.equal(advisorDate(336), 'Year 2 · Week 1');
  assert.equal(advisorDate(350), 'Year 2 · Week 3');
});

test('Ask advisor writes a dated Teams-style conversation instead of inline advice', t => {
  const { state, fields } = advisorFixture(t, 0);
  const before = { cash: state.cash, inv: structuredClone(state.inv),
    jobs: structuredClone(state.jobs), rs: state.rs };
  assert.match(fields.get('#advisor-chat-root').innerHTML, /advisor-chat-fab/);
  assert.equal(askStudioAdvisor('theme'), true);
  assert.equal(advisorMessages(state).length, 2);
  assert.equal(advisorMessages(state)[0].role, 'player');
  assert.equal(advisorMessages(state)[1].role, 'advisor');
  assert.equal(advisorMessages(state)[1].day, state.d);
  assert.equal(advisorMessages(state)[1].name, advisorStatus(state).advisor.name);
  assert.deepEqual({ cash: state.cash, inv: state.inv, jobs: state.jobs, rs: state.rs }, before);
  const chat = fields.get('#advisor-chat-root').innerHTML;
  assert.match(chat, /role="dialog" aria-label="Studio Advisor chat"/);
  assert.match(chat, /Year 1 · Week 1/);
  assert.match(chat, /is-player/);
  assert.match(chat, /is-advisor/);
  assert.match(chat, /Apply to editor/);
  assert.equal(closeAdvisorChat(), true);
  assert.doesNotMatch(fields.get('#advisor-chat-root').innerHTML, /advisor-chat-thread/);
  assert.equal(openAdvisorChat(), true);
  assert.match(fields.get('#advisor-chat-root').innerHTML, /Year 1 · Week 1/);
});

test('free-form follow-ups keep topic answers and history across in-game years and saves', t => {
  const { state, fields } = advisorFixture(t, 0);
  assert.equal(askStudioAdvisor('theme'), true);
  state.d = 350;
  assert.equal(sendAdvisorChatMessage('What is the market outlook?'), false);
  assert.equal(advisorMessages(state).length, 4);
  const last = advisorMessages(state)[3];
  assert.match(last.title, /Market outlook/);
  assert.match(last.text, /audience trends/);
  assert.equal(last.day, 350);
  assert.match(fields.get('#advisor-chat-root').innerHTML, /Year 2 · Week 3/);
  assert.match(fields.get('#advisor-chat-root').innerHTML, /Year 1 · Week 1/);
  assert.doesNotMatch(fields.get('#advisor-chat-root').innerHTML, /Apply to editor/,
    'typing a different question cannot apply a previous recommendation');
  assert.equal(validAdvisorChat(state), true);
  const snapshot = JSON.stringify(state);
  assert.equal(load(snapshot), true, 'backups retain dated advisor exchanges');
  assert.deepEqual(advisorMessages(runtime.S), JSON.parse(snapshot).advisorChat.messages);
  renderAdvisorChat(true);
  openAdvisorChat();
  assert.match(fields.get('#advisor-chat-root').innerHTML, /Year 2 · Week 3/);
});

test('older saves without advisor messages still load; malformed and future-dated records are rejected', t => {
  const { state } = advisorFixture(t, 0);
  const old = structuredClone(state);
  delete old.advisorChat;
  assert.equal(load(JSON.stringify(old)), true);
  assert.equal(advisorMessages(runtime.S).length, 0);
  const invalid = structuredClone(old);
  invalid.advisorChat = { version: 1, nextId: 2, messages: [
    { id: 1, day: 500, role: 'advisor', text: 'Too early' }] };
  assert.equal(load(JSON.stringify(invalid)), false);
  assert.equal(runtime.S.advisorChat, undefined);
  invalid.advisorChat.messages[0].day = 0;
  invalid.advisorChat.messages[0].text = '<script>' + 'x'.repeat(2000);
  assert.equal(load(JSON.stringify(invalid)), false);
});

test('history stays bounded with monotonic ids; no economic side effects', t => {
  const { state } = advisorFixture(t, 3);
  const before = JSON.stringify({ cash: state.cash, jobs: state.jobs, rs: state.rs });
  for (let i = 0; i < 150; i++) {
    const record = appendAdvisorChat(state, { role: 'advisor', name: 'Test Advisor',
      skill: 2, context: 'market', text: 'Recommendation ' + i });
    assert.equal(record.id, i + 1);
  }
  assert.equal(advisorMessages(state).length, ADVISOR_CHAT_LIMIT);
  assert.equal(advisorMessages(state)[0].id, 31);
  assert.equal(validAdvisorChat(state), true);
  assert.equal(JSON.stringify({ cash: state.cash, jobs: state.jobs, rs: state.rs }), before);
});

test('asking before hiring opens the chat with a recruitment prompt, not fake advice', t => {
  const { state, fields } = gameFixture(t, 0);
  fields.set('#advisor-chat-root', { innerHTML: '' });
  R();
  assert.equal(askStudioAdvisor('theme'), false);
  assert.equal(advisorMessages(state).length, 0);
  assert.match(fields.get('#advisor-chat-root').innerHTML, /Open Recruitment/);
  assert.match(fields.get('#advisor-chat-root').innerHTML, /Advisor not hired/);
  assert.equal(applyStudioAdvisor(), false);
});
