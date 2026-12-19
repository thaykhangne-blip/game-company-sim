import { projectCash } from './company-resources.js';
// Periodic CEO decisions live in the shared studio inbox. All decisions and
// their consequences are persisted; no popup or real-world messaging is used.
import { recordFinance } from './finance-model.js';

const EVENT_VERSION = 1;
const HISTORY_LIMIT = 60;
const SALES_DAYS = 28;
const CHANNELS = ['employees', 'press', 'companies'];
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const positive = n => Number.isSafeInteger(n) && n > 0;
const dayOf = state => Number.isSafeInteger(state?.d) && state.d >= 0 ? state.d : 0;
const choice = (id, label, result, effects = {}) => ({ id, label, result,
  cost: effects.cost || 0, satisfaction: effects.satisfaction || 0,
  sales: effects.sales || 1, skill: effects.skill || 0 });

const CEO_EVENT_CATALOG = [
  { id: 'prototype-review', channel: 'employees', minPhase: 0, employee: true,
    title: 'A risky prototype', text: 'I found a promising prototype, but it needs an extra review. Do we invest time and support or ship our current approach?',
    choices: [
      choice('support', 'Fund the review · $6,000', 'The team turns the experiment into useful production knowledge.', {cost: 6000, satisfaction: 1, sales: 1.07, skill: 1}),
      choice('focus', 'Stay with the approved direction', 'Production stays focused, though the team misses a learning opportunity.', {satisfaction: -1, sales: .98})
    ] },
  { id: 'mentorship', channel: 'employees', minPhase: 0, employee: true,
    title: 'Staff mentorship request', text: 'Could I lead a small cross-team workshop? It would help our skills, but we need some budget for materials.',
    choices: [
      choice('invest', 'Sponsor workshop · $4,000', 'The workshop raises your colleague’s skill and team confidence.', {cost: 4000, satisfaction: 1, skill: 1}),
      choice('later', 'Postpone the workshop', 'The studio keeps the cash, but morale dips a little.', {satisfaction: -1})
    ] },
  { id: 'release-pressure', channel: 'employees', minPhase: 1, employee: true,
    title: 'Quality concerns', text: 'Some of the team are worried that players will notice rough edges. Should we empower additional quality work?',
    choices: [
      choice('protect', 'Back quality initiative · $8,000', 'The team gets room to polish the experience and gains valuable expertise.', {cost: 8000, satisfaction: 2, sales: 1.05, skill: 1}),
      choice('decline', 'Keep costs under control', 'The team follows the existing plan but the response is less enthusiastic.', {satisfaction: -2, sales: .96})
    ] },
  { id: 'community-signal', channel: 'employees', minPhase: 3, employee: true,
    title: 'Community feedback', text: 'Players are discussing a new trend. Should we let the community team organize a rapid response?',
    choices: [
      choice('respond', 'Support a response · $5,000', 'A timely, thoughtful response brings the community closer.', {cost: 5000, satisfaction: 3, sales: 1.09, skill: 1}),
      choice('observe', 'Observe without responding', 'Players move on, but the studio looks a little detached.', {satisfaction: -1, sales: .97})
    ] },
  { id: 'first-interview', channel: 'press', minPhase: 0,
    sender: 'Games Daily · Editorial Desk', title: 'Interview invitation',
    text: 'We would like to interview the CEO about the studio’s vision. Would you like to participate?',
    choices: [
      choice('interview', 'Give a candid interview', 'A clear, personal interview earns interest in the studio.', {satisfaction: 1, sales: 1.09}),
      choice('decline', 'Politely decline', 'The opportunity passes without major impact.')
    ] },
  { id: 'press-rumor', channel: 'press', minPhase: 2,
    sender: 'The Gaming Ledger', title: 'Rumor needs a response',
    text: 'A rumor about your game is circulating. We are requesting an official comment before publishing our follow-up.',
    choices: [
      choice('clarify', 'Issue a factual response · $3,000', 'The correction restores trust, and the press covers the response fairly.', {cost: 3000, satisfaction: 2, sales: 1.07}),
      choice('ignore', 'No comment', 'Speculation carries on and briefly hurts player confidence.', {satisfaction: -3, sales: .89})
    ] },
  { id: 'charity-showcase', channel: 'press', minPhase: 3,
    sender: 'GameWorld Network', title: 'Community showcase',
    text: 'We are putting together a live charity showcase. Would the studio contribute and appear on the broadcast?',
    choices: [
      choice('sponsor', 'Join the showcase · $12,000', 'The broadcast builds goodwill and exposes the game to new players.', {cost: 12000, satisfaction: 2, sales: 1.13}),
      choice('message', 'Send a supportive statement', 'The gesture is appreciated but has limited reach.', {satisfaction: 1})
    ] },
  { id: 'publisher-offer', channel: 'companies', minPhase: 0,
    sender: 'Northstar Publishing · Partnerships', title: 'Partnership proposal',
    text: 'We are exploring studio partnerships. Interested in a joint visibility campaign?',
    choices: [
      choice('teamup', 'Co-fund promotion · $10,000', 'Both companies share exposure and expand their prospective audiences.', {cost: 10000, sales: 1.14, satisfaction: 1}),
      choice('independent', 'Remain independent', 'The studio keeps its flexibility with no immediate change.')
    ] },
  { id: 'competitor-poaching', channel: 'companies', minPhase: 1, employee: true,
    sender: 'RivalWorks · Talent Team', title: 'An employee has an outside offer',
    text: 'We have made an offer to someone on your team. Will your studio make a retention and development commitment?',
    choices: [
      choice('retain', 'Invest in retention · $9,000', 'The employee chooses to stay, motivated by the renewed investment.', {cost: 9000, satisfaction: 1, skill: 1}),
      choice('respect', 'Respect their decision', 'The employee remains for now, but the studio feels the competitive pressure.', {satisfaction: -2, sales: .97})
    ] },
  { id: 'platform-feature', channel: 'companies', minPhase: 3,
    sender: 'Digital Store · Partner Relations', title: 'Storefront feature offer',
    text: 'A short storefront promotion slot is available. We can feature your current game if you agree to the campaign spend.',
    choices: [
      choice('feature', 'Book the feature · $15,000', 'Featured placement boosts short-term paid player interest.', {cost: 15000, sales: 1.20, satisfaction: 1}),
      choice('pass', 'Pass on this slot', 'The campaign goes to another studio; your current audience remains stable.')
    ] },
  { id: 'competitor-collab', channel: 'companies', minPhase: 3,
    sender: 'Blue Arc Interactive', title: 'Cross-studio community campaign',
    text: 'We are proposing a collaborative community spotlight, even though our games compete. Want to take part?',
    choices: [
      choice('collaborate', 'Accept the collaboration · $7,000', 'Players appreciate the cooperation and the crossover draws attention.', {cost: 7000, sales: 1.11, satisfaction: 2}),
      choice('compete', 'Run our own response', 'A sharp competitive stance creates some buzz at the expense of goodwill.', {sales: 1.04, satisfaction: -1}),
      choice('skip', 'Decline without comment', 'The invitation closes quietly.')
    ] }
];

function initialCEOEvents(state) {
  return { version: EVENT_VERSION, nextId: 1, nextDay: dayOf(state) + 21,
    seed: (((state?.rs || 0) >>> 0) ^ 0x7f4a7c15) >>> 0,
    entries: [], recent: [], salesMultiplier: 1, salesUntil: 0 };
}

function validCEOEvents(state) {
  const data = state?.ceoEvents;
  if (data == null) return true; // Legacy saves are upgraded on load.
  if (!record(data) || data.version !== EVENT_VERSION || !positive(data.nextId) ||
      !Number.isSafeInteger(data.nextDay) || data.nextDay < 0 ||
      !Number.isSafeInteger(data.seed) || data.seed < 0 || data.seed > 0xffffffff ||
      !Array.isArray(data.entries) || data.entries.length > HISTORY_LIMIT ||
      !Array.isArray(data.recent) || data.recent.length > 3 ||
      !data.recent.every(id => CEO_EVENT_CATALOG.some(template => template.id === id)) ||
      !Number.isFinite(data.salesMultiplier) || data.salesMultiplier < .75 || data.salesMultiplier > 1.25 ||
      !Number.isSafeInteger(data.salesUntil) || data.salesUntil < 0) return false;
  let last = 0, pending = 0;
  for (const entry of data.entries) {
    const template = CEO_EVENT_CATALOG.find(item => item.id === entry?.templateId);
    if (!record(entry) || !positive(entry.id) || entry.id <= last ||
        !Number.isSafeInteger(entry.day) || entry.day < 0 || entry.day > dayOf(state) ||
        !template || entry.channel !== template.channel ||
        typeof entry.sender !== 'string' || !entry.sender.trim() || entry.sender.length > 80 ||
        (entry.employeeId != null && !positive(entry.employeeId)) ||
        !['pending', 'resolved'].includes(entry.status)) return false;
    if (entry.status === 'pending') pending++;
    if (entry.status === 'resolved' && (!template.choices.some(item => item.id === entry.choiceId) ||
        typeof entry.result !== 'string' || !entry.result || entry.result.length > 550)) return false;
    last = entry.id;
  }
  return pending <= 1 && data.nextId > last;
}

function migrateCEOEvents(state) {
  if (state && state.ceoEvents == null) state.ceoEvents = initialCEOEvents(state);
  return state?.ceoEvents;
}

function random(data) {
  data.seed = (Math.imul(data.seed, 1664525) + 1013904223) >>> 0;
  return data.seed / 4294967296;
}

function pendingCEOEvent(state) {
  return state?.ceoEvents?.entries?.find(entry => entry.status === 'pending') || null;
}

function advanceCEOEvents(state) {
  if (!state?.g || state.over) return null;
  const data = migrateCEOEvents(state);
  if (!validCEOEvents(state) || pendingCEOEvent(state) || state.d < data.nextDay) return null;
  // Legacy test fixtures and imported saves may jump straight to a later day.
  // Schedule from that day, rather than immediately interrupting an old game.
  if (state.d > data.nextDay + 1) { data.nextDay = state.d + 21; return null; }
  const employees = Array.isArray(state.staff?.employees) ? state.staff.employees : [];
  let candidates = CEO_EVENT_CATALOG.filter(event => state.ph >= event.minPhase &&
    (!event.employee || employees.length));
  const newCandidates = candidates.filter(event => !data.recent.includes(event.id));
  if (newCandidates.length) candidates = newCandidates;
  if (!candidates.length) { data.nextDay = state.d + 7; return null; }
  const template = candidates[Math.floor(random(data) * candidates.length)];
  const employee = template.employee ? employees[Math.floor(random(data) * employees.length)] : null;
  const sender = template.sender || employee?.name || 'Studio team';
  const entry = { id: data.nextId++, day: state.d, templateId: template.id,
    channel: template.channel, sender: String(sender).slice(0, 80), status: 'pending' };
  if (employee) entry.employeeId = employee.id;
  data.entries.push(entry);
  data.entries = data.entries.slice(-HISTORY_LIMIT);
  return entry;
}

function ceoSalesMultiplier(state) {
  const events = state?.ceoEvents;
  return events && events.salesUntil >= dayOf(state) ? events.salesMultiplier : 1;
}

function resolveCEOEvent(state, id, choiceId) {
  const data = state?.ceoEvents, entry = pendingCEOEvent(state);
  if (!data || !entry || entry.id !== id || !validCEOEvents(state)) return { ok: false, error: 'No pending CEO decision.' };
  const template = CEO_EVENT_CATALOG.find(item => item.id === entry.templateId);
  const selected = template?.choices.find(item => item.id === choiceId);
  if (!selected) return {ok: false, error: 'Invalid choice.'};
  if (selected.cost > 0 && projectCash(state) < selected.cost) return {ok: false, error: 'The studio cannot afford that option.'};
  if (selected.cost) {
    state.cash -= selected.cost;
    recordFinance(state, -selected.cost, 'expense', 'CEO decisions', template.title);
  }
  if (selected.satisfaction) state.sat = clamp(Math.round((state.sat + selected.satisfaction) * 10) / 10, 0, 100);
  if (selected.sales !== 1) {
    data.salesMultiplier = clamp(selected.sales, .75, 1.25);
    data.salesUntil = state.d + SALES_DAYS - 1;
  }
  const employee = entry.employeeId && state.staff?.employees?.find(person => person.id === entry.employeeId);
  let skillRaised = false;
  if (selected.skill && employee && employee.skill < 5 && !employee.training) {
    employee.skill++;
    employee.salary = Math.round((800 + 200 * (employee.skill - 1)) * Math.pow(1.045, employee.raiseCount || 0));
    skillRaised = true;
  }
  const details = [selected.cost ? '-$' + selected.cost.toLocaleString('en-US') + ' studio funds' : '',
    selected.satisfaction ? 'Satisfaction ' + (selected.satisfaction > 0 ? '+' : '') + selected.satisfaction : '',
    selected.sales !== 1 ? 'Sales demand ' + (selected.sales > 1 ? '+' : '') +
      Math.round((selected.sales - 1) * 100) + '% for ' + SALES_DAYS + ' days' : '',
    skillRaised ? employee.name + ' skill +' + selected.skill + ' (' + employee.skill + '/5)' : ''].filter(Boolean);
  entry.status = 'resolved';
  entry.choiceId = selected.id;
  entry.result = (selected.result + (details.length ? ' ' + details.join(' · ') + '.' : '')).slice(0, 550);
  data.recent = [...data.recent, template.id].slice(-3);
  data.nextDay = state.d + 21 + Math.floor(random(data) * 22);
  return {ok:true,entry,choice:selected,employee:skillRaised ? employee : null};
}

function ceoTemplate(id) { return CEO_EVENT_CATALOG.find(item => item.id === id) || null; }
function ceoChannelEntries(state, channel) {
  return (state?.ceoEvents?.entries || []).filter(entry => entry.channel === channel);
}

export { CEO_EVENT_CATALOG, CHANNELS, SALES_DAYS, initialCEOEvents, validCEOEvents,
  migrateCEOEvents, pendingCEOEvent, advanceCEOEvents, resolveCEOEvent,
  ceoSalesMultiplier, ceoTemplate, ceoChannelEntries };
