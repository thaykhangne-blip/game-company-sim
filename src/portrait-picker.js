import { characterPortrait, itemArt, portraitPacks, portraitsPerPack, validPortrait,
  weaponArtwork, weaponDesigns, weaponPackSize, validWeaponArt } from './gacha-art.js';
import { esc } from './utils.js';

// Drafts can contain two pickers. Each owns its pending preview and commits
// only to its caller, so the hero and signature can use unrelated sets.
const heroArt = {
  kind:'character', field:'portraitId', title:'Character portrait', apply:'Use portrait',
  resolve:characterPortrait, valid:validPortrait, count:() => portraitsPerPack,
  name:i => String(i + 1).padStart(2,'0')
};
const weaponArt = {
  kind:'weapon', field:'weaponArtId', title:'Weapon artwork', apply:'Use artwork',
  resolve:(_,item) => weaponArtwork(item), valid:validWeaponArt, count:weaponPackSize,
  name:i => weaponDesigns[i]
};
const libraryFor = item => item.t.endsWith('w') ? weaponArt : heroArt;
const packFor = key => portraitPacks.find(pack => pack.id === key.split(':')[0]);
const label = (library,key) => packFor(key).name + ' ' + library.name(Number(key.split(':')[1]));

export function portraitPicker(state,item) {
  if (!['5c','4c','5w','4w'].includes(item.t)) return '';
  return '<details class="portrait-picker" data-art-kind="' + libraryFor(item).kind + '"><summary>' + portraitSummary(state,item) +
    '</summary><div class="portrait-browser"></div></details>';
}

export function portraitSummary(state,item) {
  const library = libraryFor(item);
  return itemArt(state,item) + '<span>' + library.title + '</span><small>' +
    esc(label(library,library.resolve(state,item))) + '</small>';
}

function browser(state,item,pack,choice) {
  const library = libraryFor(item);
  const selected = choice || library.resolve(state,{ ...item, [library.field]:null });
  const used = new Set((state.items || []).filter(other => other.id !== item.id && other.t?.[1] === item.t[1])
    .map(other => library.resolve(state,other)));
  const count = library.count(pack.id);
  const options = Array.from({length:count},(_,i) => {
    const id = pack.id + ':' + i;
    const title = label(library,id) + (used.has(id) ? ' · In use' : '');
    return '<button type="button" data-portrait-id="' + id + '" aria-pressed="' + (id === selected) +
      '" title="' + esc(title) + '" aria-label="' + esc(title) + '">' + itemArt(state,{...item,[library.field]:id}) +
      (used.has(id) ? '<span class="portrait-used" aria-hidden="true">In use</span>' : '') + '</button>';
  }).join('');
  return '<div class="portrait-packs" role="group" aria-label="Art collection">' +
    portraitPacks.map(entry => '<button type="button" data-portrait-pack="' + entry.id +
      '" aria-pressed="' + (entry === pack) + '">' + esc(entry.name) + '</button>').join('') +
    '</div><div class="portrait-layout"><div class="portrait-feature">' +
    itemArt(state,{...item,[library.field]:selected}) +
    '<span aria-live="polite">' + esc(label(library,selected)) + '</span></div>' +
    '<div class="portrait-options" data-grid="' + Math.sqrt(count) + '" role="group" aria-label="' + esc(pack.name) + ' artwork">' +
    options + '</div></div><div class="portrait-actions">' +
    '<button type="button" class="bt" data-portrait-action="auto" aria-pressed="' + !choice + '">Automatic</button>' +
    '<button type="button" class="bt" data-portrait-action="cancel">Cancel</button>' +
    '<button type="button" class="bt on" data-portrait-action="apply">' + library.apply + '</button></div>';
}

export function bindPortraitPicker(root,state,getItem,apply) {
  const library = libraryFor(getItem());
  const picker = root?.querySelector?.('.portrait-picker[data-art-kind="' + library.kind + '"]');
  if (!picker) return;
  const content = picker.querySelector('.portrait-browser');
  let pack, choice;
  const render = () => { content.innerHTML = browser(state,getItem(),pack,choice); };
  picker.addEventListener('toggle',() => {
    if (!picker.open) { content.replaceChildren(); return; }
    const item = getItem();
    choice = library.valid(item[library.field]) ? item[library.field] : null;
    pack = packFor(library.resolve(state,item));
    render();
  });
  content.addEventListener('click',event => {
    const button = event.target.closest('button');
    if (!button || !picker.open || !picker.isConnected) return;
    const {portraitPack,portraitId,portraitAction} = button.dataset;
    if (portraitPack) {
      pack = portraitPacks.find(entry => entry.id === portraitPack) || pack;
    } else if (library.valid(portraitId)) {
      choice = portraitId;
    } else if (portraitAction === 'auto') {
      choice = null;
      pack = packFor(library.resolve(state,{...getItem(),[library.field]:null}));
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
