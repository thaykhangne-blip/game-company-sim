import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { liveRosterScreen, mc } from '../src/ui.js';
import { rosterDetails } from '../src/roster.js';

function setup(t) {
  const fixture=gameFixture(t,3);
  const {state}=fixture;
  state.items=[
    {id:1,t:'5c',n:'Mira <Sun>',done:1,r:5,element:'Flame',role:'Damage',type:'Sword',
      lore:'Stars & <script>moon</script>',bannerTier:'limited',pw:88},
    {id:2,t:'5w',n:'Light & Shadow',done:1,r:5,role:'Damage',type:'Sword',signatureCharacterId:1,pw:85},
    {id:3,t:'4w',n:'Future blade',done:1,r:4,role:'Damage',type:'Sword',releasePending:true,signatureCharacterId:1},
    {id:4,t:'4c',n:'Solo',done:1,r:4,element:'Flame',role:'Support',type:'Sword'},
    {id:5,t:'4c',n:'Planned hero',done:0,r:4,element:'Flame',role:'Support',type:'Sword'}
  ];
  return fixture;
}

test('the released gallery uses the existing portraits, excludes active work and does not mutate saves',t=>{
  const {state}=setup(t);
  const before=structuredClone(state);
  const html=liveRosterScreen();
  assert.match(html,/data-live-roster-id="3"/);
  assert.match(html,/data-live-roster-id="5"/);
  assert.match(html,/data-gallery-key="jump"/);
  const gallery=html.split('id="released-roster"')[1];
  assert.match(gallery,/type="search"/);
  assert.match(gallery,/data-gallery-key="member:1"/);
  assert.match(gallery,/item-art art-hero art-r5/);
  assert.match(gallery,/item-art art-weapon art-r5/);
  assert.match(gallery,/Mira &lt;Sun&gt;/);
  assert.doesNotMatch(gallery,/Future blade|Planned hero|<Sun>|roster-card-status|Reconfigure stage/);
  assert.deepEqual(state,before);
});

test('released profiles expose linked equipment, owner, lore and reports with safe labels',t=>{
  const {state,fields}=setup(t);
  const saved=structuredClone(state);
  const modal=()=>fields.get('#md').innerHTML;
  rosterDetails(1);
  assert.match(modal(),/class="release-profile"/);
  assert.match(modal(),/data-profile-link="2"/);
  assert.match(modal(),/Light &amp; Shadow/);
  assert.match(modal(),/1 signature weapon pending release/);
  assert.match(modal(),/Stars &amp; &lt;script&gt;moon&lt;\/script&gt;/);
  assert.match(modal(),/Quality and player response/);
  assert.match(modal(),/Production history/);
  assert.doesNotMatch(modal(),/data-profile-link="3"|Future blade|<script>/);
  rosterDetails(2);
  assert.match(modal(),/Signature weapon for Mira &lt;Sun&gt;/);
  assert.match(modal(),/data-profile-link="1"/);
  rosterDetails(4);
  assert.match(modal(),/No signature weapon/);
  assert.doesNotMatch(modal(),/data-profile-link/);
  rosterDetails(3);
  assert.match(modal(),/Identity and combat profile/);
  assert.doesNotMatch(modal(),/class="release-profile"/);
  mc(0);
  assert.deepEqual(state,saved);
});

test('an empty collection and a weapon-only legacy collection remain usable',t=>{
  const {state}=setup(t);
  state.items=[];
  const empty=liveRosterScreen();
  assert.match(empty,/Released characters and weapons will appear here/);
  assert.doesNotMatch(empty,/data-gallery-key="jump"/);
  state.items=[{id:2,t:'4w',r:4,n:'First weapon',done:1}];
  const gallery=liveRosterScreen().split('id="released-roster"')[1];
  assert.match(gallery,/data-gallery-key="kind:weapons"[^>]*aria-pressed="true"/);
  assert.match(gallery,/data-gallery-key="member:2"/);
  assert.match(gallery,/Standard/);
});
