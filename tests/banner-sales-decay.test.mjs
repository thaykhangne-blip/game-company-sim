import test from 'node:test';
import assert from 'node:assert/strict';
import { bannerOpeningDemand } from '../src/player-economy.js';

test('new limited and weapon banner interest peaks at opening and decays smoothly',()=>{
  for(const kind of ['limited','weapon']){
    const days=[0,1,3,7,14,28].map(day=>bannerOpeningDemand(kind,day));
    assert.ok(days[0]>1.3,'opening banner lift');
    for(let i=1;i<days.length;i++)assert.ok(days[i]<days[i-1],'monotone fading novelty');
    assert.ok(days.at(-1)>=1 && days.at(-1)<1.02,'long-running banners settle to baseline');
  }
  assert.ok(bannerOpeningDemand('limited',0)>bannerOpeningDemand('weapon',0));
  assert.equal(bannerOpeningDemand('standard',0),1);
  assert.equal(bannerOpeningDemand('standard',14),1);
  assert.equal(bannerOpeningDemand('limited',-1),bannerOpeningDemand('limited',0));
});
