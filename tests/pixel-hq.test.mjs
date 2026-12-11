import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { selectTab } from '../src/navigation.js';
import { homeScreen, mountPixelHome, unmountPixelHome, pixelHqGo,
  activePixelHqRoom, openPixelHqRoom, closePixelHqRoom, renderPixelHqDialog } from '../src/pixel-hq-ui.js';
import { ROOMS, WIDTH, HEIGHT, BLOCKED, LOBBY_START, roomFor, roomById,
  projectTile, tileAtPixel, allowedStep, pathTo, destinationForTile } from '../src/pixel-hq-map.js';

test('pixel studio has eight distinct accessible rooms and legitimate corridor doors',()=>{
  assert.equal(ROOMS.length,8);
  assert.equal(new Set(ROOMS.map(room=>room.id)).size,ROOMS.length);
  assert.deepEqual(ROOMS.map(room=>room.tab),
    ['dev','research','training','market','finance','live','social','settings']);
  for(const room of ROOMS){
    assert.equal(roomFor(...room.door),room.id);
    assert.ok(!BLOCKED.has(room.door.join(',')));
    assert.equal(roomById(room.id),room);
    assert.deepEqual(destinationForTile({x:room.door[0],y:room.door[1]}).tile,
      {x:room.door[0],y:room.door[1]});
    assert.ok(pathTo(LOBBY_START,{x:room.door[0],y:room.door[1]})?.length > 0,
      room.id+' must be reachable without teleporting');
  }
});

test('walkable HQ has no impossible tiles, walls are solid, and room paths go through the lobby',()=>{
  for(const start of ROOMS){
    for(const destination of ROOMS){
      const from={x:start.door[0],y:start.door[1]};
      const to={x:destination.door[0],y:destination.door[1]};
      const steps=pathTo(from,to);
      assert.ok(steps,start.id+' must reach '+destination.id);
      let previous=from;
      for(const step of steps) {
        assert.equal(allowedStep(previous,step),true,'no crossing walls or blocked props');
        previous=step;
      }
      assert.deepEqual(previous,steps.length?steps.at(-1):from);
      assert.deepEqual(previous,to);
      if(start!==destination)assert.ok(steps.some(step=>roomFor(step.x,step.y)===null),
        start.id+' → '+destination.id+' goes through a public corridor');
    }
  }
  assert.equal(pathTo(LOBBY_START,{x:6,y:5}),null,'CEO cannot walk through desk');
  assert.equal(allowedStep({x:1,y:3},{x:1,y:4}),false,
    'adjacent room walls require exit through a real doorway');
  assert.equal(pathTo({x:-1,y:4},LOBBY_START),null);
});

test('isometric click coordinates consistently map to the expected floor diamonds',()=>{
  for(let x=0;x<WIDTH;x++)for(let y=0;y<HEIGHT;y++){
    const p=projectTile(x,y);
    assert.deepEqual(tileAtPixel(p.x,p.y),{x,y});
    assert.deepEqual(tileAtPixel(p.x+1,p.y),{x,y});
    assert.deepEqual(tileAtPixel(p.x,p.y+1),{x,y});
  }
  assert.equal(tileAtPixel(-999,-999),null);
  assert.equal(tileAtPixel(NaN,20),null);
});

test('pixel Home contains the code-rendered map, keyboard help, room controls and safe game data',t=>{
  const {state,fields}=gameFixture(t,2);
  const original=JSON.stringify(state);
  const html=homeScreen();
  assert.match(html,/<canvas id="pixel-hq-canvas" width="480" height="300" tabindex="0"/);
  assert.match(html,/department door/);
  assert.match(html,/DEPARTMENT WORKSPACE/);
  assert.match(html,/data-pixel-hq="true"/);
  assert.equal((html.match(/data-pixel-door=/g)||[]).length,8);
  assert.doesNotMatch(html,/<img\b|background-image:|sprite\.png|\.webp/i);
  assert.equal(JSON.stringify(state),original,'rendering a walkable HQ does not alter save data');
  selectTab('home');
  assert.equal(runtime.tab,'home');
  assert.equal(state.ui.tab,'home');
  assert.match(homeScreen(),/STUDIO LOBBY/);
  assert.doesNotMatch(homeScreen(),/SẢNH|phòng ban|Ngân sách|Nhân sự|Trạng thái/);
  assert.equal(mountPixelHome(),false,'mock DOM without Canvas is harmless');
  assert.equal(pixelHqGo('nonexistent'),false);
  unmountPixelHome();
});

test('locked Live Operations cannot be entered before release',t=>{
  gameFixture(t,1);
  assert.equal(pixelHqGo('live'),false);
  assert.equal(pixelHqGo('__proto__'),false);
});

test('Canvas draws a full code-only office and registers pointer/keyboard input',t=>{
  const {state}=gameFixture(t,3);
  runtime.tab='home';state.ui.tab='home';
  const draws=[],events=new Map();
  const context=new Proxy({},{
    get(_target,key){
      if(key==='measureText')return value=>({width:String(value).length*5});
      if(['beginPath','moveTo','lineTo','closePath','ellipse','fill','stroke','fillRect','fillText','save','restore'].includes(key))
        return (...args)=>{draws.push([key,...args]);};
      return undefined;
    },
    set(){return true;}
  });
  const canvas={
    isConnected:true,style:{},getContext:()=>context,
    addEventListener:(name,callback)=>events.set(name,callback),
    getBoundingClientRect:()=>({left:0,top:0,width:480,height:300})
  };
  const doc=globalThis.document,original=doc.querySelector;
  doc.querySelector=selector=>selector==='#pixel-hq-canvas'?canvas:original(selector);
  const previousRAF=Object.getOwnPropertyDescriptor(globalThis,'requestAnimationFrame');
  const previousCancel=Object.getOwnPropertyDescriptor(globalThis,'cancelAnimationFrame');
  globalThis.requestAnimationFrame=()=>19;
  globalThis.cancelAnimationFrame=()=>{};
  t.after(()=>{
    unmountPixelHome();
    doc.querySelector=original;
    for(const [key,descriptor] of [['requestAnimationFrame',previousRAF],['cancelAnimationFrame',previousCancel]])
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  });
  assert.equal(mountPixelHome(),true);
  assert.ok(draws.filter(row=>row[0]==='fillRect').length>50,'room props and pixel sprites drawn');
  assert.ok(draws.filter(row=>row[0]==='lineTo').length>300,'isometric polygons generated in code');
  assert.equal(draws.some(row=>row[0]==='drawImage'),false,'no raster images loaded');
  assert.equal(events.has('click'),true);
  assert.equal(events.has('pointermove'),true);
  assert.equal(events.has('keydown'),true);
  const p=projectTile(7,7);
  events.get('pointermove')({clientX:p.x,clientY:p.y});
  assert.equal(canvas.style.cursor,'pointer');
  const keyEvent={key:'ArrowRight',preventDefault(){this.prevented=true;}};
  events.get('keydown')(keyEvent);
  assert.equal(keyEvent.prevented,true,'keyboard tile navigation is accessible');
});

test('arriving at a department opens a dialog without changing Home or the save',t=>{
  const {state}=gameFixture(t,3);
  runtime.tab='home';state.ui.tab='home';
  const before=JSON.stringify(state);
  const panel={innerHTML:'',scrollTop:0};
  const shade={hidden:true};
  const label={textContent:''};
  const closeButton={focus(){this.focused=true}};
  const canvas={focus(){this.focused=true}};
  const lookup=new Map([
    ['#pixel-hq-overlay',shade],['#pixel-hq-panel',panel],
    ['#pixel-hq-dialog-title',label],['#pixel-hq-dialog-close',closeButton],
    ['#pixel-hq-canvas',canvas]
  ]);
  const doc=globalThis.document,original=doc.querySelector;
  doc.querySelector=s=>lookup.get(s)||original(s);
  t.after(()=>{closePixelHqRoom(false);doc.querySelector=original;});
  assert.equal(openPixelHqRoom('research'),true);
  assert.equal(activePixelHqRoom().id,'research');
  assert.equal(runtime.tab,'home');
  assert.equal(state.ui.tab,'home');
  let seenTab;
  assert.equal(renderPixelHqDialog(tab=>{
    seenTab={tab,runtimeTab:runtime.tab,homeTab:state.ui.tab};
    return '<section>Live Research controls</section>';
  }),true);
  assert.deepEqual(seenTab,{tab:'research',runtimeTab:'research',homeTab:'home'});
  assert.equal(runtime.tab,'home');
  assert.equal(state.ui.tab,'home');
  assert.equal(shade.hidden,false);
  assert.equal(label.textContent,'Research');
  assert.match(panel.innerHTML,/Live Research controls/);
  assert.equal(closeButton.focused,true);
  assert.equal(JSON.stringify(state),before,'opening a dialog does not affect saves');
  assert.equal(closePixelHqRoom(),true);
  assert.equal(shade.hidden,true);
  assert.equal(panel.innerHTML,'');
  assert.equal(canvas.focused,true);
  assert.equal(runtime.tab,'home');
  assert.equal(state.ui.tab,'home');
});

test('department overlay navigation preserves Home and lets the next room open',t=>{
  const {state}=gameFixture(t,3);
  runtime.tab='home';state.ui.tab='home';
  t.after(()=>closePixelHqRoom(false));
  assert.equal(openPixelHqRoom('finance'),true);
  assert.equal(pixelHqGo('research'),false,'cannot walk with an active department window');
  selectTab('research');
  assert.equal(runtime.tab,'home');
  assert.equal(state.ui.tab,'home');
  assert.equal(closePixelHqRoom(false),true);
  assert.equal(openPixelHqRoom('research'),true);
  assert.equal(activePixelHqRoom().id,'research');
});
