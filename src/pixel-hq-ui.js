// Entire HQ scene is authored with Canvas 2D shapes, pixel grids and code.
// No sprite sheets, background photographs, image URLs or downloaded assets.
import { runtime } from './state.js';
import { esc, $f } from './utils.js';
import { staffSummary } from './studio-staff.js';
import { WIDTH, HEIGHT, TILE_W, TILE_H, ORIGIN_X, ORIGIN_Y, LOBBY_START,
  ROOMS, BLOCKED, roomFor, roomById, projectTile, tileAtPixel,
  pathTo, destinationForTile, allowedStep, inside } from './pixel-hq-map.js';

const CW=480, CH=300, origin={...LOBBY_START};
const avatar={x:origin.x,y:origin.y,fx:origin.x,fy:origin.y,route:[],
  goal:null,step:0,bob:0,facing:1};
let mounted=null, frame=0, lastTime=0, highlighted=null;
// UI-only room dialog state. The game tab and save destination remain Home.
let activeRoom=null, activeRoomTab=null, previewingRoom=false, previousRenderedRoom=null;
const activePixelHqRoom=()=>activeRoom;
const isPixelHqRoomPreview=()=>previewingRoom;
function setPixelHqRoomTab(tab) {
  if(!activeRoom||!ROOMS.some(room=>room.tab===tab))return false;
  activeRoomTab=tab;
  return true;
}
function renderPixelHqDialog(renderView) {
  if(!activeRoom||!activeRoomTab||typeof document==='undefined')return false;
  const overlay=document.querySelector?.('#pixel-hq-overlay');
  const panel=document.querySelector?.('#pixel-hq-panel');
  if(!overlay||!panel||typeof renderView!=='function')return false;
  const changed=previousRenderedRoom!==activeRoomTab;
  const previousScroll=changed?0:(panel.scrollTop||0);
  const previous=runtime.tab;
  let markup;
  previewingRoom=true;
  runtime.tab=activeRoomTab;
  try {
    // Render real department controls, but never change the saved Home tab.
    markup=renderView(activeRoomTab);
  } finally {
    runtime.tab=previous;
    previewingRoom=false;
  }
  panel.innerHTML=markup;
  panel.scrollTop=previousScroll;
  previousRenderedRoom=activeRoomTab;
  const label=document.querySelector?.('#pixel-hq-dialog-title');
  if(label)label.textContent=(ROOMS.find(room=>room.tab===activeRoomTab)?.name||activeRoom.name);
  const firstOpen=overlay.hidden;
  overlay.hidden=false;
  if(firstOpen)document.querySelector?.('#pixel-hq-dialog-close')?.focus?.({preventScroll:true});
  return true;
}
function closePixelHqRoom(restoreFocus=true) {
  if(!activeRoom)return false;
  activeRoom=null;activeRoomTab=null;previousRenderedRoom=null;
  const overlay=typeof document!=='undefined'?document.querySelector?.('#pixel-hq-overlay'):null;
  const panel=typeof document!=='undefined'?document.querySelector?.('#pixel-hq-panel'):null;
  if(overlay)overlay.hidden=true;
  if(panel)panel.innerHTML='';
  if(restoreFocus){
    status('Back in the lobby. Select another department or floor tile.');
    if(runtime.tab==='home')document.querySelector?.('#pixel-hq-canvas')?.focus?.({preventScroll:true});
  }
  return true;
}
function openPixelHqRoom(id) {
  const room=roomById(id);
  if(!room||runtime.tab!=='home'||!runtime.S?.g)return false;
  if(room.unlock==='live'&&runtime.S.ph!==3){
    status('Live Operations unlocks after your game launches.');
    return false;
  }
  activeRoom=room;activeRoomTab=room.tab;previousRenderedRoom=null;
  if(typeof window!=='undefined'&&typeof window.R==='function')window.R();
  return true;
}
const roomPalette={
  launch:['#efc57d','#f8dcb0'],research:['#acacf2','#d4d2ff'],
  hr:['#9bdbbd','#c9f4d9'],market:['#b3cf85','#e1f3b2'],
  finance:['#f3bf78','#ffe1aa'],live:['#f5a9c3','#ffd7e4'],
  social:['#99cbf0','#c9e9fb'],settings:['#adb9d3','#dae3f3']
};
const pixel=(ctx,color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),
  Math.round(w),Math.round(h));};
function diamond(ctx,cx,cy,w,h,fill,stroke){
  ctx.beginPath();ctx.moveTo(cx,cy-h);ctx.lineTo(cx+w,cy);
  ctx.lineTo(cx,cy+h);ctx.lineTo(cx-w,cy);ctx.closePath();
  ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function iso(x,y){return projectTile(x,y);}
function wall(ctx,a,b,height,base='#b5c2d2'){
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
  ctx.lineTo(b.x,b.y-height);ctx.lineTo(a.x,a.y-height);ctx.closePath();
  ctx.fillStyle=base;ctx.fill();ctx.lineWidth=1;ctx.strokeStyle='#7488a5';ctx.stroke();
  ctx.beginPath();ctx.moveTo(a.x,a.y-height);ctx.lineTo(b.x,b.y-height);
  ctx.strokeStyle='#fafcff';ctx.stroke();
}
function cube(ctx,cx,cy,rx,ry,height,top='#f3b48d',front='#c56f70',side='#985479'){
  // Isometric cabinet with crisp rectangular surfaces and a top diamond.
  const x=Math.round(cx),y=Math.round(cy);
  diamond(ctx,x,y-height,rx,ry,top,'#63728c');
  ctx.beginPath();ctx.moveTo(x-rx,y-height);ctx.lineTo(x,y-height+ry);
  ctx.lineTo(x,y+ry);ctx.lineTo(x-rx,y);
  ctx.closePath();ctx.fillStyle=front;ctx.fill();
  ctx.beginPath();ctx.moveTo(x+rx,y-height);ctx.lineTo(x,y-height+ry);
  ctx.lineTo(x,y+ry);ctx.lineTo(x+rx,y);
  ctx.closePath();ctx.fillStyle=side;ctx.fill();
  ctx.strokeStyle='#59677b';ctx.stroke();
}
function person(ctx,x,y,suit='#6d79a8',hair='#503f4b',walk=0,flag=0){
  const px=Math.round(x),py=Math.round(y),bounce=Math.round(Math.abs(Math.sin(walk))*1);
  pixel(ctx,'#70819844',px-6,py-2,12,3);
  pixel(ctx,'#3a4864',px-3,py-6+bounce,3,5);
  pixel(ctx,'#3a4864',px+1,py-6-bounce,3,5);
  pixel(ctx,suit,px-5,py-15-bounce,10,10);
  pixel(ctx,'#f1b789',px-3,py-22-bounce,7,8);
  pixel(ctx,hair,px-4,py-24-bounce,9,4);
  pixel(ctx,'#211f39',px-2,py-18-bounce,1,1);
  pixel(ctx,'#211f39',px+2,py-18-bounce,1,1);
  pixel(ctx,flag?'#ffdc7b':'#f5c291',px-6,py-14-bounce,2,6);
  pixel(ctx,'#f5c291',px+5,py-14-bounce,2,6);
  pixel(ctx,flag?'#f6e489':'#f6d9a8',px-2,py-11-bounce,4,2);
}
function plant(ctx,x,y){
  const px=Math.round(x),py=Math.round(y);
  pixel(ctx,'#794e52',px-4,py-6,9,7);
  pixel(ctx,'#bf8072',px-5,py-7,11,3);
  pixel(ctx,'#4e956e',px-3,py-17,7,11);
  pixel(ctx,'#7bd198',px-7,py-18,13,6);
  pixel(ctx,'#58b18c',px-4,py-22,7,6);
}
function terminal(ctx,x,y,tint='#6488af'){
  cube(ctx,x,y,12,6,10,'#f7f9ff','#a5afcc','#7989a9');
  pixel(ctx,'#273550',x-7,y-22,14,11);
  pixel(ctx,tint,x-5,y-20,10,7);
  pixel(ctx,'#cce6f3',x-3,y-19,6,1);
}
function titleCard(ctx,x,y,name,color,locked=false){
  ctx.font='bold 7px monospace';
  const text=name.toUpperCase(),width=Math.min(78,Math.max(32,Math.ceil(ctx.measureText(text).width)+11));
  const left=Math.round(x-width/2),top=Math.round(y-36);
  pixel(ctx,'#1d2740',left-2,top-2,width+4,17);
  pixel(ctx,locked?'#68728a':color,left,top,width,13);
  pixel(ctx,'#ffffff',left+2,top+2,2,2);
  ctx.fillStyle='#1d2740';ctx.textAlign='center';ctx.fillText(text,Math.round(x),top+9);
  ctx.textAlign='start';
  return {left,top,width,height:13};
}
function deskProps(ctx){
  const front=iso(7,5);
  cube(ctx,front.x+2,front.y+9,18,9,14,'#ffddbd','#b54b72','#873a69');
  pixel(ctx,'#f4d1ed',front.x-7,front.y-11,14,3);
  pixel(ctx,'#365174',front.x-5,front.y-21,10,10);
  pixel(ctx,'#78cbd8',front.x-4,front.y-20,8,6);
  person(ctx,front.x+17,front.y-5,'#a64268','#5a3447',0,0);
  plant(ctx,iso(5,8).x,iso(5,8).y);
  plant(ctx,iso(9,7).x,iso(9,7).y);
  const carpet=iso(6,7);
  diamond(ctx,carpet.x,carpet.y,TILE_W-2,TILE_H-1,'#e8a5a1','#d07f87');
}
function roomFurniture(ctx,room){
  const p=iso(...room.center);
  const x=p.x,y=p.y;
  switch(room.id){
    case 'launch':
      terminal(ctx,x+1,y+2,'#f1b85f');
      person(ctx,x+16,y+3,'#9762a3','#543542',0);
      break;
    case 'research':
      terminal(ctx,x-2,y+4,'#b891f2');
      cube(ctx,x+14,y+7,8,4,10,'#a7a4ec','#797bc9','#525dad');
      break;
    case 'hr':
      cube(ctx,x,y+7,14,7,10,'#d8a06b','#a96c66','#81577a');
      person(ctx,x+19,y+5,'#4eac91','#4a3d46',0);
      break;
    case 'market':
      cube(ctx,x,y+10,12,6,8,'#e3debe','#83ab93','#65937f');
      pixel(ctx,'#508fa7',x-4,y-20,9,9);
      pixel(ctx,'#8cd1b1',x-2,y-18,3,4);
      break;
    case 'finance':
      cube(ctx,x,y+8,15,6,13,'#ffe1ac','#c48666','#8c657b');
      for(let i=0;i<3;i++)pixel(ctx,'#ffd34d',x-8+i*7,y-13-i,5,3);
      break;
    case 'live':
      terminal(ctx,x,y+4,'#ff8cae');
      person(ctx,x+17,y+7,'#a9446b','#493848',0);
      break;
    case 'social':
      terminal(ctx,x,y+4,'#83c4fa');
      pixel(ctx,'#fcafc9',x+13,y-15,9,7);
      break;
    case 'settings':
      for(let j=0;j<3;j++){
        pixel(ctx,'#495b76',x-8+j*6,y-16,5,20);
        for(let k=0;k<3;k++)pixel(ctx,k%2?'#9ddba7':'#7fb6ef',x-7+j*6,y-13+k*5,2,2);
      }
      break;
  }
}
function background(ctx){
  pixel(ctx,'#e5ecf7',0,0,CW,CH);
  for(let y=0;y<CH;y+=8)
    for(let x=0;x<CW;x+=8)
      if((x/8+y/8)%7===0)pixel(ctx,'#dbe5f2',x,y,4,4);
  ctx.fillStyle='#ffffffa2';
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(CW,0);ctx.lineTo(CW,100);
  ctx.lineTo(0,260);ctx.closePath();ctx.fill();
  pixel(ctx,'#bacbe1',0,275,CW,25);
  for(let i=0;i<CW;i+=32)pixel(ctx,'#ccdaea',i,278,17,2);
}
function drawFloor(ctx){
  const shadow=iso(7,7);
  ctx.beginPath();ctx.ellipse(shadow.x,shadow.y+70,198,40,0,0,Math.PI*2);
  ctx.fillStyle='#788ca355';ctx.fill();
  for(let depth=0;depth<WIDTH+HEIGHT;depth++)
    for(let x=0;x<WIDTH;x++){
      const y=depth-x;
      if(y<0||y>=HEIGHT)continue;
      const p=iso(x,y),id=roomFor(x,y);
      let color=id ? roomPalette[id][(x+y)%2] : (x+y)%2 ? '#f3f7fc' : '#eaf1fb';
      const door=ROOMS.find(room=>room.door[0]===x&&room.door[1]===y);
      if(door)color='#ffe7a1';
      diamond(ctx,p.x,p.y,TILE_W,TILE_H,color,'#a8b4c7');
      if((x+y)%3===0)pixel(ctx,'#ffffff6f',p.x-5,p.y-3,4,1);
      if(door){
        diamond(ctx,p.x,p.y,TILE_W-5,TILE_H-2,'#fff5c3','#d9ab57');
        pixel(ctx,'#bb733f',p.x-2,p.y-3,4,5);
      }
    }
}
function drawWalls(ctx){
  // Back walls and room partitions expose actual walkable door gaps.
  for(let x=0;x<WIDTH;x++)for(let y=0;y<HEIGHT;y++){
    const p=iso(x,y);
    if(x===0) wall(ctx,{x:p.x,y:p.y-TILE_H},{x:p.x-TILE_W,y:p.y},24,'#d4dce9');
    if(y===0) wall(ctx,{x:p.x,y:p.y-TILE_H},{x:p.x+TILE_W,y:p.y},24,'#e5eaf2');
  }
  for(let depth=0;depth<WIDTH+HEIGHT;depth++)
    for(let x=0;x<WIDTH;x++){
      const y=depth-x;
      if(y<0||y>=HEIGHT)continue;
      const p=iso(x,y),a={x,y},zone=roomFor(x,y);
      for(const [dx,dy] of [[1,0],[0,1]]){
        const b={x:x+dx,y:y+dy};
        if(!inside(b.x,b.y)||zone===roomFor(b.x,b.y)||allowedStep(a,b))continue;
        const edge=dx? [{x:p.x+TILE_W,y:p.y},{x:p.x,y:p.y+TILE_H}] :
          [{x:p.x-TILE_W,y:p.y},{x:p.x,y:p.y+TILE_H}];
        wall(ctx,...edge,10,'#b8c7dc');
      }
    }
}
function drawDecorations(ctx,state){
  // All scenery consists of handmade geometric props and actors, painter-sorted
  // against floor depth so the walked world feels like one connected building.
  deskProps(ctx);
  for(const room of ROOMS)roomFurniture(ctx,room);
  const npcs=[{x:4,y:4,shirt:'#556d92'},{x:9,y:4,shirt:'#ae5b7d'},
    {x:5,y:6,shirt:'#4d9f8b'}];
  for(const npc of npcs){const p=iso(npc.x,npc.y);person(ctx,p.x,p.y,npc.shirt,'#52394d');}
  for(const room of ROOMS){
    const p=iso(...room.center);
    const locked=room.unlock==='live'&&state.ph!==3;
    titleCard(ctx,p.x,p.y-5,room.sign,room.color,locked);
  }
}
function drawAvatar(ctx){
  const p=iso(avatar.fx,avatar.fy),moving=avatar.route.length>0;
  // Marker subtly distinguishes the playable CEO from stationary staff.
  diamond(ctx,p.x,p.y+1,8,4,'#f9c75f','#7f5a4d');
  person(ctx,p.x,p.y-1,'#293e75','#583c50',moving?avatar.bob:0,1);
  pixel(ctx,'#ffde6e',p.x-4,p.y-28,9,3);
}
function drawHover(ctx){
  if(!highlighted)return;
  const p=iso(highlighted.x,highlighted.y);
  diamond(ctx,p.x,p.y,TILE_W-1,TILE_H-1,'#72c8ed55','#365fb6');
  const room=roomById(roomFor(highlighted.x,highlighted.y));
  if(room){
    const label=room.name.toUpperCase(),w=Math.max(41,label.length*5+10);
    pixel(ctx,'#25365b',p.x-w/2,p.y-44,w,13);
    ctx.font='bold 7px monospace';ctx.fillStyle='#fff5cb';ctx.textAlign='center';
    ctx.fillText(label,p.x,p.y-35);ctx.textAlign='start';
  }
}
function renderCanvas(canvas,ctx,state){
  if(!canvas?.isConnected||runtime.tab!=='home'||!runtime.S?.g)return false;
  ctx.imageSmoothingEnabled=false;ctx.save();background(ctx);drawFloor(ctx);drawWalls(ctx);
  drawDecorations(ctx,state);drawAvatar(ctx);drawHover(ctx);ctx.restore();return true;
}
function update(dt){
  if(!avatar.route.length)return;
  const next=avatar.route[0],dx=next.x-avatar.fx,dy=next.y-avatar.fy,
    length=Math.hypot(dx,dy),movement=Math.min(length,dt*4.2);
  if(length<=movement+.001){
    avatar.fx=avatar.x=next.x;avatar.fy=avatar.y=next.y;avatar.route.shift();
  }else{
    avatar.fx+=dx/length*movement;avatar.fy+=dy/length*movement;
    avatar.facing=dx>=0?1:-1;
  }
  avatar.bob+=dt*14;
  if(!avatar.route.length&&avatar.goal){
    const roomId=avatar.goal;avatar.goal=null;
    const room=roomById(roomId);
    if(room&&typeof window!=='undefined'){
      const go=()=>{if(runtime.tab==='home'&&runtime.S?.g)openPixelHqRoom(roomId);};
      // One animation frame to show arrival at the physical door.
      if(typeof requestAnimationFrame==='function')requestAnimationFrame(go);
      else go();
    }
  }
}
function loop(time){
  if(!mounted)return;
  const {canvas,ctx}=mounted;
  if(!canvas.isConnected||runtime.tab!=='home'){
    mounted=null;frame=0;return;
  }
  const dt=Math.min(.05,Math.max(0,(time-lastTime)/1000||0));
  lastTime=time;
  const state=runtime.S;
  update(dt);
  renderCanvas(canvas,ctx,state);
  frame=requestAnimationFrame(loop);
}
function status(value){
  const el=typeof document!=='undefined'?document.querySelector?.('#pixel-hq-status'):null;
  if(el)el.textContent=value;
}
function travelTo(tile,room=null){
  const start={x:avatar.x,y:avatar.y},route=pathTo(start,tile);
  if(!route){status('No walkable path to that tile.');return false;}
  avatar.route=route;avatar.goal=room?.id||null;
  if(room)status('Walking to '+room.name+'…');
  else status('Walking through the lobby…');
  if(!route.length&&room){
    avatar.goal=null;
    openPixelHqRoom(room.id);
  }
  return true;
}
function pixelHqGo(id){
  const room=roomById(id);
  if(!room||!runtime.S?.g||activeRoom)return false;
  if(room.unlock==='live'&&runtime.S.ph!==3){
    status('Live Operations unlocks after your game launches.');
    return false;
  }
  return travelTo({x:room.door[0],y:room.door[1]},room);
}
function pointerTile(canvas,event){
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return null;
  const x=(event.clientX-rect.left)*CW/rect.width;
  const y=(event.clientY-rect.top)*CH/rect.height;
  // Check label rectangles first so their clickable area can float above
  // an adjacent floor diamond without selecting the wrong department.
  const room=ROOMS.find(room=>{
    const p=iso(...room.center);
    return Math.abs(x-p.x)<Math.max(25,room.sign.length*3.5)&&
      y>=p.y-47&&y<=p.y-27;
  });
  if(room)return {x:room.door[0],y:room.door[1]};
  return tileAtPixel(x,y);
}
function mountPixelHome(){
  if(typeof document==='undefined')return false;
  const canvas=document.querySelector?.('#pixel-hq-canvas');
  if(!canvas||typeof canvas.getContext!=='function')return false;
  if(mounted?.canvas===canvas)return true;
  unmountPixelHome();
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)return false;
  mounted={canvas,ctx};lastTime=0;highlighted=null;
  canvas.addEventListener('pointermove',event=>{
    highlighted=pointerTile(canvas,event);
    canvas.style.cursor=highlighted?'pointer':'default';
  });
  canvas.addEventListener('pointerleave',()=>{highlighted=null;});
  canvas.addEventListener('click',event=>{
    const tile=pointerTile(canvas,event);
    if(!tile)return;
    const target=destinationForTile(tile);
    if(!target)return;
    if(target.room)pixelHqGo(target.room.id);
    else travelTo(target.tile);
  });
  canvas.addEventListener('keydown',event=>{
    const directions={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,1],ArrowRight:[0,-1]};
    const move=directions[event.key];
    if(!move)return;
    event.preventDefault();
    const next={x:avatar.x+move[0],y:avatar.y+move[1]};
    if(allowedStep({x:avatar.x,y:avatar.y},next)){
      const target=destinationForTile(next);
      if(target?.room)pixelHqGo(target.room.id);
      else travelTo(next);
    }
  });
  renderCanvas(canvas,ctx,runtime.S);
  if(typeof requestAnimationFrame==='function')frame=requestAnimationFrame(loop);
  return true;
}
function unmountPixelHome(){
  if(frame&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(frame);
  frame=0;mounted=null;lastTime=0;highlighted=null;
  closePixelHqRoom(false);
}
function homeScreen(){
  const state=runtime.S;
  if(!state?.g)return '';
  const staff=staffSummary(state);
  const year=Math.floor((state.d||0)/336)+1,week=Math.floor((state.d||0)/7)+1;
  return '<section class="pixel-home" data-pixel-hq="true">'+
    '<header class="pixel-home-header"><div><span class="pixel-eyebrow">GACHA TYCOON / STUDIO HQ</span>'+
    '<h2>🏢 STUDIO LOBBY</h2><p>Click a floor tile or department door to walk there.</p></div>'+
    '<div class="pixel-home-meta"><span>YEAR '+year+' · WEEK '+week+'</span>'+
    '<strong>'+esc(state.g.n)+'</strong></div></header>'+
    '<div class="pixel-home-topline">'+
    '<div>💰 <strong>'+esc($f(state.cash))+'</strong><span>Budget</span></div>'+
    '<div>👥 <strong>'+staff.headcount+'</strong><span>Staff</span></div>'+
    '<div>🎮 <strong>'+(state.ph===3?'LIVE':'IN DEVELOPMENT')+'</strong><span>Status</span></div>'+
    '</div>'+
    '<div class="pixel-hq-frame"><div class="pixel-hq-caption"><span>◈ STUDIO CAMPUS · GROUND FLOOR</span>'+
      '<span>CLICK TO MOVE / CLICK A ROOM TO ENTER</span></div>'+
    '<canvas id="pixel-hq-canvas" width="'+CW+'" height="'+CH+'" tabindex="0" '+
      'aria-label="Isometric studio with eight departments. Click a floor tile to walk or use the arrow keys.">'+
      'Your browser needs Canvas 2D to display the studio.</canvas>'+
    '<div class="pixel-hq-statusbar"><span class="pixel-hq-status-dot" aria-hidden="true"></span>'+
      '<span id="pixel-hq-status" role="status" aria-live="polite">Select a department or floor tile to move.</span>'+
      '<span>WALK MODE · 4 DIRECTIONS</span></div></div>'+
    '<nav class="pixel-home-rooms" aria-label="Walk to a department">'+ROOMS.map(room=>
      '<button type="button" class="pixel-home-room" data-pixel-door="'+room.id+
      '" onclick="pixelHqGo(\''+room.id+'\')"><span class="pixel-home-room-swatch" style="background:'+room.color+
      '"></span><strong>'+esc(room.name)+'</strong><span>'+ (room.unlock==='live'&&state.ph!==3?'LOCKED':'GO →')+
      '</span></button>').join('')+'</nav>'+
    '<p class="pixel-home-note">All isometric characters and scenery are drawn in JavaScript Canvas, without image assets or sprite sheets.</p>'+
    '<div id="pixel-hq-overlay" class="pixel-hq-overlay" hidden>'+
      '<div class="pixel-hq-overlay-backdrop" onclick="closePixelHqRoom()" aria-hidden="true"></div>'+
      '<section class="pixel-hq-dialog" role="dialog" aria-modal="true" aria-labelledby="pixel-hq-dialog-title" tabindex="-1">'+
        '<header class="pixel-hq-dialog-bar"><div><span class="pixel-eyebrow">DEPARTMENT WORKSPACE</span>'+
        '<h2 id="pixel-hq-dialog-title">Department</h2></div>'+
        '<button type="button" class="bt pixel-hq-dialog-close" id="pixel-hq-dialog-close" '+
          'onclick="closePixelHqRoom()" aria-label="Close department and return to lobby">✕ Close</button></header>'+
        '<div id="pixel-hq-panel" class="pixel-hq-dialog-content" tabindex="0"></div>'+
      '</section></div>'+
    '</section>';
}
export { homeScreen, mountPixelHome, unmountPixelHome, pixelHqGo,
  activePixelHqRoom, isPixelHqRoomPreview, setPixelHqRoomTab,
  openPixelHqRoom, closePixelHqRoom, renderPixelHqDialog };
