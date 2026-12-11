import test from 'node:test';
import assert from 'node:assert/strict';
import { dailySalesDemand } from '../src/sales-variation.js';

test('daily market conditions are irregular, bounded and preserve multi-day trends',()=>{
  const name='ASTRA';
  const daily=Array.from({length:42},(_,day)=>dailySalesDemand({g:{n:name},d:day}));
  assert.ok(daily.every(value=>value>=.78&&value<=1.24),'market variations remain bounded');
  assert.ok(Math.max(...daily)-Math.min(...daily)>.12,'sales vary meaningfully');
  const signs=daily.slice(1).map((value,i)=>Math.sign(value-daily[i]));
  const reversals=signs.slice(1).filter((sign,i)=>sign!==signs[i]).length;
  assert.ok(reversals<signs.length*.83,
    'market variation should not force the chart to change direction every day');
  assert.ok(new Set(daily).size>30,'fluctuations have more than two alternating levels');
});

test('opening reports and reloading saves cannot reroll actual sales conditions',()=>{
  const state={d:413,g:{n:'Celestial Stories'},rs:329,finance:{revenueDays:{}}};
  const before=JSON.stringify(state);
  const expected=dailySalesDemand(state);
  assert.equal(dailySalesDemand(state),expected);
  assert.equal(dailySalesDemand(JSON.parse(JSON.stringify(state))),expected);
  assert.equal(JSON.stringify(state),before);
  assert.equal(dailySalesDemand({...state,d:414}),dailySalesDemand({...state,d:414}));
  assert.equal(dailySalesDemand({g:{n:'Legacy save'}})>=.78,true);
});
