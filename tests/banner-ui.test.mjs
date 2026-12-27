import { enableLegacyPostQABanners } from './helpers/planned-live-work.mjs';
import { setReleaseBannerChoice } from '../src/release-planning.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ASP, C } from '../src/config.js';
import { runtime, init } from '../src/state.js';
import { bannerScreen, bannerScheduleContent, openBannerCreate, openBannerSchedule, openBannerReruns, openBannerEditor, openBannerDraftEditor, editBannerDraft, placeBannerDraft, selectBannerDraft, startBannerDraftDrag, allowBannerDraftDrop, dropBannerDraft, refreshBannerEditor, autoChooseLimitedFourStars, toggleLimitedFourStar, saveBannerEditor, deleteBanner } from '../src/banner-ui.js';
import { saveBanner, bannerPlanningStatus, featuredReservedInVersion } from '../src/banners.js';
import { createBannerDraft, scheduleBannerDraft } from '../src/banner-drafts.js';
import { normalizeNavigation, selectTab } from '../src/navigation.js';
import { R, V, TABS, mc, mclose } from '../src/ui.js';
import { resetCashFeedback } from '../src/cash-feedback.js';
import { load } from '../src/storage.js';

const decode = value => String(value).replace(/&(?:amp|lt|gt|quot|#39);/g, entity =>
  ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" })[entity]);

function attributes(source) {
  return Object.fromEntries([...source.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)]
    .map(match => [match[1], decode(match[2] ?? match[3] ?? match[4] ?? '')]));
}

function fixture(t, phase = 2) {
  const originals = ['document', 'matchMedia', 'localStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const before = { ...runtime }, fields = new Map(), modalIds = new Set();
  const lookup = selector => fields.get(selector) ?? null;
  function node(tag = 'div', attrs = {}) {
    let html = '', value = attrs.value ?? '';
    return {
      id: attrs.id || '', tagName: tag.toUpperCase(), options: [],
      dataset: Object.fromEntries(Object.entries(attrs).filter(([key]) => key.startsWith('data-'))
        .map(([key, value]) => [key.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()), value])),
      checked: Object.hasOwn(attrs, 'checked'), disabled: Object.hasOwn(attrs, 'disabled'),
      hidden: Object.hasOwn(attrs, 'hidden'), style: {}, textContent: '', scrollTop: 0,
      querySelector: lookup, querySelectorAll: () => [],
      get innerHTML() { return html; },
      set innerHTML(next) {
        html = String(next);
        if (this.id === 'banner-editor-pool') {
          for (const key of [...fields.keys()]) if (key === '#bi' || /^#banner-pool-\d+$/.test(key)) fields.delete(key);
          parse(html);
        }
      },
      get value() { return value; },
      set value(next) {
        const text = String(next);
        value = this.tagName === 'SELECT' && !this.options.some(option => option.value === text) ? '' : text;
      }
    };
  }
  function parse(html) {
    const register = element => {
      if (element.id) { fields.set('#' + element.id, element); modalIds.add('#' + element.id); }
      return element;
    };
    for (const match of html.matchAll(/<(div|p|fieldset|form|label)\b([^>]*)>/g)) {
      const attrs = attributes(match[2]);
      if (attrs.id) register(node(match[1], attrs));
    }
    for (const match of html.matchAll(/<input\b([^>]*)>/g)) register(node('input', attributes(match[1])));
    for (const match of html.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/g)) {
      const element = register(node('select', attributes(match[1])));
      element.options = [...match[2].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map(option => {
        const attrs = attributes(option[1]);
        return { value: attrs.value ?? decode(option[2]), selected: Object.hasOwn(attrs, 'selected') };
      });
      element.value = (element.options.find(option => option.selected) || element.options[0])?.value || '';
    }
  }
  for (const key of ['#main', '#top', '#side', '#wrap', '#nav', '#feed', '#hint']) fields.set(key, node());
  const modal = node();
  let modalHTML = '';
  Object.defineProperty(modal, 'innerHTML', {
    get: () => modalHTML,
    set: html => {
      modalHTML = String(html);
      for (const key of modalIds) fields.delete(key);
      modalIds.clear();
      parse(modalHTML);
    }
  });
  fields.set('#md', modal);
  const stored = new Map();
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    activeElement: null, querySelector: lookup, querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} }, setAttribute() {} }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (key, value) => stored.set(key, value), getItem: key => stored.get(key) ?? null
  } });
  init();
  const state = runtime.S;
  Object.assign(state, {
    ph: phase, lw: 4, qa: 1, mk: 0,
    g: { n: 'Banner test', logo: '⭐', genre: 'Fantasy RPG', col: '#7c5cff', mon: 1 },
    st: { des: 1, art: 1, eng: 1, cm: 1 },
    inv: Object.fromEntries(ASP.map(([key]) => [key, 1])), q: Object.fromEntries(ASP.map(([key]) => [key, 3])),
    gacha: { currency: 'Crystals', access: 'Earned and purchased', cost: 160, rate: 1.4, mid: 5, pity: 90, featured: 50, carry: true },
    items: [
      { id: 1, t: '5c', r: 5, n: 'Aster <Sun> & "Dawn"', e: '🔥', done: 1, role: 'Damage', type: 'Sword', pw: 90, bannerTier:'limited' },
      { id: 2, t: '5w', r: 5, n: 'Star & "Vigil"', e: '⚔️', done: 1, role: 'Energy', type: 'Sword', pw: 70, weaponTier:'limited' },
      { id: 3, t: '4c', r: 4, n: 'Unfinished hero', e: '✦', done: 0, role: 'Support', type: 'Sword', pw: 0 },
      {id:10,t:'4c',r:4,n:'Four A',done:1,role:'Support',type:'Sword'},
      {id:11,t:'4c',r:4,n:'Four B',done:1,role:'Damage',type:'Bow'},
      {id:12,t:'4c',r:4,n:'Four C',done:1,role:'Support',type:'Catalyst'},
      {id:13,t:'5c',r:5,n:'Permanent 5star',done:1,bannerTier:'standard'}
    ], iid: 13, ui: { tab: 'dev', devTab: 'banners' }
  });
  runtime.tab = 'dev'; runtime.modalOpen = false; runtime.speed = 0;
  resetCashFeedback();
  t.after(() => {
    resetCashFeedback();
    Object.assign(runtime, before);
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return { state, fields, modal, stored, token: () => fields.get('#banner-editor')?.dataset.bannerSession };
}

function plan(state, kind, pool, s = 4, w = kind === 'standard' ? null : 3) {
  const selected=kind==='limited'&&pool.length===1?[pool[0],10,11,12]:pool;
  const result = saveBanner(state, { kind, name: kind + ' plan', pool:selected, s, w });
  assert.equal(result.ok, true, result.error);
  return result.banner;
}

test('legacy banner routes resolve to Development and the compatibility renderer remains usable', t => {
  const { fields } = fixture(t);
  assert.deepEqual(Object.keys(TABS), ['rnd','finance','market','social','training','settings']);
  const loaded = { ui: { tab: 'ban', devTab: 'story' } }, target = { tab: 'dev' };
  normalizeNavigation(loaded, target);
  assert.equal(target.tab, 'dev');
  assert.equal(loaded.ui.devTab, 'banners');
  selectTab('ban');
  assert.equal(runtime.S.ui.devTab, 'banners');
  assert.doesNotMatch(fields.get('#nav').innerHTML, /Banners/);
  assert.match(fields.get('#main').innerHTML, /development-banners/);
  assert.equal(V.ban(), bannerScreen());
});

test('planning explains production and launch-date gates with a mandatory Standard launch banner', t => {
  const { state, modal } = fixture(t, 1);
  assert.match(bannerScreen(), /opens in post-production/);
  assert.equal(openBannerEditor(), false);
  state.ph = 2; state.lw = 0;
  const locked = bannerScheduleContent();
  assert.match(locked, /Choose a launch week/);
  assert.match(locked, /Standard banner 0\/1/);
  assert.match(locked, /! Required before launch/);
  assert.match(locked, /Limited optional/);
  assert.equal(openBannerEditor(), false);
  state.lw = 4;
  assert.equal(openBannerCreate(), true);
  const html = modal.innerHTML;
  for (const label of ['Standard banner', 'Limited banner', 'Weapon banner', 'Beginner banner']) assert.ok(html.includes(label));
  assert.match(html, /id="banner-kind"/);
  mc(1);
  assert.equal(state.bans.length, 0);
});

test('banner dialogs end with Save changes and Cancel, not a sticky footer bar', t => {
  const { modal } = fixture(t);
  assert.equal(openBannerDraftEditor('limited'), true);
  assert.match(modal.innerHTML, /class="design-dialog config-dialog banner-editor-dialog"/);
  const buttons = /<p class="modal-actions"><button class="bt" onclick="mc\(0\)">Save changes<\/button><button class="bt" onclick="mc\(1\)">Cancel<\/button><\/p>/;
  assert.match(modal.innerHTML, buttons, 'creating a draft shows only Save changes and Cancel');
  const css = readFileSync(new URL('../src/studio-os.css', import.meta.url), 'utf8');
  const footer = css.match(/#md \.modal-actions\s*\{([^}]*)\}/)?.[1] || '';
  assert.match(footer, /position:\s*static/);
  assert.match(footer, /background:\s*transparent/);
  assert.match(footer, /border:\s*0/);
  assert.match(footer, /padding:\s*0/);
  assert.match(footer, /margin:\s*16px 0 0/);
  mclose();
  assert.equal(openBannerEditor(null, 'limited'), true);
  assert.match(modal.innerHTML, buttons, 'scheduled banner editor uses the same simple actions');
});

test('a timed character form filters eligible members, preserves invalid drafts and charges exactly once', t => {
  const { state, fields, modal } = fixture(t);
  const balance = state.cash;
  assert.equal(openBannerEditor(null, 'limited'), true);
  assert.deepEqual(fields.get('#bi').options.map(option => option.value), ['', '1']);
  assert.match(fields.get('#banner-editor-quote').innerHTML, /1\.4%/);
  fields.get('#banner-name').value = 'First <festival>';
  fields.get('#bi').value = '1';
  for(const id of [10,11,12])fields.get('#banner-pool-'+id).checked=true;
  fields.get('#bw').value = '0';
  const submit = runtime.MB[0];
  mc(0);
  assert.equal(runtime.modalOpen, true);
  assert.equal(modal.hidden, false);
  assert.match(fields.get('#banner-editor-error').textContent, /1 to 12/);
  assert.equal(fields.get('#banner-name').value, 'First <festival>');
  assert.equal(state.cash, balance);
  assert.equal(state.bans.length, 0);
  fields.get('#bw').value = '3';
  refreshBannerEditor();
  assert.equal(fields.get('#banner-editor-error').textContent, '');
  mc(0);
  assert.equal(modal.hidden, true);
  assert.equal(state.bans[0].kind, 'limited');
  assert.deepEqual(state.bans[0].pool, [1,10,11,12]);
  assert.equal(state.bans[0].rate, 1.4);
  assert.equal(state.cash, balance - C.bannerCost);
  submit();
  assert.equal(state.bans.length, 1);
  assert.equal(state.cash, balance - C.bannerCost);
});

test('featured Limited lineup excludes Standard five-stars and can auto-pick three four-stars',t=>{
  const {state,fields,modal}=fixture(t);
  assert.equal(openBannerDraftEditor('limited'),true);
  assert.deepEqual(fields.get('#bi').options.map(option=>option.value),['','1']);
  assert.match(modal.innerHTML,/Auto-choose 3/);
  assert.match(modal.innerHTML,/Featured 4★ characters/);
  assert.doesNotMatch(modal.innerHTML,/Permanent 5star/);
  fields.get('#bi').value='1';
  assert.equal(autoChooseLimitedFourStars(),true);
  for(const id of [10,11,12])assert.equal(fields.get('#banner-pool-'+id).checked,true);
  mc(0);
  assert.deepEqual(state.ui.bannerDrafts[0].pool,[1,10,11,12]);
});

test('limited previews keep an empty five-star slot when four-stars are selected first', t => {
  const { fields, modal } = fixture(t);
  assert.equal(openBannerDraftEditor('limited'),true);
  const token = modal.innerHTML.match(/data-banner-session="([^"]+)"/)?.[1];
  const preview = fields.get('#banner-editor-art');
  const quote = fields.get('#banner-editor-quote');
  const four = fields.get('#banner-pool-10');
  four.checked = true;
  assert.equal(toggleLimitedFourStar(four,token),true);
  assert.match(preview.innerHTML, /banner-art-slot">5★.*art-hero art-r4/);
  assert.match(quote.innerHTML, /0\/1 five-star · 1\/3 four-stars/);
  fields.get('#bi').value = '1';
  assert.equal(refreshBannerEditor(token),true);
  assert.match(preview.innerHTML, /art-hero art-r5.*art-hero art-r4/);
  assert.match(quote.innerHTML, /1\/1 five-star · 1\/3 four-stars/);
  assert.equal(autoChooseLimitedFourStars(),true);
  assert.equal(preview.innerHTML.match(/art-hero art-r4/g).length,3);
  assert.doesNotMatch(preview.innerHTML,/banner-art-slot/);
});

test('manual 4-star choices are capped at three during limited banner creation',t=>{
  const {state,fields,modal}=fixture(t);
  state.items.push({id:14,t:'4c',r:4,n:'Fourth candidate',done:1});
  assert.equal(openBannerDraftEditor('limited'),true);
  for(const id of [10,11,12])fields.get('#banner-pool-'+id).checked=true;
  const extra=fields.get('#banner-pool-14');
  extra.checked=true;
  const token=modal.innerHTML.match(/data-banner-session="([^"]+)"/)?.[1];
  assert.equal(toggleLimitedFourStar(extra,token),true);
  assert.equal(extra.checked,false);
  assert.equal([10,11,12,14].filter(id=>fields.get('#banner-pool-'+id).checked).length,3);
});

test('both concurrent limited banner lanes remain valid after a full game save reload',t=>{
  const {state}=fixture(t);
  state.items.push({id:14,t:'5c',r:5,n:'Moon Special',done:1,bannerTier:'special'});
  const first=saveBanner(state,{kind:'limited',name:'Sun',pool:[1,10,11,12],s:4,w:3,slot:0});
  const second=saveBanner(state,{kind:'limited',name:'Moon',pool:[14,10,11,12],s:4,w:3,slot:1});
  assert.equal(first.ok,true,first.error);
  assert.equal(second.ok,true,second.error);
  assert.equal(load(JSON.stringify(state)),true,'save validation permits both rows and full featured pools');
  assert.deepEqual(runtime.S.bans.map(b=>[b.slot,b.pool.length]),[[0,4],[1,4]]);
});

test('a permanent multi-member pool stays editable in draft and survives a save reload', t => {
  const { state, fields } = fixture(t);
  openBannerEditor(null, 'standard');
  assert.equal(fields.get('#banner-duration-field').hidden, true);
  assert.equal(fields.get('#bw').disabled, true);
  assert.equal(fields.has('#banner-pool-3'), false);
  fields.get('#banner-pool-1').checked = true;
  fields.get('#banner-pool-2').checked = true;
  fields.get('#banner-name').value = 'Evergreen <pool> & "friends"';
  const balance = state.cash;
  refreshBannerEditor();
  assert.equal(state.cash, balance);
  assert.equal(state.bans.length, 0);
  mc(0);
  assert.deepEqual(state.bans[0].pool, [1, 2]);
  assert.equal(state.bans[0].w, null);
  assert.match(bannerScreen(), /Evergreen &lt;pool&gt; &amp; &quot;friends&quot;/);
  assert.equal(load(JSON.stringify(state)), true);
  assert.deepEqual(runtime.S.bans[0].pool, [1, 2]);
  assert.equal(runtime.S.bans[0].w, null);
});

test('changing banner type rebuilds only compatible pool controls and keeps typed identity and dates', t => {
  const { state, fields } = fixture(t);
  openBannerEditor(null, 'standard');
  fields.get('#banner-name').value = 'My edited draft';
  fields.get('#bs').value = '9';
  fields.get('#banner-pool-1').checked = true;
  fields.get('#banner-pool-2').checked = true;
  fields.get('#banner-kind').value = 'weapon';
  assert.equal(refreshBannerEditor(), true);
  assert.deepEqual(fields.get('#bi').options.map(option => option.value), ['', '2']);
  assert.equal(fields.get('#bi').value, '2');
  assert.equal(fields.get('#banner-duration-field').hidden, false);
  assert.equal(fields.get('#banner-name').value, 'My edited draft');
  assert.equal(fields.get('#bs').value, '9');
  fields.get('#banner-kind').value = 'beginner';
  refreshBannerEditor();
  assert.equal(fields.get('#banner-pool-2').checked, true);
  assert.equal(fields.get('#banner-pool-1').checked, false);
  assert.equal(state.bans.length, 0);
});

test('free banner edits remain available during a cash deficit while new banners stay unaffordable', t => {
  const { state, fields } = fixture(t);
  const banner = plan(state, 'standard', [1]);
  state.cash = -500;
  openBannerEditor(banner.id);
  assert.match(fields.get('#banner-editor-quote').innerHTML, /class="ok"/);
  assert.doesNotMatch(fields.get('#banner-editor-quote').innerHTML, /more to save/);
  fields.get('#banner-name').value = 'Revised without spending';
  mc(0);
  assert.equal(banner.name, 'Revised without spending');
  assert.equal(state.cash, -500);
  openBannerEditor(null, 'weapon');
  assert.match(fields.get('#banner-editor-quote').innerHTML, /more to save this banner/);
  fields.get('#bi').value = '2';
  mc(0);
  assert.match(fields.get('#banner-editor-error').textContent, /cannot afford/);
  assert.equal(state.cash, -500);
  assert.equal(state.bans.length, 1);
});

test('reserved headliners are excluded from a new draft and another kind can run concurrently', t => {
  const { state, fields } = fixture(t);
  plan(state, 'limited', [1]);
  const balance = state.cash;
  openBannerEditor(null, 'limited');
  assert.ok(!fields.get('#bi').options.some(o=>o.value==='1'),'reserved headliner excluded');
  fields.get('#bi').value = '1'; fields.get('#bs').value = '5';
  for(const id of [10,11,12])fields.get('#banner-pool-'+id).checked=true;
  fields.get('#banner-name').value = 'Keep my draft';
  mc(0);
  assert.match(fields.get('#banner-editor-error').textContent, /Choose one Limited or Special 5-star character/);
  assert.equal(fields.get('#banner-name').value, 'Keep my draft');
  assert.equal(state.cash, balance);
  fields.get('#banner-kind').value = 'weapon';
  refreshBannerEditor();
  fields.get('#bi').value = '2';
  mc(0);
  assert.equal(state.bans.length, 2);
  assert.equal(state.bans[1].kind, 'weapon');
  assert.equal(state.cash, balance - C.bannerCost);
});

test('live banner planning requires passed QA and an explicit Yes choice', t => {
  const { state, modal } = fixture(t, 3);
  openBannerCreate();
  assert.match(modal.innerHTML, /Open Release Planner/);
  assert.match(modal.innerHTML, /Create an update in CEO Office/);
  mc(1);
  assert.equal(openBannerEditor(), false);
  state.jobs['u:90'] = { need: 10, prog: 1, roles: ['eng'] };
  assert.equal(openBannerEditor(), false, 'unfinished work cannot unlock banners');
  const release = enableLegacyPostQABanners(state);
  assert.equal(openBannerEditor(), true);
  mc(1);
  assert.equal(setReleaseBannerChoice(state, release.id, false).ok, true);
  assert.equal(openBannerEditor(), false, 'choosing No locks the banner editor');
  assert.match(bannerScheduleContent(), /Enable banners in this legacy release plan/);
});

test('active permanent banners allow free pool/name changes but retain schedule and runtime history', t => {
  const { state, fields } = fixture(t);
  const banner = plan(state, 'standard', [1]);
  Object.assign(banner, { hype: 45, startedDay: 21, dailyRevenue: 432 });
  state.ph = 3; state.d = 21;
  enableLegacyPostQABanners(state);
  const balance = state.cash;
  assert.equal(openBannerEditor(banner.id), true);
  assert.equal(fields.get('#banner-kind').disabled, true);
  assert.equal(fields.get('#bs').disabled, true);
  fields.get('#banner-name').value = 'Expanded evergreen';
  fields.get('#banner-pool-2').checked = true;
  fields.get('#bs').value = '5';
  mc(0);
  assert.match(fields.get('#banner-editor-error').textContent, /starting week stays fixed/);
  assert.equal(banner.s, 4);
  fields.get('#bs').value = '4';
  mc(0);
  assert.equal(banner.name, 'Expanded evergreen');
  assert.deepEqual(banner.pool, [1, 2]);
  assert.equal(state.cash, balance);
  assert.equal(banner.startedDay, 21);
  assert.equal(banner.hype, 45);
  assert.equal(banner.dailyRevenue, 432);
});

test('old banners stay locked while current-version unscheduling refunds once', t => {
  const { state } = fixture(t);
  const active = plan(state, 'limited', [1]);
  const oldFuture = plan(state, 'weapon', [2], 8);
  state.ph = 3; state.d = 21;
  enableLegacyPostQABanners(state);
  assert.equal(deleteBanner(oldFuture.id),false,'future launch banners still belong to launch');
  state.items.push({id:42,t:'5w',r:5,n:'New weapon',done:1,weaponTier:'limited'});
  const future=plan(state,'weapon',[42],9);
  assert.equal(openBannerEditor(active.id), false);
  assert.doesNotMatch(bannerScreen(), /lineup and schedule are locked/, 'old banners are visible in Overview, not the new version editor');
  const balance = state.cash;
  assert.equal(deleteBanner(active.id), false);
  assert.equal(state.cash, balance);
  assert.equal(deleteBanner(future.id), true);
  assert.equal(state.cash, balance + C.bannerCost);
  assert.equal(deleteBanner(future.id), false);
  assert.equal(state.cash, balance + C.bannerCost);
  state.d = 49;
  assert.equal(openBannerEditor(active.id), false);
  assert.doesNotMatch(bannerScreen(), /history is locked/, 'old version history remains outside current version planning');
});

test('closing a live planning window rejects an open draft without erasing its fields', t => {
  const { state, fields, modal } = fixture(t, 3);
  const release = enableLegacyPostQABanners(state);
  openBannerEditor(null, 'limited');
  fields.get('#banner-name').value = 'Pending live plan'; fields.get('#bi').value = '1';
  assert.equal(setReleaseBannerChoice(state, release.id, false).ok, true);
  const balance = state.cash;
  mc(0);
  assert.equal(runtime.modalOpen, true);
  assert.equal(modal.hidden, false);
  assert.equal(fields.get('#banner-name').value, 'Pending live plan');
  assert.match(fields.get('#banner-editor-error').textContent, /Enable banners in this legacy release plan/);
  assert.equal(state.cash, balance);
  assert.equal(state.bans.length, 0);
});

test('canceled, replaced and imported editor sessions cannot commit or overwrite another draft', t => {
  const { state, fields, token } = fixture(t);
  openBannerEditor(null, 'limited');
  fields.get('#bi').value = '1';
  const oldSubmit = runtime.MB[0], oldToken = token();
  mc(1);
  assert.equal(saveBannerEditor(), false);
  openBannerEditor(null, 'standard');
  fields.get('#banner-name').value = 'Current draft';
  oldSubmit();
  assert.equal(refreshBannerEditor(oldToken), false);
  assert.equal(fields.get('#banner-name').value, 'Current draft');
  assert.equal(state.bans.length, 0);
  mclose();
  assert.equal(saveBannerEditor(), false);
  openBannerEditor(null, 'standard');
  fields.get('#banner-pool-1').checked = true;
  const callback = runtime.MB[0];
  const replacement = structuredClone(state);
  runtime.S = replacement;
  callback();
  assert.equal(replacement.bans.length, 0);
  assert.equal(replacement.cash, state.cash);
});

test('banner cards and modal values escape user text and rendering is read-only', t => {
  const { state, modal, fields } = fixture(t);
  const banner = plan(state, 'standard', [1, 2]);
  banner.name = '<img src=x onerror="bad()"> & friends';
  banner.dailyRevenue = 125;
  const before = structuredClone(state);
  const html = bannerScreen();
  assert.match(html, /&lt;img src=x onerror=&quot;bad\(\)&quot;&gt; &amp; friends/);
  assert.doesNotMatch(html, /<img\b/);
  assert.match(html, /Aster &lt;Sun&gt; &amp; &quot;Dawn&quot;/);
  assert.match(html, /\$125/);
  assert.deepEqual(state, before);
  openBannerEditor(banner.id);
  assert.doesNotMatch(modal.innerHTML, /<img\b/);
  assert.equal(fields.get('#banner-name').value, banner.name);
  assert.equal(fields.get('#banner-pool-1').checked, true);
  R();
  assert.equal(fields.get('#banner-name').value, banner.name);
});

test('banner selectors show character collection tags beside names, not on weapons', t => {
  const { state, fields } = fixture(t);
  state.items[0].bannerTier = 'special';
  state.items.push({ id: 4, t: '5c', r: 5, n: 'Limited Princess', e: '✨',
    done: 1, role: 'Support', type: 'Sword', bannerTier: 'limited' });
  state.items.push({ id: 5, t: '4c', r: 4, n: 'Old hero', e: '✦',
    done: 1, role: 'Support', type: 'Sword' });
  openBannerEditor(null, 'limited');
  const limited = fields.get('#md').innerHTML;
  assert.match(limited, /Aster &lt;Sun&gt; &amp; &quot;Dawn&quot; · Special/);
  assert.doesNotMatch(limited, /Archon-tier|Archon-level/);
  assert.match(limited, /Limited Princess · Limited/);
  assert.match(limited, /Old hero/, 'finished 4-star characters remain eligible for featured slots');
  assert.doesNotMatch(limited, /Permanent 5star/, 'standard 5-star characters are excluded');
  openBannerEditor(null, 'standard');
  const standard = fields.get('#md').innerHTML;
  assert.match(standard, /character-banner-tier is-special/);
  assert.match(standard, /character-banner-tier is-limited/);
  assert.match(standard, /character-banner-tier is-standard/);
  assert.ok(!/Star &amp; &quot;Vigil&quot;<\/b><span class="character-banner-tier/.test(standard),
    'weapon names are not given a character classification');
  const banner = plan(state, 'limited', [1]);
  assert.equal(banner.kind, 'limited');
  assert.match(bannerScreen(), /title="Aster &lt;Sun&gt; &amp; &quot;Dawn&quot; · Special"/,
    'the calendar roster portrait retains the character tier in its tooltip');
  assert.equal(load(JSON.stringify(state)), true, 'existing banner pools retain character classifications');
});

test('calendar explicitly names limited characters and weapons but not Standard pool members', t => {
  const { state } = fixture(t);
  plan(state, 'limited', [1], 4, 3);
  plan(state, 'weapon', [2], 4, 3);
  plan(state, 'standard', [1, 2], 4);
  const html = bannerScreen();
  assert.match(html, /class="banner-timeline-featured" title="Aster &lt;Sun&gt; &amp; &quot;Dawn&quot;">Aster &lt;Sun&gt; &amp; &quot;Dawn&quot;<\/span>/);
  assert.match(html, /class="banner-timeline-featured" title="Star &amp; &quot;Vigil&quot;">Star &amp; &quot;Vigil&quot;<\/span>/);
  assert.equal((html.match(/class="banner-timeline-featured"/g) || []).length, 2,
    'only limited character and weapon calendar cards receive a featured-name line');
});

test('Create-first banner workflow uses a draggable unscheduled queue before launch', t => {
  const {state,fields} = fixture(t);
  const cash = state.cash;
  assert.equal(openBannerDraftEditor('standard'),true);
  fields.get('#banner-name').value = 'Launch pool';
  fields.get('#banner-pool-1').checked = true;
  assert.equal(mc(0),undefined);
  assert.equal(state.bans.length,0,'draft is not an active banner');
  assert.equal(state.cash,cash,'creation does not charge before scheduling');
  assert.equal(state.ui.bannerDrafts?.length,1);
  assert.doesNotMatch(bannerScreen(), /data-banner-draft-id|ondrop=/);
  openBannerSchedule();
  const schedule = fields.get('#md').innerHTML;
  assert.match(schedule,/data-banner-draft-id="1"/);
  assert.match(schedule,/data-banner-drop-kind="standard"/);
  assert.match(schedule,/ondrop="dropBannerDraft/);
  const draft = state.ui.bannerDrafts[0];
  const dragged = {};
  const transfer = {
    setData(type,value){dragged[type]=value;},
    getData(type){return dragged[type]||'';}
  };
  assert.equal(startBannerDraftDrag({dataTransfer:transfer},draft.id),true);
  assert.equal(dragged['application/x-gacha-banner-draft'],String(draft.id));
  let allowed = false;
  assert.equal(allowBannerDraftDrop({dataTransfer:transfer,preventDefault(){allowed=true;}},'standard',4),true);
  assert.equal(allowed,true);
  assert.equal(dropBannerDraft({dataTransfer:transfer,preventDefault(){}},'standard',4),true);
  assert.equal(state.bans.length,1);
  assert.equal(state.bans[0].s,4);
  assert.equal(state.cash,cash-C.bannerCost);
  assert.equal(state.ui.bannerDrafts.length,0);
});

test('banner draft creation excludes start-week controls and assigns a date only on placement', t => {
  const {state,fields,modal} = fixture(t);
  const startCash = state.cash;
  assert.equal(openBannerDraftEditor('limited'),true);
  assert.doesNotMatch(modal.innerHTML,/id="bs"/);
  assert.doesNotMatch(modal.innerHTML,/<span>Start week<\/span>/);
  fields.get('#banner-name').value = 'Moonlight Debut';
  fields.get('#bi').value = '1';
  for(const id of [10,11,12])fields.get('#banner-pool-'+id).checked=true;
  fields.get('#bw').value = '5';
  mc(0);
  assert.equal(state.bans.length,0);
  assert.equal(state.cash,startCash);
  assert.equal(state.ui.bannerDrafts[0].s,undefined);
  assert.equal(state.ui.bannerDrafts[0].w,5);
  const page = bannerScreen();
  assert.match(page,/Banner Studio/);
  assert.match(page,/aria-label="1 unscheduled"/);
  assert.doesNotMatch(page,/id="banner-queue"|editBannerDraft|href="#banner-/);
  openBannerSchedule();
  assert.match(modal.innerHTML,/onclick="editBannerDraft\(1\)"/);
  assert.equal(placeBannerDraft('limited',8,1),true);
  assert.equal(state.bans[0].s,8);
  assert.equal(state.bans[0].w,5);
  assert.equal(state.cash,startCash-C.bannerCost);
});

test('an unscheduled banner can be edited without choosing a week or paying a second fee',t=>{
  const {state,fields,modal} = fixture(t);
  assert.equal(openBannerDraftEditor('weapon'),true);
  fields.get('#bi').value = '2';
  mc(0);
  const cash = state.cash;
  assert.equal(editBannerDraft(1),true);
  assert.doesNotMatch(modal.innerHTML,/id="bs"/);
  assert.equal(fields.get('#bi').value,'2');
  fields.get('#banner-name').value = 'Updated Sword';
  fields.get('#bw').value = '4';
  mc(0);
  assert.equal(state.ui.bannerDrafts.length,1);
  assert.equal(state.ui.bannerDrafts[0].name,'Updated Sword');
  assert.equal(state.ui.bannerDrafts[0].w,4);
  assert.equal(state.cash,cash);
  assert.equal(placeBannerDraft('weapon',10,1),true);
  assert.equal(state.bans[0].name,'Updated Sword');
  assert.equal(state.bans[0].s,10);
});

test('Weapon banner selector excludes 4-star and Standard 5-star weapons',t=>{
  const {state,fields}=fixture(t,2);
  state.items.push(
    {id:31,t:'4w',r:4,n:'Four-star Sword',done:1,weaponTier:'limited'},
    {id:32,t:'5w',r:5,n:'Standard Sword',done:1,weaponTier:'standard'},
    {id:33,t:'5w',r:5,n:'Limited Sword',done:1,weaponTier:'limited'}
  );
  assert.equal(openBannerDraftEditor('weapon'),true);
  const html=fields.get('#md').innerHTML;
  assert.match(html,/Limited Sword/);
  assert.doesNotMatch(html,/Four-star Sword/);
  assert.doesNotMatch(html,/Standard Sword/);
  assert.match(html,/Featured 5★ · Limited weapon/);
});

test('a live version reserves its featured 5-star across scheduled banners and unscheduled drafts', t => {
  const { state, fields } = fixture(t,3);
  state.items.push({id:40,t:'5c',r:5,done:1,n:'New Limited Hero',bannerTier:'limited'},
    {id:41,t:'5w',r:5,done:1,n:'New Limited Weapon',weaponTier:'limited'});
  const plan=enableLegacyPostQABanners(state);
  const week=bannerPlanningStatus(state).minWeek;
  const character=createBannerDraft(state,{kind:'limited',name:'Hero first',pool:[40,10,11,12],w:3});
  const weapon=createBannerDraft(state,{kind:'weapon',name:'Weapon first',pool:[41],w:3});
  assert.equal(character.ok,true,character.error);
  assert.equal(weapon.ok,true,weapon.error);
  assert.equal(featuredReservedInVersion(state,'limited',40),true);
  assert.equal(featuredReservedInVersion(state,'weapon',41),true);
  assert.equal(openBannerDraftEditor('limited'),true);
  assert.doesNotMatch(fields.get('#md').innerHTML,/New Limited Hero/,'second draft selector must exclude reserved character');
  assert.equal(openBannerDraftEditor('weapon'),true);
  assert.doesNotMatch(fields.get('#md').innerHTML,/New Limited Weapon/,'second draft selector must exclude reserved weapon');
  assert.equal(scheduleBannerDraft(state,character.draft.id,week,0).ok,true);
  assert.equal(scheduleBannerDraft(state,weapon.draft.id,week).ok,true);
  assert.equal(createBannerDraft(state,{kind:'limited',name:'Hero second row',pool:[40,10,11,12],w:3}).ok,false);
  assert.equal(createBannerDraft(state,{kind:'weapon',name:'Weapon next week',pool:[41],w:3}).ok,false);
  assert.equal(saveBanner(state,{kind:'limited',name:'Direct duplicate',pool:[40,10,11,12],s:week+6,w:3,slot:1}).ok,false);
  assert.equal(saveBanner(state,{kind:'weapon',name:'Direct weapon duplicate',pool:[41],s:week+6,w:3}).ok,false);
  assert.equal(state.bans.length,2);
  assert.equal(state.bans[0].planningPlanId,plan.id);
  assert.equal(state.bans[1].planningPlanId,plan.id);
});

test('Rerun banner offers separate character and weapon creation actions', t => {
  const {state,fields,modal} = fixture(t,3);
  enableLegacyPostQABanners(state);
  const before = JSON.stringify(state);
  openBannerReruns();
  const html = modal.innerHTML;
  assert.match(html, /Rerun forecast/);
  assert.match(html, /onclick="openBannerDraftEditor\('rerun-character'\)"[^>]*>Create character rerun<\/button>/);
  assert.match(html, /onclick="openBannerDraftEditor\('rerun-weapon'\)"[^>]*>Create weapon rerun<\/button>/);
  assert.doesNotMatch(html, />Create rerun<\/button>/, 'the ambiguous action is removed');
  assert.equal(JSON.stringify(state), before, 'rendering the rerun actions does not alter saves');

  assert.equal(openBannerDraftEditor('rerun-character'), true);
  assert.equal(fields.get('#banner-kind').value, 'limited');
  assert.equal(fields.get('#banner-run-mode').value, 'rerun');
  assert.match(modal.innerHTML, /Featured 5★ · Limited \/ Special/);

  assert.equal(openBannerDraftEditor('rerun-weapon'), true);
  assert.equal(fields.get('#banner-kind').value, 'weapon');
  assert.equal(fields.get('#banner-run-mode').value, 'rerun');
  assert.match(modal.innerHTML, /Rerun a past banner/);
  assert.doesNotMatch(modal.innerHTML, /Featured 4★ characters · Choose three/);
  assert.equal(state.ui?.bannerDrafts?.length || 0, 0,
    'opening either creation dialog never commissions or schedules a banner');
});

test('a new version can select a previously featured character or weapon for a legitimate rerun', t => {
  const {state}=fixture(t,3);
  const plan=enableLegacyPostQABanners(state);
  state.bans.push({id:50,kind:'limited',item:1,pool:[1,10,11,12],s:4,w:3,
    releasePlanId:plan.id+100});
  state.bans.push({id:51,kind:'weapon',item:2,pool:[2],s:4,w:3,
    releasePlanId:plan.id+100});
  assert.equal(featuredReservedInVersion(state,'limited',1),false);
  assert.equal(featuredReservedInVersion(state,'weapon',2),false);
});

test('Schedule keeps draft edits and placement errors inside the dialog and refunds on Unschedule', t => {
  const {state,fields,modal}=fixture(t);
  const {draft}=createBannerDraft(state,{kind:'weapon',name:'Sword',pool:[2],w:2});
  const cash=state.cash;
  openBannerSchedule();
  assert.match(modal.innerHTML, /id="banner-queue"/);
  assert.equal(editBannerDraft(draft.id),true);
  fields.get('#banner-name').value='Canceled edit';
  mc(1);
  assert.match(modal.innerHTML, /Schedule banners/);
  assert.equal(state.ui.bannerDrafts[0].name,'Sword');
  editBannerDraft(draft.id);
  fields.get('#banner-name').value='Edited sword';
  mc(0);
  assert.match(modal.innerHTML, /Schedule banners.*Edited sword/);
  assert.equal(placeBannerDraft('weapon',1,draft.id),false);
  const content=()=>fields.get('#banner-schedule-content').innerHTML;
  assert.match(content(),/banner-calendar-feedback/);
  assert.equal(placeBannerDraft('weapon',4,draft.id),true);
  assert.doesNotMatch(content(),/banner-calendar-feedback/);
  assert.match(content(),/>Unschedule<\/button>/);
  assert.equal(state.cash,cash-C.bannerCost);
  assert.equal(deleteBanner(state.bans[0].id),true);
  assert.match(content(), /data-banner-draft-id=.*Edited sword/);
  assert.equal(state.cash,cash);
  assert.equal(runtime.modalOpen,true);
  mc(0);
  assert.equal(runtime.modalOpen,false);
  assert.match(bannerScreen(), /aria-label="1 unscheduled"/);
  assert.doesNotMatch(bannerScreen(),/banner-queue|editBannerDraft|deleteBanner/);
});

test('live Rerun shows a week-specific forecast and prefills the selected returning weapon', t => {
  const {state,fields,modal}=fixture(t,3);
  state.d=70;
  const plan=enableLegacyPostQABanners(state);
  plan.targetWeek=17;
  state.bans.push({id:77,kind:'weapon',item:2,pool:[2],s:2,w:3,name:'First run',rate:.8});
  const main=bannerScreen();
  assert.match(main,/data-banner-history-id="77"/);
  assert.doesNotMatch(main,/Rerun forecast|openBannerDraftEditor|Consider rerun/);
  openBannerReruns();
  assert.match(modal.innerHTML,/Rerun forecast · Week 17/);
  assert.match(modal.innerHTML,/Last run ended week 4 · 12 weeks between runs/);
  assert.match(modal.innerHTML,/Good timing.*Sales \+\d+% · Satisfaction \+1.5/);
  assert.match(modal.innerHTML,/openBannerDraftEditor\('rerun-weapon',2\)/);
  openBannerDraftEditor('rerun-weapon',2);
  assert.equal(fields.get('#bi').value,'2');
  mc(1);
  assert.match(modal.innerHTML,/Rerun forecast/);
  openBannerDraftEditor('rerun-weapon',2);
  mc(0);
  assert.equal(state.ui.bannerDrafts[0].rerun,true);
  assert.equal(runtime.modalOpen,false);
  assert.equal(state.bans.length,1);
  openBannerReruns();
  assert.doesNotMatch(modal.innerHTML,/openBannerDraftEditor\('rerun-weapon',2\)/);
});
