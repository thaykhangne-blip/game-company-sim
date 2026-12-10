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
function watchVideoCard(state,video,active=false,mode='grid'){
  const status=videoStatus(state,video),metrics=videoMetrics(state,video);
  const live=video.type==='livestream';
  const badge=status==='scheduled'?'UPCOMING':status==='premiere'?'LIVE':'REPLAY';
  return '<button type="button" class="watch-video-card watch-video-'+mode+(active?' is-active':'')+
    '" onclick="selectWatchVideo('+video.id+')" aria-label="'+esc(video.title)+'">'+
    '<span class="watch-video-thumbnail '+(live?'watch-thumb-live':'watch-thumb-showcase')+'">'+
    '<span class="watch-thumb-glow" aria-hidden="true"></span>'+
    '<span class="watch-thumb-mark" aria-hidden="true">'+(live?'◉':'✦')+'</span>'+
    '<span class="watch-thumb-game">'+esc(state.g?.n||'Your game')+'</span>'+
    '<span class="watch-thumb-caption">'+(live?'DEVELOPER PROGRAM':'OFFICIAL SHOWCASE')+'</span>'+
    '<span class="watch-thumb-badge'+(status==='premiere'?' is-live':'')+'">'+badge+'</span></span>'+
    '<span class="watch-video-info"><span class="watch-video-avatar">'+esc(state.g?.logo||'✦')+'</span>'+
    '<span class="watch-video-meta"><strong>'+esc(video.title)+'</strong>'+
    '<span>'+esc(state.studio?.name||state.g?.n||'Studio')+'</span>'+
    '<small>'+(status==='scheduled'?'Premieres '+esc(fmtDay(video.day)):
      n(metrics.views)+' views · '+esc(fmtDay(video.day)))+'</small></span></span></button>';
}
function watchPlanner(state,plan){
  if(!plan||!watchPlanningNeeded(state,plan))return '';
  const range=premiereWindow(state,plan),contents=packageContents(state,plan);
  const choices=Array.from({length:Math.min(15,range.max-range.min+1)},(_,i)=>range.min+i);
  return '<section class="watch-planner" data-watch-livestream-required="'+plan.id+'">'+
    '<div class="watch-header"><div><p class="mu">Release '+esc(plan.name)+
    ' · Choose up to four highlights; other additions will still be mentioned.</p></div></div>'+
    '<div class="watch-fields"><label>Video title<input id="watch-title" maxlength="90" value="'+
    esc((state.g?.n||'Game')+' | '+plan.name+' Developer Program')+'"></label>'+
    '<label>Premiere date<select id="watch-day">'+
    choices.map(day=>'<option value="'+day+'">'+esc(fmtDay(day))+'</option>').join('')+
    '</select></label></div>'+
    '<section class="watch-highlights" aria-label="Featured highlights">'+
    '<div class="watch-highlight-heading"><strong>Featured highlights</strong>'+
    '<span id="watch-highlight-count" role="status" aria-live="polite">'+(contents.length?'1':'0')+' / 4 selected</span></div>'+
    '<div class="watch-selected-row" id="watch-selected-highlights" aria-label="Selected highlights">'+
    (contents.length?'<span class="watch-selected-chip">'+esc(contents[0].name)+
      ' <button type="button" aria-label="Remove '+esc(contents[0].name)+'" onclick="removeWatchHighlight(0)">×</button></span>':
      '<span class="watch-selected-empty">Nothing featured yet — optional</span>')+'</div>'+
    (contents.length?'<div class="watch-highlight-picker">'+
      '<label class="watch-highlight-search-label" for="watch-highlight-search">Find packaged content</label>'+
      '<input id="watch-highlight-search" type="search" placeholder="Search '+contents.length+' additions…"'+
      ' oninput="filterWatchHighlights()" autocomplete="off">'+
      '<div class="watch-highlight-options" role="group" aria-label="Available package additions">'+
      contents.map((entry,i)=>'<label class="watch-highlight-option">'+
        '<input type="checkbox" class="watch-highlight" value="'+esc(entry.key)+'"'+
        (i===0?' checked':'')+' onchange="updateWatchHighlights(this)">'+
        '<span class="watch-highlight-option-name">'+esc(entry.name)+'</span>'+
        '</label>').join('')+'</div>'+
      '<p class="watch-highlight-no-results" id="watch-highlight-empty" hidden>No matching additions.</p>'+
      '</div><div class="watch-highlight-tools"><small>Only featured items receive dedicated scenes.</small>'+
      '<button type="button" class="watch-clear-highlights" onclick="clearWatchHighlights()">Clear selection</button></div>':
      '<p class="watch-note">No packaged content yet. Add content to your release package to select highlights.</p>')+
    '</section><div class="watch-planner-foot">'+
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
    return '<div class="watch-player watch-player-countdown" data-watch-countdown="'+video.id+'">'+
      '<div class="watch-countdown-content">'+
      '<span class="watch-countdown-icon" aria-hidden="true">🎥</span>'+
      '<span class="watch-countdown-eyebrow">UPCOMING PREMIERE</span>'+
      '<div class="watch-countdown-clock">'+days+
      '<span>IN-GAME DAY'+(days===1?'':'S')+'</span></div>'+
      '<p>Premieres '+esc(fmtDay(video.day))+'</p></div></div>';
  }
  const scenes=premiereScenes(state,video);
  const index=Math.min(scenes.length-1,activeScene.get(video.id)||0);
  const current=scenes[index];
  return '<div class="watch-player" data-watch-player="'+video.id+'">'+
    '<div class="watch-player-status">'+(status==='premiere'?'🔴 PREMIERE':'▶ REPLAY')+
    '<span>'+n(metrics.watching)+' watching</span></div>'+
    '<div class="watch-scene-icon">'+current.icon+'</div>'+
    '<span class="home-kicker">'+esc(current.title)+'</span>'+
    '<h3>'+esc(current.detail)+'</h3>'+
    '<div class="watch-player-controls"><span>Scene '+(index+1)+' / '+scenes.length+'</span>'+
    '<div class="watch-player-progress"><i style="width:'+((index+1)/scenes.length*100)+'%"></i></div>'+
    '<button type="button" class="bt" onclick="advanceWatchScene('+video.id+')">'+
      (index===scenes.length-1?'Replay':'Next scene ❯')+'</button></div></div>';
}
function watchPremiereChat(state,video){
  if(videoStatus(state,video)==='scheduled')return '';
  const status=videoStatus(state,video);
  const metrics=videoMetrics(state,video);
  const scenes=premiereScenes(state,video);
  const index=Math.min(scenes.length-1,activeScene.get(video.id)||0);
  const comments=metrics.comments.slice(0,Math.min(metrics.comments.length,(index+1)*3));
  return '<section class="watch-live-chat" aria-label="'+(status==='premiere'?'Live chat':'Premiere chat replay')+'">'+
    '<div class="watch-live-header">💬 '+(status==='premiere'?'Live chat':'Premiere chat replay')+'</div>'+
    '<div class="watch-chat-messages">'+comments.map(comment=>
      '<div class="watch-chat-line"><b>'+esc(comment.author)+'</b><span>'+esc(comment.text)+'</span></div>'
    ).join('')+'</div>'+
    '<div class="watch-chat-foot">Simulated community chat · read only</div></section>';
}
const WATCH_VIEWS=['home','channel','videos','live','upcoming','history','studio','player'];
const WATCH_FILTERS=[['all','All'],['showcase','Showcases'],['livestream','Livestreams'],['upcoming','Upcoming']];
function watchUi(state){return state.ui&&typeof state.ui==='object'?state.ui:{};}
function watchNavigate(view){
  if(!WATCH_VIEWS.includes(view))return false;
  runtime.S.ui={...watchUi(runtime.S),watchView:view,
    ...(view==='studio'?{watchStudioPanel:null}:{})};
  R();return true;
}
function toggleWatchSidebar(){
  const ui=watchUi(runtime.S);
  runtime.S.ui={...ui,watchSidebarCollapsed:ui.watchSidebarCollapsed!==true};
  R();return true;
}
function toggleWatchGroup(group){
  const key=group==='studio'?'watchStudioOpen':group==='channel'?'watchChannelOpen':null;
  if(!key)return false;
  const ui=watchUi(runtime.S);
  runtime.S.ui={...ui,[key]:ui[key]===false};
  R();return false;
}
function setWatchFilter(filter){
  if(!WATCH_FILTERS.some(([key])=>key===filter))return false;
  runtime.S.ui={...watchUi(runtime.S),watchFilter:filter,watchView:'home'};
  R();return true;
}
function searchWatchVideos(){
  const value=String(field('watch-search-input')?.value||'').trim().slice(0,70);
  runtime.S.ui={...watchUi(runtime.S),watchSearch:value,watchView:'home'};
  R();return false;
}
function clearWatchSearch(){
  runtime.S.ui={...watchUi(runtime.S),watchSearch:'',watchView:'home'};
  R();return true;
}
function watchNavLink(view,symbol,label,active){
  return '<button type="button" class="watch-nav-link'+(active?' is-active':'')+
    '" title="'+esc(label)+'"'+(active?' aria-current="page"':'')+
    ' onclick="watchNavigate(\''+view+'\')"><span class="watch-nav-symbol" aria-hidden="true">'+symbol+
    '</span><span class="watch-nav-label">'+esc(label)+'</span></button>';
}
function watchRail(view,attention){
  const ui=watchUi(runtime.S);
  const planner=view==='studio'&&['livestream','showcase'].includes(ui.watchStudioPanel)?ui.watchStudioPanel:null;
  return '<aside class="watch-left-nav" aria-label="Watch menu">'+
    watchNavLink('home','⌂','Home',view==='home')+
    watchNavLink('history','◷','History',view==='history')+
    '<div class="watch-rail-divider"></div>'+
    '<details class="watch-menu-group"'+(ui.watchChannelOpen!==false?' open':'')+'><summary onclick="return toggleWatchGroup(\'channel\')"><span class="watch-nav-symbol">▣</span>'+
    '<span class="watch-nav-label">Your channel</span><svg class="watch-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4"/></svg></summary>'+
    '<div class="watch-menu-children">'+
    watchNavLink('channel','⌂','Channel home',view==='channel')+
    watchNavLink('videos','▤','Videos',view==='videos')+
    watchNavLink('live','◉','Live',view==='live')+
    watchNavLink('upcoming','▦','Upcoming',view==='upcoming')+
    '</div></details><div class="watch-rail-divider"></div>'+
    '<details class="watch-menu-group"'+(ui.watchStudioOpen!==false?' open':'')+'><summary onclick="return toggleWatchGroup(\'studio\')"><span class="watch-nav-symbol">✎</span>'+
    '<span class="watch-nav-label">Creator Studio</span>'+
    (attention?'<span class="watch-tab-alert" aria-label="Livestream planning required">!</span>':'')+
    '<svg class="watch-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4"/></svg></summary><div class="watch-menu-children">'+
    watchNavLink('studio','▦','Dashboard',view==='studio'&&!planner)+
    '<button type="button" class="watch-nav-link'+(planner==='livestream'?' is-active':'')+
    '"'+(planner==='livestream'?' aria-current="page"':'')+
    ' onclick="openWatchPlanner(\'livestream\')">'+
    '<span class="watch-nav-symbol">◉</span><span class="watch-nav-label">Plan livestream</span>'+
    (attention?'<span class="watch-menu-alert">!</span>':'')+'</button>'+
    '<button type="button" class="watch-nav-link'+(planner==='showcase'?' is-active':'')+
    '"'+(planner==='showcase'?' aria-current="page"':'')+
    ' onclick="openWatchPlanner(\'showcase\')">'+
    '<span class="watch-nav-symbol">＋</span><span class="watch-nav-label">Create showcase</span></button>'+
    '</div></details><div class="watch-rail-divider"></div>'+
    '<p class="watch-menu-foot">Simulated video platform</p></aside>';
}
function watchTopbar(state){
  const query=String(watchUi(state).watchSearch||'').slice(0,70);
  return '<header class="watch-topbar">'+
    '<div class="watch-top-left"><button type="button" class="watch-top-icon" aria-label="Toggle Watch menu"'+
    ' onclick="toggleWatchSidebar()">☰</button>'+
    '<button type="button" class="watch-brand" onclick="watchNavigate(\'home\')" aria-label="Watch home">'+
    '<span class="watch-brand-mark">▶</span><b>Watch</b><sup>SIM</sup></button></div>'+
    '<form class="watch-search-form" role="search" onsubmit="return searchWatchVideos()">'+
    '<label class="watch-sr" for="watch-search-input">Search channel videos</label>'+
    '<input id="watch-search-input" type="search" placeholder="Search" maxlength="70" value="'+esc(query)+'">'+
    '<button type="submit" aria-label="Search">⌕</button></form>'+
    '<div class="watch-top-actions">'+
    (query?'<button type="button" class="watch-top-icon" aria-label="Clear search" onclick="clearWatchSearch()">×</button>':'')+
    '<button type="button" class="watch-create-action" onclick="watchNavigate(\'studio\')">＋ <span>Create</span></button>'+
    '<button type="button" class="watch-top-avatar" aria-label="View channel" onclick="watchNavigate(\'channel\')">'+
    esc(state.g?.logo||'✦')+'</button>'+
    '<details class="watch-social-dropdown"><summary aria-label="Other social pages">⋮</summary>'+
    '<div><b>Social pages</b><button type="button" onclick="selectSocialTab(\'media\')">Timeline</button>'+
    '<button type="button" onclick="selectSocialTab(\'reviews\')">App Store</button>'+
    '<button type="button" onclick="selectSocialTab(\'critics\')">Metacritic</button></div></details>'+
    '</div></header>';
}
function watchFiltered(state,view){
  let list=videos(state);
  if(view==='videos')list=list.filter(v=>v.type==='showcase');
  if(view==='live')list=list.filter(v=>v.type==='livestream');
  if(view==='upcoming')list=list.filter(v=>videoStatus(state,v)==='scheduled');
  if(view==='history')list=list.filter(v=>videoStatus(state,v)!=='scheduled');
  if(view==='home'){
    const filter=watchUi(state).watchFilter||'all';
    if(filter==='upcoming')list=list.filter(v=>videoStatus(state,v)==='scheduled');
    else if(['showcase','livestream'].includes(filter))list=list.filter(v=>v.type===filter);
  }
  const query=String(watchUi(state).watchSearch||'').trim().toLowerCase();
  if(query)list=list.filter(v=>v.title.toLowerCase().includes(query)||
    String(state.g?.n||'').toLowerCase().includes(query));
  return list;
}
function watchGrid(state,view){
  const list=watchFiltered(state,view);
  const titles={home:'Latest videos',channel:'Featured videos',videos:'Videos',live:'Livestreams',
    upcoming:'Upcoming premieres',history:'Watch history'};
  return '<section class="watch-library"><div class="watch-library-head"><h2>'+
    esc(titles[view]||'Videos')+'</h2><span>'+list.length+' videos</span></div>'+
    (list.length?'<div class="watch-video-grid">'+
      list.slice(0,36).map(video=>watchVideoCard(state,video)).join('')+'</div>':
      '<div class="watch-empty"><span>▣</span><h3>No videos here yet</h3><p>'+
      (watchUi(state).watchSearch?'Try another search term.':
        view==='upcoming'?'Upcoming premieres appear here when you schedule them.':
          'Schedule a livestream or showcase in Creator Studio to start your video library.')+
      '</p><button type="button" class="watch-primary" onclick="watchNavigate(\'studio\')">Open Creator Studio</button></div>')+
    '</section>';
}
function watchHome(state,plan){
  const needs=plan&&watchPlanningNeeded(state,plan),filter=watchUi(state).watchFilter||'all';
  return '<div class="watch-feed">'+
    (needs?'<span class="watch-sr" data-watch-livestream-required="'+plan.id+'">Livestream planning available in Creator Studio</span>':'')+
    '<div class="watch-filter-chips" role="group" aria-label="Filter channel videos">'+
    WATCH_FILTERS.map(([key,label])=>'<button type="button" class="watch-filter-chip'+
      (filter===key?' is-active':'')+'" aria-pressed="'+(filter===key)+
      '" onclick="setWatchFilter(\''+key+'\')">'+label+'</button>').join('')+
    '</div>'+watchGrid(state,'home')+'</div>';
}
function watchChannel(state,view){
  const all=videos(state),views=all.reduce((sum,v)=>sum+videoMetrics(state,v).views,0);
  const name=state.studio?.name||state.g?.n||'Studio';
  return '<div class="watch-channel-page"><div class="watch-channel-banner">'+
    '<span>✦</span><strong>'+esc(state.g?.n||'Your game')+'</strong>'+
    '<small>OFFICIAL DEVELOPER CHANNEL</small></div>'+
    '<div class="watch-channel-profile"><span class="watch-channel-logo">'+esc(state.g?.logo||'✦')+'</span>'+
    '<div><h1>'+esc(name)+'</h1><p>@'+esc(name.toLowerCase().replace(/[^a-z0-9]+/g,'').slice(0,22)||'studio')+
    ' · '+all.length+' videos · '+n(views)+' views</p>'+
    '<small>Official developer premieres, trailers and character showcases.</small></div>'+
    '<button type="button" class="watch-primary" onclick="watchNavigate(\'studio\')">Manage videos</button></div>'+
    '<nav class="watch-channel-tabs" aria-label="Channel content">'+
    [['channel','Home'],['videos','Videos'],['live','Live'],['upcoming','Upcoming']].map(([id,label])=>
      '<button type="button" class="'+(view===id?'is-active':'')+'"'+
      (view===id?' aria-current="page"':'')+
      ' onclick="watchNavigate(\''+id+'\')">'+label+'</button>').join('')+
    '</nav>'+watchGrid(state,view)+'</div>';
}
function watchStudio(state,plan){
  const required=!!(plan&&watchPlanningNeeded(state,plan));
  const scheduled=plan?videoForPlan(state,plan.id):null;
  const list=videos(state),plays=list.reduce((sum,v)=>sum+videoMetrics(state,v).views,0);
  const likes=list.reduce((sum,v)=>sum+videoMetrics(state,v).likes,0);
  return '<div class="watch-studio-page">'+
    '<div class="watch-studio-heading"><div><span class="watch-eyebrow">CREATOR STUDIO</span>'+
    '<h1>Channel dashboard</h1></div>'+
    '<button type="button" class="watch-secondary" onclick="watchNavigate(\'channel\')">View channel ↗</button></div>'+
    '<div class="watch-studio-stats">'+
    '<div><small>Total views</small><strong>'+n(plays)+'</strong></div>'+
    '<div><small>Total likes</small><strong>'+n(likes)+'</strong></div>'+
    '<div><small>Published videos</small><strong>'+
    list.filter(v=>videoStatus(state,v)!=='scheduled').length+'</strong></div>'+
    '<div><small>Scheduled premieres</small><strong>'+
    list.filter(v=>videoStatus(state,v)==='scheduled').length+'</strong></div></div>'+
    '<section class="watch-studio-section"><h2>Create & plan</h2>'+
    '<details class="watch-studio-accordion"'+(watchUi(state).watchStudioPanel==='livestream'||required&&!watchUi(state).watchStudioPanel?' open':'')+'>'+
    '<summary><span>◉</span><div><b>Developer livestream</b></div><svg class="watch-accordion-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4"/></svg></summary><div class="watch-accordion-body">'+
    (watchPlanner(state,plan)||(scheduled?'<div class="watch-studio-scheduled"><b>Premiere scheduled</b><p class="watch-note">'+
      esc(scheduled.title)+' · '+esc(fmtDay(scheduled.day))+'</p>'+
      '<button type="button" class="watch-secondary" onclick="selectWatchVideo('+scheduled.id+')">View premiere</button></div>':
      '<p class="watch-note">To schedule a developer program, enable Livestream in the current release package first.</p>'))+
    '</div></details>'+
    '<details class="watch-studio-accordion"'+(watchUi(state).watchStudioPanel==='showcase'?' open':'')+'>'+
    '<summary><span>✦</span><div><b>Character & weapon showcase</b></div><svg class="watch-accordion-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4"/></svg></summary>'+
    '<div class="watch-accordion-body">'+
    (showcasePlanner(state)||'<p class="watch-note">Finish a character or weapon in Development or Live Operations to unlock showcases.</p>')+
    '</div></details></section>'+
    '<section class="watch-studio-section"><div class="watch-library-head"><h2>Channel content</h2><span>'+
    list.length+' uploads</span></div>'+
    (list.length?'<div class="watch-studio-library">'+
      list.slice(0,30).map(v=>watchVideoCard(state,v,false,'list')).join('')+'</div>':
      '<p class="watch-note">No uploads yet. Schedule your first video in the panels above.</p>')+
    '</section></div>';
}
function watchPlayerPage(state,video){
  if(!video)return '<div class="watch-empty"><h2>Video unavailable</h2>'+
    '<button class="watch-primary" onclick="watchNavigate(\'home\')">Back to videos</button></div>';
  const metrics=videoMetrics(state,video),status=videoStatus(state,video);
  const others=videos(state).filter(v=>v.id!==video.id).slice(0,12);
  return '<div class="watch-view-page"><div class="watch-view-primary">'+
    watchPlayer(state,video)+'<h1>'+esc(video.title)+'</h1>'+
    '<div class="watch-playing-actions"><button type="button" class="watch-channel-mini" onclick="watchNavigate(\'channel\')">'+
    '<span class="watch-video-avatar">'+esc(state.g?.logo||'✦')+'</span><span><b>'+
    esc(state.studio?.name||state.g?.n||'Studio')+'</b><small>Official channel</small></span></button>'+
    '<span class="watch-likes">♥ '+n(metrics.likes)+'</span>'+
    '<button type="button" class="watch-secondary" onclick="watchNavigate(\'home\')">← Back to videos</button></div>'+
    '<div class="watch-video-description"><b>'+
    (status==='scheduled'?'Premieres '+esc(fmtDay(video.day)):
      n(metrics.views)+' views · '+esc(fmtDay(video.day)))+
    '</b><p>'+esc(video.type==='livestream'?'Official developer livestream featuring update announcements and reveals.':
      'Official character and weapon gameplay showcase.')+'</p></div>'+
    (status!=='scheduled'?'<section class="watch-comments"><h2>'+metrics.comments.length+
    ' comments</h2>'+metrics.comments.map(c=>'<div class="watch-comment"><span class="watch-comment-avatar">'+
    esc(c.author.slice(1,2).toUpperCase())+'</span><div><b>'+esc(c.author)+'</b>'+
    '<p>'+esc(c.text)+'</p><small>♡ '+n(c.likes)+'</small></div></div>').join('')+'</section>':'')+
    '</div><aside class="watch-recommendations">'+watchPremiereChat(state,video)+'<h2>Up next</h2>'+
    (others.length?others.map(v=>watchVideoCard(state,v,false,'list')).join(''):
      '<p class="watch-note">More videos will appear as your studio publishes them.</p>')+
    '</aside></div>';
}
function openWatchPlanner(panel){
  if(!['livestream','showcase'].includes(panel))return false;
  runtime.S.ui={...watchUi(runtime.S),watchView:'studio',watchStudioPanel:panel,
    watchSidebarCollapsed:false};
  R();return true;
}
function watchScreen(state=runtime.S){
  ensureWatch(state);
  const ui=watchUi(state),view=WATCH_VIEWS.includes(ui.watchView)?ui.watchView:'home';
  const plan=pendingReleasePlan(state),attention=!!(plan&&watchPlanningNeeded(state,plan));
  const all=videos(state),selected=all.find(v=>v.id===ui.watchSelectedId)||all[0]||null;
  const content=view==='studio'?watchStudio(state,plan):
    view==='player'?watchPlayerPage(state,selected):
    ['channel','videos','live','upcoming'].includes(view)?watchChannel(state,view):
    view==='history'?watchGrid(state,'history'):watchHome(state,plan);
  return '<div class="watch-shell'+(ui.watchSidebarCollapsed?' is-compact':'')+
    '" data-watch-channel="true">'+watchTopbar(state)+
    '<div class="watch-body">'+watchRail(view,attention)+
    '<div class="watch-content" role="region" aria-label="Watch '+esc(view)+'">'+content+
    '</div></div></div>';
}
function updateWatchHighlights(changed=null){
  const inputs=[...document.querySelectorAll('.watch-highlight')];
  const selected=inputs.filter(input=>input.checked);
  // If the fourth item is already selected, additional items cannot be picked.
  if(selected.length>4){
    (changed?.checked?changed:selected[selected.length-1]).checked=false;
  }
  const chosen=inputs.filter(input=>input.checked);
  for(const input of inputs){
    input.dataset.watchPrior=input.checked?'1':'';
    input.disabled=!input.checked&&chosen.length>=4;
    input.closest('.watch-highlight-option')?.classList.toggle('is-selected',input.checked);
  }
  const count=field('watch-highlight-count');
  if(count)count.textContent=chosen.length+' / 4 selected';
  const container=field('watch-selected-highlights');
  if(container){
    container.replaceChildren();
    if(!chosen.length){
      const empty=document.createElement('span');
      empty.className='watch-selected-empty';
      empty.textContent='Nothing featured yet — optional';
      container.append(empty);
    }else for(const selectedInput of chosen){
      const chip=document.createElement('span');
      chip.className='watch-selected-chip';
      chip.append(document.createTextNode(selectedInput.closest('label')?.querySelector('.watch-highlight-option-name')?.textContent||selectedInput.value));
      const remove=document.createElement('button');
      remove.type='button';
      remove.textContent='×';
      remove.setAttribute('aria-label','Remove highlight');
      remove.onclick=()=>{selectedInput.checked=false;updateWatchHighlights();};
      chip.append(remove);
      container.append(chip);
    }
  }
  return chosen.length;
}
function filterWatchHighlights(){
  const query=String(field('watch-highlight-search')?.value||'').trim().toLocaleLowerCase();
  const labels=[...document.querySelectorAll('.watch-highlight-option')];
  let matching=0;
  for(const label of labels){
    const found=(label.querySelector('.watch-highlight-option-name')?.textContent||'').toLocaleLowerCase().includes(query);
    label.hidden=!found;
    if(found)matching++;
  }
  const empty=field('watch-highlight-empty');
  if(empty)empty.hidden=matching!==0;
  return matching;
}
function clearWatchHighlights(){
  for(const input of document.querySelectorAll('.watch-highlight'))input.checked=false;
  updateWatchHighlights();
  return true;
}
function removeWatchHighlight(index){
  const selected=[...document.querySelectorAll('.watch-highlight:checked')];
  if(!selected[index])return false;
  selected[index].checked=false;
  updateWatchHighlights();
  return true;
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
  runtime.S.ui={...(runtime.S.ui||{}),watchSelectedId:id,watchView:'player'};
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
  runtime.S.ui={...(runtime.S.ui||{}),socialTab:'watch',watchSelectedId:id,watchView:'player'};
  runtime.tab='social';
  save();R();hud();return true;
}
function dismissPremiere(id){
  if(!acknowledgePremiere(runtime.S,id))return false;
  save();hud();return true;
}
export {watchScreen,watchNavigate,toggleWatchSidebar,toggleWatchGroup,setWatchFilter,searchWatchVideos,clearWatchSearch,
  updateWatchHighlights,filterWatchHighlights,clearWatchHighlights,removeWatchHighlight,
  openWatchPlanner,saveWatchLivestream,publishWatchShowcase,selectWatchVideo,
  advanceWatchScene,visitPremiere,dismissPremiere};
