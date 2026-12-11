import test from 'node:test';
import assert from 'node:assert/strict';
import { C } from '../src/config.js';
import { bannerDrafts, createBannerDraft, updateBannerDraft, scheduleBannerDraft, removeBannerDraft } from '../src/banner-drafts.js';
import { launchStandardBannerStatus,limitedLineupValid } from '../src/banners.js';
import {bannerTimeline} from '../src/banner-calendar.js';

const fixture = () => ({
  ph:2,d:14,lw:6,cash:100000,bid:0,bans:[],ui:{},
  items:[{id:1,t:'5c',r:5,done:1,n:'Aster',bannerTier:'limited'},
    {id:2,t:'5w',r:5,done:1,n:'Sword',weaponTier:'limited'},
    {id:3,t:'4c',r:4,done:1,n:'One'},
    {id:4,t:'4c',r:4,done:1,n:'Two'},
    {id:5,t:'4c',r:4,done:1,n:'Three'},
    {id:6,t:'5c',r:5,done:1,n:'Celestial',bannerTier:'special'},
    {id:7,t:'5c',r:5,done:1,n:'Standard',bannerTier:'standard'}],
  gacha:{rate:.8},releasePlans:[]
});

test('A new banner is a free unscheduled draft until dropped onto its week',()=>{
  const state=fixture();
  const created=createBannerDraft(state,{kind:'standard',name:'Evergreen',pool:[1,2],w:null});
  assert.equal(created.ok,true,created.error);
  assert.equal(state.cash,100000);
  assert.equal(state.bans.length,0);
  assert.equal(launchStandardBannerStatus(state).ready,false);
  assert.equal(bannerDrafts(state).length,1);
  const dropped=scheduleBannerDraft(state,created.draft.id,6);
  assert.equal(dropped.ok,true,dropped.error);
  assert.equal(dropped.banner.s,6);
  assert.equal(state.cash,100000-C.bannerCost);
  assert.equal(state.bans.length,1);
  assert.equal(bannerDrafts(state).length,0);
  assert.equal(launchStandardBannerStatus(state).ready,true);
});

test('duplicate featured five-stars are rejected in drafts and after scheduling, even at another week',()=>{
  const state=fixture();
  const first=createBannerDraft(state,{kind:'limited',name:'Aster 1',pool:[1,3,4,5],w:3});
  assert.equal(first.ok,true,first.error);
  const before=structuredClone(state);
  const duplicate=createBannerDraft(state,{kind:'limited',name:'Aster 2',pool:[1,3,4,5],w:3});
  assert.equal(duplicate.ok,false);
  assert.match(duplicate.error,/already assigned/);
  assert.deepEqual(state,before,'a rejected draft must not modify save data');
  const second=createBannerDraft(state,{kind:'limited',name:'Celestial',pool:[6,3,4,5],w:3});
  assert.equal(second.ok,true,second.error);
  assert.equal(scheduleBannerDraft(state,first.draft.id,6).ok,true);
  const balance=state.cash;
  assert.equal(createBannerDraft(state,{kind:'limited',name:'Aster again',pool:[1,3,4,5],w:3}).ok,false);
  assert.equal(scheduleBannerDraft(state,second.draft.id,5).ok,false);
  assert.equal(state.cash,balance);
  assert.equal(scheduleBannerDraft(state,second.draft.id,9).ok,true);
  assert.equal(state.cash,balance-C.bannerCost);
});

test('limited drafts require a nonstandard featured 5-star and exactly three 4-stars',()=>{
  const state=fixture(),cash=state.cash;
  for(const pool of [[1],[7,3,4,5],[1,3,4,7],[1,3,3,4],[1,3,4,5,6]]){
    assert.equal(createBannerDraft(state,{kind:'limited',name:'Invalid',pool,w:3}).ok,false);
    assert.equal(state.cash,cash);
  }
  assert.equal(limitedLineupValid(state,[1,3,4,5]),true);
  const valid=createBannerDraft(state,{kind:'limited',name:'Valid',pool:[1,3,4,5],w:3});
  assert.equal(valid.ok,true,valid.error);
  assert.deepEqual(valid.draft.pool,[1,3,4,5]);
});

test('two distinct limited characters can occupy both calendar lanes concurrently',()=>{
  const state=fixture();
  const first=createBannerDraft(state,{kind:'limited',name:'Aster',pool:[1,3,4,5],w:3});
  const second=createBannerDraft(state,{kind:'limited',name:'Celestial',pool:[6,3,4,5],w:3});
  assert.equal(first.ok,true,first.error);
  assert.equal(second.ok,true,second.error);
  assert.equal(scheduleBannerDraft(state,first.draft.id,6,0).ok,true);
  assert.equal(scheduleBannerDraft(state,second.draft.id,6,1).ok,true);
  assert.deepEqual(state.bans.map(b=>b.slot),[0,1]);
  const rows=bannerTimeline(state,6).rows.filter(row=>row.type.id==='limited');
  assert.equal(rows.length,2);
  assert.deepEqual(rows.map(row=>row.entries.map(e=>e.banner.id)),[[1],[2]]);
  assert.equal(JSON.parse(JSON.stringify(state)).bans[1].slot,1);
});

test('Drafts survive serialization, are scoped to post-production, and can be discarded',()=>{
  const state=fixture();
  const created=createBannerDraft(state,{kind:'standard',name:'First',pool:[1],w:null});
  assert.equal(created.ok,true);
  const loaded=structuredClone(state);
  assert.equal(bannerDrafts(loaded).length,1);
  loaded.ph=1;
  assert.equal(bannerDrafts(loaded).length,0);
  assert.equal(scheduleBannerDraft(loaded,created.draft.id,6).ok,false);
  loaded.ph=2;
  assert.equal(removeBannerDraft(loaded,created.draft.id).ok,true);
  assert.equal(bannerDrafts(loaded).length,0);
  assert.equal(loaded.cash,100000);
});

test('Weapon drafts cannot feature Standard 5-star or any 4-star weapon',()=>{
  const state=fixture();
  state.items.push({id:20,t:'5w',r:5,done:1,n:'Standard Weapon',weaponTier:'standard'},
    {id:21,t:'4w',r:4,done:1,n:'Four Star',weaponTier:'limited'});
  assert.equal(createBannerDraft(state,{kind:'weapon',name:'Wrong',pool:[20],w:3}).ok,false);
  assert.equal(createBannerDraft(state,{kind:'weapon',name:'Wrong',pool:[21],w:3}).ok,false);
  assert.equal(createBannerDraft(state,{kind:'weapon',name:'Correct',pool:[2],w:3}).ok,true);
});

test('Weapon Limited banner can be featured only once per version',()=>{
  const state=fixture();
  const first=createBannerDraft(state,{kind:'weapon',name:'Sword',pool:[2],w:3});
  assert.equal(first.ok,true,first.error);
  const duplicate=createBannerDraft(state,{kind:'weapon',name:'Sword duplicate',pool:[2],w:3});
  assert.equal(duplicate.ok,false);
  assert.match(duplicate.error,/already assigned/);
  assert.equal(scheduleBannerDraft(state,first.draft.id,6).ok,true);
  assert.equal(createBannerDraft(state,{kind:'weapon',name:'Sword later',pool:[2],w:3}).ok,false);
  assert.equal(state.bans.length,1);
});

test('Editing and deleting an unscheduled banner only reserves its own featured item',()=>{
  const state=fixture();
  const first=createBannerDraft(state,{kind:'limited',name:'Aster',pool:[1,3,4,5],w:3});
  assert.equal(first.ok,true,first.error);
  const edited=updateBannerDraft(state,first.draft.id,{kind:'limited',name:'Aster revised',pool:[1,3,4,5],w:3});
  assert.equal(edited.ok,true,edited.error);
  assert.equal(removeBannerDraft(state,first.draft.id).ok,true);
  assert.equal(createBannerDraft(state,{kind:'limited',name:'Aster available',pool:[1,3,4,5],w:3}).ok,true);
});
