import test from 'node:test';
import assert from 'node:assert/strict';
import { syncProductionMotion } from '../src/production-motion.js';

function surface(dataset = {}) {
  const values = {};
  return { dataset, values, classList:new Set(), style:{
    setProperty(key, value) { values[key] = value; }
  } };
}

// Use new elements for every frame, just as a planner refresh does.
function render(state, now, { project='launch', phase=1, reduced=false, rows=[] } = {}) {
  const marker = surface({productionProject:project,productionPhase:String(phase)});
  const board = surface(), arcs = {};
  const tiles = rows.map(([id, percent, ringState='working']) => {
    const arc = arcs[id] = surface();
    const fields = project === 'launch' ? {readinessTab:id, completion:String(percent)} :
      {liveReadiness:id, readinessPercent:String(percent)};
    return { dataset:{...fields,ringState}, querySelector:() => arc };
  });
  board.querySelectorAll = () => tiles;
  const root = {querySelector:selector => selector === '[data-production-phase]' ? marker : board};
  syncProductionMotion(root,state,reduced,now);
  return {marker,board,arcs};
}

test('both planners animate confirmed deltas, stay continuous on fast updates and never write into saves', () => {
  for (const project of ['launch','update-17']) {
    const state = Object.freeze({g:{},gameId:1});
    const work = (now,value) => render(state,now,{project,rows:[['features',value]]}).arcs.features;
    assert.equal(work(0,10).classList.size,0);
    assert.equal(work(10,50).values['--ring-from'],'10%');
    assert.equal(work(110,50).values['--ring-fill-delay'],'-100ms');
    // Halfway through a cubic ease-out, the visible value is 45, not 50.
    const interrupted = work(250,75);
    assert.equal(interrupted.values['--ring-from'],'45%');
    assert.equal(work(731,75).classList.size,0);
    assert.equal(work(750,20).classList.size,0,'an expanded scope snaps back to the correct amount');
    assert.equal(work(800,25).values['--ring-from'],'20%');
    assert.deepEqual(Object.keys(state),['g','gameId']);
  }
});

test('completion ripples once after the fill and waits for the actual done status', () => {
  const state = {g:{}};
  const step = (now,pct,mode) => render(state,now,{rows:[['qa',pct,mode]]}).arcs.qa;
  assert.equal(step(0,100,'done').classList.size,0,'loading completed work is silent');
  step(10,60,'working');
  const done = step(20,100,'done');
  assert.ok(done.classList.has('ring-filling') && done.classList.has('ring-completed'));
  assert.equal(done.values['--ring-cue-delay'],'480ms');
  const during = step(640,100,'done');
  assert.equal(during.values['--ring-cue-delay'],'-140ms');
  assert.ok(!during.classList.has('ring-filling'));
  assert.equal(step(1110,100,'done').classList.size,0);
  step(1200,85,'working');
  assert.ok(!step(1210,100,'attention').classList.has('ring-completed'));
  assert.ok(!step(1300,100,'blocked').classList.has('ring-completed'));
  assert.equal(step(1400,100,'done').values['--ring-cue-delay'],'290ms');
});

test('both forward phase changes highlight the new phase without replaying on refresh or mixing reordered rings', () => {
  const state = {g:{}};
  const frame = (now,phase,rows) => render(state,now,{project:'update-8',phase,rows});
  assert.equal(frame(0,0).marker.classList.size,0);
  const prod = frame(10,1,[['events',45],['qa',0,'locked']]);
  assert.ok(prod.board.classList.has('phase-advanced'));
  assert.equal(frame(80,1,[['events',45],['qa',0,'locked']]).marker.values['--phase-delay'],'-70ms');
  const post = frame(700,2,[['qa',12],['events',100,'done']]);
  assert.ok(post.marker.classList.has('phase-advanced'));
  assert.equal(post.arcs.events.values['--ring-from'],'45%');
  assert.equal(post.arcs.qa.classList.size,0,'unlocking does not animate imaginary work');
  assert.equal(frame(1300,2).board.classList.size,0);
  assert.equal(frame(1450,0).board.classList.size,0,'returning to planning is silent');
});

test('changing games, plans, saves or motion settings resets the baseline', () => {
  const state = {g:{},gameId:1};
  const work = (time,project,phase,value,reduced=false,save=state) => {
    const {arcs,marker} = render(save,time,{project,phase,reduced,rows:[['roster',value]]});
    return arcs.roster.classList.size + marker.classList.size;
  };
  work(0,'launch',0,0);
  state.gameId=2;
  assert.equal(work(100,'launch',1,40),0);
  assert.equal(work(200,'update-1',1,60),0);
  assert.equal(work(300,'update-2',2,80),0);
  assert.equal(work(400,'update-2',2,85,false,structuredClone(state)),0);
  assert.equal(work(500,'update-2',2,90,true),0);
  assert.equal(work(600,'update-2',2,95),0);
});
