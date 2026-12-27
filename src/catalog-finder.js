import { ASP, foundations } from './feature-areas.js';
import { aspectFeatures } from './aspect-features.js';
import { LIVE_FEATURES } from './config.js';
import { options, technologyGroups } from './game-technology.js';
import { optionTopic, featureTopic, tierName, starters } from './technology-research.js';
import { RESEARCH, researchStatus } from './research.js';
import { RESEARCH_BRANCHES } from './research-progression.js';
import { runtime } from './state.js';
import { uiIcon } from './ui-icons.js';
import { esc } from './utils.js';

const areaNames=Object.fromEntries(ASP);
const normalize=value=>value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'')
  .replace(/[^a-z0-9]+/g,' ').trim();

// Search the catalogs, not the DOM. A filter or a closed panel can hide a
// perfectly good match. The keys distinguish old launch aliases from live IDs.
function indexRows(view){
  if(view==='lab')return starters.map(item=>({
    key:item.id,title:item.name,path:item.groupName+' · Tier I · Available at launch'
  })).concat(RESEARCH.map(topic=>{
    const branch=RESEARCH_BRANCHES.find(b=>b.topics.includes(topic.id));
    const feature=LIVE_FEATURES.find(item=>item.research===topic.id);
    const title=topic.name;
    const path=topic.track?topic.groupName+' · '+tierName(topic):
      [branch?.name,feature?.name].filter(Boolean).join(' · ');
    return {key:topic.id,title,path,topic,aliases:topic.unlocks.join(' ')};
  }));
  const launch=view==='launch';
  const features=launch?[...foundations,...aspectFeatures.filter(item=>!item.researchTier)]:LIVE_FEATURES;
  const rows=features.map(item=>{
    const topic=featureTopic(item.id);
    const path=[areaNames[item.group],item.aspectTrack && item.description,topic?tierName(topic):item.aspectTrack && 'Tier I']
      .filter(Boolean).join(' · ');
    return {key:launch?item.launchId||item.id:item.id,title:item.name,path,area:item.group,
      track:item.aspectTrack,study:topic?.id||item.research};
  });
  for(const item of options){
    const topic=optionTopic(item.id);
    if(launch && topic)continue;
    const group=technologyGroups.find(group=>group.id===item.group);
    const kind=item.section==='text'?' text':item.section==='voice'?' voice':'';
    rows.push({key:'option:'+item.id,title:item.label+kind,path:group.label+' · '+(topic?tierName(topic):'Tier I'),
      area:group.area,option:item.id,study:topic?.id,aliases:item.id});
  }
  return rows;
}
const catalogs=new Map();
function catalog(view){
  if(!catalogs.has(view))catalogs.set(view,indexRows(view).map(row=>({...row,
    name:normalize(row.title),search:normalize([row.title,row.path,row.aliases].join(' '))})));
  return catalogs.get(view);
}
export function catalogItem(view,key){
  return catalog(view).find(row=>row.key===key);
}

export function catalogMatches(view,query){
  const text=normalize(query);
  if(!text)return [];
  const words=text.split(' ');
  const rank=row=>row.name===text?0:row.name.startsWith(text)?1:row.name.includes(text)?2:3;
  return catalog(view).filter(row=>words.every(word=>row.search.includes(word))).sort((a,b)=>rank(a)-rank(b));
}

export function catalogFinder(view){
  const hint=view==='lab'?'Search studies or upgrades':'Search all features';
  return '<div class="catalog-finder" data-finder="'+view+'" role="search" onkeydown="catalogSearchKey(event)">'+
    '<label>'+uiIcon('search')+'<input type="search" autocomplete="off" maxlength="80" '+
    'aria-label="'+hint+'" placeholder="'+hint+'" oninput="searchCatalog(this)"></label>'+
    '<div class="catalog-matches" hidden></div></div>';
}

export function searchCatalog(input){
  const root=input.closest('[data-finder]'), view=root.dataset.finder;
  const results=root.querySelector('.catalog-matches');
  const rows=catalogMatches(view,input.value);
  results.hidden=!input.value.trim();
  results.innerHTML=results.hidden?'':'<small role="status">'+(rows.length?
    rows.length+' match'+(rows.length===1?'':'es')+(rows.length>10?' · Showing the first 10':''):
    'No matches. Try another name.')+'</small>'+rows.slice(0,10).map(row=>{
      const {key,title,path,topic}=row;
      const status=topic && researchStatus(runtime.S,key);
      const label=!status?'':status.unlocked?'Learned':status.missing.length?'Prerequisites':status.cost+' RP';
      const action=view==='lab'?'openReleaseResearch':'showFeature';
      return '<div><button type="button" class="catalog-result" onclick="'+action+'(\''+key+'\')">'+
        '<strong>'+esc(title)+'</strong><small>'+esc([path,label].filter(Boolean).join(' · '))+'</small></button>'+
        (status && !status.unlocked?'<button type="button" class="bt" onclick="trackResearch(\''+key+
          '\')" aria-label="Track '+esc(title)+'">Track</button>':'')+'</div>';
    }).join('');
}

// Simulation refreshes rebuild #main. Keep an active query and caret local to
// that workspace instead of putting half-typed search text into a game save.
export function captureFinder(){
  const input=document.activeElement;
  if(!input?.matches?.('.catalog-finder input'))return null;
  return {value:input.value,start:input.selectionStart,end:input.selectionEnd};
}
export function restoreFinder(saved){
  if(!saved)return;
  const input=document.querySelector('.catalog-finder input');
  if(!input)return;
  input.value=saved.value;
  input.setSelectionRange(saved.start,saved.end);
  searchCatalog(input);
  input.focus({preventScroll:true});
}

export function catalogSearchKey(event){
  const root=event.currentTarget,input=root.querySelector('input');
  const buttons=[...root.querySelectorAll('.catalog-result')];
  const index=buttons.indexOf(event.target);
  if(event.key==='Escape'){
    event.stopPropagation();
    input.value='';
    searchCatalog(input);
    input.focus();
  }else if(event.key==='Enter' && event.target===input){
    if(buttons.length){
      input.blur();
      buttons[0].click();
    }
  }
  else if(event.key==='ArrowDown' && buttons.length)buttons[Math.min(index+1,buttons.length-1)].focus();
  else if(event.key==='ArrowUp' && index>=0)(buttons[index-1]||input).focus();
  else return;
  event.preventDefault();
}
