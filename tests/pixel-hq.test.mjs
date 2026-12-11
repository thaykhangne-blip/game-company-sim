import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { selectTab } from '../src/navigation.js';
import { homeScreen, mountPixelHome, unmountPixelHome, pixelHqGo } from '../src/pixel-hq-ui.js';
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
  assert.match(html,/phòng ban/);
  assert.match(html,/data-pixel-hq="true"/);
  assert.equal((html.match(/data-pixel-door=/g)||[]).length,8);
  assert.doesNotMatch(html,/<img\b|background-image:|sprite\.png|\.webp/i);
  assert.equal(JSON.stringify(state),original,'rendering a walkable HQ does not alter save data');
  selectTab('home');
  assert.equal(runtime.tab,'home');
  assert.equal(state.ui.tab,'home');
  assert.match(fields.get('#main').innerHTML,/SẢNH CÔNG TY/);
  assert.equal(mountPixelHome(),false,'mock DOM without Canvas is harmless');
  assert.equal(pixelHqGo('nonexistent'),false);
  unmountPixelHome();
});

test('locked Live Operations cannot be entered before release',t=>{
  gameFixture(t,1);
  assert.equal(pixelHqGo('live'),false);
  assert.equal(pixelHqGo('__proto__'),false);
});
