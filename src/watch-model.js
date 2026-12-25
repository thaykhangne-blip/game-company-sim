// Fictional Watch channel. Video countdowns, chat and engagement are simulated
// from in-game days, never connected to any real streaming/video service.
import { watchVideoComments } from './watch-comments.js';
const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const MAX_VIDEOS=100, MAX_HIGHLIGHTS=4;
function ensureWatch(state){
  if(!record(state.watchChannel))state.watchChannel={version:1,nextId:0,videos:[]};
  return state.watchChannel;
}
function validWatchState(state){
  const ch=state?.watchChannel;
  if(ch==null)return true;
  return record(ch)&&ch.version===1&&integer(ch.nextId)&&Array.isArray(ch.videos)&&
    ch.videos.length<=MAX_VIDEOS&&new Set(ch.videos.map(v=>v.id)).size===ch.videos.length&&
    ch.videos.every(v=>record(v)&&integer(v.id)&&v.id>0&&v.id<=ch.nextId&&
      (v.launch===undefined||v.launch===true&&v.type==='livestream'&&v.planId==null)&&
      ['livestream','showcase'].includes(v.type)&&typeof v.title==='string'&&
      v.title.length>0&&v.title.length<=90&&
      (v.updateName==null||typeof v.updateName==='string'&&v.updateName.length<=90)&&
      integer(v.day)&&integer(v.createdDay)&&
      (v.planId==null||integer(v.planId)&&v.planId>0)&&
      (v.featuredId==null||integer(v.featuredId)&&v.featuredId>0)&&
      Array.isArray(v.highlights)&&v.highlights.length<=MAX_HIGHLIGHTS&&
      v.highlights.every(key=>typeof key==='string'&&key.length<=90)&&
      Array.isArray(v.others)&&v.others.length<=100&&
      v.others.every(key=>typeof key==='string'&&key.length<=90)&&
      (v.contentNames==null||record(v.contentNames)&&Object.entries(v.contentNames).length<=100&&
        Object.entries(v.contentNames).every(([key,name])=>key.length<=90&&
          typeof name==='string'&&name.length<=90))&&
      (v.premiered==null||typeof v.premiered==='boolean')&&
      (v.prompted==null||typeof v.prompted==='boolean')&&
      (v.acknowledged==null||typeof v.acknowledged==='boolean'));
}
const videos=state=>state?.watchChannel?.videos||[];
function videoForPlan(state,id){return videos(state).find(v=>v.type==='livestream'&&!v.launch&&v.planId===id)||null;}

// The first release has no update plan ID. Keep one Watch entry per title and
// move its premiere with the planner until the game actually goes live.
export function scheduleLaunchLivestream(state) {
  const auth=state.executivePlanning?.launch;
  if (auth?.status!=='approved' || !auth.directives.launchMarketing?.livestream ||
      !state.lw || ![2,3].includes(state.ph)) return null;
  const ch=ensureWatch(state);
  let video=ch.videos.find(row=>row.launch);
  if (video?.premiered) return null;
  if (!video) {
    if (ch.videos.length>=MAX_VIDEOS) return null;
    video={id:++ch.nextId,type:'livestream',launch:true,createdDay:state.d,
      title:(state.g.n+' · Launch livestream').slice(0,90),updateName:'Game launch',
      premiered:false,prompted:false,acknowledged:false};
    ch.videos.unshift(video);
  }
  const heroes=(state.items||[]).filter(item=>item.done && item.t==='5c').slice(0,3);
  const events=(state.updates||[]).filter(row=>row.launchEvent && row.done);
  const entries=[...heroes.map(item=>['r:'+item.id,item.n]),...events.map(row=>['u:'+row.id,row.name])]
    .slice(0,MAX_HIGHLIGHTS).map(([key,name])=>[key,String(name).slice(0,90)]);
  video.day=state.ph===3 ? state.d : (state.lw-1)*7;
  video.contentNames=Object.fromEntries(entries);
  video.highlights=Object.keys(video.contentNames);
  video.others=[];
  return video;
}
// Keep an unplayed developer livestream in the week immediately preceding
// its release when a mandatory extension moves that release date.
function moveLivestreamForDelay(state,planId,newReleaseWeek) {
  const video=videoForPlan(state,planId);
  if(!video || video.premiered || state.d>=video.day ||
     !integer(newReleaseWeek) || newReleaseWeek<2)return null;
  const weekday=video.day%7;
  const nextDay=(newReleaseWeek-2)*7+weekday;
  if(nextDay<=state.d)return null;
  const previousDay=video.day;
  video.day=nextDay;
  return {video,previousDay,nextDay};
}
function watchPlanningNeeded(state,plan){
  return !!(state?.ph===3&&plan&&['draft','qa','ready'].includes(plan.status)&&
    plan.livestream===true&&!videoForPlan(state,plan.id));
}
function packageContents(state,plan){
  return (plan?.contentKeys||[]).map(key=>{
    const delivered=state.releaseContent?.[key];
    const source=key.startsWith('u:')?(state.updates||[]).find(x=>'u:'+x.id===key):
      key.startsWith('r:')?(state.items||[]).find(x=>'r:'+x.id===key):null;
    return {key,name:String(delivered?.name||delivered?.job?.lb||source?.n||source?.name||key).slice(0,90)};
  });
}
function videoContentNames(state,video) {
  const plan=(state.releasePlans||[]).find(p=>p?.id===video.planId);
  const names=Object.fromEntries(packageContents(state,plan).map(entry=>[entry.key,entry.name]));
  for (const key of [...(video.highlights||[]),...(video.others||[])]) {
    if (Object.hasOwn(names,key)) continue;
    const saved=state.releaseContent?.[key];
    const source=key.startsWith('u:')?(state.updates||[]).find(item=>'u:'+item.id===key):
      key.startsWith('r:')?(state.items||[]).find(item=>'r:'+item.id===key):null;
    const value=saved?.name||saved?.job?.lb||source?.n||source?.name;
    if(typeof value==='string'&&value.trim())Object.defineProperty(names,key,{
      value:value.trim().slice(0,90),enumerable:true,configurable:true,writable:true
    });
  }
  // Snapshot retains original names if old plans or content are removed.
  if(record(video.contentNames))for(const [key,name] of Object.entries(video.contentNames))
    Object.defineProperty(names,key,{value:name,enumerable:true,configurable:true,writable:true});
  return names;
}
function premiereWindow(state,plan){
  const release=integer(plan?.targetWeek)&&plan.targetWeek>0?(plan.targetWeek-1)*7:null;
  return {release,min:release===null?Math.max(0,state.d):Math.max(0,state.d,release-7),
    max:release===null?null:release+7};
}
function planWatchLivestream(state,planId,{title,day,highlights=[]}){
  const plan=(state?.releasePlans||[]).find(p=>p.id===planId);
  if(state?.ph!==3||!plan||!['draft','qa','ready'].includes(plan.status)||
      plan.livestream!==true)return {ok:false,error:'Include a livestream in Edit package first.'};
  const window=premiereWindow(state,plan);
  if(window.max===null)return {ok:false,error:'Choose a release week before scheduling a livestream.'};
  if(!integer(day)||day<window.min||day>window.max)
    return {ok:false,error:'Schedule the premiere within seven days of the release, not in the past.'};
  if(typeof title!=='string'||!title.trim()||title.trim().length>90)
    return {ok:false,error:'Enter a livestream title of up to 90 characters.'};
  const keys=packageContents(state,plan).map(x=>x.key);
  if(!Array.isArray(highlights)||highlights.length>MAX_HIGHLIGHTS||
    new Set(highlights).size!==highlights.length||highlights.some(k=>!keys.includes(k)))
    return {ok:false,error:'Select up to four highlights from the current package.'};
  const channel=ensureWatch(state),old=videoForPlan(state,planId);
  if(old&&(old.premiered||state.d>=old.day))
    return {ok:false,error:'A premiered livestream cannot be rescheduled.'};
  if(!old&&channel.videos.length>=MAX_VIDEOS)
    return {ok:false,error:'Watch has reached its archive limit.'};
  const video=old||{id:++channel.nextId,type:'livestream',planId,createdDay:state.d,
    premiered:false,prompted:false,acknowledged:false};
  const contentNames=Object.fromEntries(packageContents(state,plan).map(entry=>[entry.key,entry.name]));
  Object.assign(video,{title:title.trim(),updateName:String(plan.name||title).slice(0,90),
    day,highlights:[...highlights],others:keys.filter(k=>!highlights.includes(k)),contentNames});
  if(!old)channel.videos.unshift(video);
  return {ok:true,video};
}
function createShowcase(state,featuredId,title,day){
  const item=(state?.items||[]).find(item=>item.id===featuredId&&item.done);
  if(!item||!integer(day)||day<state.d||day>state.d+70||
    typeof title!=='string'||!title.trim()||title.trim().length>90)
    return {ok:false,error:'Choose a finished character or weapon and a date within ten weeks.'};
  const channel=ensureWatch(state);
  if(channel.videos.length>=MAX_VIDEOS)return {ok:false,error:'Watch archive is full.'};
  const video={id:++channel.nextId,type:'showcase',title:title.trim(),day,createdDay:state.d,
    featuredId,highlights:[],others:[],premiered:false,prompted:false,acknowledged:false};
  channel.videos.unshift(video);
  return {ok:true,video};
}
function videoStatus(state,video){
  return state.d<video.day?'scheduled':state.d===video.day?'premiere':'replay';
}
function videoMetrics(state,video){
  if(state.d<video.day)return {views:0,likes:0,watching:0,comments:[]};
  const elapsed=Math.max(0,state.d-video.day),audience=Math.max(0,Number(state.mau)||0);
  const reach=Math.max(400,Math.round(audience*.12+1100+video.id*71));
  const views=Math.min(2000000,Math.round(reach*(1+Math.log1p(elapsed)*.33)));
  const likes=Math.round(views*(.09+(video.id%5)*.012));
  const watching=elapsed===0?Math.round(views*.18):0;
  const count=elapsed===0?8:Math.min(10,5+elapsed);
  const comments=watchVideoComments(state,video,count,videoContentNames(state,video));
  return {views,likes,watching,comments};
}
function premiereScenes(state,video){
  if(video.type==='showcase'){
    const item=(state.items||[]).find(i=>i.id===video.featuredId);
    const weapon=item?.t?.endsWith('w');
    return [{icon:'🎬',title:weapon?'Official weapon showcase':'Official character showcase',
      detail:item?.n||video.title},
      {icon:weapon?'🗡️':'⚔️',title:weapon?'Weapon gameplay':'Combat showcase',
        detail:weapon?'Weapon use, effects and equipment options':'Gameplay, abilities and team options'},
      {icon:'✨',title:'Showcase complete',detail:'Thanks for watching'}];
  }
  const lookup=new Map(Object.entries(videoContentNames(state,video)));
  return [{icon:'🔴',title:video.launch?'Game launch livestream':'Developer update livestream',detail:video.title},
    ...video.highlights.map(key=>({icon:'🌟',title:'FEATURED HIGHLIGHT',detail:lookup.get(key)||'Featured addition'})),
    ...(video.others.length?[{icon:'📋',title:'Other update additions',
      detail:video.others.map(key=>lookup.get(key)||'Other addition').join(' · ')}]:[]),
    {icon:'🎉',title:'See you in the next version!',detail:state.g?.n||'Thanks for watching'}];
}
function advanceWatch(state){
  let newlyPremiered=[];
  for(const video of videos(state)){
    if(!video.launch&&state.d>=video.day&&!video.premiered){
      video.premiered=true;
      newlyPremiered.push(video);
    }
  }
  return newlyPremiered;
}
function nextWatchPremiere(state){return videos(state).find(v=>v.premiered&&!v.prompted)||null;}
function acknowledgePremiere(state,id){
  const video=videos(state).find(v=>v.id===id);
  if(!video||!video.premiered)return false;
  video.prompted=true;video.acknowledged=true;
  return true;
}
export {ensureWatch,validWatchState,videos,videoForPlan,watchPlanningNeeded,packageContents,
  premiereWindow,planWatchLivestream,createShowcase,videoStatus,videoMetrics,premiereScenes,
  advanceWatch,nextWatchPremiere,acknowledgePremiere,moveLivestreamForDelay};
