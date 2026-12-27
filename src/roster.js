import { canEditCommission } from './roster-commission-edit.js';
import { releasedRosterIndex } from './released-roster.js';
import { releasedProfile } from './released-profile.js';
import { bindPortraitPicker, portraitPicker } from './portrait-picker.js';
import { validPortrait, validWeaponArt, itemArt } from './gacha-art.js';
import { postProduction } from './production-phase.js';
import { canLinkCharacters, synergyLabel } from './character-synergy.js';
import { configureManagerLaunchStages, managerLaunchRosterStatus } from './department-automation.js';
import { projectCash } from './company-resources.js';
import { RO, ELEMENTS, ICONS, PACKAGES, FRAME_FIELDS, STYLES, FEATURES } from './config.js';
import { runtime, rnd } from './state.js';
import { $, esc, options, $f } from './utils.js';
import { createRosterJob, rosterJobKey, rosterProgress, currentRosterStage,
  canConfigureRoster, quoteRosterStage, approveRosterStage } from './roster-production.js';
import { resetRosterForFramework } from './roster-framework.js';
import { guidedStudio } from './tutorial-model.js';
import { MAX_FRAMEWORK_ENTRIES, validFrameworkEntries, normalizeFrameworkEntries, frameworkEntryOptions } from './roster-framework-entries.js';
import { ICON_FIELDS, defaultFrameworkIcon, frameworkIcon, frameworkIconLabel, buildFrameworkIconMap, applyLegacyFrameworkIcons } from './roster-framework-icons.js';
import { canDevelopLive, requiredResearch, RESEARCH, researchStatus } from './research.js';
import { rosterCreator, draftPortrait, detailOptions, extraLabel, bindRosterCreator, refreshCreatorPreview, creatorQuote } from './character-creator.js';
import { rosterProfilePlan } from './roster-profile-balance.js';
import { rosterRandom, rosterIdentity } from './manager-roster-blueprint.js';
import { managerHeadFor } from './organization-model.js';
import { pendingReleasePlan, canCommissionForRelease } from './release-planning.js';
import { recordFinance } from './finance-model.js';
import { selectCEOTab, selectLiveTab } from './navigation.js';
import { openReleaseResearch } from './training-ui.js';
import { CHARACTER_BANNER_TIERS, validCharacterBannerTier, characterBannerTierLabel,
  characterBannerTierBadge } from './character-banner-tier.js';
import { rosterQualityPanel } from './roster-production-ui.js';
import { generateRosterField, generateRosterDraft } from './roster-random.js';
import { ROSTER_DETAIL_OPTIONS, friendlyRosterFeature, rosterQuickOptions } from './roster-language.js';
import { ROSTER_PIPELINES } from './roster-catalog.js';
import { quoteRosterCommissionPlan, quoteRosterScope } from './roster-commission-plan.js';
import { rosterCommissionSection, characterCommissionSection, weaponCommissionSection, pairedWeaponCommissionSection,
  readRosterCommissionPlan, refreshRosterCommissionExplanations } from './roster-commission-ui.js';
import { signatureCharacters, signatureCharacter, compatibleSignatureTarget, signatureWeaponTarget, signatureWeaponForCharacter, detachSignatureWeapons } from './signature-weapons.js';
import { modal, mc, hud, R, bars, stageView } from './ui.js';
import { stageReconfigurationSummary } from './design-ui.js';

function frameworkReady(weapon){const f=runtime.S.framework;return !!f&& (weapon?['types','functions']:['elements','roles','types']).every(k=>Array.isArray(f[k])&&f[k].length);}
let frameworkEditSession = null;
let iconEditSession = null;
let rosterDraftSession = null;
let rosterDraftSequence = 0;
const ROSTER_DRAFT_FIELDS = { name: 'rn', style: 'rs', lore: 'rl', role: 'rr', element: 're', weaponType: 'rt', complexity: 'rc' };
const hasFramework = state => state.framework !== undefined && state.framework !== null;
const rosterSelectOptions = (values, selected) => {
  const options = [...new Set([...(Array.isArray(values) ? values : []),
    ...(typeof selected === 'string' && selected && !(values || []).includes(selected) ? [selected] : [])])];
  return options.map(value => '<option value="' + esc(value) + '"' +
    (value === selected ? ' selected' : '') + '>' + esc(value) + '</option>').join('');
};
// Only completed, published heroes may be used as a variant's starting point.
const releasedBaseCharacters = state => state?.ph === 3 ?
  (state.items || []).filter(item => item.t?.endsWith('c') && item.done && !item.releasePending) : [];
function suggestedVariantName(state, character) {
  const base = String(character.n || 'Hero').slice(0, 29);
  const candidates = [base + ' · Awakened', base + ' · Eclipse', base + ' · Alt',
    base.slice(0, 25) + ' · Variant'];
  return candidates.find(candidate => !state.items.some(item =>
    item.n.toLowerCase() === candidate.toLowerCase())) || (base.slice(0, 31) + ' · New');
}

function frameworkEditor() {
  const state = runtime.S;
  if (state.ph >= 2) return false;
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

// Keep the editor's chosen icons when category text is edited or a preset is loaded.
function collectFrameworkIcons() {
  const values = {};
  for (const kind of ICON_FIELDS) values[kind] = {};
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return values;
  for (const input of document.querySelectorAll('[data-framework-icon-kind]')) {
    const kind = input.dataset?.frameworkIconKind;
    const name = input.dataset?.frameworkIconName;
    if (ICON_FIELDS.includes(kind) && typeof name === 'string')
      Object.defineProperty(values[kind], name, { value: input.value, enumerable: true, configurable: true, writable: true });
  }
  return values;
}
function renderFrameworkIconRows(state, values, prefix = 'fw') {
  for (const kind of ICON_FIELDS) {
    const host = $('#'+prefix+'-icons-'+kind);
    if (!host) continue;
    const names = prefix === 'fw' ?
      [...new Set(($('#fw-'+kind)?.value || '').split(/[,\n]+/).map(v => v.trim()).filter(Boolean))] :
      (state.framework?.[kind] || []);
    host.innerHTML = names.map(name => {
      const saved = values?.[kind]?.[name] ?? state.framework?.icons?.[kind]?.[name];
      const icon = typeof saved === 'string' ? saved : defaultFrameworkIcon(kind,name);
      return '<label class="framework-icon-row"><span class="framework-icon-preview" aria-hidden="true">'+
        esc(icon || '✦')+'</span><span class="framework-icon-name">'+esc(name)+'</span>'+
        '<input type="text" class="framework-icon-input" maxlength="16" '+
        'data-framework-icon-kind="'+esc(kind)+'" data-framework-icon-name="'+esc(name)+'" '+
        'value="'+esc(icon)+'" aria-label="Icon for '+esc(name)+'" placeholder="✦" '+
        'oninput="previewFrameworkIcon(this)"></label>';
    }).join('') || '<small class="mu">Add categories to assign their icons.</small>';
  }
}
function previewFrameworkIcon(input) {
  if (input?.parentElement?.querySelector) {
    const preview = input.parentElement.querySelector('.framework-icon-preview');
    if (preview) preview.textContent = input.value || '✦';
  }
}
function refreshFrameworkIconRows() {
  const session = frameworkEditSession || iconEditSession;
  if (!session || runtime.S !== session.state) return false;
  const values = collectFrameworkIcons();
  const prefix = iconEditSession === session ? 'legacy' : 'fw';
  renderFrameworkIconRows(session.state, values, prefix);
  return true;
}
function iconFieldsMarkup(prefix = 'fw') {
  return '<div class="framework-icons" data-framework-icon-editor="'+prefix+'">'+
    ICON_FIELDS.map(kind => '<div class="framework-icon-group"><h4>'+esc(FRAME_FIELDS[kind])+
      ' icons</h4><div id="'+prefix+'-icons-'+kind+'" class="framework-icon-rows"></div></div>').join('')+
    '</div>';
}
// The optional Custom Framework entry builder is a draft until Save framework.
function frameworkCategoryValues(key) {
  return [...new Set(($('#fw-'+key)?.value || '').split(/[,\n]+/).map(x=>x.trim()).filter(Boolean))];
}
function frameworkEntrySelect(index, field, values, selected) {
  const list = values.map(value => '<option value="'+esc(value)+'"'+(value === selected ? ' selected' : '')+'>'+esc(value)+'</option>').join('');
  return '<label class="config-field"><span>'+esc(field === 'role' ? 'Combat role' : field === 'element' ? 'Element' : 'Weapon type')+'</span>'+
    '<select data-framework-entry-field="'+field+'" onchange="updateFrameworkEntry('+index+',\''+field+'\',this.value)">'+
    '<option value="">Choose '+esc(field)+'</option>'+list+'</select></label>';
}
function renderFrameworkEntries() {
  const session=frameworkEditSession;
  if (!session || session.state !== runtime.S) return false;
  const host=$('#framework-custom-entry-list');
  if (!host) return false;
  const categories={ roles:frameworkCategoryValues('roles'),elements:frameworkCategoryValues('elements'),types:frameworkCategoryValues('types') };
  host.innerHTML=session.entries.map((entry,index)=>{
    const character=entry.kind==='character';
    return '<div class="framework-entry-card" data-framework-entry="'+index+'">'+
      '<div class="framework-entry-heading"><strong>'+(character?'👤 Character':'⚔️ Weapon')+' '+(index+1)+'</strong>'+
      '<button type="button" class="bt" onclick="removeFrameworkEntry('+index+')">Remove</button></div>'+
      '<label class="config-field"><span>Entry name</span><input type="text" maxlength="40" value="'+esc(entry.name||'')+
      '" placeholder="'+(character?'Character archetype name':'Weapon archetype name')+'" '+
      'oninput="updateFrameworkEntry('+index+',\'name\',this.value)"></label>'+
      '<div class="config-fields">'+(character?
        frameworkEntrySelect(index,'role',categories.roles,entry.role)+
        frameworkEntrySelect(index,'element',categories.elements,entry.element):
        frameworkEntrySelect(index,'type',categories.types,entry.type))+
      '</div></div>';
  }).join('') || '<p class="mu">No entries yet. Add a character or weapon archetype below.</p>';
  return true;
}
function addFrameworkEntry(kind) {
  const session=frameworkEditSession;
  if (!session || runtime.S !== session.state || !['character','weapon'].includes(kind) ||
      session.entries.length >= MAX_FRAMEWORK_ENTRIES) return false;
  session.entries.push(kind==='character' ? {kind,name:'',role:'',element:''} : {kind,name:'',type:''});
  renderFrameworkEntries();
  return true;
}
function updateFrameworkEntry(index,field,value) {
  const session=frameworkEditSession,entry=session?.entries?.[index];
  if (!session || session.state !== runtime.S || !entry ||
      !['name',...(entry.kind==='character'?['role','element']:['type'])].includes(field) ||
      typeof value!=='string') return false;
  entry[field]=value;
  return true;
}
function removeFrameworkEntry(index) {
  const session=frameworkEditSession;
  if (!session || session.state!==runtime.S || !Number.isInteger(index) || index<0 ||
      index>=session.entries.length) return false;
  session.entries.splice(index,1);
  renderFrameworkEntries();
  return true;
}
function refreshFrameworkEntries() { return renderFrameworkEntries(); }
function openFrameworkEditor(state) {
  if (runtime.S !== state || state.ph >= 2) return false;
  const framework = state.framework || PACKAGES.custom;
  const session = { state, framework: state.framework,
    entries: normalizeFrameworkEntries(framework), save: null };
  session.save = () => saveFramework();
  frameworkEditSession = session;
  const frameworkNames = { elements: 'Elements (Fire, Ice, Lightning…)', roles: 'Hero jobs (Damage, Support, Healer…)', types: 'Weapon kinds (Sword, Bow…)', functions: 'Weapon effects (Damage, Healing, Support…)' };
  const field = (key, helper) => '<label class="config-field"><span>' + esc(frameworkNames[key]) + '</span>' +
    '<textarea id="fw-' + key + '" rows="4" maxlength="1200" ' +
    (ICON_FIELDS.includes(key) ? 'oninput="refreshFrameworkIconRows();refreshFrameworkEntries()" ' : '') + '>' +
    esc((framework[key] || []).join(', ')) + '</textarea><small>' + helper + '</small></label>';
  const body = '<div class="config-form"><p class="design-brief">Set the elements, team roles and weapons that characters can use in your game. Start with a preset or make your own.</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Choose a starting set</legend>' +
    '<div class="config-fields"><label class="config-field config-field-wide"><span>Package</span>' +
    '<select id="framework-package" onchange="loadFrameworkPackage(this.value)"><option value="">Choose a game-inspired preset</option>' +
    Object.entries(PACKAGES).map(([key, preset]) => '<option value="' + key + '">' + esc(preset.label) + '</option>').join('') +
    '</select><small>Loading a package fills the lists below. You can edit every category before saving.</small></label></div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Decide how heroes fight</legend>' +
    '<div class="config-fields">' +
    field('elements', 'One element name per line, or separate names with commas.') +
    field('roles', 'One combat role per line, or separate roles with commas.') + '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> Choose weapons and their effects</legend>' +
    '<div class="config-fields">' +
    field('types', 'These types appear in both character and weapon creation.') +
    field('functions', 'Define what a weapon does, such as damage, support or healing.') + '</div></fieldset>' +
    '<fieldset class="config-frame framework-entry-builder"><legend><span class="config-step">4</span> Custom character &amp; weapon entries</legend>' +
    '<p class="config-caption">Optional: add character archetypes with a combat role and element, or weapon archetypes with a weapon type. Define the categories above first. These are reusable templates, not commissioned roster members.</p>' +
    '<div id="framework-custom-entry-list" class="framework-entry-list"></div>' +
    '<div class="workspace-actions"><button type="button" class="bt on" onclick="addFrameworkEntry(\'character\')">+ Add character</button>' +
    '<button type="button" class="bt" onclick="addFrameworkEntry(\'weapon\')">+ Add weapon</button></div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">5</span> Give categories icons (optional)</legend>' +
    '<p class="config-caption">Choose an emoji or symbol for each element, combat role and weapon type. These icons are cosmetic and do not affect stats.</p>' +
    iconFieldsMarkup() + '</fieldset>' +
    '<p class="config-caption">Each list supports up to 30 categories, with 40 characters per name.</p>' +
    '<p id="framework-error" class="bad" role="alert"></p></div>';
  modal('Combat framework', body, [['Save framework', session.save], ['Cancel', () => {
    if (frameworkEditSession === session) frameworkEditSession = null;
  }]], 'design-dialog config-dialog');
  renderFrameworkIconRows(state, framework.icons, 'fw');
  renderFrameworkEntries();
}
function loadFrameworkPackage(key) {
  if (!Object.hasOwn(PACKAGES, key)) return;
  for (const field of Object.keys(FRAME_FIELDS)) {
    const input = $('#fw-' + field);
    if (input) input.value = PACKAGES[key][field].join(', ');
  }
  if (frameworkEditSession?.state === runtime.S) frameworkEditSession.entries = [];
  renderFrameworkIconRows(runtime.S, {}, 'fw');
  renderFrameworkEntries();
}
function saveFramework() {
  const state = runtime.S, session = frameworkEditSession;
  if (state.ph >= 2) return false;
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
    if (guidedStudio(state) && !framework[key].length) {
      const error = $('#framework-error');
      const category = { elements:'element', roles:'combat role', types:'weapon type', functions:'weapon effect' };
      if (error) error.textContent = 'Add at least one ' + category[key] + '.';
      return false;
    }
    if (framework[key].length > 30 || framework[key].some(value => value.length > 40)) {
      const error = $('#framework-error');
      if (error) error.textContent = 'Maximum 30 categories per list, with 40 characters per name.';
      return false;
    }
  }
  framework.entries = (session?.entries || []).map(entry => ({...entry, name:entry.name?.trim() || ''}));
  if (!validFrameworkEntries(framework)) {
    const error=$('#framework-error');
    if (error) error.textContent = 'Each character entry needs a name, role and element; each weapon entry needs a name and type. Names must be unique within their kind.';
    return false;
  }
  framework.icons = buildFrameworkIconMap(framework, collectFrameworkIcons());
  if (!framework.icons) {
    const error = $('#framework-error');
    if (error) error.textContent = 'Each icon must be at most 16 characters and cannot contain control characters.';
    return false;
  }
  framework.iconEditUsed = true;
  state.framework = framework;
  frameworkEditSession = null;
  if (state.executivePlanning?.launch) delete state.executivePlanning.launch.awaitingFramework;
  configureManagerLaunchStages(state,'development');
  R(); hud();
}
function editLegacyFrameworkIcons() {
  const state = runtime.S, framework = state?.framework;
  if (!framework || framework.iconEditUsed !== false) return false;
  const session = { state, framework, save: null };
  session.save = () => saveLegacyFrameworkIcons();
  iconEditSession = session;
  const body = '<div class="config-form"><p class="design-brief">One-time icon update for an existing save. Only the visual icons can change; category names, roster members, banners and finances stay untouched.</p>' +
    iconFieldsMarkup('legacy') +
    '<p class="config-caption">Save to permanently use this one-time icon edit. Cancel without using it.</p>' +
    '<p id="framework-error" class="bad" role="alert"></p></div>';
  modal('Edit roster category icons · one time',body,[['Save icons',session.save],
    ['Cancel',() => { if (iconEditSession === session) iconEditSession = null; }]],'design-dialog config-dialog');
  renderFrameworkIconRows(state, framework.icons, 'legacy');
  return true;
}
function saveLegacyFrameworkIcons() {
  const state = runtime.S, session = iconEditSession;
  if (!session || session.state !== state || session.framework !== state.framework ||
      state.framework?.iconEditUsed !== false || runtime.MB[0] !== session.save) return false;
  if (!applyLegacyFrameworkIcons(state, collectFrameworkIcons())) {
    const error = $('#framework-error');
    if (error) error.textContent = 'Each icon must be at most 16 characters and cannot contain control characters.';
    return false;
  }
  iconEditSession = null;
  R(); hud();
  return true;
}
function managerRosterSummary(state) {
  const order=managerLaunchRosterStatus(state);
  if (!order) return '';
  const {goal,missing,cost,ready,remaining}=order;
  const short=remaining<cost;
  const note=!missing.length ? 'All targets commissioned.' : !ready ?
    'Save a complete framework to queue production.' : short ?
    'Order on hold. '+$f(cost-remaining)+' more needed in the project budget or available cash.' :
    state.ph===0 ? 'Queued when production starts.' : 'The manager will retry when you resume.';
  return '<div class="framework-summary-field" data-launch-roster-manager><b>Development manager · Launch roster</b>'+
    '<span>5★ '+goal['5c']+' characters · '+goal['5w']+' weapons &nbsp; / &nbsp; 4★ '+
    goal['4c']+' characters · '+goal['4w']+' weapons</span>'+
    '<span class="'+(short?'bad':'mu')+'" role="status">'+
    (missing.length ? missing.length+' remaining · '+$f(cost)+' · ' : '')+note+'</span></div>';
}
function frameworkCard() {
  const state = runtime.S, f = state.framework || {}, locked = state.ph >= 2;
  const iconRows = (kind, names) => (names || []).map(name =>
    '<span class="framework-category-chip"><span aria-hidden="true">'+esc(frameworkIcon(f,kind,name))+
    '</span>'+esc(name)+'</span>').join('');
  const fields = Object.entries(FRAME_FIELDS).map(([kind,label]) =>
    '<div class="framework-summary-field"><b>'+esc(label)+'</b><div class="framework-category-list">'+
    (ICON_FIELDS.includes(kind) ? iconRows(kind,f[kind]) : esc((f[kind] || []).join(' · '))) +
    (!(f[kind] || []).length ? '<span class="mu">Not defined</span>' : '')+'</div></div>').join('');
  const legacyEdit = hasFramework(state) && f.iconEditUsed === false;
  const entries = frameworkEntryOptions(f,'character').map(entry =>
    '<span class="framework-category-chip">👤 '+esc(entry.name)+' · '+
      esc(entry.role)+' / '+esc(entry.element)+'</span>').concat(
    frameworkEntryOptions(f,'weapon').map(entry =>
      '<span class="framework-category-chip">⚔️ '+esc(entry.name)+' · '+esc(entry.type)+'</span>'));
  return '<div class="c framework-card"><h3>Combat framework</h3><p class="mu">'+
    (locked ? 'Framework categories locked after production.' :
      'Configure the elements, combat roles, weapon types and their icons.')+'</p>'+
    fields +
    (entries.length ? '<div class="framework-summary-field"><b>Custom entries</b><div class="framework-category-list">'+entries.join('')+'</div></div>' : '') +
    managerRosterSummary(state) +
    (legacyEdit ? '<button class="bt on" onclick="editLegacyFrameworkIcons()">Edit category icons · one time</button>' : '') +
    (locked ? '<span class="research-status">Categories locked</span>' :
      '<button class="bt'+(legacyEdit ? '' : ' on')+'" onclick="frameworkEditor()">'+
      (hasFramework(state) ? 'Reset & edit framework' : 'Configure framework')+'</button>')+
    '<p>Characters: '+(frameworkReady(false)?'Ready':'Locked')+
    ' · Weapons: '+(frameworkReady(true)?'Ready':'Locked')+'</p></div>';
}
function rosterSpec(t) {
  return quoteRosterScope(runtime.S,t, Number($('#rc')?.value),
    FEATURES.flatMap((feature, index) => $('#rf' + index)?.checked ? [index] : []));
}
function proposedSignatureName(type, heroName) {
  const session = rosterDraftSession;
  const hero = String(heroName || 'Hero').trim();
  // Keep a personal dedication for hand-named 4★ heroes when it is available.
  if (type === '4w' && hero !== session?.generatedName) {
    const oath = hero.slice(0, 33) + "'s Oath";
    if (!runtime.S.items.some(item => item.n.toLowerCase() === oath.toLowerCase())) return oath;
  }
  // Quotes are recalculated on every edit. Roll once and keep the reviewed name.
  if (!session) return '';
  if (!session.signatureName || session.signatureName.toLowerCase() === hero.toLowerCase())
    session.signatureName = generateRosterField(runtime.S, type, 'name', { name: hero },
      rosterRandom(runtime.S,session.plan,type,runtime.S.iid+2));
  return session.signatureName;
}
function pairedSignatureDraft(heroType, heroName) {
  if (heroType?.[1] !== 'c' || !$('#r-add-signature')?.checked) return null;
  const type = heroType[0] + 'w';
  const quote = quoteRosterScope(runtime.S,type, Number($('#r-hero-weapon-complexity')?.value),
    FEATURES.flatMap((feature, index) => $('#r-hero-weapon-rf' + index)?.checked ? [index] : []));
  const name = $('#r-hero-weapon-name')?.value.trim() || proposedSignatureName(type, heroName);
  const role = $('#r-hero-weapon-function')?.value;
  const style = $('#r-hero-weapon-style')?.value;
  const lore = $('#r-hero-weapon-lore')?.value.trim() || '';
  const weaponType = $('#rt')?.value;
  const choices = readRosterCommissionPlan('weapon', 'paired');
  const plan = quote && choices ? quoteRosterCommissionPlan({
    t: type, id: runtime.S.iid + 2, n: name, role, need: quote.need
  }, choices, runtime.S) : null;
  return { t: type, name, role, type: weaponType, style, lore, quote, plan,
    total: quote && plan ? quote.cost + plan.extraCost : 0 };
}
function selectedCharacterBannerTier() {
  // Radio tags are native, keyboard-accessible and always single-select.
  // Keep Standard as the default for older direct-commission/test flows.
  return $('input[name=r-banner-tier]:checked')?.value ?? 'standard';
}
function selectedWeaponBannerTier() {
  // Standalone premium weapons can be explicitly marked for limited banners.
  // Old saves and direct commissions default to Standard.
  return $('input[name=r-weapon-tier]:checked')?.value ?? 'standard';
}
function rosterQuote(type) {
  if (rosterDraftSession?.edit && rosterDraftSession.type === type)
    return rosterReconfigurationQuote();
  const quote = rosterSpec(type);
  const panel = $('#rq');
  if (!panel) return;
  if (!quote) { panel.textContent = 'Choose a level of detail to see the cost.'; return; }
  const weapon = type[1] === 'w', planKind = weapon ? 'weapon' : 'character';
  const choices = readRosterCommissionPlan(planKind, planKind);
  const plan = choices ? quoteRosterCommissionPlan({
    t: type, id: runtime.S.iid + 1, n: $('#rn')?.value || '', role: $('#rr')?.value,
    need: quote.need
  }, choices, runtime.S) : null;
  if (choices) refreshRosterCommissionExplanations(planKind, planKind);
  if (rosterDraftSession?.suggestion) refreshCreatorPreview(rosterDraftSession);
  const companion = !weapon ? pairedSignatureDraft(type, $('#rn')?.value) : null;
  if (companion?.plan) refreshRosterCommissionExplanations('weapon', 'paired');
  const baseAndStages = quote.cost + (plan?.extraCost || 0);
  const fullCost = baseAndStages + (companion?.total || 0);
  const valid = (!choices || !!plan) && (!companion || !!companion.plan);
  const affordable = valid && projectCash(runtime.S) >= fullCost;
  const signature = weapon && !!$('#r-signature-toggle')?.checked;
  const character = signature ? compatibleSignatureTarget(runtime.S,
    Number($('#r-signature-character')?.value),$('#rt')?.value) : null;
  const tag=weapon?selectedWeaponBannerTier():null;
  const tier=weapon?(tag==='limited'?'Limited':'Standard'):
    characterBannerTierLabel({t:type,bannerTier:selectedCharacterBannerTier()});
  let signatureNote = signature ? (character ?
    '<small>Signature weapon for '+esc(character.n)+'</small>' :
    '<small class="bad">Choose a compatible hero.</small>') :
    '';
  if (tag==='limited' && type==='4w')
    signatureNote+='<small>Only Limited 5★ weapons can headline a weapon banner.</small>';
  if (tag==='limited' && type==='5w' && rosterDraftSession?.plan?.limitedRosterPolicy===1 &&
      !(character?.t==='5c' && ['limited','special'].includes(character.bannerTier)))
    signatureNote+='<small>Pair with a Limited or Special 5★ hero to include this weapon in the update.</small>';
  panel.innerHTML = creatorQuote({quote,plan,companion,fullCost,affordable,valid,
    cash:projectCash(runtime.S),tier,weapon,signatureNote});
  const submit = $('#md .modal-actions button');
  if (submit) submit.textContent = (weapon?'Create weapon':companion?'Create pair':'Create hero')+' · '+$f(fullCost);

}

function rosterReconfigurationQuote(clearError = true) {
  const session = rosterDraftSession, edit = session?.edit;
  if (!edit || session.state !== runtime.S || !runtime.S?.g ||
      runtime.MB[0] !== session.submit) return false;
  const state = runtime.S, job = state.jobs?.[rosterJobKey(edit.itemId)];
  const item = state.items?.find(entry => entry.id === edit.itemId);
  const panel = $('#rq'), submit = $('#md .modal-actions button');
  if (!panel || !item || !job || job !== edit.job || item !== edit.item ||
      !canConfigureRoster(state, item.id, edit.index) ||
      currentRosterStage(job)?.index !== edit.index) {
    if (submit) submit.disabled = true;
    if (panel) panel.textContent = 'This production step is no longer available. Close and reopen the roster.';
    return false;
  }
  const kind = item.t[1] === 'w' ? 'weapon' : 'character';
  const selection = readRosterCommissionPlan(kind, kind)?.[edit.index];
  const role = kind === 'character' && edit.index === 0 ? $('#rr')?.value : undefined;
  const quote = selection ? quoteRosterStage(state, item.id, edit.index,
    selection.optionId, selection.priorityId, role) : null;
  if (clearError && $('#roster-commission-error')) $('#roster-commission-error').textContent = '';
  if (!quote) {
    panel.textContent = 'Choose a valid production approach and combat role.';
    if (submit) submit.disabled = true;
    return false;
  }
  const stage = job.stages[edit.index], noChange = quote.revision && !quote.changed;
  const price = noChange ? 0 : quote.cost;
  const affordable = projectCash(state) >= price;
  panel.innerHTML = '<h3>Review changes</h3>' +
    '<p><b>' + esc(stage.name) + '</b> · Step ' + (edit.index + 1) + ' of ' + job.stages.length +
      ' · ' + (stage.approved ? 'Already approved' : 'Awaiting approval') + '</p>' +
    '<div class="design-quote-metrics"><div><span>Additional cost</span><strong>' +
      $f(price) + '</strong></div><div><span>Remaining work</span><strong>' +
      (Math.round(quote.remainingNeed * 100) / 100) + ' pts</strong></div>' +
      '<div><span>Current committed budget</span><strong>' +
      $f(item.productionCost ?? item.cost ?? 0) + '</strong></div></div>' +
    (kind === 'character' ? '<p class="mu">Combat role: ' +
      esc(quote.characterRole || item.role || 'Unspecified') + '</p>' : '') +
    stageReconfigurationSummary(quote) +
    (noChange ? '<p class="mu">Select a different approach, priority' +
      (kind === 'character' && edit.index === 0 ? ' or combat role' : '') +
      ' to save a revision.</p>' : '') +
    (!affordable ? '<p class="bad">Need ' + $f(price - projectCash(state)) +
      ' more to approve this change.</p>' :
      '<p class="ok">Available after this change: ' + $f(projectCash(state) - price) + '</p>') +
    '<p class="mu">Other stages and the original character or weapon details remain unchanged.</p>';
  if (submit) {
    submit.disabled = noChange || !affordable;
    submit.textContent = stage.approved ? 'Apply reconfiguration' : 'Approve stage';
  }
  return !noChange && affordable;
}
function applyRosterReconfiguration(itemId, index) {
  const session = rosterDraftSession, state = runtime.S, edit = session?.edit;
  if (!edit || edit.itemId !== itemId || edit.index !== index ||
      session.state !== state || runtime.MB[0] !== session.submit ||
      edit.item !== state.items?.find(item => item.id === itemId) ||
      edit.job !== state.jobs?.[rosterJobKey(itemId)] ||
      !canConfigureRoster(state, itemId, index) ||
      currentRosterStage(edit.job)?.index !== index ||
      $('#roster-draft')?.dataset?.rosterSession !== session.token) return false;
  const kind = edit.item.t[1] === 'w' ? 'weapon' : 'character';
  const choice = readRosterCommissionPlan(kind, kind)?.[index];
  const role = kind === 'character' && index === 0 ? $('#rr')?.value : undefined;
  const result = choice ? approveRosterStage(state, itemId, index,
    choice.optionId, choice.priorityId, role) :
    { ok: false, error: 'Choose the current development stage choices.' };
  if (!result.ok) {
    const error = $('#roster-commission-error');
    if (error) error.textContent = result.error || 'Could not apply this reconfiguration.';
    rosterReconfigurationQuote(false);
    return false;
  }
  rosterDraftSession = null;
  R(); hud();
  return true;
}
function reconfigureRosterItem(id, index) {
  const state = runtime.S, item = state?.items?.find(entry => entry.id === id);
  const job = state?.jobs?.[rosterJobKey(id)];
  if (!item || !job || !canConfigureRoster(state, id, index) ||
      currentRosterStage(job)?.index !== index) return false;
  addItem(item.t, { item, job, index, itemId: id });
  return !!rosterDraftSession?.edit && rosterDraftSession.edit.itemId === id;
}

function refreshRosterCommissionPlan() {
  const session = rosterDraftSession;
  if (session?.edit) {
    const kind = session.type[1] === 'w' ? 'weapon' : 'character';
    if (!session.state || session.state !== runtime.S) return false;
    refreshRosterCommissionExplanations(kind, kind, true);
    return rosterReconfigurationQuote();
  }
  const type = ['5c', '4c', '5w', '4w'].find(type => activeRosterDraft(type));
  if (!type) return false;
  const kind = type[1] === 'w' ? 'weapon' : 'character';
  const valid = refreshRosterCommissionExplanations(kind, kind);
  const paired = kind === 'character' && $('#r-add-signature')?.checked ?
    refreshRosterCommissionExplanations('weapon', 'paired') : true;
  rosterQuote(type);
  return valid && paired;
}
function refreshCharacterCommissionPlan() {
  if (rosterDraftSession?.edit && rosterDraftSession.type[1] === 'c')
    return refreshRosterCommissionPlan();
  return (activeRosterDraft('5c') || activeRosterDraft('4c')) ?
    refreshRosterCommissionPlan() : false;
}
function applyRosterCommissionPreset(key, preset) {
  if (!['character', 'weapon', 'paired'].includes(key) ||
      !['balanced', 'quality', 'collector', 'fast'].includes(preset)) return false;
  if (rosterDraftSession?.edit) return false;
  const type = ['5c', '4c', '5w', '4w'].find(t => activeRosterDraft(t));
  if (!type || (key === 'weapon' ? type[1] !== 'w' : type[1] !== 'c') ||
      (key === 'paired' && !$('#r-add-signature')?.checked)) return false;
  const kind = key === 'character' ? 'character' : 'weapon';
  const prefix = key === 'character' ? 'roster' : key === 'weapon' ? 'roster-weapon' : 'roster-paired';
  const changes = [];
  for (const [index, stage] of ROSTER_PIPELINES[kind].entries()) {
    const optField = $('#' + prefix + '-plan-option-' + index);
    const priorityField = $('#' + prefix + '-plan-priority-' + index);
    if (!optField || !priorityField) return false;
    const { featured } = rosterQuickOptions(stage.options);
    const option = preset === 'quality' ? featured[1] :
      preset === 'collector' ? featured[2] :
      preset === 'fast' ?
        [...stage.options].sort((a, b) => a.work - b.work || a.cost - b.cost)[0] :
        stage.options[0];
    const priorityId = preset === 'quality' ? 'quality-focus' :
      preset === 'collector' ? 'collector-focus' :
      preset === 'fast' ? 'fast-delivery' : 'balanced';
    changes.push({ optField, priorityField, optionId: option.id, priorityId });
  }
  for (const entry of changes) {
    entry.optField.value = entry.optionId;
    entry.priorityField.value = entry.priorityId;
  }
  const valid = refreshRosterCommissionPlan();
  const selector = $('#' + prefix + '-plan-preset');
  if (selector) selector.value = preset;
  return valid;
}
function toggleHeroSignature(type) {
  if (type?.[1] !== 'c' || !activeRosterDraft(type)) return false;
  const checkbox = $('#r-add-signature'), details = $('#r-hero-signature-details');
  if (!checkbox || !details || checkbox.disabled) return false;
  details.hidden = !checkbox.checked;
  const submit = $('#md .modal-actions button');
  if (submit) submit.textContent = checkbox.checked ?
    'Commission hero + signature weapon' : 'Create hero';
  rosterQuote(type);
  return true;
}
function activeRosterDraft(type, token) {
  const state = runtime.S, session = rosterDraftSession;
  if (session?.edit) return null;
  if (typeof type !== 'string' || !Object.hasOwn(RO, type) || !session || session.type !== type || session.state !== state ||
      session.framework !== state?.framework || !runtime.modalOpen || runtime.MB[0] !== session.submit ||
      (token !== undefined && String(token) !== session.token) || !state.g || state.ph < 1 ||
      !canCommissionForRelease(state) || !frameworkReady(type[1] === 'w') || !canDevelopLive(state, type[1] === 'w' ? 'weapon' : 'character')) return null;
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

function rememberGeneratedName(name) {
  rosterDraftSession.generatedName = name;
  rosterDraftSession.signatureName = null;
}

function randomizeRosterField(type, field, token) {
  const active = activeRosterDraft(type, token);
  if (!active || typeof field !== 'string') return false;
  if (field==='weaponType' && active.controls.weaponType.disabled) return false;
  const value = generateRosterField(active.state, type, field, active.draft, rnd);
  if (value === null || !applyRosterDraftField(active.controls, field, value)) return false;
  if (field === 'name') rememberGeneratedName(value);
  if (field==='role' && type.endsWith('w')) active.controls.role.dataset.manual='true';
  return refreshRandomizedRoster(type);
}

function applyRosterPick(type, token) {
  const active = activeRosterDraft(type, token);
  const profile = rosterDraftSession?.suggestion?.profile;
  if (!active || !profile) return false;
  active.controls.role.value = profile.role;
  if (active.controls.element) active.controls.element.value = profile.element;
  else delete active.controls.role.dataset.manual;
  active.controls.weaponType.value = profile.type;
  return refreshRandomizedRoster(type);
}

const applyCharacterPick = (type,token) => type?.[1]==='c' && applyRosterPick(type,token);
const applyWeaponPick = (type,token) => type?.[1]==='w' && applyRosterPick(type,token);

function randomizeRoster(type, token) {
  const active = activeRosterDraft(type, token);
  if (!active) return false;
  const suggestion=rosterDraftSession.suggestion;
  const profile=suggestion.signatureHero && active.controls.role.dataset.manual ?
    {...suggestion.profile,role:active.draft.role}:suggestion.profile;
  const draft = generateRosterDraft(active.state, type, active.draft, rnd, profile);
  if (!draft) return false;
  if (type.endsWith('w') && !suggestion.signatureHero) delete active.controls.role.dataset.manual;
  for (const field of Object.keys(ROSTER_DRAFT_FIELDS)) {
    if (field === 'element' && type[1] === 'w') continue;
    applyRosterDraftField(active.controls, field, draft[field]);
  }
  applyRosterDraftField(active.controls, 'features', draft.features);
  rememberGeneratedName(draft.name);
  return refreshRandomizedRoster(type);
}

function toggleRosterSignature(type) {
  if (type?.[1] !== 'w' || !activeRosterDraft(type)) return false;
  const toggle = $('#r-signature-toggle'), area = $('#r-signature-choice');
  if (!toggle || !area) return false;
  area.hidden = !toggle.checked;
  return chooseRosterSignature(type);
}
function chooseRosterSignature(type) {
  if (type?.[1] !== 'w' || !activeRosterDraft(type)) return false;
  const session=rosterDraftSession;
  const hero=$('#r-signature-toggle')?.checked ?
    signatureCharacter(runtime.S,Number($('#r-signature-character')?.value)):null;
  session.suggestion=hero ? rosterProfilePlan(runtime.S,type,{
    planId:session.plan.id||undefined,signatureHero:hero
  }) : session.baseSuggestion;
  if (hero?.type && runtime.S.framework.types.includes(hero.type)) {
    $('#rt').value=hero.type;
    if (!$('#rr').dataset.manual) $('#rr').value=session.suggestion.profile.role;
  }
  return refreshRandomizedRoster(type);
}
function chooseCharacterBase(type, token) {
  if (type?.[1] !== 'c' || !activeRosterDraft(type, token) ||
      !$('#r-character-origin-variant')?.checked) return false;
  const character = releasedBaseCharacters(runtime.S).find(item =>
    item.id === Number($('#r-variant-base')?.value));
  if (!character) return false;
  const fields = { rn: suggestedVariantName(runtime.S, character), rs: character.style,
    rr: character.role, re: character.element, rt: character.type,
    rl: ('Alternative version of ' + character.n + '. ' + (character.lore || '')).slice(0, 300) };
  const allowed = { rs: STYLES, rr: runtime.S.framework.roles, re: runtime.S.framework.elements,
    rt: runtime.S.framework.types };
  for (const [id, value] of Object.entries(fields)) {
    const field = $('#' + id);
    if (!field || value == null || allowed[id] && !allowed[id].includes(value)) continue;
    field.value = value;
  }
  rosterQuote(type);
  return true;
}
function setCharacterOrigin(type, origin, token) {
  const active=activeRosterDraft(type,token);
  if (type?.[1] !== 'c' || !active ||
      !['original', 'variant'].includes(origin)) return false;
  const variant = origin === 'variant';
  if (variant && !releasedBaseCharacters(runtime.S).length) return false;
  const originalRadio = $('#r-character-origin-original'), variantRadio = $('#r-character-origin-variant');
  if (!originalRadio || !variantRadio) return false;
  originalRadio.checked = !variant; variantRadio.checked = variant;
  const target = $('#roster-variant-choice');
  if (target) target.hidden = !variant;
  if (variant) {
    rosterDraftSession.originalDraft=active.draft;
    return chooseCharacterBase(type, token);
  }
  if (rosterDraftSession.originalDraft) {
    for (const key of ['name','role','element','weaponType','style','lore'])
      applyRosterDraftField(active.controls,key,rosterDraftSession.originalDraft[key]);
    rosterDraftSession.originalDraft=null;
  }
  return refreshRandomizedRoster(type);
}
function chooseRosterFrameworkEntry(type, token) {
  const session=activeRosterDraft(type,token);
  if (!session || !runtime.S?.framework) return false;
  const weapon=type.endsWith('w');
  const indexValue=$('#roster-framework-entry')?.value;
  if (indexValue==='' || indexValue==null) return true;
  const index=Number(indexValue),entries=frameworkEntryOptions(runtime.S.framework,weapon?'weapon':'character');
  if (!Number.isInteger(index) || !entries[index]) return false;
  const entry=entries[index];
  const name=$('#rn'),role=$('#rr'),element=$('#re'),weaponType=$('#rt');
  if (name) name.value=entry.name;
  if (weapon && weaponType && !weaponType.disabled && runtime.S.framework.types.includes(entry.type)) weaponType.value=entry.type;
  if (!weapon) {
    if (role && runtime.S.framework.roles.includes(entry.role)) role.value=entry.role;
    if (element && runtime.S.framework.elements.includes(entry.element)) element.value=entry.element;
  }
  rosterQuote(type);
  return true;
}
function addItem(type, editing = null, gapFields = null) {
  if (typeof type !== 'string' || !Object.hasOwn(RO, type) || !runtime.S.g || runtime.S.ph < 1) return;
  const isEditing = !!editing;
  if (isEditing && (editing.item?.t !== type ||
      editing.item !== runtime.S.items?.find(item => item.id === editing.itemId) ||
      editing.job !== runtime.S.jobs?.[rosterJobKey(editing.itemId)] ||
      !canConfigureRoster(runtime.S, editing.itemId, editing.index) ||
      currentRosterStage(editing.job)?.index !== editing.index)) return;
  rosterDraftSession = null;
  if (!isEditing && postProduction(runtime.S)) return false;
  if (!isEditing && !canCommissionForRelease(runtime.S)) {
    const plan=pendingReleasePlan(runtime.S);
    modal('Roster unavailable', plan ? '<p>Review your plan before commissioning roster members.</p>' :
      '<p>Create an update before commissioning characters or weapons.</p>',
      [plan ? ['Review plan', () => selectLiveTab('releases')] :
        ['Open CEO Office', () => selectCEOTab('overview')], ['Close', () => {}]]);
    return;
  }
  const weapon = type[1] === 'w';
  if (!isEditing && !canDevelopLive(runtime.S, weapon ? 'weapon' : 'character')) {
    const topic = RESEARCH.find(entry => entry.id === requiredResearch('roster'));
    const cost = topic ? researchStatus(runtime.S,topic.id).cost : 20;
    modal('Roster expansion · '+cost+' RP', '<p>Research this to commission new characters and weapons.</p>',
      [['View research', () => openReleaseResearch('roster-expansion')], ['Close', () => {}]]);
    return;
  }
  const signatures=canDevelopLive(runtime.S,'signature');
  if (!isEditing && type==='5c' && !signatures) {
    modal('Signature weapons','<p>Research Signature weapons to commission a 5★ character and weapon pair.</p>',
      [['View research', () => openReleaseResearch('signature-weapons')], ['Close', () => {}]]);
    return;
  }
  if (!isEditing && !frameworkReady(weapon)) { frameworkEditor(); return; }
  const item = editing?.item || null, scopeLocked = isEditing ? ' disabled' : '';
  const roleLocked = isEditing && (weapon || editing.index !== 0) ? ' disabled' : '';
  const selections = (values, saved) => isEditing ? rosterSelectOptions(values, saved) : options(values);
  const session = { state: runtime.S, framework: runtime.S.framework, type,
    edit: editing, token: String(++rosterDraftSequence), submit: null };
  session.submit = isEditing ? () => applyRosterReconfiguration(editing.itemId, editing.index) :
    () => commission(type);
  rosterDraftSession = session;
  if (!isEditing) {
    session.plan = (runtime.S.ph===3 && pendingReleasePlan(runtime.S)) || {id:0};
    session.manager = managerHeadFor(runtime.S,'development')?.employee?.name;
    session.suggestion = rosterProfilePlan(runtime.S,type,{planId:session.plan.id || undefined});
    if (!session.suggestion) { frameworkEditor(); return; }
    if (gapFields) {
      // Apply only valid fields to this editable draft. The usual planner
      // supplies the rest and the normal submit path still checks every rule.
      for (const {field,rows} of session.suggestion.fields) {
        if (rows.some(row => row.value === gapFields[field]))
          session.suggestion.profile[field] = gapFields[field];
      }
      session.gapPick = true;
    }
    session.baseSuggestion=session.suggestion;
    const identity = rosterIdentity(runtime.S,session.plan,type,runtime.S.iid+1,session.suggestion.profile);
    if (!identity) return false;
    rememberGeneratedName(identity.name);
    session.style = identity.style;
  }
  const entryTemplates = !isEditing ? frameworkEntryOptions(runtime.S.framework,weapon?'weapon':'character') : [];
  const entryPreset = entryTemplates.length ? '<label class="config-field config-field-wide"><span>Use a custom framework entry (optional)</span>'+ 
    '<select id="roster-framework-entry" onchange="chooseRosterFrameworkEntry(\''+type+'\',\''+session.token+'\')">'+
    '<option value="">Start from scratch</option>'+entryTemplates.map((entry,index)=>
      '<option value="'+index+'">'+esc(entry.name)+'</option>').join('')+'</select>'+ 
    '</label>' : '';
  const randomButton = (field, label, text = '🎲') => isEditing ? '' :
    '<button type="button" class="bt roster-random-button" aria-label="Randomize ' +
    esc(label) + '" title="Choose a random ' + esc(label) +
    '" onclick="randomizeRosterField(\'' + type + '\',\'' + field + '\',\'' + session.token +
    '\')">' + text + '</button>';
  const field = (key, label, control, helper = '', wide = false) =>
    '<div class="config-field' + (wide ? ' config-field-wide' : '') +
    '"><div class="roster-field-heading"><label for="' + ROSTER_DRAFT_FIELDS[key] +
    '">' + esc(label) + '</label>' + randomButton(key, label.toLowerCase()) +
    '</div>' + control + (helper ? '<small>' + esc(helper) + '</small>' : '') + '</div>';
  const characters = weapon ? signatureCharacters(runtime.S) : [];
  const releasedCharacters = !weapon ? releasedBaseCharacters(runtime.S) : [];
  const originSection = weapon ? '' : isEditing ?
    '<fieldset class="config-frame roster-origin-selection"><legend>Character type</legend>' +
    '<p class="mu">' + (item.characterOrigin === 'variant' ?
      'Variant of ' + esc(item.baseCharacterName || 'a released character') :
      'Original character') + '</p></fieldset>' :
    !releasedCharacters.length ? '' :
    '<div class="creator-origin"><div role="radiogroup" aria-label="Character type">' +
    '<label><input id="r-character-origin-original" type="radio" name="r-character-origin" value="original" checked ' +
      'onchange="setCharacterOrigin(\'' + type + '\',\'original\',\'' + session.token + '\')">Original character</label>' +
    '<label><input id="r-character-origin-variant" type="radio" name="r-character-origin" value="variant" ' +
      'onchange="setCharacterOrigin(\'' + type + '\',\'variant\',\'' + session.token + '\')">Existing hero variant</label>' +
    '</div><div id="roster-variant-choice" hidden>' +
    '<select id="r-variant-base" aria-label="Released character" onchange="chooseCharacterBase(\'' + type + '\',\'' + session.token + '\')">' +
    releasedCharacters.map(char => '<option value="' + char.id + '">' + esc(char.n) +
      ' (' + char.r + '★)</option>').join('') + '</select></div></div>';
  const signatureSection = !weapon ? '' : isEditing ?
    '<fieldset class="config-frame roster-signature-section"><legend>Signature weapon</legend>' +
    '<p class="mu">' + (item.signatureCharacterId ?
      'Signature weapon for ' + esc(signatureCharacter(runtime.S, item.signatureCharacterId)?.n ||
        'its assigned character') : 'Not a signature weapon') +
      ' · Pairing is locked after commission.</p></fieldset>' :
    '<div class="creator-signature"><label class="roster-signature-toggle">' +
    '<input id="r-signature-toggle" type="checkbox" ' + (signatures && characters.length?'':'disabled ') +
    'onchange="toggleRosterSignature(\'' + type + '\')"><b>Signature weapon</b><small>'+
    (!signatures?'Research Signature weapons first':characters.length?'Optional':'Create a hero first')+'</small></label>' +
    '<div id="r-signature-choice" class="roster-signature-choice" hidden>' +
    '<label for="r-signature-character">Match weapon type to</label>' +
    '<select id="r-signature-character" onchange="chooseRosterSignature(\'' + type +
    '\')"><option value="">Choose a hero</option>' +
    characters.map(hero => '<option value="'+hero.id+'">'+
      esc([hero.n,hero.type,hero.role,hero.done&&!hero.releasePending?'':'Planned'].filter(Boolean).join(' · '))+
      '</option>').join('')+'</select></div></div>';
  const mandatorySignature = !weapon && !isEditing && type==='5c' && runtime.S.ph===3;
  const heroSignatureSection = weapon || isEditing ? '' :
    '<div class="creator-signature">' +
    '<label class="roster-signature-toggle"' + (mandatorySignature?' hidden':'') +
      '><input id="r-add-signature" type="checkbox" ' +
      (mandatorySignature?' checked disabled ':(signatures && frameworkReady(true) ? '' : 'disabled ')) +
      'onchange="toggleHeroSignature(\'' + type + '\')">' +
      '<span><b>' + type[0] + '★ signature weapon' +
      (mandatorySignature ? ' · Required' : ' · Optional') + '</b></span></label>' +
    (frameworkReady(true) ? '' : '<p class="bad">Add weapon functions in the Combat framework to enable this option.</p>') +
    '<div id="r-hero-signature-details"' + (mandatorySignature?'':' hidden')+'>' +
      '<details class="creator-drawer">' +
      '<summary>' + (mandatorySignature ? '5★ signature weapon · Required' : 'Customize weapon') +
      '<small id="creator-signature-total"></small></summary>' +
      '<div class="signature-pick"><div id="paired-recommendation"></div>'+
      '<button type="button" class="bt" id="use-paired-pick">Use pick</button></div>'+
      '<div id="paired-coverage"></div>' +
      portraitPicker(runtime.S,{ id:runtime.S.iid + 2, t:type[0] + 'w', type:session.suggestion.profile.type }) +
      '<div class="config-fields">' +
      '<label class="config-field"><span>Weapon name (optional)</span>' +
        '<input id="r-hero-weapon-name" maxlength="40" placeholder="Auto-generate a title" ' +
        'oninput="rosterQuote(\'' + type + '\')">' +
        '</label>' +
      '<label class="config-field"><span>Weapon function</span>' +
        '<select id="r-hero-weapon-function">' +
        options(runtime.S.framework.functions || []) + '</select>' +
        '</label>' +
      '<label class="config-field"><span>Visual style</span>' +
        '<select id="r-hero-weapon-style">' + options(STYLES) + '</select></label>' +
      '<label class="config-field"><span>Weapon detail level</span>' +
        '<select id="r-hero-weapon-complexity">' + detailOptions(runtime.S,type[0]+'w') + '</select></label>' +
      '<label class="config-field config-field-wide"><span>Weapon legend (optional)</span>' +
        '<textarea id="r-hero-weapon-lore" maxlength="300" rows="2" ' +
          'placeholder="What makes this weapon special?"></textarea></label>' +
      '</div>' +
      '<details class="roster-signature-extras"><summary>Weapon extras</summary>' +
        '<div class="roster-signature-feature-list">' +
        FEATURES.map((feature, index) => {
          const copy = friendlyRosterFeature(feature);
          return '<label class="roster-signature-feature"><input type="checkbox" id="r-hero-weapon-rf' +
            index + '" onchange="rosterQuote(\'' + type + '\')"><span><b>' + esc(copy.name) +
            '</b><small>' + extraLabel(runtime.S,type[0]+'w',index) +
            '</small></span></label>';
        }).join('') + '</div></details>' +
      pairedWeaponCommissionSection() +
    '</details></div></div>';
  const draftStart = '<div id="roster-draft" class="config-form roster-draft" data-roster-type="' + type +
    '" data-roster-session="' + session.token + '"' +
    (isEditing ? ' data-roster-edit-id="' + item.id + '" data-roster-stage="' + editing.index + '"' : '') + '>';
  if (!isEditing) {
    const body = draftStart + rosterCreator(session, {
      origin:originSection, entry:entryPreset, signature:weapon?signatureSection:heroSignatureSection,
      production:weapon?weaponCommissionSection():characterCommissionSection(), reroll:randomButton
    }) + '</div>';
    modal('Create ' + RO[type][0], body, [[weapon?'Create weapon':'Create hero', session.submit],
      ['Cancel', () => { if (rosterDraftSession === session) rosterDraftSession = null; }]],
      'design-dialog config-dialog roster-creation-dialog roster-creator '+(weapon?'weapon-dialog':'character-dialog'));
    if (!weapon) bindPortraitPicker($('#roster-draft'),session.state,() => draftPortrait(session),choice => {
      if (!activeRosterDraft(type,session.token)) return;
      session.portraitId = choice;
      refreshCreatorPreview(session);
    });
    bindPortraitPicker($('#roster-draft'),session.state,() => draftPortrait(session,!weapon),choice => {
      if (!activeRosterDraft(type,session.token)) return;
      session.weaponArtId = choice;
      refreshCreatorPreview(session);
    });
    bindRosterCreator($('#roster-draft'), () => applyRosterPick(type,session.token),
      () => { if (activeRosterDraft(type,session.token)) refreshRandomizedRoster(type); });
    rosterQuote(type);
    return;
  }
  const body = draftStart +
    '<div class="roster-creation-intro"><span class="roster-creation-kicker">' +
      'ROSTER RECONFIGURATION · '+type[0]+'★</span><h3>Reconfigure '+(weapon?'weapon':'character')+'</h3></div>'+
    originSection +
    '<p class="config-caption roster-edit-notice">This changes the current stage. Use Edit commission to change the roster profile.</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Identity</legend><div class="config-fields">' +
    field('name', weapon ? 'Weapon name' : 'Hero name',
      '<input id="rn" maxlength="40" value="' + esc(item.n) +
      '"' + scopeLocked + '>') +
    (weapon ? '<div class="config-field">' +
      '<span id="r-weapon-tier-label" class="roster-tier-label">Banner classification</span>' +
      '<div class="roster-tier-picker" role="radiogroup" aria-labelledby="r-weapon-tier-label">' +
      ['standard','limited'].map(entry => '<label class="roster-tier-option is-' + entry + '">' +
        '<input id="r-weapon-tier-' + entry + '" type="radio" name="r-weapon-tier" value="' +
        entry + '"' + (entry === (item.weaponTier || 'standard') ?
          ' checked' : '') + scopeLocked +
        ' onchange="rosterQuote(\'' + type + '\')">' +
        '<span>' + (entry === 'standard' ? 'Standard' : 'Limited') + '</span></label>').join('') +
      '</div></div>' : '<div class="config-field">' +
      '<span id="r-banner-tier-label" class="roster-tier-label">Banner classification</span>' +
      '<div class="roster-tier-picker" role="radiogroup" aria-labelledby="r-banner-tier-label">' +
      CHARACTER_BANNER_TIERS.map(entry => '<label class="roster-tier-option is-' + entry.id + '">' +
        '<input id="r-banner-tier-' + entry.id + '" type="radio" name="r-banner-tier" value="' +
        entry.id + '"' + (entry.id === (item.bannerTier || 'standard') ?
          ' checked' : '') + scopeLocked +
        ' onchange="rosterQuote(\'' + type + '\')">' +
        '<span>' + entry.label + '</span></label>').join('') +
      '</div></div>') +
    field('style', 'Overall look', '<select id="rs"' + scopeLocked + '>' +
      selections(STYLES, item?.style) + '</select>',
      'This changes the appearance, not the price.') +
    field('lore', weapon ? 'Weapon legend (optional)' : 'Hero backstory (optional)',
      '<textarea id="rl" maxlength="300" rows="4" placeholder="' +
      (weapon ? 'Where did this weapon come from?' : 'What makes this hero special?') +
      '"' + scopeLocked + '>' + esc(item.lore || '') + '</textarea>',
      'A short story or idea, up to 300 characters.', true) +
    '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Combat profile</legend>' +
    '<p class="config-caption">' + (weapon ? 'Choose what the weapon does and who can equip it.' :
      'Choose the hero’s power, team job and weapon from your Combat framework.') +
    '</p><div class="config-fields">' +
    entryPreset +
    field('role', weapon ? 'What does this weapon help with?' : 'What is this hero’s team job?',
      '<select id="rr" onchange="rosterQuote(\'' + type + '\')"' +
      roleLocked + '>' +
      selections(weapon ? runtime.S.framework?.functions : runtime.S.framework?.roles, item?.role) +
      '</select>',
      weapon ? 'For example: damage, energy, healing or defense.' :
        'For example: Damage, Support or Healer. You may change this until the first stage finishes.', !weapon) +
    (weapon ? '' : field('element', 'Elemental power',
      '<select id="re"' + scopeLocked + '>' +
        selections(runtime.S.framework?.elements, item?.element) + '</select>')) +
    field('weaponType', weapon ? 'Weapon type' : 'What weapon do they use?',
      '<select id="rt" onchange="rosterQuote(\'' + type + '\')"' + scopeLocked + '>' +
      selections(runtime.S.framework?.types, item?.type) + '</select>') +
    '</div></fieldset>' +
    signatureSection +
    '<fieldset class="config-frame"><legend><span class="config-step">' +
    (weapon ? '4' : '3') + '</span> How detailed should it be?</legend>' +
    '<p class="config-caption">More detail raises appeal, cost, and workload.</p>' +
    '<div class="config-fields">' +
    field('complexity', 'Level of detail',
      '<select id="rc" onchange="rosterQuote(\'' + type + '\')"' + scopeLocked + '>' +
      ROSTER_DETAIL_OPTIONS.map(pick => '<option value="' + pick.value + '"' +
        (isEditing && pick.value === item.complexity ? ' selected' : '') + '>' +
        esc(pick.label) + '</option>').join('') + '</select>',
      'Standard is simplest. Detailed adds extra polish. Showpiece is the most ambitious.', true) +
    '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">' +
    (weapon ? '5' : '4') + '</span> Special touches (optional)</legend>' +
    '<div class="roster-feature-heading"><p class="config-caption">More appeal, cost, and development time.</p>' +
    '</div><div class="design-options">' +
    FEATURES.map((feature, index) => {
      const copy = friendlyRosterFeature(feature);
      return '<div class="roster-feature-option"><label class="design-option" for="rf' + index +
        '"><input type="checkbox" id="rf' + index + '"' +
        (isEditing && item.features?.includes(feature[0]) ? ' checked' : '') +
        scopeLocked + ' onchange="rosterQuote(\'' + type +
        '\')"><span class="design-option-body"><b>' + esc(copy.name) + '</b>' +
        '<span class="design-description">' + esc(copy.description) + '</span>' +
        '<span class="design-resources">' + $f(feature[1]) + ' extra · +' + feature[2] +
        ' work points</span><small>+ ' + feature[3] + ' collection appeal</small></span></label></div>';
    }).join('') +
    '</div></fieldset>' +
    '<details class="roster-advanced-config" open><summary><b>Production setup</b>'+
    '<small>Current stage editable · Other stages locked</small></summary>' +
    rosterCommissionSection(weapon?'weapon':'character',weapon?'weapon':'character',editing)+'</details>'+
    '<div id="rq" class="design-quote config-summary" aria-live="polite"></div>' +
    '<p id="roster-commission-error" class="bad" role="alert"></p></div>';
  modal('Reconfigure ' + esc(item.n),
    body, [[editing.job.stages[editing.index].approved ?
      'Apply reconfiguration' : 'Approve stage', session.submit],
    ['Cancel', () => { if (rosterDraftSession === session) rosterDraftSession = null; }]],
  'design-dialog config-dialog roster-creation-dialog');
  rosterQuote(type);
}
function commission(t) {
  if (typeof t !== 'string' || !Object.hasOwn(RO, t) || !runtime.S.g || runtime.S.ph < 1) return false;
  const state = runtime.S, weapon = t[1] === 'w', kind = weapon ? 'weapon' : 'character';
  if (!canCommissionForRelease(state,'roster')) {
    const message = $('#roster-commission-error');
    if (message) message.textContent = postProduction(state) ? 'New roster commissions are locked in post-production.' :
      'Create an update in CEO Office before commissioning roster members.';
    return false;
  }
  if (!canDevelopLive(state, kind)) {
    const message = $('#roster-commission-error');
    if (message) message.textContent = 'Unlock Roster expansion in R&D Lab → Research before creating more heroes or weapons.';
    return false;
  }
  const quote = rosterSpec(t), name = $('#rn')?.value.trim();
  const bannerTier = weapon ? null : selectedCharacterBannerTier();
  const weaponTier = weapon ? selectedWeaponBannerTier() : null;
  const variantSelected = !weapon && !!$('#r-character-origin-variant')?.checked;
  const baseCharacterId = variantSelected ? Number($('#r-variant-base')?.value) : null;
  const baseCharacter = variantSelected ? releasedBaseCharacters(state).find(item => item.id === baseCharacterId) : null;
  const partner = !weapon && $('#r-synergy-partner')?.value;
  const synergyPartnerId = partner ? Number(partner) : null;
  const element = weapon ? undefined : $('#re')?.value;
  const role = $('#rr')?.value, type = $('#rt')?.value, style = $('#rs')?.value;
  const lore = $('#rl')?.value.trim() || '';
  const hasSignature = weapon && !!$('#r-signature-toggle')?.checked;
  const signatureId = hasSignature ? Number($('#r-signature-character')?.value) : null;
  const planRequested = !!$('#' + (weapon ? 'roster-weapon-plan' : 'roster-character-plan'));
  const choices = planRequested ? readRosterCommissionPlan(kind, kind) : null;
  const nextId = state.iid + 1;
  const planned = planRequested && quote ? quoteRosterCommissionPlan({
    t, id: nextId, n: name, role, need: quote.need
  }, choices, runtime.S) : null;
  const signatureMandatory=!weapon && state.ph===3 && t==='5c';
  const paired = !weapon && $('#r-add-signature')?.checked ?
    pairedSignatureDraft(t, name) : null;
  const ownCost = (quote?.cost || 0) + (planned?.extraCost || 0);
  const totalCost = ownCost + (paired?.total || 0);
  let error = '';
  if ((signatureMandatory || paired || hasSignature) && !canDevelopLive(state,'signature')) {
    error = 'Research Signature weapons before commissioning this pairing.';
  } else if (signatureMandatory && !paired) {
    error = 'Every new 5★ character needs a matching signature weapon. Complete the signature details.';
  } else if (!weapon && !role) {
    error = 'Choose a combat role or use the roster pick.';
  } else if (!quote || !frameworkReady(weapon) || !state.framework.types.includes(type) ||
      !(weapon ? state.framework.functions : state.framework.roles).includes(role) ||
      (!weapon && !state.framework.elements.includes(element)) || !STYLES.includes(style)) {
    error = 'Choose valid categories, a visual style and a production scope.';
  } else if (!weapon && !validCharacterBannerTier(bannerTier)) {
    error = 'Choose Standard, Limited or Special for this character.';
  } else if (weapon && !['standard','limited'].includes(weaponTier)) {
    error = 'Choose Standard or Limited for this weapon.';
  } else if (variantSelected && !baseCharacter) {
    error = 'Choose a character that has already been released.';
  } else if (synergyPartnerId !== null && !canLinkCharacters({id:nextId,t},state.items.find(i=>i.id===synergyPartnerId))) {
    error = 'Choose a valid synergy partner from this roster.';
  } else if (!name || name.length > 40 || lore.length > 300 ||
      state.items.some(item => item.n.toLowerCase() === name.toLowerCase())) {
    error = 'Enter a unique name of up to 40 characters and keep concept notes within 300 characters.';
  } else if (hasSignature && !compatibleSignatureTarget(state, signatureId, type)) {
    error = 'Choose an existing hero for this signature weapon. Its weapon type must match the hero’s weapon.';
  } else if (planRequested && !planned) {
    error = 'Choose valid approaches and delivery priorities for all ' +
      (weapon ? 'six' : 'eight') + ' development steps.';
  } else if (paired && (!frameworkReady(true) || !canDevelopLive(state, 'weapon') ||
      !paired.quote || !paired.plan || paired.t !== t[0] + 'w' ||
      !state.framework.functions.includes(paired.role) || !state.framework.types.includes(paired.type) ||
      !STYLES.includes(paired.style))) {
    error = 'Choose valid signature weapon settings and all six development-stage options.';
  } else if (paired && (!paired.name || paired.name.length > 40 || paired.lore.length > 300 ||
      paired.name.toLowerCase() === name.toLowerCase() ||
      state.items.some(item => item.n.toLowerCase() === paired.name.toLowerCase()))) {
    error = 'Choose a unique signature weapon name of up to 40 characters.';
  } else if (!Number.isSafeInteger(nextId) || nextId <= 0 ||
      (paired && !Number.isSafeInteger(nextId + 1))) {
    error = 'Cannot commission another roster item with the current save data.';
  } else if (projectCash(state) < totalCost) {
    error = 'Not enough money for the complete commission. Choose cheaper options or fewer extras.';
  }
  if (error) {
    const message = $('#roster-commission-error');
    if (message) {
      message.textContent = error;
      // mc() restores a rejected modal after the submit callback returns.
      if (rosterDraftSession?.suggestion && message.scrollIntoView)
        queueMicrotask(()=>{ if (message.isConnected) message.scrollIntoView({block:'nearest'}); });
    }
    return false;
  }
  // The two items and their QA-managed jobs are fully validated and constructed
  // before ANY money, roster IDs or jobs are changed.
  const item = {
    id: nextId, t, r: RO[t][1],
    e: weapon ? (state.framework?.icons?.types?.[type] ? frameworkIcon(state.framework,'types',type) : '⚔️') : frameworkIcon(state.framework,'elements',element),
    n: name, pw: 0, done: 0, element, role, type, style, lore, ...quote,
    ...(hasSignature ? { signatureCharacterId: signatureId } : {}),
    ...(weapon ? { weaponTier } : {}),
    ...(!weapon ? { characterOrigin: variantSelected ? 'variant' : 'original', bannerTier,
      ...(synergyPartnerId ? { synergyPartnerId } : {}),
      ...(baseCharacter ? { baseCharacterId: baseCharacter.id, baseCharacterName: baseCharacter.n } : {}) } : {}),
    ...(planned ? { need: planned.job.need } : {}), productionCost: ownCost
  };
  const companion = paired ? {
    id: nextId + 1, t: paired.t, r: RO[paired.t][1], e: state.framework?.icons?.types?.[item.type] ? frameworkIcon(state.framework,'types',item.type) : '⚔️',
    n: paired.name, pw: 0, done: 0, element: undefined, role: paired.role,
    type: item.type, style: paired.style, lore: paired.lore, ...paired.quote,
    need: paired.plan.job.need, productionCost: paired.total,
    signatureCharacterId: item.id,
    weaponTier: bannerTier === 'standard' ? 'standard' : 'limited'
  } : null;
  if (rosterDraftSession?.state === state && rosterDraftSession.type === t &&
      $('#roster-draft')?.dataset?.rosterSession === rosterDraftSession.token) {
    const { portraitId, weaponArtId } = rosterDraftSession;
    if (!weapon && validPortrait(portraitId)) item.portraitId = portraitId;
    const equipment = weapon ? item : companion;
    if (equipment && validWeaponArt(weaponArtId)) equipment.weaponArtId = weaponArtId;
  }
  const job = planned ? planned.job : createRosterJob(item);
  job.qualityManaged = true;
  const companionJob = companion ? paired.plan.job : null;
  if (companionJob) companionJob.qualityManaged = true;
  if (state.ph === 3) {
    for (const [production, spec] of [[job, quote], ...(companionJob ? [[companionJob, paired.quote]] : [])]) {
      production.releaseManaged = true;
      production.researchSnapshot = { ...spec.researchSnapshot,
        sources: [...spec.researchSnapshot.sources] };
    }
  }
  state.items.push(item);
  state.jobs[rosterJobKey(item.id)] = job;
  if (companion) {
    state.items.push(companion);
    state.jobs[rosterJobKey(companion.id)] = companionJob;
  }
  state.iid = companion ? companion.id : item.id;
  state.cash -= ownCost;
  recordFinance(state, -ownCost, 'expense', 'Roster production',
    'Commission ' + item.n + (planned ? ' with pre-approved stages' : ''));
  if (companion) {
    state.cash -= paired.total;
    recordFinance(state, -paired.total, 'expense', 'Roster production',
      'Matching signature weapon for ' + item.n);
  }
  rosterDraftSession = null;
  R(); hud();
  return true;
}

// Changing the artwork is cosmetic, including for manager-created heroes.
// Keep the original profile open and use the normal save/render path.
function bindProfilePortrait(item) {
  const weapon = item.t.endsWith('w');
  const field = weapon ? 'weaponArtId' : 'portraitId';
  const valid = weapon ? validWeaponArt : validPortrait;
  const state = runtime.S, game = state.g;
  bindPortraitPicker($('#md'),state,() => item,choice => {
    if (!runtime.modalOpen || runtime.S !== state || state.g !== game || !state.items.includes(item)) return;
    if (choice === null) delete item[field];
    else if (valid(choice)) item[field] = choice;
    else return;
    R();
    rosterDetails(item.id);
  });
}

function rosterDetails(id,sourceCard) {
  const item = runtime.S.items.find(entry => entry.id === id);
  if (!item) return;
  const progress = rosterProgress(runtime.S, item);
  const job = runtime.S.jobs[rosterJobKey(id)] || (item.production?.stages ? {
    itemId: id, kind: item.t?.[1] === 'w' ? 'weapon' : 'character',
    need: progress.need, prog: progress.need, stages: item.production.stages
  } : null);
  const collection = runtime.S.ph === 3 && item.done && !item.releasePending ? releasedRosterIndex(runtime.S) : null;
  const released = collection?.entries.get(id);
  const overview =
    '<fieldset class="config-frame"><legend>' + (released ? '' : '<span class="config-step">2</span> ') +
    'Production overview</legend>' +
    '<div class="design-quote-metrics"><div><span>Item budget committed</span><strong>' +
    $f(item.productionCost ?? item.production?.cost ?? item.cost ?? RO[item.t]?.[2] ?? 0) + '</strong></div>' +
    '<div><span>Work completed</span><strong>' + Math.round(progress.prog * 100) / 100 + ' / ' + Math.round(progress.need * 100) / 100 + '</strong><small>Work points</small></div>' +
    '<div><span>Status</span><strong>' + (item.done ? 'Ready' : Math.floor(progress.percent) + '%') + '</strong>' +
    (item.done ? '<small>Power ' + esc(item.pw ?? '—') + (item.production?.completedWeek ? ' · Finished week ' + esc(item.production.completedWeek) : '') + '</small>' : '') +
    '</div></div>' + bars(progress.percent, 100, 'roster-detail:' + id) +
    (item.done ? '' : '<p class="mu">Specialists share their weekly work with other projects. New characters can have all eight stages approved during commission; older jobs and weapons may still need individual approvals. Staffing and QA remain required at every stage.</p>') + '</fieldset>';
  const history =
    '<fieldset class="config-frame"><legend>' + (released ? 'Completed stages' :
      '<span class="config-step">4</span> ' + (item.done ? 'Production history' : 'Individual pipeline')) + '</legend>' +
    (job ? stageView(job, rosterJobKey(id)) : '<p class="mu">This item was completed before individual production stages were introduced. Its original release remains ready for banners.</p>') +
    '</fieldset>';
  if (released) {
    const previous = runtime.modalOpen && document.querySelector('#md .collection-dialog');
    const source = previous?.dataset?.sourceId || id;
    const gallery = !!sourceCard || previous?.dataset?.origin === 'gallery';
    const close = () => {
      const selector = gallery ? '[data-gallery-key="member:'+source+'"]' :
        '.composition-members [onclick="rosterDetails('+source+')"]';
      document.querySelector(selector)?.focus({preventScroll:true});
    };
    const body = releasedProfile(runtime.S,released,collection,rosterQualityPanel(item),overview+history);
    modal(esc(item.n),body,[['Close',close]],'design-dialog config-dialog collection-dialog');
    bindProfilePortrait(item);
    const dialog = document.querySelector('#md .collection-dialog');
    if (dialog) {
      dialog.dataset.sourceId = String(source);
      dialog.dataset.origin = gallery ? 'gallery' : 'composition';
      const first = dialog.querySelector('.profile-close');
      const last = dialog.querySelector('.modal-actions button:last-child');
      first?.focus({preventScroll:true});
      dialog.addEventListener('keydown',event => {
        if (event.key==='Escape' && !event.isComposing) {
          event.preventDefault();
          mc(0);
        } else if (event.key==='Tab' && (event.shiftKey ? event.target===first : event.target===last)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      });
    }
    return;
  }
  const body = '<div class="config-form">' +
    (canEditCommission(runtime.S,item) ? '<button type="button" class="bt" onclick="editRosterCommission(' +
      item.id + ')">Edit commission</button>' : '') +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Identity and combat profile</legend>' +
    '<div class="roster-detail-identity">' + itemArt(runtime.S,item) +
    '<div class="roster-detail-grid"><p><span>Type</span><b>' + esc(RO[item.t]?.[0] || 'Roster item') + '</b></p>' +
    (item.t?.[1] === 'c' ? '<p><span>Banner classification</span>' + characterBannerTierBadge(item) + '</p>' : '') +
    (item.t?.[1] === 'w' ? '' : '<p><span>Element</span><b>' + esc(frameworkIconLabel(runtime.S.framework,'elements',item.element || 'Unspecified')) + '</b></p>') +
    '<p><span>' + (item.t?.[1] === 'w' ? 'Weapon function' : 'Character combat role') + '</span><b>' + esc((item.t?.[1] === 'w' ? item.role || 'Unspecified' : frameworkIconLabel(runtime.S.framework,'roles',item.role || 'Unspecified'))) + '</b></p>' +
    '<p><span>Weapon type</span><b>' + esc(frameworkIconLabel(runtime.S.framework,'types',item.type || 'Unspecified')) + '</b></p>' +
    '<p><span>Visual style</span><b>' + esc(item.style || 'Unspecified') + '</b></p></div></div>' +
    (item.characterOrigin === 'variant' ? '<p class="roster-variant-lineage">✦ Alternate version of ' +
      esc(item.baseCharacterName || 'a released hero') + '</p>' : '') +
    portraitPicker(runtime.S,item) +
    '<p class="roster-concept">' + esc(item.lore || 'No story written yet.') + '</p>' +
    (synergyLabel(runtime.S.items,item)?'<p class="roster-signature-tag">'+esc(synergyLabel(runtime.S.items,item))+'</p>':'')+
    (item.t?.endsWith('c') && signatureWeaponForCharacter(runtime.S,item.id) ?
      '<p class="roster-signature-tag">✦ Signature: ' +
      esc(signatureWeaponForCharacter(runtime.S,item.id).n) + '</p>' : '') +
    (signatureWeaponTarget(runtime.S, item) ? '<p class="roster-signature-tag">✦ Signature weapon for ' +
      esc(signatureWeaponTarget(runtime.S, item).n) + '</p>' : '') +
    '<p class="mu">Features: ' + esc((item.features || []).join(' · ') || 'Standard production scope') + '</p></fieldset>' + overview +
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> Quality and player response</legend>' +
    rosterQualityPanel(item) + '</fieldset>' +
    history + '</div>';
  modal(esc(item.n), body, [['Close', () => {}]], 'design-dialog config-dialog');
  bindProfilePortrait(item);
}

function delItem(t) {
  if (!runtime.S.g || runtime.S.ph) return;
  const index = runtime.S.items.map(item => item.t).lastIndexOf(t);
  if (index < 0) return;
  const item = runtime.S.items[index];
  runtime.S.cash += item.productionCost ?? item.cost ?? RO[t][2];
  recordFinance(runtime.S,item.productionCost ?? item.cost ?? RO[t][2],'refund','Refunds','Cancelled roster commission');
  runtime.S.items.splice(index, 1);
  if (t[1] === 'c') detachSignatureWeapons(runtime.S, item.id);
  delete runtime.S.jobs[rosterJobKey(item.id)];
  R(); hud();
}

export { frameworkReady, frameworkEditor, loadFrameworkPackage, addFrameworkEntry, removeFrameworkEntry,
  updateFrameworkEntry, refreshFrameworkEntries, chooseRosterFrameworkEntry,
  refreshFrameworkIconRows, previewFrameworkIcon,
  editLegacyFrameworkIcons, saveLegacyFrameworkIcons, saveFramework, frameworkCard,
  rosterSpec, rosterQuote, reconfigureRosterItem, refreshCharacterCommissionPlan, refreshRosterCommissionPlan,
  applyRosterCommissionPreset, toggleHeroSignature, applyCharacterPick, applyWeaponPick, randomizeRosterField, randomizeRoster, toggleRosterSignature,
  chooseRosterSignature, setCharacterOrigin, chooseCharacterBase, releasedBaseCharacters,
  addItem, commission, rosterDetails, delItem };
