import { projectCash } from './company-resources.js';
import { uiIcon } from './ui-icons.js';
// Teams-inspired fictional advisor conversation drawer. It is intentionally
// outside #main and #md so opening it never replaces a configured editor.
import { runtime } from './state.js';
import { $, esc } from './utils.js';
import { advisorStatus } from './advisor-engine.js';
import { advisorDate, advisorMessages, ADVISOR_QUESTION_LIMIT } from './advisor-chat.js';
import { pendingCEOEvent, ceoTemplate, ceoChannelEntries, resolveCEOEvent } from './ceo-events.js';
import { R, hud } from './ui.js';

let open = false, draft = '', stateRef = null, signature = '', applyId = null;
let selectedChannel = 'advisor', eventError = '';
let responder = null;
const registerAdvisorChatResponder = fn => { responder = typeof fn === 'function' ? fn : null; };
function advisorChatApplyMessage(id) {
  applyId = Number.isSafeInteger(id) && id > 0 ? id : null;
}
function advisorChatBubble(message, showDate) {
  const person = message.role === 'player', system = message.role === 'system';
  const researchPicks = message.title === 'Research picks';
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
    (message.steps?.length ? '<div class="advisor-chat-steps' +
      (researchPicks ? ' advisor-research-picks' : '') + '">' +
      (researchPicks ? '' : '<strong>What to do next</strong>') + '<ol>' +
      message.steps.map(step => '<li>' + esc(step) + '</li>').join('') + '</ol></div>' : '') +
    (message.actionTab ? '<button class="bt on advisor-chat-jump" type="button" ' +
      'onclick="advisorChatJump(\'' + message.actionTab + '\')">Open ' +
      (message.actionTab === 'overview' ? 'Overview' :
        message.actionTab === 'events' ? 'Events' :
        message.actionTab === 'research' ? 'Research' : 'Features') + '</button>' : '') +
    (applyId === message.id ? '<button class="bt on advisor-chat-apply" type="button" ' +
      'onclick="applyStudioAdvisor()">Apply to editor</button>' : '') +
    '</div></div></article>';
}
const CHAT_CHANNELS = [
  ['advisor', 'Advisor'], ['employees', 'Employees'], ['press', 'Press'], ['companies', 'Companies']
];
function eventBubble(entry, state) {
  const template = ceoTemplate(entry.templateId);
  if (!template) return '';
  const pending = entry.status === 'pending';
  const selected = template.choices.find(option => option.id === entry.choiceId);
  return '<article class="advisor-chat-message is-event" data-ceo-event="' + entry.id + '">' +
    '<span class="advisor-chat-avatar" aria-hidden="true">' +
    (entry.channel === 'employees' ? '👤' : entry.channel === 'press' ? '📰' : '🏢') + '</span>' +
    '<div class="advisor-chat-message-body"><div class="advisor-chat-message-meta">' +
    '<strong>' + esc(entry.sender) + '</strong><time>' + esc(advisorDate(entry.day)) + '</time>' +
    (pending ? '<small class="studio-chat-urgent">CEO decision required</small>' :
      '<small>Resolved</small>') + '</div>' +
    '<div class="advisor-chat-bubble"><b>' + esc(template.title) + '</b>' +
    '<p>' + esc(template.text) + '</p>' +
    (pending ? '<div class="studio-chat-choices" role="group" aria-label="CEO response options">' +
      template.choices.map(option => '<button class="bt studio-chat-choice" type="button" onclick="respondCEOEvent(' +
        entry.id + ',\'' + option.id + '\')"' +
        (option.cost > 0 && projectCash(state) < option.cost ? ' disabled title="Insufficient studio funds"' : '') + '>' +
        esc(option.label) + '</button>').join('') +
      '</div>' : '<div class="studio-chat-result"><strong>Decision: ' +
        esc(selected?.label || 'Answered') + '</strong><p>' + esc(entry.result) +
        '</p></div>') + '</div></div></article>';
}
function advisorChatPanel() {
  const state = runtime.S, status = advisorStatus(state), messages = advisorMessages(state);
  const pending = pendingCEOEvent(state), advisor = selectedChannel === 'advisor';
  const activeName = CHAT_CHANNELS.find(([id]) => id === selectedChannel)?.[1] || 'Advisor';
  const conversation = advisor ? (messages.length ? messages.map((message, i) => advisorChatBubble(message,
    i === 0 || advisorDate(messages[i - 1].day) !== advisorDate(message.day))).join('') :
    '<div class="advisor-chat-welcome"><span aria-hidden="true">✦</span><h3>Start a conversation</h3>' +
    '<p>Ask about your game company. Recommendations will appear here and stay available later.</p>' +
    '<small>Conversation history shows in-game Year and Week.</small></div>') :
    (() => {
      const entries = ceoChannelEntries(state, selectedChannel);
      return entries.length ? entries.map(entry => eventBubble(entry, state)).join('') :
        '<div class="advisor-chat-welcome"><span aria-hidden="true">✉</span><h3>No messages yet</h3>' +
        '<p>Requests and happenings from ' + esc(activeName.toLowerCase()) +
        ' will appear here throughout your studio career.</p></div>';
    })();
  return '<section class="advisor-chat-shell" role="dialog" aria-label="' +
    (advisor ? 'Studio Advisor chat' : 'Studio Chat') + '" aria-modal="false">' +
    '<header class="advisor-chat-head"><div class="advisor-chat-head-avatar">💬</div>' +
    '<div class="advisor-chat-title"><strong>Studio Chat</strong><small>' +
      (pending ? 'CEO attention required · clock paused' : 'Studio messages · Year ' +
        (Math.floor((state.d || 0) / 336) + 1)) + '</small></div>' +
    '<button class="advisor-chat-close" type="button" onclick="closeAdvisorChat()" ' +
      'aria-label="Minimize chat" title="Minimize">−</button></header>' +
    '<nav class="studio-chat-tabs" aria-label="Chat channels">' +
    CHAT_CHANNELS.map(([id, name]) => '<button type="button" class="studio-chat-tab' +
      (id === selectedChannel ? ' is-selected' : '') + '" onclick="selectChatChannel(\'' + id +
      '\')" aria-pressed="' + (id === selectedChannel) + '">' + name +
      (pending?.channel === id ? '<span class="studio-chat-pending" aria-label="Decision required">!</span>' : '') +
      '</button>').join('') + '</nav>' +
    '<div class="advisor-chat-channel"><b>' + esc(activeName) + '</b><span>' +
      (advisor ? (status.hired ? esc(status.advisor.name) + ' · Skill ' + status.skill + '/5' :
        'Advisor not hired · Recruitment') :
      (pending?.channel === selectedChannel ? 'A response is needed to resume time' :
        'Company correspondence and decisions')) + '</span></div>' +
    '<div class="advisor-chat-thread" id="advisor-chat-thread" role="log" aria-live="polite" aria-relevant="additions">' +
      conversation + '</div>' +
    (eventError ? '<p class="studio-chat-error" role="alert">' + esc(eventError) + '</p>' : '') +
    (advisor ? (status.hired ? '<div class="advisor-chat-suggestions" aria-label="Suggested questions">' +
      '<button type="button" onclick="advisorChatQuick(\'market\')">Market outlook</button>' +
      '<button type="button" onclick="advisorChatQuick(\'next\')">What next?</button>' +
      '<button type="button" onclick="advisorChatQuick(\'budget\')">Budget advice</button></div>' :
      '<div class="advisor-chat-recruit"><p>Hire a Game advisor to receive recommendations. ' +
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
      '<small>Enter to send · Shift+Enter for a new line</small></form>' :
      '<p class="studio-chat-footer">Decisions are saved, and their outcomes affect your studio. ' +
      (pending?.channel === selectedChannel ? 'Choose a response to unlock the game clock.' :
        'New requests will arrive periodically.') + '</p>') +
    '</section>';
}
function renderAdvisorChat(force = false) {
  const root = $('#advisor-chat-root');
  if (!root) return;
  const state = runtime.S;
  if (stateRef !== state) {
    stateRef = state; open = false; draft = ''; applyId = null; signature = '';
    selectedChannel = 'advisor'; eventError = '';
  }
  if (!state?.g) {
    if (root.innerHTML) root.innerHTML = '';
    signature = '';
    return;
  }
  const status = advisorStatus(state);
  const messages = advisorMessages(state);
  const pending = pendingCEOEvent(state);
  const events = state.ceoEvents?.entries || [];
  const next = [open, selectedChannel, state.advisorChat?.nextId || 0, messages.length,
    status.advisor?.id || 0, status.skill, applyId || 0,
    state.ceoEvents?.nextId || 0, events.length, pending?.id || 0, eventError].join(':');
  if (!force && signature === next && root.innerHTML) return;
  const prev = $('#advisor-chat-input');
  if (prev) draft = prev.value || '';
  root.innerHTML = '<button id="advisor-chat-fab" class="advisor-chat-fab' +
    (open ? ' is-open' : '') + (pending ? ' is-attention' : '') +
    '" type="button" onclick="' + (open ? 'closeAdvisorChat()' : 'openStudioChat()') + '" ' +
    'aria-label="' + (open ? 'Close Chat' : pending ? 'Open Chat — CEO decision required' : 'Open Chat') +
    '" aria-expanded="' + open + '" aria-controls="advisor-chat-panel">' +
      uiIcon('chat') + '<small>Chat</small>' +
      (pending ? '<i class="studio-chat-bang" aria-label="Attention required">!</i>' :
        messages.length && !open ? '<i class="advisor-chat-dot" aria-hidden="true"></i>' : '') + '</button>' +
    '<div id="advisor-chat-panel"' + (open ? '' : ' hidden') + '>' +
      (open ? advisorChatPanel() : '') + '</div>';
  signature = next;
  if (open) {
    const thread = $('#advisor-chat-thread');
    if (thread) thread.scrollTop = thread.scrollHeight;
  }
}
function focusChatControl() {
  const input = $('#advisor-chat-input');
  const target = input && !input.disabled ? input : $('.studio-chat-tab.is-selected');
  target?.focus?.({preventScroll:true});
}
function selectChatChannel(channel) {
  if (!CHAT_CHANNELS.some(([id]) => id === channel)) return false;
  if (selectedChannel !== 'advisor') draft = '';
  selectedChannel = channel;
  eventError = '';
  open = true;
  renderAdvisorChat(true);
  focusChatControl();
  return true;
}
function openStudioChat() {
  if (!runtime.S?.g) return false;
  if (stateRef !== runtime.S) renderAdvisorChat();
  selectedChannel = pendingCEOEvent(runtime.S)?.channel || selectedChannel;
  open = true;
  renderAdvisorChat(true);
  focusChatControl();
  return true;
}
function openAdvisorChat() {
  if (!runtime.S?.g) return false;
  if (stateRef !== runtime.S) renderAdvisorChat();
  selectedChannel = 'advisor';
  open = true;
  renderAdvisorChat(true);
  focusChatControl();
  return true;
}
function closeAdvisorChat() {
  if (!open) return false;
  open = false; renderAdvisorChat(true);
  $('#advisor-chat-fab')?.focus?.({preventScroll:true});
  return true;
}
function respondCEOEvent(id, choiceId) {
  const response = resolveCEOEvent(runtime.S, Number(id), choiceId);
  if (!response.ok) {
    eventError = response.error || 'Unable to apply the selected response.';
    renderAdvisorChat(true);
    return false;
  }
  eventError = '';
  R(); hud();
  return true;
}
function sendAdvisorChatMessage(text = null) {
  const message = String(text ?? $('#advisor-chat-input')?.value ?? '').trim().slice(0, ADVISOR_QUESTION_LIMIT);
  if (!message || !responder) return false;
  selectedChannel = 'advisor';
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
  if (tab === 'research') {
    closeAdvisorChat();
    window.selectTab?.('research');
    return true;
  }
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
  openStudioChat, selectChatChannel, respondCEOEvent,
  openAdvisorChat, closeAdvisorChat, sendAdvisorChatMessage, advisorChatQuick,
  advisorChatKeyDown, advisorChatRecruit, advisorChatJump };
