// Teams-inspired fictional advisor conversation drawer. It is intentionally
// outside #main and #md so opening it never replaces a configured editor.
import { runtime } from './state.js';
import { $, esc } from './utils.js';
import { advisorStatus } from './advisor-engine.js';
import { advisorDate, advisorMessages, ADVISOR_QUESTION_LIMIT } from './advisor-chat.js';

let open = false, draft = '', stateRef = null, signature = '', applyId = null;
let responder = null;
const registerAdvisorChatResponder = fn => { responder = typeof fn === 'function' ? fn : null; };
function advisorChatApplyMessage(id) {
  applyId = Number.isSafeInteger(id) && id > 0 ? id : null;
}
function advisorChatBubble(message, showDate) {
  const person = message.role === 'player', system = message.role === 'system';
  return (showDate ? '<div class="advisor-chat-date" role="separator">' +
    esc(advisorDate(message.day)) + '</div>' : '') +
    '<article class="advisor-chat-message ' + (person ? 'is-player' : system ? 'is-system' : 'is-advisor') +
      '" data-advisor-message-id="' + message.id + '">' +
    (!person && !system ? '<span class="advisor-chat-avatar" aria-hidden="true">✦</span>' : '') +
    '<div class="advisor-chat-message-body"><div class="advisor-chat-message-meta">' +
    '<strong>' + esc(person ? 'You' : system ? 'System' : message.name || 'Game advisor') + '</strong>' +
    '<time>' + esc(advisorDate(message.day)) + '</time>' +
    (message.skill ? '<small>Skill ' + message.skill + '/5</small>' : '') + '</div>' +
    '<div class="advisor-chat-bubble">' +
    (message.title ? '<b>' + esc(message.title) + '</b>' : '') +
    '<p>' + esc(message.text) + '</p>' +
    (message.details ? '<p class="advisor-chat-detail">' + esc(message.details) + '</p>' : '') +
    (message.steps?.length ? '<div class="advisor-chat-steps"><strong>What to do next</strong><ol>' +
      message.steps.map(step => '<li>' + esc(step) + '</li>').join('') + '</ol></div>' : '') +
    (message.actionTab ? '<button class="bt on advisor-chat-jump" type="button" ' +
      'onclick="advisorChatJump(\'' + message.actionTab + '\')">Open ' +
      (message.actionTab === 'overview' ? 'Overview' :
        message.actionTab === 'events' ? 'Events' : 'Features') + '</button>' : '') +
    (applyId === message.id ? '<button class="bt on advisor-chat-apply" type="button" ' +
      'onclick="applyStudioAdvisor()">Apply to editor</button>' : '') +
    '</div></div></article>';
}
function advisorChatPanel() {
  const state = runtime.S, status = advisorStatus(state), messages = advisorMessages(state);
  const conversation = messages.length ? messages.map((message, i) => advisorChatBubble(message,
    i === 0 || advisorDate(messages[i - 1].day) !== advisorDate(message.day))).join('') :
    '<div class="advisor-chat-welcome"><span aria-hidden="true">✦</span><h3>Start a conversation</h3>' +
    '<p>Ask about your game company. Recommendations will appear here and stay available later.</p>' +
    '<small>Conversation history shows in-game Year and Week.</small></div>';
  return '<section class="advisor-chat-shell" role="dialog" aria-label="Studio Advisor chat" aria-modal="false">' +
    '<header class="advisor-chat-head"><div class="advisor-chat-head-avatar">✦<i></i></div>' +
    '<div class="advisor-chat-title"><strong>Studio Advisor</strong><small>' +
      (status.hired ? esc(status.advisor.name) + ' · Skill ' + status.skill + '/5 · ' +
        esc(status.level) : 'Advisor not hired · HR → Recruitment') + '</small></div>' +
    '<button class="advisor-chat-close" type="button" onclick="closeAdvisorChat()" ' +
      'aria-label="Minimize advisor chat" title="Minimize">−</button></header>' +
    '<div class="advisor-chat-channel"><b>Chat</b><span>Local, skill-based game strategy</span></div>' +
    '<div class="advisor-chat-thread" id="advisor-chat-thread" role="log" aria-live="polite" aria-relevant="additions">' +
      conversation + '</div>' +
    (status.hired ? '<div class="advisor-chat-suggestions" aria-label="Suggested questions">' +
      '<button type="button" onclick="advisorChatQuick(\'market\')">Market outlook</button>' +
      '<button type="button" onclick="advisorChatQuick(\'next\')">What next?</button>' +
      '<button type="button" onclick="advisorChatQuick(\'budget\')">Budget advice</button></div>' :
      '<div class="advisor-chat-recruit"><p>Hire a Game advisor to receive new recommendations. ' +
      'Earlier messages remain available.</p><button class="bt on" type="button" ' +
      'onclick="advisorChatRecruit()">Open Recruitment</button></div>') +
    '<form class="advisor-chat-compose" onsubmit="return sendAdvisorChatMessage()">' +
    '<label for="advisor-chat-input">Message your advisor</label>' +
    '<div class="advisor-chat-input-row"><textarea id="advisor-chat-input" rows="2" ' +
      'maxlength="' + ADVISOR_QUESTION_LIMIT + '" onkeydown="return advisorChatKeyDown(event)" ' +
      (status.hired ? 'placeholder="Ask about gameplay, finance, releases…" ' :
        'placeholder="Hire a game advisor to chat" disabled ') + '>' + esc(draft) + '</textarea>' +
    '<button type="submit" aria-label="Send advisor message" class="advisor-chat-send"' +
      (status.hired ? '' : ' disabled') + '>➤</button></div>' +
    '<small>Enter to send · Shift+Enter for a new line</small></form>' +
    '</section>';
}
function renderAdvisorChat(force = false) {
  const root = $('#advisor-chat-root');
  if (!root) return;
  const state = runtime.S;
  if (stateRef !== state) {
    stateRef = state; open = false; draft = ''; applyId = null; signature = '';
  }
  if (!state?.g) {
    if (root.innerHTML) root.innerHTML = '';
    signature = '';
    return;
  }
  const status = advisorStatus(state);
  const messages = advisorMessages(state);
  const next = [open, state.advisorChat?.nextId || 0, messages.length, status.advisor?.id || 0,
    status.skill, applyId || 0].join(':');
  if (!force && signature === next && root.innerHTML) return;
  const prev = $('#advisor-chat-input');
  if (prev) draft = prev.value || '';
  root.innerHTML = '<button id="advisor-chat-fab" class="advisor-chat-fab' +
    (open ? ' is-open' : '') + '" type="button" onclick="openAdvisorChat()" ' +
    'aria-label="Open advisor messages" aria-expanded="' + open + '" aria-controls="advisor-chat-panel">' +
      '<span aria-hidden="true">✦</span><small>Advisor</small>' +
      (messages.length && !open ? '<i class="advisor-chat-dot" aria-hidden="true"></i>' : '') + '</button>' +
    '<div id="advisor-chat-panel"' + (open ? '' : ' hidden') + '>' +
      (open ? advisorChatPanel() : '') + '</div>';
  signature = next;
  if (open) {
    const thread = $('#advisor-chat-thread');
    if (thread) thread.scrollTop = thread.scrollHeight;
  }
}
function openAdvisorChat() {
  if (!runtime.S?.g) return false;
  if (stateRef !== runtime.S) renderAdvisorChat();
  open = true; renderAdvisorChat(true);
  $('#advisor-chat-input')?.focus?.();
  return true;
}
function closeAdvisorChat() {
  if (!open) return false;
  open = false; renderAdvisorChat(true);
  return true;
}
function sendAdvisorChatMessage(text = null) {
  const message = String(text ?? $('#advisor-chat-input')?.value ?? '').trim().slice(0, ADVISOR_QUESTION_LIMIT);
  if (!message || !responder) return false;
  if (responder(message) === false) return false;
  const input = $('#advisor-chat-input');
  if (input) input.value = '';
  draft = ''; open = true; renderAdvisorChat(true);
  $('#advisor-chat-input')?.focus?.();
  return false; // Suppress native form submit.
}
function advisorChatQuick(which) {
  const presets = { market: 'What is the current market outlook?',
    next: 'What should we prioritize next?', budget: 'What would you do with our budget?' };
  return presets[which] ? sendAdvisorChatMessage(presets[which]) : false;
}
function advisorChatKeyDown(event) {
  if (event?.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    sendAdvisorChatMessage();
    return false;
  }
  return true;
}
function advisorChatJump(tab) {
  if (!['overview', 'features', 'events'].includes(tab)) return false;
  closeAdvisorChat();
  window.selectLiveTab?.(tab);
  return true;
}
function advisorChatRecruit() {
  closeAdvisorChat();
  window.mclose?.();
  window.selectTrainingTab?.('recruitment');
}
export { registerAdvisorChatResponder, advisorChatApplyMessage, renderAdvisorChat,
  openAdvisorChat, closeAdvisorChat, sendAdvisorChatMessage, advisorChatQuick,
  advisorChatKeyDown, advisorChatRecruit, advisorChatJump };
