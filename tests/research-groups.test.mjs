import { mc } from '../src/ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { ASP } from '../src/feature-areas.js';
import { aspectTracks } from '../src/aspect-features.js';
import { RESEARCH } from '../src/research.js';
import { researchDestination } from '../src/research-groups-ui.js';
import { researchScreen, openReleaseResearch, setResearchFocus, researchTopic } from '../src/training-ui.js';
import { tiersFor } from '../src/technology-research.js';
import { selectTab } from '../src/navigation.js';
import { load } from '../src/storage.js';
import { runtime } from '../src/state.js';

const values=(html,attr)=>[...html.matchAll(new RegExp(attr+'="([^"]+)"','g'))].map(m=>m[1]);
const counts=(html,track)=>[...html.split('data-research-track="'+track+'"')[1].split('</summary>')[0]
  .matchAll(/<strong>(\d+\/\d+)<\/strong>/g)].map(m=>m[1]);

test('the six Production areas and Studio research cover the catalog once, with every tier count on the summary',t=>{
  const {state}=gameFixture(t);
  state.research={points:40,earned:40,unlocked:{}};
  const before=structuredClone(state.research);
  const extra={audio:'sound',tech:'graphics',comm:'languages'};
  const seen=[];
  selectTab('research');
  for(const [area] of ASP){
    assert.ok(setResearchFocus('area-'+area));
    const html=researchScreen();
    assert.deepEqual(values(html,'data-lab-area'),ASP.map(([id])=>id));
    const tracks=aspectTracks(area).map(group=>group.path);
    if(extra[area])tracks.unshift(extra[area]);
    if(area==='gameplay')tracks.push('game-systems');
    assert.deepEqual(values(html,'data-research-track'),tracks);
    for(const track of tracks){
      const tiers=tiersFor(track);
      assert.deepEqual(counts(html,track),tiers.map(tier=>tier.starters.length+'/'+(tier.starters.length+tier.studies.length)));
      for(const study of tiers.flatMap(tier=>tier.studies))
        assert.equal(researchDestination(study),'area-'+area);
    }
    seen.push(...values(html,'data-research-topic'));
  }
  assert.ok(setResearchFocus('studio'));
  const studio=researchScreen();
  assert.equal(values(studio,'data-research-branch').length,5);
  seen.push(...values(studio,'data-research-topic'));
  assert.deepEqual(seen.sort(),RESEARCH.map(topic=>topic.id).sort());
  assert.ok(setResearchFocus('features'));
  assert.equal(values(researchScreen(),'data-research-track')[0],'languages','return to Community & Support');
  assert.deepEqual(state.research,before);
});

test('Graphics counts real purchases, gates the next set and restores partial progress with no extra charge',t=>{
  const {state}=gameFixture(t);
  state.research={points:500,earned:500,unlocked:{}};
  assert.ok(openReleaseResearch('learn-qhd'));
  assert.equal(state.research.points,500);
  assert.deepEqual(counts(researchScreen(),'graphics'),['5/9','0/5','0/5']);
  assert.ok(researchTopic('learn-fsr'));
  mc(0);
  assert.ok(researchTopic('learn-hdr'));
  mc(0);
  assert.ok(researchTopic('learn-qhd'));
  mc(0);
  const partial=researchScreen();
  assert.deepEqual(counts(partial,'graphics'),['8/9','0/5','0/5']);
  assert.ok(partial.includes('Finish Tier I'));
  assert.ok(!partial.includes('data-research-tech="learn-uhd"'));
  assert.ok(researchTopic('learn-fps90'));
  mc(0);
  assert.ok(researchScreen().includes('data-research-tech="learn-uhd"'));
  assert.ok(researchTopic('learn-uhd'));
  mc(0);
  const remaining=state.research.points;
  assert.ok(load(JSON.stringify(state)));
  assert.equal(runtime.S.research.points,remaining);
  assert.deepEqual(counts(researchScreen(),'graphics'),['9/9','1/5','0/5']);
  assert.ok(researchScreen().includes('25/79 learned'));
});

test('shared paths and studio prerequisites link to their own groups and never grant production credit',t=>{
  const {state}=gameFixture(t);
  state.research={points:500,earned:500,unlocked:{}};
  assert.ok(openReleaseResearch('learn-ticket-alerts'));
  assert.ok(researchTopic('learn-ticket-alerts'));
  mc(0);
  assert.deepEqual(counts(researchScreen(),'game-systems'),['1/3','0/3','0/3']);
  assert.ok(openReleaseResearch('feature-lab'));
  assert.match(researchScreen(),/data-research-branch="game-systems"[^>]* open/);
  const track=aspectTracks('story')[0].path, study=tiersFor(track)[0].studies[0].id;
  assert.ok(openReleaseResearch(study));
  assert.ok(researchScreen().includes('Requires Feature laboratory'));
  assert.ok(!values(researchScreen(),'data-research-tech').includes(study));
  assert.ok(researchTopic('events'));
  mc(0);
  assert.ok(researchTopic('feature-lab'));
  mc(0);
  assert.ok(values(researchScreen(),'data-research-tech').includes(study));
  assert.deepEqual(counts(researchScreen(),track),['3/6','0/3','0/3']);
  assert.ok(researchTopic(study));
  mc(0);
  assert.deepEqual(counts(researchScreen(),track),['4/6','0/3','0/3']);
  assert.deepEqual(counts(researchScreen(),aspectTracks('story')[1].path),['3/6','0/3','0/3']);
  assert.ok(researchScreen().includes('122/431'));
  assert.ok(researchScreen().includes('2/28'));
});
