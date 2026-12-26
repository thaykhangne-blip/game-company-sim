import { projectCash } from './company-resources.js';
import { uiIcon } from './ui-icons.js';
// Teams-inspired fictional advisor conversation drawer. It is intentionally
// outside #main and #md so opening it never replaces a configured editor.
import { runtime } from './state.js';
import { $, esc } from './utils.js';
import { advisorStatus } from './advisor-engine.js';
import { advisorDate, advisorMessages, unreadTiers, ADVISOR_QUESTION_LIMIT } from './advisor-chat.js';
import { ceoTemplate } from './ceo-events.js';
import { replyToStudioRequest, studioChannelEntries, studioRequests } from './studio-inbox.js';
import { save } from './storage.js';
import { R, hud } from './ui.js';

let open = false, drafts = {}, stateRef = null, signature = '', applyId = null;
let selectedChannel = 'advisor', eventError = '', workspaceGame = null, advisorGame = null;
export function selectedAdvisorGame() {
  const state = runtime.S;
  return stateRef === state && state?.otherGame && advisorGame === state.otherGame.gameId ?
    advisorGame : state?.gameId || 1;
}
function conversationGame(state) {
  return selectedAdvisorGame() === (state.gameId || 1) ? state : state.otherGame;
}
export function selectAdvisorGame(id) {
  const state = runtime.S;
  if (!state?.otherGame || ![state.gameId, state.otherGame.gameId].includes(Number(id))) return false;
  advisorGame = Number(id);
  selectedChannel = 'advisor';
  renderAdvisorChat(true);
  $('#advisor-game')?.focus?.({preventScroll:true});
  return true;
}
function advisorPicker(state) {
  if (!state.otherGame) return '';
  return '<label class="advisor-game-picker" for="advisor-game">Ask about' +
    '<select id="advisor-game" onchange="selectAdvisorGame(this.value)">' +
    [state, state.otherGame].sort((a,b) => a.gameId - b.gameId).map(game =>
      '<option value="' + game.gameId + '"' + (game.gameId === advisorGame ? ' selected' : '') +
      '>' + esc(game.g.n) + '</option>').join('') + '</select></label>';
}
let responder = null;
const registerAdvisorChatResponder = fn => { responder = typeof fn === 'function' ? fn : null; };
function advisorChatApplyMessage(id) {
  applyId = Number.isSafeInteger(id) && id > 0 ? id : null;
}
function advisorChatBubble(message, showDate) {
  const remote = advisorGame !== workspaceGame;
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
    (message.actionTab && !(remote && runtime.modalOpen) ? '<button class="bt on advisor-chat-jump" type="button" ' +
      'onclick="advisorChatJump(\'' + message.actionTab + '\'' +
      (message.researchId?','+message.id:'') + ')">Open ' +
      (message.actionTab === 'overview' ? 'Overview' :
        message.actionTab === 'events' ? 'Events' :
        message.actionTab === 'research' ? 'Research' : 'Features') +
      (remote ? ' · ' + esc(runtime.S.otherGame.g.n) : '') + '</button>' : '') +
    (!remote && applyId === message.id ? '<button class="bt on advisor-chat-apply" type="button" ' +
      'onclick="applyStudioAdvisor()">Apply to editor</button>' : '') +
    '</div></div></article>';
}
const CHAT_CHANNELS = [
  ['advisor', 'Advisor'], ['employees', 'Employees'], ['press', 'Press'], ['companies', 'Companies']
];
function eventBubble({entry, game}) {
  const gameId = game.gameId || 1;
  const template = ceoTemplate(entry.templateId);
  if (!template) return '';
  const pending = entry.status === 'pending';
  const selected = template.choices.find(option => option.id === entry.choiceId);
  return '<article class="advisor-chat-message is-event" data-ceo-event="' + entry.id +
    '" data-ceo-game="' + gameId + '">' +
    '<span class="advisor-chat-avatar" aria-hidden="true">' +
    (entry.channel === 'employees' ? '👤' : entry.channel === 'press' ? '📰' : '🏢') + '</span>' +
    '<div class="advisor-chat-message-body"><div class="advisor-chat-message-meta">' +
    (runtime.S.otherGame ? '<span class="studio-chat-game">' + esc(game.g.n) + '</span>' : '') +
    '<strong>' + esc(entry.sender) + '</strong><time>' + esc(advisorDate(entry.day)) + '</time>' +
    (pending ? '<small class="studio-chat-urgent">CEO decision required</small>' :
      '<small>Resolved</small>') + '</div>' +
    '<div class="advisor-chat-bubble"><b>' + esc(template.title) + '</b>' +
    '<p>' + esc(template.text) + '</p>' +
    (pending ? '<div class="studio-chat-choices" role="group" aria-label="CEO response options for ' + esc(game.g.n) + '">' +
      template.choices.map(option => '<button class="bt studio-chat-choice" type="button" onclick="respondCEOEvent(' +
        entry.id + ',\'' + option.id + '\',' + gameId + ')"' +
        (option.cost > 0 && projectCash(game) < option.cost ? ' disabled title="Insufficient funds for this game"' : '') + '>' +
        esc(option.label) + '</button>').join('') +
      '</div>' : '<div class="studio-chat-result"><strong>Decision: ' +
        esc(selected?.label || 'Answered') + '</strong><p>' + esc(entry.result) +
        '</p></div>') + '</div></div></article>';
}
function advisorChatPanel(requests) {
  const state = runtime.S, status = advisorStatus(state), messages = advisorMessages(conversationGame(state));
  const advisor = selectedChannel === 'advisor';
  const counts = {advisor:unreadTiers(state)+unreadTiers(state.otherGame)};
  for (const {entry} of requests) counts[entry.channel] = (counts[entry.channel] || 0) + 1;
  const activeName = CHAT_CHANNELS.find(([id]) => id === selectedChannel)?.[1] || 'Advisor';
  const conversation = advisor ? (messages.length ? messages.map((message, i) => advisorChatBubble(message,
    i === 0 || advisorDate(messages[i - 1].day) !== advisorDate(message.day))).join('') :
    '<div class="advisor-chat-welcome"><span aria-hidden="true">✦</span><h3>Start a conversation</h3>' +
    '<p>Ask about your game company. Recommendations will appear here and stay available later.</p>' +
    '<small>Conversation history shows in-game Year and Week.</small></div>') :
    (() => {
      const entries = studioChannelEntries(state, selectedChannel);
      return entries.length ? entries.map(eventBubble).join('') :
        '<div class="advisor-chat-welcome"><span aria-hidden="true">✉</span><h3>No messages yet</h3>' +
        '<p>Requests and happenings from ' + esc(activeName.toLowerCase()) +
        ' will appear here throughout your studio career.</p></div>';
    })();
  return '<section class="advisor-chat-shell" role="dialog" aria-label="' +
    (advisor ? 'Studio Advisor chat' : 'Studio Chat') + '" aria-modal="false">' +
    '<header class="advisor-chat-head"><div class="advisor-chat-head-avatar">💬</div>' +
    '<div class="advisor-chat-title"><strong>Studio Chat</strong><small>' +
      (requests.length ? 'CEO attention required · clock paused' : 'Studio messages · Year ' +
        (Math.floor((state.d || 0) / 336) + 1)) + '</small></div>' +
    '<button class="advisor-chat-close" type="button" onclick="closeAdvisorChat()" ' +
      'aria-label="Minimize chat" title="Minimize">−</button></header>' +
    '<nav class="studio-chat-tabs" aria-label="Chat channels">' +
    CHAT_CHANNELS.map(([id, name]) => '<button type="button" class="studio-chat-tab' +
      (id === selectedChannel ? ' is-selected' : '') + '" onclick="selectChatChannel(\'' + id +
      '\')" aria-pressed="' + (id === selectedChannel) + '">' + name +
      (counts[id] ? '<span class="studio-chat-pending" aria-label="' + (id==='advisor'?'Research complete':'Decision required') + '">' +
        (counts[id] > 1 ? counts[id] : '!') + '</span>' : '') +
      '</button>').join('') + '</nav>' +
    '<div class="advisor-chat-channel"><b>' + esc(activeName) + '</b><span>' +
      (advisor ? (status.hired ? esc(status.advisor.name) + ' · Skill ' + status.skill + '/5' :
        messages.some(m=>m.context==='research-tier')?'Research notices':'Advisor not hired · Recruitment') :
      (counts[selectedChannel] ? 'Choose a response to continue' : 'Decision history')) + '</span></div>' +
    (advisor ? advisorPicker(state) : '') +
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
      '<div class="advisor-chat-input-row"><textarea id="advisor-chat-input" data-advisor-game="' + advisorGame + '" rows="2" ' +
      'maxlength="' + ADVISOR_QUESTION_LIMIT + '" onkeydown="return advisorChatKeyDown(event)" ' +
      (status.hired ? 'placeholder="Ask about gameplay, finance, releases…" ' :
        'placeholder="Hire a game advisor to chat" disabled ') + '>' + esc(drafts[advisorGame] || '') + '</textarea>' +
      '<button type="submit" aria-label="Send advisor message" class="advisor-chat-send"' +
      (status.hired ? '' : ' disabled') + '>➤</button></div>' +
      '<small>Enter to send · Shift+Enter for a new line</small></form>' : '') +
    '</section>';
}
function renderAdvisorChat(force = false) {
  const root = $('#advisor-chat-root');
  if (!root) return;
  const state = runtime.S;
  const gameId = state?.gameId || 1;
  const changedStudio = stateRef !== state;
  if (changedStudio) {
    stateRef = state; open = false; signature = '';
    selectedChannel = 'advisor'; drafts = {};
  }
  if (changedStudio || workspaceGame !== gameId) {
    workspaceGame = advisorGame = gameId;
    applyId = null; eventError = '';
  }
  if (!state?.g) {
    if (root.innerHTML) root.innerHTML = '';
    signature = '';
    return;
  }
  const status = advisorStatus(state);
  const target = conversationGame(state);
  const messages = advisorMessages(target);
  const requests = studioRequests(state);
  const pending = requests.length;
  if(open && selectedChannel==='advisor')for(const entry of messages)if(entry.unreadTier)delete entry.unreadTier;
  const unread=unreadTiers(state)+unreadTiers(state.otherGame);
  const next = [open, unread, selectedChannel, gameId, advisorGame, target.advisorChat?.nextId || 0, messages.length,
    status.advisor?.id || 0, status.skill, applyId || 0, eventError,
    state.ceoEvents?.nextId, state.otherGame?.ceoEvents?.nextId,
    ...requests.map(({game, entry}) => [game.gameId, entry.id, open && projectCash(game)])].join(':');
  if (!force && signature === next && root.innerHTML) return;
  const prior = root.querySelector?.('#advisor-chat-panel:not([hidden])')?.dataset;
  const prev = $('#advisor-chat-input');
  if (prev && !changedStudio) drafts[prev.dataset?.advisorGame || advisorGame] = prev.value || '';
  const minimize = open && (!pending || requests.some(({entry}) => entry.channel === selectedChannel));
  root.innerHTML = '<button id="advisor-chat-fab" class="advisor-chat-fab' +
    (open ? ' is-open' : '') + (pending ? ' is-attention' : '') +
    '" type="button" onclick="' + (minimize ? 'closeAdvisorChat()' : 'openStudioChat()') + '" ' +
    'aria-label="' + (minimize ? 'Close Chat' : pending ? 'Open Chat — CEO decision required' : 'Open Chat') +
    '" aria-expanded="' + open + '" aria-controls="advisor-chat-panel">' +
      uiIcon('chat') + '<small>Chat</small>' +
      (pending ? '<i class="studio-chat-bang" aria-label="Attention required">' + (pending > 1 ? pending : '!') + '</i>' :
        unread ? '<i class="studio-chat-bang" aria-label="Research complete">'+unread+'</i>' :
        messages.length && !open ? '<i class="advisor-chat-dot" aria-hidden="true"></i>' : '') + '</button>' +
    '<div id="advisor-chat-panel"' + (open ? '' : ' hidden') + '>' +
      (open ? advisorChatPanel(requests) : '') + '</div>';
  signature = next;
  if (open) {
    const panel = root.querySelector?.('#advisor-chat-panel');
    const thread = $('#advisor-chat-thread');
    if (panel) {
      const channel = selectedChannel === 'advisor' ? 'advisor-' + advisorGame : selectedChannel;
      panel.dataset.channel = channel;
      panel.dataset.latest = String(target.advisorChat?.nextId || 0);
      if (!prior) panel.classList.add('motion-open');
      else if (prior.channel !== channel) thread?.classList.add('motion-channel');
      else if (selectedChannel === 'advisor' && prior.latest !== panel.dataset.latest)
        thread?.lastElementChild?.classList.add('motion-reply');
    }
    if (thread) {
      const request = thread.querySelector?.('.studio-chat-choices')?.closest('.is-event');
      // Open on the first unanswered message, including its game label on small screens.
      thread.scrollTop = request ? request.getBoundingClientRect().top - thread.getBoundingClientRect().top - 10 :
        thread.scrollHeight;
    }
  }
}
function focusChatControl() {
  const input = $('#advisor-chat-input');
  const target = input && !input.disabled ? input : $('.studio-chat-tab.is-selected');
  target?.focus?.({preventScroll:true});
}
function selectChatChannel(channel) {
  if (!CHAT_CHANNELS.some(([id]) => id === channel)) return false;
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
  const request=studioRequests(runtime.S)[0];
  const notice=[runtime.S,runtime.S.otherGame].find(game=>unreadTiers(game));
  if(!request && notice){
    advisorGame=notice.gameId||1;
    return selectChatChannel('advisor');
  }
  return selectChatChannel(request?.entry.channel || selectedChannel);
}
function openAdvisorChat() {
  if (!runtime.S?.g) return false;
  if (stateRef !== runtime.S) renderAdvisorChat();
  // A request from an editor always belongs to the open workspace.
  advisorGame = runtime.S.gameId || 1;
  return selectChatChannel('advisor');
}
function closeAdvisorChat() {
  if (!open) return false;
  open = false; renderAdvisorChat(true);
  $('#advisor-chat-fab')?.focus?.({preventScroll:true});
  return true;
}
function respondCEOEvent(id, choiceId, gameId) {
  const state = runtime.S;
  if (!state?.g) return false;
  // Older single-game callers supplied only the local event ID and choice.
  if (!state.otherGame) gameId ??= 1;
  const response = replyToStudioRequest(state, gameId, Number(id), choiceId);
  if (!response.ok) {
    eventError = response.error || 'Unable to apply the selected response.';
    renderAdvisorChat(true);
    return false;
  }
  eventError = '';
  selectedChannel = studioRequests(state)[0]?.entry.channel || response.entry.channel;
  if (gameId !== state.gameId && state.otherGame && ['dev', 'live'].includes(runtime.tab)) {
    // Answering the other game must not rebuild an in-progress release editor.
    save();
    renderAdvisorChat(true);
  } else R();
  hud();
  return true;
}
function sendAdvisorChatMessage(text = null) {
  const message = String(text ?? $('#advisor-chat-input')?.value ?? '').trim().slice(0, ADVISOR_QUESTION_LIMIT);
  if (!message || !responder) return false;
  selectedChannel = 'advisor';
  if (responder(message, selectedAdvisorGame()) === false) return false;
  const input = $('#advisor-chat-input');
  if (input) input.value = '';
  drafts[advisorGame] = ''; open = true; renderAdvisorChat(true);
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
function advisorChatJump(tab,messageId) {
  if (!['overview', 'features', 'events', 'research'].includes(tab)) return false;
  const id = selectedAdvisorGame();
  if (id !== (runtime.S.gameId || 1) && !window.openGameOffice?.(id)) return false;
  closeAdvisorChat();
  if(tab==='research'){
    const study=advisorMessages(runtime.S).find(entry=>entry.id===messageId)?.researchId;
    if(!study || !window.openReleaseResearch?.(study))window.selectTab?.('research');
  }
  else window.selectLiveTab?.(tab);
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
