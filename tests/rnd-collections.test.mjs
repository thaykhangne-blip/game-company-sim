import test from 'node:test';
import assert from 'node:assert/strict';
import { gameFixture } from './helpers/game-fixture.mjs';
import { selectDepartment, selectDepartmentTab, normalizeNavigation, selectLiveTab } from '../src/navigation.js';
import { departmentMatches, departmentWorkspace } from '../src/department-workspace.js';
import { releasedBanners, releasedBannerAction } from '../src/released-banners.js';

function populated(t) {
  const { state, fields } = gameFixture(t,3);
  state.items = [
    {id:1, t:'5c', r:5, n:'Étoile', done:1, bannerTier:'limited'},
    {id:2, t:'5w', r:5, n:'Moon & Flame', done:1, signatureCharacterId:1},
    {id:3, t:'4c', r:4, n:'Ember', done:1},
    {id:4, t:'4c', r:4, n:'Breeze', done:1},
    {id:5, t:'4c', r:4, n:'Wave', done:1},
    {id:6, t:'5c', r:5, n:'Unpublished', done:1, releasePending:true}
  ];
  state.bans = [
    {id:1,kind:'standard',name:'Permanent',pool:[1,2,3,4,5],s:1,w:null},
    {id:2,kind:'limited',name:'Winter <Sun>',pool:[1,3,4,5],s:1,w:4},
    {id:3,kind:'limited',name:'Summer',pool:[1,3,4,5],s:9,w:4,rerunOf:2},
    {id:4,kind:'weapon',name:'Upcoming',pool:[2],s:12,w:3},
    {id:5,kind:'limited',name:'Delayed update',pool:[6],s:9,w:2,planningPlanId:12},
    {id:6,kind:'beginner',name:'Starter',pool:[3,4,5],s:1,w:3},
    {id:7,name:'Blade',item:2,s:5,w:3},
    {id:8,kind:'limited',name:'Broken',pool:[1],s:0,w:2}
  ];
  state.gachaPulls = {byBanner:{2:{id:2,revenue:751},9:{id:9,name:'Old record',kind:'weapon',revenue:125}}};
  return {state, fields};
}

test('the two R&D tabs open from search for a live game and remember the last section', t => {
  const {state,fields} = populated(t);
  const destinations = () => departmentMatches(state,'released').map(row=>row.tab);
  assert.deepEqual(destinations(),['released-roster','released-banners']);
  const html = () => fields.get('#main').innerHTML;
  assert.equal(selectDepartment('development','released-roster'),true);
  assert.match(html(),/data-department-subtab="released-roster"/);
  assert.match(html(),/id="released-roster".*Étoile/s);
  assert.doesNotMatch(html(),/Back to production|Unpublished|development-roster-list/);
  assert.equal(selectDepartmentTab('released-banners'),true);
  assert.match(html(),/data-department-subtab="released-banners".*Summer/s);
  selectDepartment('hr');
  selectDepartment('development');
  assert.equal(state.ui.departmentTab,'released-banners');
  const loaded = structuredClone(state);
  normalizeNavigation(loaded,{tab:'department'});
  assert.match(departmentWorkspace(loaded),/id="released-banners"/);
  selectLiveTab('roster');
  assert.match(html(),/Back to production/);
  state.ph=2;
  assert.deepEqual(destinations(),[]);
  assert.equal(selectDepartment('development','released-banners'),false);
  assert.equal(selectDepartment('development'),true);
  assert.equal(state.ui.departmentTab,'metrics');
  assert.doesNotMatch(html(),/selectDepartmentTab\('released-/);
});

test('archive uses real lineups and recorded sales across versions without scheduling controls', t => {
  const {state} = populated(t);
  const before = structuredClone(state);
  const html = releasedBanners(state);
  assert.deepEqual([...html.matchAll(/data-released-banner="(\d+)"/g)].map(m=>+m[1]),[3,1,7,6,2,9]);
  assert.match(html,/Rerun.*Summer.*art-r4.*art-r4.*art-r4/s);
  assert.match(html,/Winter &lt;Sun&gt;.*\$751/);
  assert.match(html,/Moon &amp; Flame.*signature/);
  assert.match(html,/Old record.*No recorded lineup.*Archived.*\$125/);
  assert.doesNotMatch(html,/Upcoming|Delayed update|Unpublished|Broken|openBannerEditor|deleteBanner|<Sun>/);
  assert.deepEqual(state,before);
});

test('archive searches the supporting cast and signatures and keeps filters per title', t => {
  const {state,fields} = populated(t);
  const output = {};
  fields.set('#released-banners',{contains:()=>true,querySelector:()=>output});
  function filter(key,value) {
    releasedBannerAction({dataset:{galleryKey:key},value});
    return [...output.innerHTML.matchAll(/data-released-banner="(\d+)"/g)].map(m=>+m[1]);
  }
  assert.deepEqual(filter('query','Breeze'),[3,1,6,2]);
  assert.deepEqual(filter('reruns'),[3]);
  assert.deepEqual(filter('tab:ended'),[]);
  assert.deepEqual(filter('query','etoile'),[]);
  assert.deepEqual(filter('reruns'),[7,2]);
  assert.deepEqual(filter('kind','weapon'),[7]);
  const other = {...state,g:{n:'Second'},items:[],bans:[],gachaPulls:{}};
  assert.match(releasedBanners(other),/when they go live/);
  assert.doesNotMatch(releasedBanners(other),/etoile|Moon &amp; Flame|Old record/);
  assert.match(releasedBanners(state),/value="etoile".*1 of 1 banner</);
});

test('long archives initially render one page and keep older releases searchable', t => {
  const {state,fields} = populated(t);
  state.bans = Array.from({length:30},(_,i)=>({id:30+i,s:1,w:1,kind:'weapon',pool:[2],name:'Run '+i}));
  state.gachaPulls = {};
  const output = {};
  fields.set('#released-banners',{contains:()=>true,querySelector:()=>output,querySelectorAll:()=>[]});
  assert.match(releasedBanners(state),/12 of 30 banners/);
  releasedBannerAction({dataset:{galleryKey:'more'}});
  assert.match(output.innerHTML,/24 of 30 banners/);
  releasedBannerAction({dataset:{galleryKey:'query'},value:'Run 0'});
  assert.match(output.innerHTML,/1 of 1 banner<.*Run 0/);
});


test('the archive compares sales across all matching runs and opens one real lineup at a time', t => {
  const {state,fields} = populated(t);
  state.items[1].weaponArtId = 'dark-fantasy:12';
  state.gachaPulls.byBanner[3]={id:3,revenue:1000};
  state.gachaPulls.lastReport={day:state.d,byBanner:[{id:3,revenue:90}]};
  const snapshot = structuredClone(state);
  const output = {};
  fields.set('#released-banners',{contains:()=>true,querySelector:()=>output});
  const action = (galleryKey,value) => {
    releasedBannerAction({ dataset:{galleryKey}, value });
    return output.innerHTML;
  };
  const ids = html => [...html.matchAll(/data-released-banner="(\d+)"/g)].map(m=>+m[1]);
  const html = releasedBanners(state);
  assert.match(html,/role="tablist".*All <b>6<.*Live <b>2<.*Past <b>4</);
  assert.match(html,/<table .*scope="col">Lifetime sales/);
  assert.match(html,/width:75.10%/);
  assert.match(html,/\$90 today/);
  assert.deepEqual(ids(action('sort','sales')),[3,2,9,7,6,1]);
  assert.deepEqual(ids(action('tab:active')),[3,1]);
  assert.deepEqual(ids(action('reruns')),[3]);
  assert.match(action('run:3'),/banner-poster.*Étoile.*Ember/);
  assert.doesNotMatch(action('run:3'),/banner-poster/);
  assert.deepEqual(ids(action('tab:ended')),[]);
  assert.deepEqual(ids(action('reruns')),[2,9,7,6]);
  assert.match(action('run:2'),/banner-poster/);
  const weapon = action('run:7');
  assert.doesNotMatch(weapon,/banner-poster/);
  assert.match(weapon,/archive-weapon.*data-art-pack="dark-fantasy".*Moon &amp; Flame.*rosterDetails\(2,this\)/);
  assert.match(releasedBanners(state),/archive-weapon/);
  assert.deepEqual(state,snapshot);
});
