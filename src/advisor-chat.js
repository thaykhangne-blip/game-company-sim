// Saved, bounded dialogue for the fictional in-game studio advisor.
// All timestamps are simulation days, so history is stable on reload.
import { YEAR_DAYS } from './finance-model.js';

const ADVISOR_CHAT_LIMIT = 120;
const ADVISOR_QUESTION_LIMIT = 320;
const ADVISOR_TEXT_LIMIT = 1400;
const CHAT_VERSION = 1;
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const validLine = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;
const optionalLine = (value, max) => value == null || validLine(value, max);
const validDay = value => Number.isSafeInteger(value) && value >= 0;

function advisorDate(day) {
  const safe = validDay(day) ? day : 0;
  const year = Math.floor(safe / YEAR_DAYS) + 1;
  const week = Math.floor((safe % YEAR_DAYS) / 7) + 1;
  return 'Year ' + year + ' · Week ' + week;
}
function validAdvisorChat(state) {
  const chat = state?.advisorChat;
  if (chat == null) return true; // Earlier backups never had messages.
  if (!record(chat) || chat.version !== CHAT_VERSION || !Number.isSafeInteger(chat.nextId) ||
      chat.nextId < 1 || !Array.isArray(chat.messages) ||
      chat.messages.length > ADVISOR_CHAT_LIMIT) return false;
  let lastId = 0;
  for (const message of chat.messages) {
    if (!record(message) || !Number.isSafeInteger(message.id) || message.id <= lastId ||
        !validDay(message.day) || message.day > state.d ||
        !['player', 'advisor', 'system'].includes(message.role) ||
        !validLine(message.text, ADVISOR_TEXT_LIMIT) ||
        !optionalLine(message.researchId, 100) ||
        (message.unreadTier!=null && typeof message.unreadTier!=='boolean') ||
        !optionalLine(message.name, 80) || !optionalLine(message.title, 160) ||
        !optionalLine(message.details, 700) || !optionalLine(message.context, 32) ||
        (message.actionTab != null && !['overview', 'features', 'events', 'research'].includes(message.actionTab)) ||
        (message.skill != null && (!Number.isInteger(message.skill) ||
          message.skill < 1 || message.skill > 5)) ||
        (message.steps != null && (!Array.isArray(message.steps) ||
          message.steps.length > 10 || !message.steps.every(step => validLine(step, 280)))))
      return false;
    lastId = message.id;
  }
  return chat.nextId > lastId;
}
function appendAdvisorChat(state, draft) {
  if (!state?.g || !validDay(state.d)) return null;
  if (state.advisorChat == null)
    state.advisorChat = { version: CHAT_VERSION, nextId: 1, messages: [] };
  if (!validAdvisorChat(state)) return null;
  const entry = {
    id: state.advisorChat.nextId++,
    day: state.d, role: draft.role,
    text: String(draft.text || '').trim().slice(0, ADVISOR_TEXT_LIMIT)
  };
  if(draft.context==='research-tier' && draft.researchId){
    entry.researchId=String(draft.researchId).slice(0,100);
    entry.unreadTier=true;
  }
  if (draft.name) entry.name = String(draft.name).slice(0, 80);
  if (draft.title) entry.title = String(draft.title).slice(0, 160);
  if (draft.details) entry.details = String(draft.details).slice(0, 700);
  if (draft.context) entry.context = String(draft.context).slice(0, 32);
  if (['overview', 'features', 'events', 'research'].includes(draft.actionTab)) entry.actionTab = draft.actionTab;
  if (Number.isInteger(draft.skill)) entry.skill = draft.skill;
  if (Array.isArray(draft.steps) && draft.steps.length)
    entry.steps = draft.steps.slice(0, 10).map(step => String(step).slice(0, 280));
  if (entry.role === 'player' && entry.text.length > ADVISOR_QUESTION_LIMIT)
    entry.text = entry.text.slice(0, ADVISOR_QUESTION_LIMIT);
  if (!entry.text || !['player', 'advisor', 'system'].includes(entry.role)) {
    state.advisorChat.nextId--;
    return null;
  }
  state.advisorChat.messages.push(entry);
  if (state.advisorChat.messages.length > ADVISOR_CHAT_LIMIT)
    state.advisorChat.messages.splice(0, state.advisorChat.messages.length - ADVISOR_CHAT_LIMIT);
  return entry;
}
function advisorMessages(state) {
  return Array.isArray(state?.advisorChat?.messages) ? state.advisorChat.messages : [];
}

export function unreadTiers(state) {
  return advisorMessages(state).filter(entry=>entry.unreadTier).length;
}

export { ADVISOR_CHAT_LIMIT, ADVISOR_QUESTION_LIMIT, advisorDate, validAdvisorChat,
  appendAdvisorChat, advisorMessages };
