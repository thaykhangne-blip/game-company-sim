import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { FEATURES, STYLES } from './config.js';
import { CHARACTER_BANNER_TIERS } from './character-banner-tier.js';
import { canLinkCharacters, synergyLabel } from './character-synergy.js';
import { friendlyRosterFeature, ROSTER_DETAIL_OPTIONS } from './roster-language.js';
import { portraitPicker, portraitSummary, bindPortraitPicker } from './portrait-picker.js';
import { canEditCommission, commissionDraft, quoteCommissionEdit, applyCommissionEdit } from './roster-commission-edit.js';
import { modal, mc, R, hud } from './ui.js';

function editorFields(state,item,draft) {
  const weapon = item.t.endsWith('w'), f = state.framework || {};
  const heroes = state.items.filter(i => i !== item && i.t.endsWith('c'));
  const bases = state.ph === 3 ? heroes.filter(i => i.done && !i.releasePending) : [];
  const field = (title, control) => '<label class="config-field"><span>' + title + '</span>' + control + '</label>';
  function select(key,title,choices,locked=false) {
    const entries = new Map(choices.map(v => Array.isArray(v) ? v : [v,v]));
    const selected = draft[key] ?? '';
    if (!entries.has(selected)) entries.set(selected,selected || 'Unspecified');
    return field(title,'<select name="' + key + '"' + (locked ? ' disabled' : '') + '>' +
      [...entries].map(([id,label]) => '<option value="' + esc(id) + '"' +
        (id === selected ? ' selected' : '') + '>' + esc(label) + '</option>').join('') + '</select>');
  }
  const owners = list => list.map(i => [i.id,i.r + '★ · ' + i.n]);
  const tiers = CHARACTER_BANNER_TIERS.filter(t => !weapon || t.id !== 'special').map(t => [t.id,t.label]);
  return '<form id="commission-editor" class="config-form">' +
    portraitPicker(state,item) +
    '<div class="commission-fields">' +
    field(weapon ? 'Weapon name' : 'Character name','<input name="n" maxlength="40" value="' + esc(item.n) + '">') +
    select('style','Visual style',STYLES) +
    select('r','Rarity',[[4,'4★'],[5,'5★']],item.done) + select('tier','Banner type',tiers) +
    select('role',weapon ? 'Weapon function' : 'Combat role',(weapon ? f.functions : f.roles) || []) +
    (weapon ? '' : select('element','Element',f.elements || [])) +
    select('type','Weapon type',f.types || []) +
    (weapon ? select('signatureCharacterId','Signature for',[['','Standalone weapon'],...owners(heroes)]) :
      (heroes.length ? select('synergyPartnerId','Synergy partner',[['','None'],...owners(heroes)]) : '') +
      (bases.length || draft.baseCharacterId ?
        select('baseCharacterId','Character origin',[['','Original'],...owners(bases)]) : '')) +
    select('complexity','Production detail',ROSTER_DETAIL_OPTIONS.map(o => [o.value,o.label]),item.done) + '</div>' +
    field('Concept notes','<textarea name="lore" maxlength="300" rows="2">' + esc(draft.lore) + '</textarea>') +
    '<fieldset class="config-frame commission-extras"' + (item.done ? ' disabled' : '') + '><legend>Special touches</legend>' +
    FEATURES.map((feature,i) => '<label><input type="checkbox" name="extras" value="' + i + '"' +
      (draft.extras.includes(i) ? ' checked' : '') + '>' + esc(friendlyRosterFeature(feature).name) + '</label>').join('') +
    '</fieldset>' + (item.done ? '<small class="mu">Production complete · Rarity, detail and extras are final.</small>' : '') +
    '<div class="commission-change" aria-live="polite"></div></form>';
}

export function editRosterCommission(id) {
  const state = runtime.S, game = state?.g;
  const item = state?.items?.find(entry => entry.id === id);
  if (!canEditCommission(state,item)) return false;
  const draft = commissionDraft(item), weapon = item.t.endsWith('w');
  let form, closed = false;
  const active = () => !closed && runtime.S === state && state.g === game && state.items.includes(item) &&
    runtime.MB[0] === save && form && form === $('#commission-editor');
  function read() {
    const field = name => form.elements.namedItem(name);
    for (const name of ['n','style','tier','role','type','element','lore'])
      if (field(name)) draft[name] = field(name).value;
    for (const name of ['r','complexity','signatureCharacterId','baseCharacterId','synergyPartnerId'])
      if (field(name)) draft[name] = field(name).value === '' ? null : Number(field(name).value);
    draft.extras = [...form.querySelectorAll('[name="extras"]:checked')].map(el => Number(el.value));
    return draft;
  }
  const preview = () => ({...item, type:draft.type, baseCharacterId:draft.baseCharacterId,
    [weapon ? 'weaponArtId' : 'portraitId']:draft.art});
  function show(result) {
    const message = form.querySelector('.commission-change');
    message.classList.toggle('bad',!result.ok);
    message.textContent = result.ok ?
      [result.cost || result.work ? '+' + $f(result.cost) + ' · +' + Number(result.work.toFixed(2)) + ' work points' :
        'No extra cost', ...result.changes.slice(1).map(c => 'Also updates ' + c.original.n +
          ' (' + c.revised.r + '★ · ' + c.revised.type + ')')].join(' · ') : result.reason;
    if (result.ok && draft.synergyPartnerId)
      message.textContent += ' · ' + synergyLabel(state.items,result.changes[0].revised);
    if (!result.ok && !runtime.modalOpen) queueMicrotask(() => message.scrollIntoView({block:'nearest'}));
  }
  function refresh(event) {
    if (!active()) return;
    if (event?.target.name === 'signatureCharacterId') {
      const owner = state.items.find(i => i.id === Number(event.target.value));
      if (owner?.type && (state.framework?.types || []).includes(owner.type)) form.elements.namedItem('type').value = owner.type;
    }
    show(quoteCommissionEdit(state,item,read()));
    form.querySelector('.portrait-picker summary').innerHTML = portraitSummary(state,preview());
    if (!event || event.target.name === 'r') {
      const hero = {id:item.id,t:draft.r + 'c'};
      const eligible = new Set(state.items.filter(i => canLinkCharacters(hero,i)).map(i => i.id));
      for (const option of form.elements.namedItem('synergyPartnerId')?.options || [])
        option.disabled = option.value !== '' && !eligible.has(Number(option.value));
    }
  }
  function save() {
    if (!active()) return;
    const result = applyCommissionEdit(state,item,read());
    if (!result.ok) { show(result); return false; }
    closed = true;
    R(); hud();
  }
  modal('Edit ' + (weapon ? 'weapon' : 'character'),editorFields(state,item,draft),
    [['Save changes',save],['Cancel',() => { closed = true; }]],
    'design-dialog config-dialog roster-creation-dialog roster-creator commission-dialog');
  form = $('#commission-editor');
  if (!form) return false;
  form.addEventListener('submit',event => event.preventDefault());
  form.addEventListener('input',refresh);
  form.addEventListener('keydown',event => {
    if (active() && event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      const picker = form.querySelector('.portrait-picker[open]');
      if (picker) picker.open = false;
      else mc(1);
    }
  });
  bindPortraitPicker(form,state,preview,choice => { draft.art = choice; refresh(); });
  refresh();
  return true;
}
