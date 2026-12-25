import { runtime } from './state.js';
import { esc } from './utils.js';
import { itemArt } from './gacha-art.js';
import { frameworkIcon, frameworkIconLabel } from './roster-framework-icons.js';
import { collectionDefaults, collectionPageSize, releasedGroups, releasedRosterIndex } from './released-roster.js';

// Each title and each half of the collection has its own temporary view.
// A simulation redraw should not reset the search or write it into a save.
const sessions = new WeakMap();
function sessionFor(state,index) {
  let session = sessions.get(state.g);
  if (!session) {
    session = {kind:index.characters.length ? 'characters' : 'weapons',
      characters:{...collectionDefaults},weapons:{...collectionDefaults}};
    sessions.set(state.g,session);
  }
  return session;
}

const control = key => ' type="button" data-gallery-key="'+key+'" onclick="releasedRosterAction(this)"';
const pressed = yes => ' aria-pressed="'+yes+'"';
const filterFields = ['element','type','role','tier','signature'];
const unique = values => [...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b));
const select = (view,key,label,options) => '<label><span>'+label+'</span>' +
  '<select data-gallery-key="'+key+'" onchange="releasedRosterAction(this)">' +
  options.map(([id,name])=>'<option value="'+esc(id)+'"'+(view[key]===id?' selected':'')+'>'+
    esc(name)+'</option>').join('')+'</select></label>';

function controls(state,index,session) {
  const {kind}=session, heroes=kind==='characters', entries=index[kind], view=session[kind];
  const field = (key,label,group) => select(view,key,label,[['','All'],
    ...unique(entries.map(row=>key==='tier'?row.tier:row.item[key])).map(value=>
      [value,group?frameworkIconLabel(state.framework,group,value):value])]);
  const active = filterFields.filter(key=>view[key]).length;
  const groupings = [['smart','Smart'],['rarity','Rarity'],['tier','Banner type'],
    ...(heroes?[['element','Element']]:[]),['role',heroes?'Role':'Function'],
    ['type','Weapon type'],['release','Release'],['none','No groups']];
  return '<div class="collection-toolbar"><div class="collection-switch" role="group" aria-label="Collection">' +
    ['characters','weapons'].map(key=>'<button'+control('kind:'+key)+pressed(kind===key)+'>'+
      (key==='characters'?'Characters':'Weapons')+' <b>'+index[key].length+'</b></button>').join('')+'</div>'+
    '<input type="search" data-gallery-key="query" maxlength="100" autocomplete="off" spellcheck="false" '+
    'aria-label="Search released '+kind+'" placeholder="'+(heroes?'Search name, role or signature…':'Search weapon, owner or type…')+
    '" value="'+esc(view.query)+'" oninput="releasedRosterAction(this)">'+
    '<div class="collection-stars" role="group" aria-label="Rarity">'+
    ['','5','4'].map(value=>'<button'+control('rarity:'+value)+pressed(view.rarity===value)+'>'+
      (value?value+'★':'All')+'</button>').join('')+'</div></div>'+
    '<div class="collection-options">'+select(view,'group','Group by',groupings)+
    select(view,'sort','Sort',[['newest','Newest'],['name','Name A–Z'],['power','Power']])+
    '<button'+control('filters')+' aria-expanded="'+!!view.expanded+'" aria-controls="collection-filters"'+
      pressed(!!view.expanded || !!active)+'>Filters'+(active?' ('+active+')':'')+'</button>'+
    '<button'+control('reset')+'>Reset</button></div>'+
    '<div class="collection-filters" id="collection-filters"'+(view.expanded?'':' hidden')+'>'+
    (heroes?field('element','Element','elements'):'')+
    field('role',heroes?'Combat role':'Function',heroes?'roles':'functions')+
    field('type','Weapon type','types')+field('tier','Banner type')+
    select(view,'signature',heroes?'Signature weapon':'Signature owner',
      [['','All'],['paired','With signature'],['unpaired','Without signature']])+'</div>';
}

function card(state,entry) {
  const {item,character,rarity,tier,links}=entry;
  const group=character?'elements':'types', value=character?item.element:item.type;
  const icon=value?frameworkIcon(state.framework,group,value):'';
  const link=links[0];
  const subtitle = character ? [item.element,item.role] : [item.type,link ? link.n+'’s signature' : item.role];
  return '<button type="button" class="collection-card" data-gallery-key="member:'+item.id+
    '" data-rarity="'+rarity+'" onclick="rosterDetails('+item.id+',this)" aria-label="'+
    esc([item.n,rarity+'★',tier,...subtitle,...(character&&link?['Signature weapon '+link.n]:[])].filter(Boolean).join(', '))+'">'+
    '<span class="collection-art">'+itemArt(state,item)+
    (icon?'<span class="collection-element" title="'+esc(value)+'">'+esc(icon)+'</span>':'')+
    (link?'<span class="collection-pair" title="'+esc((character?'Signature weapon · ':'Signature for ')+link.n)+'">'+
      itemArt(state,link)+'</span>':'')+
    '<span class="collection-rank" aria-hidden="true">'+'★'.repeat(Number(rarity))+'</span></span>'+
    '<span class="collection-caption"><strong>'+esc(item.n || 'Unnamed')+'</strong><small>'+
    esc(subtitle.filter(Boolean).join(' · ') || tier)+'</small><span>'+tier+
    (Number.isFinite(item.pw)?' · Power '+item.pw:'')+'</span></span></button>';
}

function results(state,entries,view) {
  const {count,shown,groups}=releasedGroups(entries,view);
  const summary = '<p class="collection-count" role="status">'+shown+' of '+count+
    (count===1?' result':' results')+'</p>';
  if (!count) return summary+'<div class="collection-empty">'+(entries.length ?
    'No matches. <button class="bt"'+control('clear')+'>Clear search and filters</button>':
    'No released members in this group yet.')+'</div>';
  return summary+groups.map(group=>'<section class="collection-group">'+
    (group.name?'<h4>'+esc(group.name)+' <small>'+group.total+'</small></h4>':'')+
    '<div class="collection-grid">'+group.entries.map(entry=>card(state,entry)).join('')+
    '</div></section>').join('')+(shown<count?'<button class="bt collection-more"'+control('more')+
    '>Show '+Math.min(collectionPageSize,count-shown)+' more</button>':'');
}

function body(state,index,session) {
  return controls(state,index,session)+'<div class="collection-results">'+
    results(state,index[session.kind],session[session.kind])+'</div>';
}

export function releasedCollection(state,index,{ standalone = false } = {}) {
  const size=index.entries.size;
  return '<section id="released-roster" class="c released-collection" tabindex="-1" aria-labelledby="collection-heading">'+
    '<div class="workspace-header"><h3 id="collection-heading">Released roster</h3>'+
    (size && !standalone?'<button class="bt"'+control('top')+'>Back to production ↑</button>':'')+'</div>'+
    (size?'<div class="collection-browser">'+body(state,index,sessionFor(state,index))+'</div>':
      '<p class="mu">Released characters and weapons will appear here.</p>')+'</section>';
}

export function collectionShortcut(count) {
  return count ? '<button class="bt"'+control('jump')+'>Released roster · '+count+' ↓</button>' : '';
}

function findControl(root,key) {
  return root?.querySelector('[data-gallery-key="'+key+'"]');
}

export function releasedRosterAction(sender) {
  const state=runtime.S, root=document.querySelector('#released-roster');
  if (!sender?.isConnected || !root || state?.ph!==3) return;
  const key=sender.dataset.galleryKey;
  if (key==='jump' || key==='top') {
    const target=key==='jump'?root:findControl(document,'jump');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:key==='jump'?'start':'center'});
    return;
  }
  if (!root.contains(sender)) return;
  const index=releasedRosterIndex(state), session=sessionFor(state,index);
  const view=session[session.kind];
  let focus=key;
  if (key==='query') {
    view.query=sender.value;
    view.limit=collectionPageSize;
    root.querySelector('.collection-results').innerHTML=results(state,index[session.kind],view);
    return;
  }
  if (key==='filters') {
    view.expanded=!view.expanded;
  } else if (key==='kind:characters' || key==='kind:weapons') {
    session.kind=key.split(':')[1];
  } else if (key==='more') {
    const previous=root.querySelectorAll('.collection-card').length;
    view.limit+=collectionPageSize;
    root.querySelector('.collection-results').innerHTML=results(state,index[session.kind],view);
    root.querySelectorAll('.collection-card')[previous]?.focus({preventScroll:true});
    return;
  } else if (key==='clear' || key==='reset') {
    session[session.kind]={...collectionDefaults};
    focus='query';
  } else {
    if (key.startsWith('rarity:')) view.rarity=key.split(':')[1];
    else if (filterFields.includes(key) || key==='group' || key==='sort') view[key]=sender.value;
    else return;
    view.limit=collectionPageSize;
  }
  root.querySelector('.collection-browser').innerHTML=body(state,index,session);
  findControl(root,focus)?.focus({preventScroll:true});
}

export function captureCollectionFocus() {
  const element=document.activeElement;
  const root = element?.closest?.('#released-roster, #released-banners');
  if (!root || !element.dataset?.galleryKey) return null;
  return {game:runtime.S.g,root:root.id,key:element.dataset.galleryKey,start:element.selectionStart,end:element.selectionEnd};
}

export function restoreCollectionFocus(saved) {
  if (!saved || saved.game!==runtime.S.g) return;
  const node=findControl(document.getElementById(saved.root),saved.key);
  node?.focus({preventScroll:true});
  if (saved.start!=null) node?.setSelectionRange(saved.start,saved.end);
}
