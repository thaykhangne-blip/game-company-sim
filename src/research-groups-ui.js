import { ASP } from './feature-areas.js';
import { aspectTracks } from './aspect-features.js';
import { areaButton, aspectIcons } from './feature-area-ui.js';
import { studyRows } from './feature-tier-ui.js';
import { technologyGroups } from './game-technology.js';
import { RESEARCH, researchByKey, researchStatus } from './research.js';
import { RESEARCH_BRANCHES, researchUnlockBudget } from './research-progression.js';
import { tierName, tierProgress } from './technology-research.js';
import { uiIcon } from './ui-icons.js';
import { esc } from './utils.js';

// Use the production catalog for names, ordering and icons. Game systems
// spans multiple features and needs one home for its shared research path.
const tracks=technologyGroups.map(group=>({
  area:group.area,path:group.branch,title:group.label,icon:group.icon
})).concat(ASP.flatMap(([area])=>aspectTracks(area).map((track,index)=>({
  area,path:track.path,title:track.title,icon:aspectIcons[area][index]
}))),{area:'gameplay',path:'game-systems',title:'Game systems',icon:'settings'});
const studioIcons={production:'production',roster:'people','live-operations':'planner',
  'game-systems':'book','feature-design':'catalog'};
const studioBranches=RESEARCH_BRANCHES.map(branch=>({
  ...branch, topics:branch.topics.filter(id=>!researchByKey(id).track)
})).filter(branch=>branch.topics.length);
const areaOf=track=>tracks.find(group=>group.path===track)?.area;
export const researchDestination=topic=>topic.track?'area-'+areaOf(topic.track):
  studioBranches.find(branch=>branch.topics.includes(topic.id))?.id;

export function researchView(state){
  const focus=state.ui?.researchFocus;
  const studio=focus==='studio'||studioBranches.some(branch=>branch.id===focus);
  const area=ASP.find(([key])=>focus==='area-'+key)?.[0] || areaOf(focus) ||
    ASP.find(([key])=>key===state.ui?.researchArea)?.[0] || 'gameplay';
  return {studio,area};
}

function meter(title,label,count,total){
  return '<span class="lab-tier-meter'+(count===total?' is-complete':'')+'" role="progressbar" '+
    'aria-label="'+esc(title)+' · '+label+'" aria-valuemin="0" aria-valuemax="'+total+'" aria-valuenow="'+count+
    '" aria-valuetext="'+count+' of '+total+' learned">'+
    '<span>'+label+'</span><strong>'+count+'/'+total+'</strong>'+
    '<i aria-hidden="true" style="--learned:'+100*count/total+'%"></i></span>';
}

function groupSummary(title,icon,count,total,meters){
  return '<summary><span class="lab-name"><strong>'+uiIcon(icon)+'<span class="lab-title">'+esc(title)+'</span>'+
    '<em>'+count+'/'+total+' learned</em></strong></span>'+
    '<span class="lab-meters">'+meters+'</span><span class="rnd-nav-chevron" aria-hidden="true"></span></summary>';
}

// Every study in a set has the same prerequisites. Quote them once, with
// the real future price steps, without charging for a feature in the new set.
function unlockPath(state,tier){
  const budget=researchUnlockBudget(state,tier.studies[0].id,RESEARCH);
  if(!budget.ok || !budget.missing.length)return '';
  const steps=budget.pathCosts.slice(0,-1);
  return '<details class="lab-path" data-detail-key="lab-path:'+tier.id+'">'+
    '<summary>View unlock path · '+budget.prerequisiteCost.toLocaleString('en-US')+' RP</summary><ol>'+
    steps.map(({id,cost})=>'<li>'+esc(researchByKey(id).name)+' · '+cost.toLocaleString('en-US')+' RP</li>').join('')+
    '</ol><button type="button" class="bt" onclick="openReleaseResearch(\''+steps[0].id+'\')">'+
    'View '+esc(researchByKey(steps[0].id).name)+'</button></details>';
}

function featureGroup(state,group){
  const {path,title,icon,tiers,count,total}=group;
  const allowed=tiers[0].studies[0].requires.every(id=>state.research?.unlocked?.[id]);
  const meters=tiers.map(tier=>meter(title,tierName(tier),tier.count,tier.total)).join('');
  return '<details class="c tech-panel lab-group" data-research-track="'+path+
    '" data-detail-key="lab:'+path+'">'+groupSummary(title,icon,count,total,meters)+
    studyRows(state,tiers,{allowed,unlockPath})+
    '</details>';
}

function labRequirement(state){
  const id=state.research?.unlocked?.events?'feature-lab':'events';
  const {topic,cost,available,points}=researchStatus(state,id);
  return '<div class="lab-prerequisite"><span>'+uiIcon('lock')+
    (id==='events'?'Unlock the five core groups in each area with Live event development → Feature laboratory.':
      'Feature laboratory unlocks the five core groups in each area.')+'</span>'+
    '<button type="button" class="bt" onclick="researchTopic(\''+id+'\')"'+(available?'':' disabled')+'>'+
    'Research '+esc(topic.name)+' · '+cost+' RP</button>'+
    (available?'':'<small>Need '+(cost-points).toLocaleString('en-US')+' more RP</small>')+'</div>';
}

export function featureResearchProgress(state){
  return tracks.map(track=>{
    const tiers=tierProgress(state,track.path);
    return {...track,tiers,count:tiers.reduce((sum,t)=>sum+t.count,0),
      total:tiers.reduce((sum,t)=>sum+t.total,0)};
  });
}

export function featureResearchGroups(state,area,groups){
  const lab=!!state.research?.unlocked?.['feature-lab'];
  const buttons=ASP.map(([id,name,icon])=>{
    const list=groups.filter(group=>group.area===id);
    const count=list.reduce((sum,t)=>sum+t.count,0), total=list.reduce((sum,t)=>sum+t.total,0);
    return areaButton(id,name,icon,area===id,count+'/'+total+' learned',false,true);
  }).join('');
  return '<div class="live-feature-areas" role="group" aria-label="Feature category">'+buttons+'</div>'+
    (lab?'':labRequirement(state))+'<div id="research-groups">'+groups.filter(group=>group.area===area)
      .map(group=>featureGroup(state,group)).join('')+'</div>';
}

// The remaining upgrades have individual prerequisites and level caps.
// Keep them out of the feature counts, including the separate polish levels.
export function studioResearchGroups(state,renderCard){
  return studioBranches.map(branch=>{
    const topics=branch.topics.map(researchByKey);
    const rows=topics.map(topic=>researchStatus(state,topic.id));
    const count=rows.filter(status=>status.unlocked).length;
    const ready=rows.filter(status=>status.available).length;
    const meters='<span class="lab-ready">'+(count===topics.length?'Completed':ready+' ready to research')+'</span>';
    return '<details class="c tech-panel lab-group" data-research-branch="'+branch.id+
      '" data-detail-key="lab:studio:'+branch.id+'"'+(state.ui?.researchFocus===branch.id?' open':'')+'>'+
      groupSummary(branch.name,studioIcons[branch.id],count,topics.length,meters)+
      '<div class="research-compact-list">'+topics.map(topic=>renderCard(state,topic)).join('')+'</div></details>';
  }).join('');
}
