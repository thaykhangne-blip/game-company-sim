import test from 'node:test';
import assert from 'node:assert/strict';
import { C } from '../src/config.js';
import { bannerDrafts, createBannerDraft, scheduleBannerDraft, removeBannerDraft } from '../src/banner-drafts.js';
import { launchStandardBannerStatus } from '../src/banners.js';

const fixture = () => ({
  ph:2,d:14,lw:6,cash:100000,bid:0,bans:[],ui:{},
  items:[{id:1,t:'5c',done:1,n:'Aster'},{id:2,t:'5w',done:1,n:'Sword'}],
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

test('Failed overlap or illegal date keeps the draft and never charges',()=>{
  const state=fixture();
  const first=createBannerDraft(state,{kind:'limited',name:'Aster 1',pool:[1],w:3});
  const second=createBannerDraft(state,{kind:'limited',name:'Aster 2',pool:[1],w:3});
  assert.equal(first.ok,true);assert.equal(second.ok,true);
  assert.equal(scheduleBannerDraft(state,first.draft.id,6).ok,true);
  const balance=state.cash;
  const bad=scheduleBannerDraft(state,second.draft.id,7);
  assert.equal(bad.ok,false);
  assert.match(bad.error,/overlap/);
  assert.equal(state.cash,balance);
  assert.equal(bannerDrafts(state).length,1);
  assert.equal(scheduleBannerDraft(state,second.draft.id,5).ok,false);
  assert.equal(state.cash,balance);
  assert.equal(scheduleBannerDraft(state,second.draft.id,9).ok,true);
  assert.equal(state.cash,balance-C.bannerCost);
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
