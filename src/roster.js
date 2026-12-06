import { RO, ELEMENTS, ICONS, PACKAGES, FRAME_FIELDS, STYLES, FEATURES } from './config.js';
import { runtime, nm, rnd } from './state.js';
import { $, esc, options, $f } from './utils.js';
import { createRosterJob, rosterJobKey, rosterProgress } from './roster-production.js';
import { resetRosterForFramework } from './roster-framework.js';
import { canDevelopLive } from './research.js';
import { researchProductionQuote } from './research-progression.js';
import { selectTab, selectTrainingTab } from './navigation.js';
import { rosterQualityPanel } from './roster-production-ui.js';
import { generateRosterField, generateRosterDraft } from './roster-random.js';
import { modal, hud, R, bars, stageView } from './ui.js';

function frameworkReady(weapon){const f=runtime.S.framework;return !!f&& (weapon?['types','functions']:['elements','roles','types']).every(k=>Array.isArray(f[k])&&f[k].length);}
let frameworkEditSession = null;
let rosterDraftSession = null;
let rosterDraftSequence = 0;
const ROSTER_DRAFT_FIELDS = { name: 'rn', style: 'rs', lore: 'rl', role: 'rr', element: 're', weaponType: 'rt', complexity: 'rc' };
const hasFramework = state => state.framework !== undefined && state.framework !== null;

function frameworkEditor() {
  const state = runtime.S;
  frameworkEditSession = null;
  if (!hasFramework(state)) { openFrameworkEditor(state); return; }
  modal('Reset roster to edit the framework?',
    '<div class="config-form"><p>Editing this framework will remove <b>all roster members</b>: planned, in-progress and completed characters and weapons.</p>' +
    '<p>All roster production jobs will be removed and all banners featuring those items will be canceled, including the active banner. Spent commission, production and banner funds will not be refunded.</p>' +
    '<p class="bad">The reset happens when you choose “Reset roster and edit”. Canceling the editor afterward will not restore the roster.</p></div>',
    [['Reset roster and edit', () => {
      if (runtime.S !== state) return;
      resetRosterForFramework(state);
      R(); hud();
      openFrameworkEditor(state);
    }], ['Cancel', () => { frameworkEditSession = null; }]], 'design-dialog config-dialog');
}

function openFrameworkEditor(state) {
  if (runtime.S !== state) return;
  const framework = state.framework || PACKAGES.custom;
  const session = { state, framework: state.framework, save: null };
  session.save = () => saveFramework();
  frameworkEditSession = session;
  const field = (key, helper) => '<label class="config-field"><span>' + esc(FRAME_FIELDS[key]) + '</span>' +
    '<textarea id="fw-' + key + '" rows="4" maxlength="1200">' + esc((framework[key] || []).join(', ')) +
    '</textarea><small>' + helper + '</small></label>';
  const body = '<div class="config-form"><p class="design-brief">Define the categories your roster will use. Choose an editable package or write your own lists.</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Starting package</legend>' +
    '<div class="config-fields"><label class="config-field config-field-wide"><span>Package</span>' +
    '<select id="framework-package" onchange="loadFrameworkPackage(this.value)"><option value="">Choose package</option>' +
    Object.entries(PACKAGES).map(([key, preset]) => '<option value="' + key + '">' + esc(preset.label) + '</option>').join('') +
    '</select><small>Loading a package fills the lists below. You can edit every category before saving.</small></label></div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Character categories</legend>' +
    '<p class="config-caption">Characters use an element, a combat role and a shared weapon type.</p><div class="config-fields">' +
    field('elements', 'One element name per line, or separate names with commas.') +
    field('roles', 'One combat role per line, or separate roles with commas.') + '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> Weapon categories</legend>' +
    '<p class="config-caption">Weapon types are shared with characters. Weapons use a function and do not have an element.</p><div class="config-fields">' +
    field('types', 'These types appear in both character and weapon creation.') +
    field('functions', 'Define what a weapon does, such as damage, support or healing.') + '</div></fieldset>' +
    '<p class="config-caption">Each list supports up to 30 categories, with 40 characters per name.</p>' +
    '<p id="framework-error" class="bad" role="alert"></p></div>';
  modal('Combat framework', body, [['Save framework', session.save], ['Cancel', () => {
    if (frameworkEditSession === session) frameworkEditSession = null;
  }]], 'design-dialog config-dialog');
}
function loadFrameworkPackage(key) {
  if (!Object.hasOwn(PACKAGES, key)) return;
  for (const field of Object.keys(FRAME_FIELDS)) {
    const input = $('#fw-' + field);
    if (input) input.value = PACKAGES[key][field].join(', ');
  }
}
function saveFramework() {
  const state = runtime.S, session = frameworkEditSession;
  const authorized = session?.state === state && session.framework === state.framework && runtime.MB[0] === session.save;
  if (hasFramework(state) && !authorized) {
    frameworkEditor();
    return false;
  }
  const framework = {};
  for (const key of Object.keys(FRAME_FIELDS)) {
    const input = $('#fw-' + key);
    if (!input || typeof input.value !== 'string') return false;
    framework[key] = [...new Set(input.value.split(/[,\n]+/).map(value => value.trim()).filter(Boolean))];
    if (framework[key].length > 30 || framework[key].some(value => value.length > 40)) {
      const error = $('#framework-error');
      if (error) error.textContent = 'Maximum 30 categories per list, with 40 characters per name.';
      return false;
    }
  }
  state.framework = framework;
  frameworkEditSession = null;
  R(); hud();
}
function frameworkCard(){const f=runtime.S.framework||{};return '<div class="c"><h3>Combat framework</h3><p class="mu">Define categories before commissioning roster items. Editing an existing framework resets all planned and completed characters and weapons after confirmation.</p>'+Object.entries(FRAME_FIELDS).map(([k,label])=>'<p><b>'+label+'</b>: '+esc((f[k]||[]).join(' · ')||'Not defined')+'</p>').join('')+'<button class="bt on" onclick="frameworkEditor()">'+(hasFramework(runtime.S)?'Edit framework':'Configure framework')+'</button><p>Characters: '+(frameworkReady(false)?'Ready':'Locked')+' · Weapons: '+(frameworkReady(true)?'Ready':'Locked')+'</p></div>';}
function rosterSpec(t) {
  const base = Object.hasOwn(RO, t) ? RO[t] : null, complexity = Number($('#rc')?.value);
  if (!base || ![0, 1, 2].includes(complexity)) return null;
  const features = FEATURES.filter((feature, index) => $('#rf' + index)?.checked);
  const snapshot = researchProductionQuote(runtime.S, t[1] === 'w' ? 'weapon' : 'character',
    base[2] + features.reduce((total, feature) => total + feature[1], 0) + complexity * base[2] * .5,
    base[3] + features.reduce((total, feature) => total + feature[2], 0) + complexity * base[3] * .5);
  return {
    cost: snapshot.cost, need: snapshot.need,
    appeal: features.reduce((total, feature) => total + feature[3], 0) + complexity * 4,
    features: features.map(feature => feature[0]), complexity,
    ...(runtime.S.ph === 3 ? { researchSnapshot: snapshot } : {})
  };
}
function rosterQuote(type) {
  const quote = rosterSpec(type);
  if (!quote) { $('#rq').textContent = 'Choose a valid production scope.'; return; }
  const affordable = runtime.S.cash >= quote.cost;
  $('#rq').innerHTML = '<h3>Commission summary</h3><div class="design-quote-metrics">' +
    '<div><span>Pay on commission</span><strong>' + $f(quote.cost) + '</strong></div>' +
    '<div><span>Production workload</span><strong>' + quote.need + ' pts</strong></div>' +
    '<div><span>Bonus appeal</span><strong>+' + quote.appeal + '</strong></div></div>' +
    '<p><b>' + (type[1] === 'w' ? 'Weapon function' : 'Character combat role') + ':</b> ' +
    esc($('#rr')?.value || 'Choose a role before commissioning') + '</p>' +
    '<p class="' + (affordable ? 'ok' : 'bad') + '">' +
    (affordable ? 'Affordable · cash after commission: ' + $f(runtime.S.cash - quote.cost) :
      'Insufficient cash · ' + $f(quote.cost - runtime.S.cash) + ' more needed') + '</p>' +
    (quote.researchSnapshot?.sources.length ? '<p class="ok">Research reduces this commission from ' +
      quote.researchSnapshot.baseNeed + ' to ' + quote.need + ' work points. This workload is saved when commissioned.</p>' : '') +
    '<p class="mu">Includes the selected complexity, optional features and baseline production approaches. This ' +
    (type[1] === 'w' ? 'weapon follows six' : 'character follows eight') + ' individual stages. Configure each stage when it becomes ready; enhanced approaches can add cost and workload.</p>';
}
function activeRosterDraft(type, token) {
  const state = runtime.S, session = rosterDraftSession;
  if (typeof type !== 'string' || !Object.hasOwn(RO, type) || !session || session.type !== type || session.state !== state ||
      session.framework !== state?.framework || !runtime.modalOpen || runtime.MB[0] !== session.submit ||
      (token !== undefined && String(token) !== session.token) || !state.g || state.ph < 1 ||
      !frameworkReady(type[1] === 'w') || !canDevelopLive(state, type[1] === 'w' ? 'weapon' : 'character')) return null;
  const form = $('#roster-draft');
  if (form?.dataset?.rosterType !== type || form.dataset.rosterSession !== session.token) return null;
  const find = id => typeof form.querySelector === 'function' ? form.querySelector('#' + id) : $('#' + id);
  const controls = {};
  for (const [field, id] of Object.entries(ROSTER_DRAFT_FIELDS)) {
    if (field === 'element' && type[1] === 'w') continue;
    const input = find(id);
    if (!input || typeof input.value !== 'string') return null;
    controls[field] = input;
  }
  controls.features = FEATURES.map((_, index) => find('rf' + index));
  if (controls.features.some(input => !input || typeof input.checked !== 'boolean') || !find('rq')) return null;
  const draft = Object.fromEntries(Object.entries(controls).filter(([field]) => field !== 'features')
    .map(([field, input]) => [field, field === 'complexity' ? Number(input.value) : input.value]));
  draft.features = controls.features.flatMap((input, index) => input.checked ? [index] : []);
  return { state, controls, draft };
}

function applyRosterDraftField(controls, field, value) {
  if (field === 'features') {
    if (!Array.isArray(value) || value.some(index => !Number.isInteger(index) || index < 0 || index >= FEATURES.length)) return false;
    controls.features.forEach((input, index) => { input.checked = value.includes(index); });
    return true;
  }
  if (/^feature:\d+$/.test(field)) {
    const index = Number(field.slice(8));
    if (!controls.features[index] || typeof value !== 'boolean') return false;
    controls.features[index].checked = value;
    return true;
  }
  if (!Object.hasOwn(ROSTER_DRAFT_FIELDS, field) || !controls[field] ||
      (field === 'complexity' ? ![0, 1, 2].includes(value) : typeof value !== 'string')) return false;
  controls[field].value = String(value);
  return true;
}

function refreshRandomizedRoster(type) {
  const error = $('#roster-commission-error');
  if (error) error.textContent = '';
  rosterQuote(type);
  return true;
}

function randomizeRosterField(type, field, token) {
  const active = activeRosterDraft(type, token);
  if (!active || typeof field !== 'string') return false;
  const value = generateRosterField(active.state, type, field, active.draft, rnd);
  if (value === null || !applyRosterDraftField(active.controls, field, value)) return false;
  return refreshRandomizedRoster(type);
}

function randomizeRoster(type, token) {
  const active = activeRosterDraft(type, token);
  if (!active) return false;
  const draft = generateRosterDraft(active.state, type, active.draft, rnd);
  if (!draft) return false;
  for (const field of Object.keys(ROSTER_DRAFT_FIELDS)) {
    if (field === 'element' && type[1] === 'w') continue;
    applyRosterDraftField(active.controls, field, draft[field]);
  }
  applyRosterDraftField(active.controls, 'features', draft.features);
  return refreshRandomizedRoster(type);
}

function addItem(type) {
  if (typeof type !== 'string' || !Object.hasOwn(RO, type) || !runtime.S.g || runtime.S.ph < 1) return;
  rosterDraftSession = null;
  const weapon = type[1] === 'w';
  if (!canDevelopLive(runtime.S, weapon ? 'weapon' : 'character')) {
    modal('Roster expansion research required', '<p>Complete <b>Roster expansion</b> in Training for 20 research points to develop new characters and weapons after launch. Existing production can still finish.</p>',
      [['Open Training', () => selectTrainingTab('research')], ['Close', () => {}]]);
    return;
  }
  if (!frameworkReady(weapon)) { frameworkEditor(); return; }
  const session = { state: runtime.S, framework: runtime.S.framework, type, token: String(++rosterDraftSequence), submit: null };
  session.submit = () => commission(type);
  rosterDraftSession = session;
  const randomButton = (field, label, text = '🎲 Random') => '<button type="button" class="bt roster-random-button" ' +
    'aria-label="Randomize ' + esc(label) + '" title="Randomize ' + esc(label) + '" onclick="randomizeRosterField(\'' + type +
    '\',\'' + field + '\',\'' + session.token + '\')">' + text + '</button>';
  const field = (key, label, control, helper = '', wide = false) => '<div class="config-field' + (wide ? ' config-field-wide' : '') +
    '"><div class="roster-field-heading"><label for="' + ROSTER_DRAFT_FIELDS[key] + '">' + label + '</label>' +
    randomButton(key, label.toLowerCase()) + '</div>' + control + (helper ? '<small>' + helper + '</small>' : '') + '</div>';
  const body = '<div id="roster-draft" class="config-form roster-draft" data-roster-type="' + type + '" data-roster-session="' + session.token +
    '"><p class="design-brief">Shape your ' + (weapon ? 'weapon' : 'character') +
    ', choose its production scope and review the commission before work begins.</p>' +
    '<div class="roster-random-toolbar"><div><b>Build a quick draft</b><p>Generate a complete design from your framework, then edit any detail and review its commission cost.</p></div>' +
    '<button type="button" class="bt on roster-random-all" title="Fill every field with an editable random design" onclick="randomizeRoster(\'' + type + '\',\'' + session.token + '\')">🎲 Randomize all</button></div>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Identity and concept</legend><div class="config-fields">' +
    field('name', 'Name', '<input id="rn" maxlength="40" value="' + esc(nm()) + '">') +
    field('style', 'Visual style', '<select id="rs">' + options(STYLES) + '</select>') +
    field('lore', weapon ? 'Concept / lore' : 'Concept / backstory', '<textarea id="rl" maxlength="300" rows="4"></textarea>',
      'Describe the idea behind this design in up to 300 characters.', true) +
    '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Combat profile</legend>' +
    '<p class="config-caption">' + (weapon ? 'Choose the weapon’s function and type.' : 'Choose an element, combat role and weapon type from your framework.') +
    '</p><div class="config-fields">' +
    field('role', weapon ? 'Weapon function' : 'Character combat role', '<select id="rr" onchange="rosterQuote(\'' + type + '\')">' +
    (weapon ? '' : '<option value="">Choose a combat role</option>') +
    options(weapon ? runtime.S.framework.functions : runtime.S.framework.roles) + '</select>',
      weapon ? '' : 'Choose the character’s job in combat from your framework. You can revise this choice while the concept stage is unfinished; completing that stage locks it for production.', !weapon) +
    (weapon ? '' : field('element', 'Element', '<select id="re">' + options(runtime.S.framework.elements) + '</select>')) +
    field('weaponType', 'Weapon type', '<select id="rt">' + options(runtime.S.framework.types) + '</select>') + '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> Production scope</legend>' +
    '<p class="config-caption">Base design: ' + $f(RO[type][2]) + ' · ' + RO[type][3] + ' work points.</p>' +
    '<div class="config-fields">' + field('complexity', 'Complexity',
      '<select id="rc" onchange="rosterQuote(\'' + type + '\')"><option value="0">Standard</option><option value="1">Advanced</option><option value="2">Flagship</option></select>',
      'Advanced adds 50% of the base cost and work, plus 4 appeal. Flagship adds 100% of the base cost and work, plus 8 appeal.', true) + '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">4</span> Optional features</legend>' +
    '<div class="roster-feature-heading"><p class="config-caption">Each feature adds its listed cost, work and appeal to the design.</p>' +
    randomButton('features', 'all optional features', '🎲 Random features') + '</div><div class="design-options">' +
    FEATURES.map((feature, index) => '<div class="roster-feature-option"><label class="design-option" for="rf' + index + '"><input type="checkbox" id="rf' + index +
      '" onchange="rosterQuote(\'' + type + '\')"><span class="design-option-body"><b>' + esc(feature[0]) +
      '</b><span class="design-resources">' + $f(feature[1]) + ' · +' + feature[2] + ' work points</span>' +
      '<span class="design-description">+' + feature[3] + ' bonus appeal</span></span></label>' +
      randomButton('feature:' + index, feature[0].toLowerCase()) + '</div>').join('') +
    '</div></fieldset><div id="rq" class="design-quote config-summary" aria-live="polite"></div>' +
    '<p id="roster-commission-error" class="bad" role="alert"></p></div>';
  modal('Design ' + RO[type][0], body, [['Commission', session.submit], ['Cancel', () => {
    if (rosterDraftSession === session) rosterDraftSession = null;
  }]], 'design-dialog config-dialog');
  rosterQuote(type);
}
function commission(t) {
  if (typeof t !== 'string' || !Object.hasOwn(RO, t) || !runtime.S.g || runtime.S.ph < 1) return false;
  if (!canDevelopLive(runtime.S, t[1] === 'w' ? 'weapon' : 'character')) {
    const message = $('#roster-commission-error');
    if (message) message.textContent = 'Complete Roster expansion research in Training before commissioning new live characters or weapons.';
    return false;
  }
  const weapon = t[1] === 'w', quote = rosterSpec(t);
  const name = $('#rn')?.value.trim(), element = weapon ? undefined : $('#re')?.value;
  const role = $('#rr')?.value, type = $('#rt')?.value, style = $('#rs')?.value;
  const lore = $('#rl')?.value.trim() || '';
  let error = '';
  if (!quote || !frameworkReady(weapon) || !runtime.S.framework.types.includes(type) ||
      !(weapon ? runtime.S.framework.functions : runtime.S.framework.roles).includes(role) ||
      (!weapon && !runtime.S.framework.elements.includes(element)) || !STYLES.includes(style)) {
    error = 'Choose valid categories, a visual style and a production scope.';
  } else if (!name || name.length > 40 || lore.length > 300 ||
      runtime.S.items.some(item => item.n.toLowerCase() === name.toLowerCase())) {
    error = 'Enter a unique name of up to 40 characters and keep concept notes within 300 characters.';
  } else if (runtime.S.cash < quote.cost) {
    error = 'The studio cannot afford this commission. Adjust its scope or optional features.';
  }
  if (error) {
    const message = $('#roster-commission-error');
    if (message) message.textContent = error;
    return false;
  }
  const item = {
    id: ++runtime.S.iid, t, r: RO[t][1], e: weapon ? '⚔️' : (ICONS[ELEMENTS.indexOf(element)] || '✦'),
    n: name, pw: 0, done: 0, element, role, type, style, lore, ...quote, productionCost: quote.cost
  };
  runtime.S.cash -= quote.cost;
  runtime.S.items.push(item);
  runtime.S.jobs[rosterJobKey(item.id)] = createRosterJob(item);
  runtime.S.jobs[rosterJobKey(item.id)].qualityManaged = true;
  if (runtime.S.ph === 3) {
    const job = runtime.S.jobs[rosterJobKey(item.id)];
    job.releaseManaged = true;
    job.researchSnapshot = { ...quote.researchSnapshot, sources: [...quote.researchSnapshot.sources] };
  }
  rosterDraftSession = null;
  R(); hud();
}

function rosterDetails(id) {
  const item = runtime.S.items.find(entry => entry.id === id);
  if (!item) return;
  const progress = rosterProgress(runtime.S, item);
  const job = runtime.S.jobs[rosterJobKey(id)] || (item.production?.stages ? {
    itemId: id, kind: item.t?.[1] === 'w' ? 'weapon' : 'character',
    need: progress.need, prog: progress.need, stages: item.production.stages
  } : null);
  const body = '<div class="config-form"><fieldset class="config-frame"><legend><span class="config-step">1</span> Identity and combat profile</legend>' +
    '<div class="roster-detail-grid"><p><span>Type</span><b>' + esc(RO[item.t]?.[0] || 'Roster item') + '</b></p>' +
    (item.t?.[1] === 'w' ? '' : '<p><span>Element</span><b>' + esc(item.element || 'Unspecified') + '</b></p>') +
    '<p><span>' + (item.t?.[1] === 'w' ? 'Weapon function' : 'Character combat role') + '</span><b>' + esc(item.role || 'Unspecified') + '</b></p>' +
    '<p><span>Weapon type</span><b>' + esc(item.type || 'Unspecified') + '</b></p>' +
    '<p><span>Visual style</span><b>' + esc(item.style || 'Unspecified') + '</b></p></div>' +
    '<p class="roster-concept">' + esc(item.lore || 'No concept notes.') + '</p>' +
    '<p class="mu">Features: ' + esc((item.features || []).join(' · ') || 'Standard production scope') + '</p></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Production overview</legend>' +
    '<div class="design-quote-metrics"><div><span>Item budget committed</span><strong>' +
    $f(item.productionCost ?? item.production?.cost ?? item.cost ?? RO[item.t]?.[2] ?? 0) + '</strong></div>' +
    '<div><span>Work completed</span><strong>' + Math.round(progress.prog * 100) / 100 + ' / ' + Math.round(progress.need * 100) / 100 + '</strong><small>Work points</small></div>' +
    '<div><span>Status</span><strong>' + (item.done ? 'Ready' : Math.floor(progress.percent) + '%') + '</strong>' +
    (item.done ? '<small>Power ' + esc(item.pw) + (item.production?.completedWeek ? ' · Finished week ' + esc(item.production.completedWeek) : '') + '</small>' : '') +
    '</div></div>' + bars(progress.percent, 100, 'roster-detail:' + id) +
    '<p class="mu">Specialists share their weekly work with all eligible projects. Approval and staffing are required for each stage.</p></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> Quality and player response</legend>' +
    rosterQualityPanel(item) + '</fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">4</span> ' + (item.done ? 'Production history' : 'Individual pipeline') + '</legend>' +
    (job ? stageView(job, rosterJobKey(id)) : '<p class="mu">This item was completed before individual production stages were introduced. Its original release remains ready for banners.</p>') +
    '</fieldset></div>';
  modal(esc(item.n), body, [['Close', () => {}]], 'design-dialog config-dialog');
}

function delItem(t) {
  if (!runtime.S.g || runtime.S.ph) return;
  const index = runtime.S.items.map(item => item.t).lastIndexOf(t);
  if (index < 0) return;
  const item = runtime.S.items[index];
  runtime.S.cash += item.productionCost ?? item.cost ?? RO[t][2];
  runtime.S.items.splice(index, 1);
  delete runtime.S.jobs[rosterJobKey(item.id)];
  R(); hud();
}

export { frameworkReady, frameworkEditor, loadFrameworkPackage, saveFramework, frameworkCard, rosterSpec, rosterQuote, randomizeRosterField, randomizeRoster, addItem, commission, rosterDetails, delItem };
