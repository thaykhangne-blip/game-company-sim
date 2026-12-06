import test from 'node:test';
import assert from 'node:assert/strict';
import {runtime,init} from '../src/state.js';
import {stagedJob,currentStage,prodDone} from '../src/development.js';
import {work} from '../src/simulation.js';
import {save,load} from '../src/storage.js';
test('module graph initializes and save round trips',()=>{init();assert.equal(runtime.S.cash,500000);save();runtime.S.cash=0;assert.equal(load(),true);assert.equal(runtime.S.cash,500000);});
test('stage approval gates production',()=>{init();runtime.S.ph=1;runtime.S.st.des=1;const j=stagedJob('gameplay',20,'Gameplay');runtime.S.jobs['a:gameplay']=j;work();assert.equal(j.prog,0);currentStage(j).stage.approved=true;work();assert.ok(j.prog>0);assert.equal(prodDone(),false);});
