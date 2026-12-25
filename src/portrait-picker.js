import { characterPortrait, itemArt, portraitPacks, portraitsPerPack, validPortrait } from './gacha-art.js';
import { esc } from './utils.js';

// The chooser only browses artwork. Its caller owns the commission or saved hero.
const packFor = key => portraitPacks.find(pack => pack.id === key.split(':')[0]);
const label = key => packFor(key).name + ' ' + String(Number(key.split(':')[1]) + 1).padStart(2,'0');

export function portraitPicker(state,item) {
  if (!['5c','4c'].includes(item.t)) return '';
  return '<details class="portrait-picker"><summary>' + portraitSummary(state,item) +
    '</summary><div class="portrait-browser"></div></details>';
}

export function portraitSummary(state,item) {
  return itemArt(state,item) + '<span>Character portrait</span><small>' +
    esc(label(characterPortrait(state,item))) + '</small>';
}

function browser(state,item,pack,choice) {
  const selected = choice || characterPortrait(state,{ ...item, portraitId:null });
  const used = new Set((state.items || []).filter(hero => hero.id !== item.id && hero.t?.endsWith('c'))
    .map(hero => characterPortrait(state,hero)));
  const options = Array.from({length:portraitsPerPack},(_,i) => {
    const id = pack.id + ':' + i;
    const title = label(id) + (used.has(id) ? ' · In use' : '');
    return '<button type="button" data-portrait-id="' + id + '" aria-pressed="' + (id === selected) +
      '" title="' + esc(title) + '" aria-label="' + esc(title) + '">' + itemArt(state,{...item,portraitId:id}) +
      (used.has(id) ? '<span class="portrait-used" aria-hidden="true">In use</span>' : '') + '</button>';
  }).join('');
  return '<div class="portrait-packs" role="group" aria-label="Art collection">' +
    portraitPacks.map(entry => '<button type="button" data-portrait-pack="' + entry.id +
      '" aria-pressed="' + (entry === pack) + '">' + esc(entry.name) + '</button>').join('') +
    '</div><div class="portrait-layout"><div class="portrait-feature">' +
    itemArt(state,{...item,portraitId:selected}) +
    '<span aria-live="polite">' + esc(label(selected)) + '</span></div>' +
    '<div class="portrait-options" role="group" aria-label="' + esc(pack.name) + ' portraits">' +
    options + '</div></div><div class="portrait-actions">' +
    '<button type="button" class="bt" data-portrait-action="auto" aria-pressed="' + !choice + '">Automatic</button>' +
    '<button type="button" class="bt" data-portrait-action="cancel">Cancel</button>' +
    '<button type="button" class="bt on" data-portrait-action="apply">Use portrait</button></div>';
}

export function bindPortraitPicker(root,state,getItem,apply) {
  const picker = root?.querySelector?.('.portrait-picker');
  if (!picker) return;
  const content = picker.querySelector('.portrait-browser');
  let pack, choice;
  const render = () => { content.innerHTML = browser(state,getItem(),pack,choice); };
  picker.addEventListener('toggle',() => {
    if (!picker.open) { content.replaceChildren(); return; }
    const item = getItem();
    choice = validPortrait(item.portraitId) ? item.portraitId : null;
    pack = packFor(characterPortrait(state,item));
    render();
  });
  content.addEventListener('click',event => {
    const button = event.target.closest('button');
    if (!button || !picker.open || !picker.isConnected) return;
    const {portraitPack,portraitId,portraitAction} = button.dataset;
    if (portraitPack) {
      pack = portraitPacks.find(entry => entry.id === portraitPack) || pack;
    } else if (validPortrait(portraitId)) {
      choice = portraitId;
    } else if (portraitAction === 'auto') {
      choice = null;
      pack = packFor(characterPortrait(state,{...getItem(),portraitId:null}));
    } else if (portraitAction === 'cancel' || portraitAction === 'apply') {
      picker.open = false;
      picker.querySelector('summary').focus({preventScroll:true});
      if (portraitAction === 'apply') apply(choice);
      return;
    } else return;
    render();
    const target = portraitPack ? '[data-portrait-pack="' + pack.id + '"]' :
      choice ? '[data-portrait-id="' + choice + '"]' : '[data-portrait-action="auto"]';
    content.querySelector(target)?.focus({preventScroll:true});
  });
}
