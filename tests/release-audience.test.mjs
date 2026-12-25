import test from 'node:test';
import assert from 'node:assert/strict';
import { INV } from '../src/config.js';
import { gameFixture } from './helpers/game-fixture.mjs';
import { runtime } from '../src/state.js';
import { recordRelease } from '../src/releases.js';
import { live } from '../src/simulation.js';
import { parseGameSave } from '../src/storage.js';
import { liveOperationsPressure } from '../src/live-operations-balance.js';
import { releaseAudience, openReleaseAudience, releaseDiscovery } from '../src/release-audience.js';
import { releaseResultMarkup } from '../src/release-results-ui.js';
import { openNewLiveUpdate, refreshNewLiveVersionChoices } from '../src/live-update-creation.js';
import { operatingPulse } from '../src/operating-pulse.js';
import { livePulseVisuals } from '../src/live-overview-visuals.js';
import { playerMovementCounts, recordLiveAnalyticsDay, validLiveAnalyticsState } from '../src/live-analytics.js';
import { CATALOG } from '../src/feature-areas.js';
import { guidedLaunchFeatures } from '../src/tutorial-model.js';
import { launchQuote, setLaunchSelection, validLaunchFeatures } from '../src/launch-features.js';

const plan={id:1,contentKeys:['r:1','r:2','u:1']};
const update={name:'Moonrise',type:'character',planId:1,key:'plan:1',contentKeys:plan.contentKeys,
  updateKind:'major',versionBump:'minor',polishScore:90,researchPoints:10};

test('whole-player reports reconcile to the actual rounded change for gains and losses',()=>{
  for (const [acquired,lost] of [[138.55,12.35],[320.4,22.8],[34.8,46.4],[60.2,60.4]]) {
    const counts=playerMovementCounts(acquired,30,lost);
    assert.equal(counts.net,Math.round(acquired-lost)||0);
    assert.equal(counts.newPlayers+counts.returningPlayers-counts.lostPlayers,counts.net);
    assert.equal(counts.returningPlayers,30);
  }
});

test('the suggested report title follows the target version and keeps custom names',t=>{
  const {state,fields}=gameFixture(t,3);
  recordRelease(state,{key:'launch',type:'launch',name:'Debut'});
  assert.ok(openNewLiveUpdate());
  assert.ok(fields.get('#md').innerHTML.includes('value="Update 1.1.0"'));
  const title={value:'Update 1.1.0'}, choice={value:'major'};
  fields.set('#new-live-update-name',title);
  fields.set('input[name="new-live-version-bump"]:checked',choice);
  refreshNewLiveVersionChoices();
  assert.equal(title.value,'Update 2.0.0');
  title.value='Moonrise';
  choice.value='minor';
  refreshNewLiveVersionChoices();
  assert.equal(title.value,'Moonrise');
});

function setup(t,loss=1600) {
  const {state}=gameFixture(t);
  state.d=0;
  state.mau=10000+loss;
  recordRelease(state,{key:'launch',type:'launch',name:'Debut'});
  state.mau-=loss;
  state.d=1;
  recordLiveAnalyticsDay(state,{beforePlayers:10000+loss,lostPlayers:loss,economyReport:{day:1,processed:true}});
  state.d=70;
  return state;
}

test('opening counts only actual losses as returns and respects content, polish, promotion and version size',t=>{
  const s=setup(t);
  const quote=changes=>releaseAudience(s,plan,{...update,...changes});
  const base=quote({});
  assert.ok(base.discovery>0 && base.returningPlayers>0 && base.returningPlayers<=1600);
  assert.ok(quote({versionBump:'major'}).discovery>base.discovery);
  assert.ok(quote({contentKeys:['r:1']}).discovery<base.discovery);
  assert.ok(quote({polishScore:65}).discovery<base.discovery);
  for(const changes of [{updateKind:'hotfix'},{polishScore:40},{legacy:true},{type:'launch'},{contentKeys:[]}])
    assert.deepEqual(quote(changes),{discovery:0,returningPlayers:0});
  s.socialPublicity.hype=70;
  const hype=quote({}).discovery;
  assert.ok(hype>base.discovery);
  s.marketingActivities.history.push({phase:3,planId:1,day:50,endDay:60});
  assert.ok(quote({}).discovery>hype);
  s.mau=liveOperationsPressure(s).addressable;
  assert.deepEqual(quote({}),{discovery:0,returningPlayers:0});
});

test('on publication the audience and results reconcile with daily analytics, including technology exactly once',t=>{
  const s=setup(t);
  const before=s.mau;
  s.mau+=50;
  const release=recordRelease(s,update);
  openReleaseAudience(s,plan,release,before);
  const era=s.liveAnalytics.eras.at(-1),opening=era.opening;
  assert.equal(era.startPlayers,before);
  assert.equal(opening.newPlayers,opening.discovery+50);
  assert.equal(s.mau,before+opening.newPlayers+opening.returningPlayers);
  const atOpen=s.mau;
  openReleaseAudience(s,plan,release,before);
  assert.equal(s.mau,atOpen);
  live();
  assert.ok(s.mau>before);
  assert.ok(opening.lostPlayers>0);
  assert.equal(era.endPlayers,s.mau);
  assert.ok(Math.abs(s.mau-before-(era.acquiredPlayers-era.lostPlayers))<1e-6);
  assert.ok(Math.abs(opening.newPlayers+opening.returningPlayers-era.acquiredPlayers)<1e-6);
  const pulse=operatingPulse(s);
  assert.equal(pulse.players.returning,opening.returningPlayers);
  assert.ok(Math.abs(pulse.players.net-(s.mau-before))<.01);
  assert.match(livePulseVisuals(pulse),/live:overview:returning/);
  const report=releaseResultMarkup(s,{release,plan});
  for(const label of ['New players','Returning players','Players lost','Net player change'])assert.ok(report.includes(label));
  const frozen={...opening};
  live();
  assert.deepEqual(opening,frozen);
  s.d++;
  live();
  assert.deepEqual(opening,frozen);
  assert.equal(validLiveAnalyticsState(s),true);
  opening.returningPlayers=1e12;
  assert.equal(validLiveAnalyticsState(s),false);
});

test('manual publication never reruns daily sales, opening interest falls away in three weeks, and older saves get no backfill',t=>{
  const s=setup(t,0);
  live();
  const old=s.liveAnalytics.eras.at(-1);
  const pre=s.mau, cash=s.cash;
  const release=recordRelease(s,update);
  assert.equal(releaseDiscovery(s,liveOperationsPressure(s)),0);
  openReleaseAudience(s,plan,release,pre);
  const era=s.liveAnalytics.eras.at(-1);
  assert.ok(era.opening.returningPlayers<=old.lostPlayers);
  assert.equal(era.opening.lostPlayers,0);
  const after=s.mau;
  live();
  assert.equal(s.mau,after);
  assert.equal(s.cash,cash);
  const lift=age=>{s.d=release.day+age;return releaseDiscovery(s,liveOperationsPressure(s));};
  assert.equal(lift(0),0);
  assert.ok(lift(1)>lift(7) && lift(7)>lift(20) && lift(20)>0);
  assert.equal(lift(21),0);
  delete era.opening;
  assert.equal(lift(1),0);
});

test('reloading does not reissue an opening or credit prior returns to a second version',t=>{
  const s=setup(t,1000);
  const release=recordRelease(s,update);
  openReleaseAudience(s,plan,release,s.mau);
  const opening=s.liveAnalytics.eras.at(-1).opening;
  const restored=runtime.S=parseGameSave(JSON.stringify(s));
  const atOpen=restored.mau;
  openReleaseAudience(restored,plan,release,10000);
  assert.equal(restored.mau,atOpen);
  assert.deepEqual(restored.liveAnalytics.eras.at(-1).opening,opening);
  const second={...update,key:'plan:2',planId:2};
  restored.d+=49;
  const previous=restored.liveAnalytics.eras.at(-1);
  const withReturns=releaseAudience(restored,{id:2},second);
  previous.opening.returningPlayers=0;
  assert.ok(releaseAudience(restored,{id:2},second).returningPlayers>withReturns.returningPlayers);
});

test('a weak update can still lose active players on its opening day',t=>{
  const s=setup(t);
  s.sat=12;
  const before=s.mau;
  const release=recordRelease(s,{...update,polishScore:35});
  openReleaseAudience(s,plan,release,before);
  live();
  assert.ok(s.mau<before);
});

test('each guided pick funds normal work and at least medium quality in every launch area',t=>{
  const {state}=gameFixture(t,0);
  for(const [id] of CATALOG.gameplay){
    assert.ok(setLaunchSelection(state,guidedLaunchFeatures(id)));
    const quote=launchQuote(state);
    assert.ok(validLaunchFeatures(state));
    assert.ok(quote.areas.every(area=>area.quality>=INV[2][3] && area.need>0));
    assert.ok(state.launchFeatures.includes(id));
    assert.ok(quote.cost>0 && quote.cost<state.cash);
  }
});
