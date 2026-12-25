import { portraitPicker } from './portrait-picker.js';
import { esc } from './utils.js';
import { itemArt } from './gacha-art.js';
import { frameworkIconLabel } from './roster-framework-icons.js';
import { synergyLabel } from './character-synergy.js';

function linkedEquipment(state,entry) {
  const {character,item,links,pending} = entry;
  const label = character ? 'Signature weapon'+(links.length>1?'s':'') : 'Signature owner';
  const empty = character ? 'No signature weapon' : 'No signature owner';
  const pendingCopy = pending === 1 ? '1 signature weapon pending release' : pending+' signature weapons pending release';
  return '<section class="profile-links"><h3>'+label+'</h3>'+
    links.map(pair => {
      const description = character ? [pair.type,pair.role] : [pair.element,pair.role];
      const title = character ? 'View '+pair.n : 'Signature weapon for '+pair.n;
      return '<button type="button" data-profile-link="'+pair.id+'" onclick="rosterDetails('+pair.id+')" '+
        'aria-label="'+esc(title)+'">'+itemArt(state,pair)+'<span><b>'+esc(pair.n)+'</b>'+
        '<small>'+esc([pair.t[0]+'★',...description].filter(Boolean).join(' · '))+'</small></span>'+
        '<span aria-hidden="true">›</span></button>';
    }).join('')+
    (pending ? '<p class="mu">'+pendingCopy+'</p>' : !links.length ?
      '<p class="mu">'+(item.signatureCharacterId ? 'Owner pending release' : empty)+'</p>' : '')+
    '</section>';
}

export function releasedProfile(state,entry,index,quality,production) {
  const {item,character,rarity,tier,version} = entry;
  const stats = [
    ['Power',Number.isFinite(item.pw) ? item.pw : '—'],
    [character?'Combat role':'Function',item.role && frameworkIconLabel(state.framework,character?'roles':'functions',item.role)],
    ...(character ? [['Element',item.element && frameworkIconLabel(state.framework,'elements',item.element)]] : []),
    ['Weapon type',item.type && frameworkIconLabel(state.framework,'types',item.type)]
  ];
  const synergy=character ? synergyLabel(index.characters.map(row=>row.item),item) : '';
  return '<button type="button" class="profile-close" aria-label="Close profile" onclick="mc(0)">×</button>'+
    '<article class="release-profile" data-profile-id="'+item.id+'" data-rarity="'+rarity+'">'+
    '<div class="profile-overview"><div class="profile-art">'+itemArt(state,item)+
    '<span aria-label="'+rarity+' stars">'+'★'.repeat(Number(rarity))+'</span></div>'+
    '<div class="profile-spec"><strong>'+esc([tier,character?'Character':'Weapon',version].filter(Boolean).join(' · '))+'</strong>'+
    '<dl>'+stats.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+esc(value ?? '—')+'</dd></div>').join('')+
    '</dl>'+linkedEquipment(state,entry)+'</div></div>'+
    portraitPicker(state,item)+
    (item.characterOrigin==='variant'?'<p class="mu">Alternate version of '+esc(item.baseCharacterName||'a released character')+'</p>':'')+
    (synergy?'<p class="profile-synergy">'+esc(synergy)+'</p>':'')+
    (item.lore?'<p class="profile-story">'+esc(item.lore)+'</p>':'')+
    '<details><summary>Quality and player response</summary>'+quality+'</details>'+
    '<details><summary>Production history</summary><p class="mu">'+
      esc([item.style,...(item.features||[])].filter(Boolean).join(' · ') || 'Standard production scope')+
      '</p><div class="config-form">'+production+'</div></details></article>';
}
