import test from 'node:test';
import assert from 'node:assert/strict';
import { dailySalesDemand, releaseSalesMomentum, releaseSalesLift } from '../src/sales-variation.js';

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

test('launch and meaningful updates cause immediate sales peaks followed by gradual decay',()=>{
  const baseline={g:{n:'Starlit Studio'},ph:3,releases:[]};
  const launch={day:70,type:'launch',version:'1.0.0'};
  const update={day:120,type:'feature',version:'1.1.0'};
  for(const release of [launch,update]){
    const state={...baseline,releases:[release]};
    const before=releaseSalesMomentum({...state,d:release.day-1});
    const start=releaseSalesMomentum({...state,d:release.day});
    const week=releaseSalesMomentum({...state,d:release.day+7});
    const fortnight=releaseSalesMomentum({...state,d:release.day+14});
    const month=releaseSalesMomentum({...state,d:release.day+35});
    assert.equal(before,0);
    assert.ok(start>week && week>fortnight && fortnight>month && month>=0);
    assert.equal(releaseSalesMomentum({...state,d:release.day+50}),0);
    const neutral=dailySalesDemand({...baseline,d:release.day});
    const launched=dailySalesDemand({...state,d:release.day});
    assert.ok(launched>=neutral*1.3,'release-day sales increase is real');
  }
});

test('recent major versions have stronger openings than hotfixes, without stacking exploits',()=>{
  const base={g:{n:'Starlit Studio'},ph:3,d:200};
  const hotfix={day:200,type:'patch',version:'1.1.1'};
  const major={day:200,type:'feature',version:'2.0.0',versionBump:'major'};
  const minor=releaseSalesMomentum({...base,releases:[hotfix]});
  const large=releaseSalesMomentum({...base,releases:[major]});
  assert.ok(large>minor);
  const crowded=releaseSalesMomentum({...base,releases:Array.from({length:25},(_,i)=>({
    day:200-i,type:'patch',version:'1.1.1'
  }))});
  assert.equal(crowded,minor,'rapid small patches cannot stack sales surges');
  assert.ok(Number.isFinite(dailySalesDemand({...base,releases:[major]})));
});

test('published feature-series versions receive full update lift despite a patch or roster item being the first content',()=>{
  const day=280;
  const examples=[
    {day,planId:14,updateKind:'major',versionBump:'minor',version:'1.5.0',type:'patch',contentKeys:['u:2']},
    {day,planId:15,updateKind:'major',versionBump:'minor',version:'1.6.0',type:'character',contentKeys:['r:30','i:gameplay']},
    {day,planId:16,updateKind:'major',versionBump:'minor',version:'1.7.0',type:'weapon',contentKeys:['r:31','u:12']}
  ];
  for(const release of examples){
    assert.equal(releaseSalesLift(release),.56);
    assert.equal(releaseSalesMomentum({d:day,releases:[release]}),.56);
    assert.equal(releaseSalesMomentum({d:day+1,releases:[release]}),.56,
      'the full first selling day is boosted even for after-sales manual publication');
    const neutral=dailySalesDemand({d:day+1,g:{n:'Starlit Studio'},releases:[]});
    const boosted=dailySalesDemand({d:day+1,g:{n:'Starlit Studio'},releases:[release]});
    assert.ok(boosted>neutral*1.5,'a feature update must noticeably lift actual sales demand');
    assert.ok(releaseSalesMomentum({d:day+7,releases:[release]})<.56);
  }
});

test('generational updates have a larger lift and true hotfixes do not masquerade as feature updates',()=>{
  const day=300;
  const feature={day,type:'patch',planId:6,version:'1.8.0',updateKind:'major',versionBump:'minor'};
  const generation={...feature,version:'2.0.0',versionBump:'major'};
  const hotfix={...feature,version:'1.8.1',updateKind:'hotfix'};
  assert.ok(releaseSalesLift(generation)>releaseSalesLift(feature));
  assert.ok(releaseSalesLift(feature)>releaseSalesLift(hotfix));
  assert.equal(releaseSalesLift(generation),.72);
  assert.equal(releaseSalesLift(hotfix),.07);
  assert.equal(releaseSalesMomentum({d:day,releases:[hotfix]}),.07);
  assert.ok(releaseSalesMomentum({d:day+16,releases:[feature]})<
    releaseSalesMomentum({d:day+3,releases:[feature]}));
});

test('opening release excitement never backfills past days or mutates save state',()=>{
  const state={d:99,g:{n:'Anomaly Studio'},releases:[{day:100,type:'patch',version:'1.2.0',planId:5,updateKind:'major'}]};
  const snapshot=structuredClone(state);
  assert.equal(releaseSalesMomentum(state),0);
  const oldDay=dailySalesDemand(state);
  state.d=100;
  assert.ok(dailySalesDemand(state)>oldDay);
  const updated=structuredClone(state);
  assert.equal(dailySalesDemand(state),dailySalesDemand(structuredClone(state)));
  assert.deepEqual(state,updated,'sales calculation must be deterministic and read-only');
  assert.equal(snapshot.releases[0].day,100);
});
