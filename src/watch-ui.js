// Watch presentation: fictional platform with premiere countdown, staged video
// player and simulated live chat; no external streams or uploaded media.
import {runtime} from './state.js';
import {esc,n} from './utils.js';
import {R,hud} from './ui.js';
import {save} from './storage.js';
import {pendingReleasePlan} from './release-planning.js';
import {ensureWatch,videos,videoForPlan,watchPlanningNeeded,packageContents,
  premiereWindow,planWatchLivestream,createShowcase,videoStatus,videoMetrics,
  premiereScenes,acknowledgePremiere} from './watch-model.js';
const activeScene=new Map();
const field=id=>document.querySelector('#'+id);
const fmtDay=day=>'Week '+(Math.floor(day/7)+1)+' · Day '+(day%7+1);
function watchVideoCard(state,video,active=false){
  const status=videoStatus(state,video), metrics=videoMetrics(state,video);
  return '<button type="button" class="watch-video-card'+(active?' is-active':'')+
    '" onclick="selectWatchVideo('+video.id+')">' +
    '<span class="watch-video-thumbnail"><span>'+ (video.type==='livestream'?'🔴':'🌟') +
    '</span><b>'+esc(status==='scheduled'?'PREMIERES SOON':status==='premiere'?'LIVE PREMIERE':'WATCH NOW')+
    '</b></span><span class="watch-video-info"><strong>'+esc(video.title)+'</strong>'+
    '<small>'+esc(fmtDay(video.day))+' · '+n(metrics.views)+' views</small></span></button>';
}
function watchPlanner(state,plan){
  if(!plan||!watchPlanningNeeded(state,plan))return '';
  const range=premiereWindow(state,plan),contents=packageContents(state,plan);
  const choices=Array.from({length:Math.min(15,range.max-range.min+1)},(_,i)=>range.min+i);
  return '<section class="watch-planner" data-watch-livestream-required="'+plan.id+'">'+
    '<div class="watch-header"><div><span class="home-kicker">ACTION REQUIRED</span><h3>📡 Plan your developer livestream</h3>'+
    '<p class="mu">Release '+esc(plan.name)+' · Highlight up to four packaged additions; all others will be mentioned.</p></div>'+
    '<span class="watch-required">! TIME PAUSED</span></div>'+
    '<div class="watch-fields"><label>Video title<input id="watch-title" maxlength="90" value="'+
    esc((state.g?.n||'Game')+' | '+plan.name+' Developer Program')+'"></label>'+
    '<label>Premiere date<select id="watch-day">'+
    choices.map(day=>'<option value="'+day+'">'+esc(fmtDay(day))+'</option>').join('')+
    '</select></label></div>'+
    '<div class="watch-highlights"><b>Featured highlights</b>'+
    (contents.length?contents.map((entry,i)=>'<label><input type="checkbox" class="watch-highlight" value="'+
      esc(entry.key)+'"'+(i===0?' checked':'')+'><span>'+esc(entry.name)+'</span></label>').join(''):
      '<p class="mu">No packaged content yet. Add release content in Edit package to select highlights.</p>')+
    '</div><div class="watch-planner-foot"><small>Scheduled within 7 days of release · Optional highlights</small>'+
    '<button class="bt on" onclick="saveWatchLivestream('+plan.id+')">Schedule premiere</button></div>'+
    '<p id="watch-form-error" class="bad" role="alert"></p></section>';
}
function showcasePlanner(state){
  const completed=(state.items||[]).filter(item=>item.done&&['5c','4c','5w','4w'].includes(item.t));
  if(!completed.length)return '';
  return '<section class="watch-showcase-planner"><div class="watch-header"><div>'+
    '<span class="home-kicker">VIDEO STUDIO</span><h3>🎬 Create a character or weapon showcase</h3></div></div>'+
    '<div class="watch-fields"><label>Featured character or weapon<select id="watch-showcase-item">'+
      completed.slice(-40).map(item=>'<option value="'+item.id+'">'+esc(item.n)+'</option>').join('')+
    '</select></label><label>Premiere week<select id="watch-showcase-day">'+
    Array.from({length:11},(_,i)=>state.d+i*7).map(day=>
      '<option value="'+day+'">'+esc(fmtDay(day))+'</option>').join('')+
    '</select></label></div>'+
    '<div class="watch-fields"><label>Video title<input id="watch-showcase-title" maxlength="90" placeholder="Official character showcase"></label>'+
    '<div class="watch-submit">'+
      '<button class="bt" onclick="publishWatchShowcase()">Schedule showcase</button></div></div>'+
    '<p id="watch-showcase-error" class="bad" role="alert"></p></section>';
}
function watchPlayer(state,video){
  if(!video)return '<div class="watch-no-video"><span>📺</span><h3>Your studio channel</h3>'+
    '<p>Schedule a livestream or showcase to start your video library.</p></div>';
  const status=videoStatus(state,video),metrics=videoMetrics(state,video);
  if(status==='scheduled'){
    const days=video.day-state.d;
    return '<div class="watch-player-countdown" data-watch-countdown="'+video.id+'">'+
      '<span class="watch-countdown-icon">🎥</span><span class="home-kicker">UPCOMING PREMIERE</span>'+
      '<strong>'+esc(video.title)+'</strong><div class="watch-countdown-clock">'+days+
      '<span> IN-GAME DAY'+(days===1?'':'S')+'</span></div>'+
      '<p>Starts '+esc(fmtDay(video.day))+'</p></div>';
  }
  const scenes=premiereScenes(state,video);
  const index=Math.min(scenes.length-1,activeScene.get(video.id)||0);
  const current=scenes[index];
  const comments=metrics.comments.slice(0,Math.min(metrics.comments.length,(index+1)*3));
  return '<div class="watch-player-wrap"><div class="watch-player" data-watch-player="'+video.id+'">'+
    '<div class="watch-player-status">'+(status==='premiere'?'🔴 PREMIERE':'▶ REPLAY')+
    '<span>'+n(metrics.watching)+' watching</span></div>'+
    '<div class="watch-scene-icon">'+current.icon+'</div>'+
    '<span class="home-kicker">'+esc(current.title)+'</span>'+
    '<h3>'+esc(current.detail)+'</h3>'+
    '<div class="watch-player-controls"><span>Scene '+(index+1)+' / '+scenes.length+'</span>'+
    '<div class="watch-player-progress"><i style="width:'+((index+1)/scenes.length*100)+'%"></i></div>'+
    '<button type="button" class="bt" onclick="advanceWatchScene('+video.id+')">'+
      (index===scenes.length-1?'Replay':'Next scene ❯')+'</button></div></div>'+
    '<aside class="watch-live-chat"><div class="watch-live-header">💬 '+(status==='premiere'?'Live chat':'Premiere chat replay')+'</div>'+
    comments.map(comment=>'<div class="watch-comment"><b>'+esc(comment.author)+'</b>'+
      '<span>'+esc(comment.text)+'</span></div>').join('')+'</aside></div>';
}
function watchScreen(state=runtime.S){
  const ch=ensureWatch(state),plan=pendingReleasePlan(state);
  const list=videos(state);
  const requested=state.ui?.watchSelectedId;
  const selected=list.find(v=>v.id===requested)||list[0];
  if(selected&&selected.id!==requested)state.ui={...(state.ui||{}),watchSelectedId:selected.id};
  const metrics=selected?videoMetrics(state,selected):null;
  return '<div class="watch-shell" data-watch-channel="true">'+
    '<header class="watch-channel-header"><div class="watch-channel-mark">▶</div>'+
    '<div><span class="home-kicker">THE OFFICIAL CHANNEL</span><h2>'+esc(state.g?.n||'Studio')+' Watch</h2>'+
    '<p class="mu">Developer premieres, character showcases and the community.</p></div>'+
    '<span class="watch-channel-tag">STUDIO CHANNEL</span></header>'+
    watchPlanner(state,plan)+
    '<div class="watch-main-layout"><section class="watch-featured"><div class="watch-player-title"><h3>'+
      esc(selected?.title||'Watch Studio')+'</h3>'+
    (selected?'<small>'+n(metrics.views)+' views · ♥ '+n(metrics.likes)+' likes · '+
      esc(fmtDay(selected.day))+'</small>':'')+'</div>'+
    watchPlayer(state,selected)+'</section><aside class="watch-sidebar">'+
    '<h3>Videos & premieres</h3>'+
    (list.length?list.slice(0,24).map(v=>watchVideoCard(state,v,v.id===selected?.id)).join(''):
      '<p class="mu">Your first video will appear here.</p>')+
    '</aside></div>'+showcasePlanner(state)+'</div>';
}
function saveWatchLivestream(planId){
  const title=field('watch-title')?.value;
  const day=Number(field('watch-day')?.value);
  const highlights=[...document.querySelectorAll('.watch-highlight:checked')].map(el=>el.value);
  const result=planWatchLivestream(runtime.S,planId,{title,day,highlights});
  if(!result.ok){const el=field('watch-form-error');if(el)el.textContent=result.error;return false;}
  runtime.S.ui={...(runtime.S.ui||{}),watchSelectedId:result.video.id};
  save();R();hud();return true;
}
function publishWatchShowcase(){
  const result=createShowcase(runtime.S,Number(field('watch-showcase-item')?.value),
    field('watch-showcase-title')?.value,Number(field('watch-showcase-day')?.value));
  if(!result.ok){const el=field('watch-showcase-error');if(el)el.textContent=result.error;return false;}
  runtime.S.ui={...(runtime.S.ui||{}),watchSelectedId:result.video.id};
  save();R();hud();return true;
}
function selectWatchVideo(id){
  if(!videos(runtime.S).some(video=>video.id===id))return false;
  runtime.S.ui={...(runtime.S.ui||{}),watchSelectedId:id};
  R();return true;
}
function advanceWatchScene(id){
  const video=videos(runtime.S).find(v=>v.id===id);
  if(!video||runtime.S.d<video.day)return false;
  const count=premiereScenes(runtime.S,video).length;
  activeScene.set(id,((activeScene.get(id)||0)+1)%count);
  R();return true;
}
function visitPremiere(id){
  if(!acknowledgePremiere(runtime.S,id))return false;
  runtime.S.ui={...(runtime.S.ui||{}),socialTab:'watch',watchSelectedId:id};
  runtime.tab='social';
  save();R();hud();return true;
}
function dismissPremiere(id){
  if(!acknowledgePremiere(runtime.S,id))return false;
  save();hud();return true;
}
export {watchScreen,saveWatchLivestream,publishWatchShowcase,selectWatchVideo,
  advanceWatchScene,visitPremiere,dismissPremiere};
