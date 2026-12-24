import { liveScreen } from '../src/live-ui.js';
import { legacyFeatureDraft } from './helpers/planned-live-work.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASP } from '../src/config.js';
import { runtime, init } from '../src/state.js';
import { mc, mclose } from '../src/ui.js';
import { resetCashFeedback } from '../src/cash-feedback.js';
import { createUpdatePlan, saveReleasePlan, availableReleaseContent, releaseReadiness, completeReleaseContent, completeReleaseQA } from '../src/release-planning.js';
import { finishReleaseQATest } from '../src/quality.js';
import { releasePlannerScreen, openReleasePlanEditor, refreshReleasePlanEditor, saveReleasePlanEditor,
  startReleasePlanQA, openReleaseSchedule, saveReleaseSchedule, chooseReleaseBanners,
  toggleReleaseLivestream, publishReleasePlanNow, cancelReleasePlanDraft } from '../src/release-planning-ui.js';
import { releaseBannerChecklist, linkReleaseBanner } from '../src/banner-ui.js';
import { createBannerDraft, scheduleBannerDraft, bannerDrafts } from '../src/banner-drafts.js';
import { bannerState, removeBanner } from '../src/banners.js';
import { C } from '../src/config.js';
import { bugKey, shortlistBugFix } from '../src/live-bugfixes.js';
import { addPromotion } from '../src/live-promotions.js';
import { beginEndgameRotation, endgameProgress } from '../src/live-endgame.js';

const decode = value => String(value).replace(/&(?:amp|lt|gt|quot|#39);/g, entity =>
  ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" })[entity]);
const attributes = source => Object.fromEntries([...source.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)]
  .map(match => [match[1], decode(match[2] ?? match[3] ?? match[4] ?? '')]));

function fixture(t) {
  const before = { ...runtime }, fields = new Map(), modalIds = new Set();
  const originals = ['document', 'matchMedia', 'localStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  const node = (attrs = {}) => ({ innerHTML: '', textContent: '', value: attrs.value || '', hidden: false, style: {}, scrollTop: 0,
    checked: Object.hasOwn(attrs, 'checked'), disabled: Object.hasOwn(attrs, 'disabled'),
    dataset: Object.fromEntries(Object.entries(attrs).filter(([key]) => key.startsWith('data-'))
      .map(([key, value]) => [key.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()), value])) });
  for (const id of ['#main', '#top', '#side', '#wrap', '#nav', '#feed', '#hint']) fields.set(id, node());
  const modal = node();
  let html = '';
  Object.defineProperty(modal, 'innerHTML', {
    get: () => html,
    set: value => {
      html = String(value);
      for (const id of modalIds) fields.delete(id);
      modalIds.clear();
      for (const match of html.matchAll(/<(?:div|p|input|textarea)\b([^>]*)>/g)) {
        const attrs = attributes(match[1]);
        if (!attrs.id) continue;
        fields.set('#' + attrs.id, node(attrs)); modalIds.add('#' + attrs.id);
      }
      for (const match of html.matchAll(/<textarea\b([^>]*)>([\s\S]*?)<\/textarea>/g)) {
        const attrs = attributes(match[1]);
        if (attrs.id) fields.get('#' + attrs.id).value = decode(match[2]);
      }
    }
  });
  fields.set('#md', modal);
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    activeElement: null, querySelector: selector => fields.get(selector) ?? null, querySelectorAll: () => [],
    documentElement: { style: { setProperty() {} }, setAttribute() {} }
  } });
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: true }) });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { setItem() {}, getItem: () => null } });
  init();
  const state = runtime.S;
  Object.assign(state, { ph: 3, g: { n: 'Release test', logo: '⭐', genre: 'RPG', col: '#7c5cff', mon: 1 },
    st: { des: 1, art: 1, eng: 1, cm: 1 }, q: Object.fromEntries(ASP.map(([key]) => [key, 3])),
    inv: Object.fromEntries(ASP.map(([key]) => [key, 1])), updates: [],
    gacha: { currency: 'Crystals', access: 'Earned and purchased', cost: 160, rate: .8, mid: 5, pity: 90, featured: 50, carry: true },
    releasePlanningVersion: 1, releasePlans: [], releasePlanId: 0, releaseContent: {},
    ui: { tab: 'dev', devTab: 'updates' } });
  runtime.tab = 'dev'; runtime.modalOpen = false; runtime.speed = 0;
  resetCashFeedback();
  t.after(() => {
    resetCashFeedback(); Object.assign(runtime, before);
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return { state, fields, modal, token: () => fields.get('#release-plan-editor')?.dataset.releaseSession };
}

function content(state, id = 1, ready = false) {
  const key = 'u:' + id;
  state.updates.push({ id, type: 'patch', name: 'Patch <' + id + '> & "notes"', bonus: 2, done: false });
  state.jobs[key] = { need: 10, prog: ready ? 10 : 3, roles: ['eng'], lb: 'Patch ' + id, releaseManaged: true };
  if (ready) assert.equal(completeReleaseContent(state, key, state.jobs[key]), true);
  return key;
}

function plan(state, contentKeys, extra = {}) {
  const result = saveReleasePlan(state, { name: 'Release draft', notes: 'A planned update.', contentKeys, bannerIds: [], targetWeek: null, ...extra });
  assert.equal(result.ok, true, result.error);
  return result.plan;
}

function passQA(state, release) {
  assert.equal(startReleasePlanQA(release.id), true);
  const job = state.jobs['releaseqa:' + release.id];
  assert.ok(job);
  job.prog = job.need;
  assert.equal(finishReleaseQATest(state, release.id, { roll: 1 }).status, 'passed');
  const result = completeReleaseQA(state, release.id);
  assert.equal(result.ok, true, result.error);
  assert.equal(releaseReadiness(state, release).qaPassed, true);
}

test('release planner keeps prelaunch guidance but removes the redundant summary frame', t => {
  const { state } = fixture(t);
  state.ph = 2;
  assert.match(releasePlannerScreen(), /opens after launch/);
  assert.equal(openReleasePlanEditor(), false);
  state.ph = 3;
  content(state, 1, false);
  content(state, 2, true);
  const before = structuredClone(state);
  const html = releasePlannerScreen();
  assert.match(html, /Go to CEO Office/, 'empty state links to CEO project creation');
  assert.doesNotMatch(html, /<h2>Release planner<\/h2>|Active plans|Available content|Ready and unassigned/);
  assert.doesNotMatch(html, /First create a named Hotfix or Major update/);
  assert.match(html, /No active update/);
  assert.deepEqual(state, before);
});

test('active release plans remain visible and retain status feedback without the removed summary frame', t => {
  const { state } = fixture(t);
  const key = content(state, 1, true);
  const draft = plan(state, [key]);
  state.ui.releasePlanMessage = 'Draft ready for editing';
  state.ui.releasePlanError = 'Needs your decision';
  const before = structuredClone(state);
  const html = releasePlannerScreen();
  assert.match(html, /release-plan-grid/);
  assert.match(html, /Release draft/);
  assert.match(html, /Draft ready for editing/);
  assert.match(html, /Needs your decision/);
  assert.match(html, /role="status"/);
  assert.match(html, /role="alert"/);
  assert.doesNotMatch(html, /<h2>Release planner<\/h2>|Active plans|Available content|Ready and unassigned/);
  assert.doesNotMatch(html, /<button class="bt on" onclick="openNewLiveUpdate\(\)">\+ Create new update/);
  assert.equal(draft.id, state.releasePlans[0].id);
  assert.deepEqual(state, before, 'rendering does not modify release state');
});

test('draft validation keeps entered fields and saving reserves content without changing production', t => {
  const { state, fields, modal } = fixture(t);
  const key = content(state);
  const balance = state.cash, progress = state.jobs[key].prog;
  openReleasePlanEditor();
  assert.equal(fields.has('#rp-name'),false);
  fields.get('#rp-notes').value = 'Keep these typed release notes.';
  mc(0);
  assert.equal(runtime.modalOpen, true);
  assert.equal(modal.hidden, false);
  assert.ok(fields.get('#release-plan-error').textContent);
  assert.equal(fields.has('#rp-name'),false);
  assert.equal(fields.get('#rp-notes').value, 'Keep these typed release notes.');
  assert.equal(state.releasePlans.length, 0);
  fields.get('#rp-content-0').checked = true;
  refreshReleasePlanEditor();
  assert.equal(fields.get('#release-plan-error').textContent, '');
  assert.match(fields.get('#release-plan-preview').innerHTML, /10 pts/);
  mc(0);
  assert.equal(modal.hidden, true);
  assert.deepEqual(state.releasePlans[0].contentKeys, [key]);
  assert.equal(state.jobs[key].prog, progress);
  assert.equal(state.cash, balance);
  assert.equal(availableReleaseContent(state)[0].reservedBy, state.releasePlans[0].id);
});

test('content reserved by another plan remains visible and cannot be reassigned by a forged checkbox', t => {
  const { state, fields } = fixture(t);
  const first = content(state, 1), second = content(state, 2);
  const existing = plan(state, [first]);
  openReleasePlanEditor();
  assert.equal(fields.get('#rp-content-0').disabled, true);
  assert.equal(fields.get('#rp-content-1').disabled, false);
  fields.get('#rp-content-0').checked = true;
  mc(0);
  assert.ok(fields.get('#release-plan-error').textContent);
  assert.equal(state.releasePlans.length, 1);
  fields.get('#rp-content-0').checked = false;
  fields.get('#rp-content-1').checked = true;
  mc(0);
  assert.equal(state.releasePlans.length, 2);
  assert.deepEqual(existing.contentKeys, [first]);
  assert.deepEqual(state.releasePlans[1].contentKeys, [second]);
  openReleasePlanEditor(existing.id);
  assert.equal(fields.get('#rp-content-0').disabled, false);
  assert.equal(fields.get('#rp-content-0').checked, true);
});

test('release QA waits for completed content and its progress is visible in the planner', t => {
  const { state } = fixture(t);
  const key = content(state), release = plan(state, [key]);
  assert.equal(startReleasePlanQA(release.id), false);
  assert.equal(state.jobs['releaseqa:' + release.id], undefined);
  state.jobs[key].prog = state.jobs[key].need;
  assert.equal(completeReleaseContent(state, key, state.jobs[key]), true);
  assert.equal(startReleasePlanQA(release.id), true);
  const qa = state.jobs['releaseqa:' + release.id];
  assert.equal(qa.need, 10);
  qa.prog = 4;
  const html = releasePlannerScreen();
  assert.match(html, /data-progress="release-plan:1:qa"[^>]*aria-valuenow="40"/);
  assert.match(html, /release-plan:1:qa/);
  assert.doesNotMatch(html, /onclick="publishReleasePlanNow\(1\)"/);
  assert.equal(releaseReadiness(state,release).qaPassed,false);
});

test('release details keep QA, notes and tested content intact with no scope controls', t => {
  const {state,fields,modal}=fixture(t);
  const first=content(state,1,true);
  content(state,2,true);
  const release=plan(state,[first]);
  passQA(state,release);
  const signature=release.qa.signature;
  assert.doesNotMatch(releasePlannerScreen(),/>Edit package/);
  assert.equal(openReleasePlanEditor(release.id),true);
  assert.match(modal.innerHTML,/Release details/);
  assert.doesNotMatch(modal.innerHTML,/rp-content-|rp-bug-|rp-endgame|rp-promotion-|reset QA/);
  fields.get('#rp-notes').value='Updated notes';
  fields.set('#rp-content-1',{checked:true});
  mc(0);
  assert.equal(release.notes,'Updated notes');
  assert.deepEqual(release.contentKeys,[first]);
  assert.equal(release.qa.signature,signature);
  assert.equal(releaseReadiness(state,release).qaPassed,true);
});

test('schedule validation preserves the modal and publication waits for its week and pays once', t => {
  const { state, fields, modal } = fixture(t);
  const release = plan(state, [content(state, 1, true)]);
  assert.equal(openReleaseSchedule(release.id), false, 'schedule modal is locked until QA passes');
  assert.match(releasePlannerScreen(), /Release setup.*Locked/s);
  passQA(state, release);
  assert.equal(chooseReleaseBanners(release.id, false), true);
  assert.equal(openReleaseSchedule(release.id), true);
  assert.equal(fields.get('#release-auto-publish').checked, true,
    'automatic publication is selected by default when opening the schedule');
  assert.match(modal.innerHTML, /Publish automatically on the scheduled week/);
  fields.get('#release-target-week').value = '1.5';
  mc(0);
  assert.equal(modal.hidden, false);
  assert.ok(fields.get('#release-plan-error').textContent);
  assert.equal(fields.get('#release-target-week').value, '1.5');
  fields.get('#release-target-week').value = '3';
  mc(0);
  assert.equal(release.targetWeek, 3);
  assert.equal(release.autoPublish, true);
  assert.match(releasePlannerScreen(), /Auto-release queued/);
  assert.equal(releaseReadiness(state, release).qaPassed, true);
  assert.equal(openReleaseSchedule(release.id), true);
  fields.get('#release-auto-publish').checked = false;
  mc(0);
  assert.equal(release.autoPublish, false, 'manual opt-out remains available');
  assert.match(releasePlannerScreen(), /Release week 3 · Manual/);
  assert.match(releasePlannerScreen(), /Scheduled/);
  assert.equal(publishReleasePlanNow(release.id), false);
  assert.equal(state.releases.length, 0);
  state.d = 14;
  assert.equal(publishReleasePlanNow(release.id), true);
  const rewards = state.research.points, records = state.releases.length;
  assert.ok(rewards > 0);
  assert.equal(state.updates[0].done, true);
  assert.equal(publishReleasePlanNow(release.id), false);
  assert.equal(state.research.points, rewards);
  assert.equal(state.releases.length, records);
  assert.equal(openReleasePlanEditor(release.id), false);
});

test('canceling a plan unlocks completed content and preserves unfinished work', t => {
  const { state } = fixture(t);
  const completed = content(state, 1, true), unfinished = content(state, 2, false);
  const release = plan(state, [completed, unfinished]);
  const progress = state.jobs[unfinished].prog;
  assert.equal(cancelReleasePlanDraft(release.id), true);
  assert.equal(release.status, 'cancelled');
  assert.equal(state.jobs[unfinished].prog, progress);
  const available = availableReleaseContent(state);
  assert.equal(available.find(item => item.key === completed).ready, true);
  assert.ok(available.every(item => item.reservedBy == null));
  assert.equal(state.releases.length, 0);
  assert.equal(state.research.points, 0);
});

test('selecting Yes redirects to Banners and requires a linked lineup before publication', t => {
  const { state, fields } = fixture(t);
  const key = content(state, 1, true);
  state.items = [{ id: 1, t: '5c', r: 5, n: 'Hero', done: 1, pw: 90 }];
  state.bans = [{ id: 1, kind: 'limited', name: 'Hero <return>', pool: [1],
    item: 1, s: 3, w: 3, rate: .8 }];
  state.bid = 1;
  const release = plan(state, [key]);
  assert.equal(chooseReleaseBanners(release.id, true), false, 'cannot opt into release banners before QA');
  passQA(state, release);
  assert.equal(chooseReleaseBanners(release.id, true), true);
  assert.equal(state.ui.liveTab, 'banners', 'Yes navigates to the dedicated Banners tab');
  assert.equal(state.ui.releaseBannerPlanId, release.id);
  assert.match(fields.get('#main').innerHTML, /Banner Studio/);
  assert.doesNotMatch(fields.get('#main').innerHTML, /Banner setup.*Required|Banner lineup/);
  assert.match(releaseBannerChecklist(state), /Link to release/);
  assert.equal(releaseReadiness(state, release).bannersReady, false);
  assert.equal(linkReleaseBanner(release.id, 1), true);
  assert.deepEqual(release.bannerIds, [1]);
  assert.equal(state.bans[0].releasePlanId, release.id);
  assert.equal(releaseReadiness(state, release).bannersReady, true);
  assert.equal(releaseReadiness(state, release).qaPassed, true, 'linking banners does not restart QA');
  assert.match(releaseBannerChecklist(state), /Banner setup.*Complete/);
  assert.equal(linkReleaseBanner(release.id, 1, false), true);
  assert.equal(releaseReadiness(state, release).bannersReady, false, 'unlinking reopens the required checklist');
  assert.equal(linkReleaseBanner(release.id, 1), true);
  assert.equal(cancelReleasePlanDraft(release.id), true);
  state.d = 28;
  const replacement = plan(state, [key]);
  passQA(state, replacement);
  assert.equal(chooseReleaseBanners(replacement.id, true), true);
  assert.match(releaseBannerChecklist(state), /Link to release/);
  assert.equal(linkReleaseBanner(replacement.id, 1), true, 'cancelled banners are reusable');
});


test('Edit Package includes scheduled promotion offers and previews their cancellation before saving',t=>{
  const {state,fields,modal}=fixture(t);
  state.cash=500000;
  const key=content(state,1,true);
  const release=plan(state,[key]);
  const promotion=addPromotion(state,{planId:release.id,presetId:'discount',packId:'starter',
    level:1,startWeek:Math.floor(state.d/7)+2});
  assert.equal(promotion.ok,true,promotion.error);
  const charged=state.cash;
  assert.equal(openReleasePlanEditor(release.id),true);
  assert.match(modal.innerHTML,/Promotions &amp; End-game/);
  assert.match(modal.innerHTML,/id="rp-promotion-0" type="checkbox" checked/);
  assert.match(modal.innerHTML,/Discount packs/);
  assert.match(modal.innerHTML,/No rotation commissioned/);
  assert.match(fields.get('#release-plan-preview').innerHTML,/Promotions<\/span><strong>1 included/);
  assert.match(releasePlannerScreen(),/data-release-package-promotion="/);
  fields.get('#rp-promotion-0').checked=false;
  refreshReleasePlanEditor();
  assert.match(fields.get('#release-plan-preview').innerHTML,/Promotions<\/span><strong>0 included/);
  assert.match(fields.get('#release-plan-preview').innerHTML,/Unselected promotions will be canceled/);
  assert.equal(state.livePromotions.length,1,'preview cannot refund or remove campaign');
  mc(0);
  assert.equal(state.livePromotions.length,0);
  assert.equal(state.cash,charged+promotion.promotion.cost);
  assert.deepEqual(release.contentKeys,[key]);
  assert.equal(state.releasePlans[0].id,release.id);
  assert.doesNotMatch(releasePlannerScreen(),/data-release-package-promotion="/);
});

test('Edit Package includes commissioned End-game rotation and cancels it through normal skip flow',t=>{
  const {state,fields,modal}=fixture(t);
  state.cash=500000;
  const key=content(state,1,true);
  const release=plan(state,[key]);
  state.research.unlocked['endgame-operations']=true;
  const created=beginEndgameRotation(state);
  assert.equal(created.ok,true,created.error);
  const charged=state.cash, rotation=created.rotation;
  state.jobs['endgame:'+rotation.id].prog=10;
  assert.equal(openReleasePlanEditor(release.id),true);
  assert.match(modal.innerHTML,/id="rp-endgame" type="checkbox" checked/);
  assert.match(modal.innerHTML,/challenges/);
  assert.match(fields.get('#release-plan-preview').innerHTML,/End-game<\/span><strong>/);
  assert.match(releasePlannerScreen(),/data-release-production-group="endgame"/);
  fields.get('#rp-endgame').checked=false;
  refreshReleasePlanEditor();
  assert.match(fields.get('#release-plan-preview').innerHTML,/not refunded/);
  assert.equal(endgameProgress(state,release).rotation.id,rotation.id);
  mc(0);
  assert.equal(release.endgameRotationId,undefined);
  assert.equal(state.jobs['endgame:'+rotation.id],undefined);
  assert.equal(rotation.status,'cancelled');
  assert.equal(state.cash,charged,'End-game cancellation does not refund commission');
  assert.ok(release.contentKeys.includes(key));
});

test('Editing metadata does not remove already packaged Promotions or End-game work',t=>{
  const {state,fields}=fixture(t);
  state.cash=500000;
  const key=content(state,1,true);
  const release=plan(state,[key]);
  state.research.unlocked['endgame-operations']=true;
  const rotation=beginEndgameRotation(state);
  const promo=addPromotion(state,{planId:release.id,presetId:'discount',packId:'starter',
    level:0,startWeek:Math.floor(state.d/7)+2});
  assert.equal(rotation.ok,true);
  assert.equal(promo.ok,true,promo.error);
  const before=structuredClone(state);
  assert.equal(openReleasePlanEditor(release.id),true);
  fields.get('#rp-notes').value='Updated package details';
  mc(0);
  assert.equal(release.notes,'Updated package details');
  assert.ok(state.livePromotions.some(item=>item.id===promo.promotion.id));
  assert.equal(release.endgameRotationId,rotation.rotation.id);
  assert.ok(state.jobs['endgame:'+rotation.rotation.id]);
  assert.equal(state.cash,before.cash);
});

test('closed, replaced and imported modal sessions cannot save or overwrite a current draft', t => {
  const { state, fields, token } = fixture(t);
  content(state);
  openReleasePlanEditor();
  const oldCallback = runtime.MB[0], oldToken = token();
  mc(1);
  assert.equal(saveReleasePlanEditor(), false);
  openReleasePlanEditor();
  fields.get('#rp-notes').value = 'Current text';
  oldCallback();
  assert.equal(refreshReleasePlanEditor(oldToken), false);
  assert.equal(fields.get('#rp-notes').value, 'Current text');
  mclose();
  assert.equal(saveReleasePlanEditor(), false);
  openReleasePlanEditor();
  fields.get('#rp-content-0').checked = true;
  const callback = runtime.MB[0];
  const replacement = structuredClone(state);
  runtime.S = replacement;
  callback();
  assert.equal(replacement.releasePlans.length, 0);
  assert.equal(saveReleaseSchedule(), false);
});

test('release names, notes and content labels are escaped in both cards and edit controls', t => {
  const { state, fields, modal } = fixture(t);
  const key = content(state, 1, true);
  const name = '<img src=x onerror="bad()"> & release';
  const notes = 'New <feature> & "quests"\nSecond line.';
  const release = plan(state, [key], { name, notes });
  const before = structuredClone(state);
  const html = releasePlannerScreen();
  assert.match(html, /&lt;img src=x onerror=&quot;bad\(\)&quot;&gt; &amp; release/);
  assert.match(html, /Patch &lt;1&gt; &amp; &quot;notes&quot;/);
  assert.doesNotMatch(html, /<img\b/);
  assert.deepEqual(state, before);
  openReleasePlanEditor(release.id);
  assert.doesNotMatch(modal.innerHTML, /<img\b/);
  assert.equal(fields.has('#rp-name'),false);
  assert.equal(release.name,name);
  assert.equal(fields.get('#rp-notes').value, notes);
});


test('release package editor lets the studio select a livestream before QA without changing its release date', t => {
  const { state, fields, modal } = fixture(t);
  content(state, 1, true);
  const before = structuredClone(state);
  assert.equal(openReleasePlanEditor(), true);
  assert.match(modal.innerHTML, /release-package-form/);
  assert.match(modal.innerHTML, /<legend>Content<\/legend>/);
  assert.match(modal.innerHTML, /Update details/);
  assert.match(modal.innerHTML, /<small>Version\s*<\/small>/);
  assert.match(modal.innerHTML, /id="rp-livestream"/);
  assert.doesNotMatch(modal.innerHTML, /id="rp-week"|rp-banner-/);
  assert.doesNotMatch(modal.innerHTML, /Edits require another QA pass/);
  fields.get('#rp-content-0').checked = true;
  fields.get('#rp-livestream').checked = true;
  assert.equal(fields.has('#rp-name'),false);
  fields.get('#rp-notes').value = 'New events and character improvements';
  assert.equal(refreshReleasePlanEditor(), true);
  assert.match(fields.get('#release-plan-preview').innerHTML, /Release package · v1\.0\.1/);
  assert.equal(state.cash, before.cash, 'draft preview never charges the studio');
  mc(0);
  assert.equal(state.releasePlans.length, 1);
  const release = state.releasePlans[0];
  assert.equal(release.name, 'Next content update');
  assert.equal(release.livestream, true, 'livestream is packaged without starting QA');
  assert.equal(release.targetWeek, null);
  assert.equal(release.bannerChoice, null);
  assert.deepEqual(release.contentKeys, ['u:1']);
  assert.equal(openReleaseSchedule(release.id), false);
  assert.equal(toggleReleaseLivestream(release.id, false), false);
  passQA(state, release);
  assert.match(releasePlannerScreen(), /Include banners\?/);
  assert.equal(toggleReleaseLivestream(release.id, true), true);
  assert.equal(release.livestream, true);
  assert.equal(chooseReleaseBanners(release.id, false), true);
  assert.equal(openReleaseSchedule(release.id), true);
  fields.get('#release-target-week').value = '5';
  mc(0);
  assert.equal(release.targetWeek, 5);
  assert.equal(releaseReadiness(state, release).qaPassed, true);
  assert.equal(openReleasePlanEditor(release.id), true);
  assert.doesNotMatch(modal.innerHTML, /id="rp-week"/);
  assert.match(modal.innerHTML, /id="rp-livestream"/);
  assert.equal(fields.get('#rp-livestream').checked, true);
  assert.equal(fields.has('#rp-name'),false);
  mc(0);
  assert.equal(release.name, 'Next content update');
  assert.equal(release.targetWeek, 5);
  assert.equal(release.livestream, true);
  assert.equal(releaseReadiness(state, release).qaPassed, true);
});


test('version picker hides events already scheduled by published plans', t => {
  const { state, modal } = fixture(t);
  const first = content(state, 1, true), previous = plan(state, [first]);
  previous.status = 'published';
  state.releaseContent[first].publishedPlanId = previous.id;
  state.updates[0].done = true;
  content(state, 2);
  state.updates[1].type = 'event';
  state.updates[1].name = 'Previously scheduled festival';
  state.updates[1].commissionPlanId = previous.id;
  state.updates[1].eventStartWeek = 8;
  state.jobs['u:2'].prog = state.jobs['u:2'].need;
  assert.equal(completeReleaseContent(state, 'u:2', state.jobs['u:2']), true);
  const current = content(state, 3, true);
  assert.deepEqual(availableReleaseContent(state).map(item => item.key), [current]);
  assert.equal(openReleasePlanEditor(undefined, 'u:2'), true);
  assert.doesNotMatch(modal.innerHTML, /Previously scheduled festival/);
  assert.match(modal.innerHTML, /Patch &lt;3&gt;/);
  assert.equal((modal.innerHTML.match(/class="release-selection-option"/g) || []).length, 1);
});

test('creation-time release dates never show a second date button before or after QA', t => {
  const { state } = fixture(t);
  const item = content(state, 1, true);
  const release = legacyFeatureDraft(state,'Pre-scheduled season',7);
  const packaged = saveReleasePlan(state, {
    name: release.name, notes: '', contentKeys: [item]
  }, release.id);
  assert.equal(packaged.ok, true, packaged.error);

  const beforeQA = releasePlannerScreen();
  assert.match(beforeQA, /Release week 7 · Automatic/);
  assert.doesNotMatch(beforeQA, /onclick="openReleaseSchedule\(1\)"/);
  assert.doesNotMatch(beforeQA, />Choose release week<|>Change release week</);

  passQA(state, release);
  const afterQA = releasePlannerScreen();
  assert.match(afterQA, /Include banners\?/);
  assert.match(afterQA, /Developer livestream/);
  assert.match(afterQA, /Release setup/);
  assert.equal(release.autoPublish,true);
  assert.match(afterQA, /Release week 7 · Automatic/);
  assert.doesNotMatch(afterQA, /onclick="openReleaseSchedule\(1\)"/);
  assert.doesNotMatch(afterQA, />Choose release week<|>Change release week</);
  assert.equal(release.targetWeek, 7, 'QA should not change the date chosen at creation');
});


test('the package editor warns immediately when a ninth new feature erodes the original Polish forecast',t=>{
  const {state,fields}=fixture(t);
  state.cash=2000000;
  const start=Math.floor(state.d/7)+1;
  const result=createUpdatePlan(state,'Large new season','major','minor',start+12);
  assert.equal(result.ok,true,result.error);
  const original=result.plan.initialPolishScore;
  for(let id=1;id<=9;id++){
    const key=content(state,id,false);
    state.updates.at(-1).type='feature';
    state.updates.at(-1).name='New feature '+id;
  }
  assert.equal(openReleasePlanEditor(result.plan.id),true);
  for(let id=0;id<8;id++)fields.get('#rp-content-'+id).checked=true;
  assert.equal(refreshReleasePlanEditor(),true);
  const before=fields.get('#release-plan-preview').innerHTML;
  assert.match(before,/data-feature-polish-budget="8"/);
  assert.match(before,/One more will lower Polish/);
  assert.doesNotMatch(before,/data-feature-polish-warning=/);
  const base=Number(before.match(/<span>Projected Polish<\/span><strong>(\d+)\/100/)?.[1]);
  fields.get('#rp-content-8').checked=true;
  assert.equal(refreshReleasePlanEditor(),true);
  const after=fields.get('#release-plan-preview').innerHTML;
  assert.match(after,/data-feature-polish-warning="9"/);
  assert.match(after,/Polish -/);
  assert.match(after,/Expected:/);
  assert.match(after,/Save extra features/);
  const reduced=Number(after.match(/<span>Projected Polish<\/span><strong>(\d+)\/100/)?.[1]);
  assert.ok(reduced<base,'preview reacts before saving the package');
  assert.equal(state.releasePlans[0].contentKeys.length,0,'preview never changes saved scope');
  assert.equal(state.releasePlans[0].initialPolishScore,original);
  mc(0);
  assert.equal(result.plan.contentKeys.length,9);
  const planner=releasePlannerScreen();
  assert.match(planner,/data-feature-polish-warning="9"/);
  assert.match(planner,new RegExp('Projected Polish <strong>'+reduced+'\\/100'));
});


test('Edit package preview keeps empty-package state concise and updates Polish as scope reaches a healthy size',t=>{
  const {state,fields}=fixture(t);
  const result=createUpdatePlan(state,'New season','major','minor',Math.floor(state.d/7)+52);
  assert.equal(result.ok,true,result.error);
  const plan=result.plan,baseline=plan.initialPolishScore;
  assert.doesNotMatch(releasePlannerScreen(),/data-release-package-empty=/);
  assert.match(releasePlannerScreen(),/data-polish-underfill="3"/);
  assert.match(releasePlannerScreen(),/Edit package <span class="pending-design-mark"/);
  for(let id=1;id<=3;id++){
    const key=content(state,id,false);
    state.updates.at(-1).type='feature';
    // Keep jobs tiny to isolate the content-count curve from schedule pressure.
    state.jobs[key].need=1;
    state.jobs[key].prog=0;
  }
  assert.equal(openReleasePlanEditor(plan.id),true);
  const preview=()=>fields.get('#release-plan-preview').innerHTML;
  assert.match(preview(),/data-polish-underfill="3"/);
  const zero=Number(preview().match(/<span>Projected Polish<\/span><strong>(\d+)\/100/)?.[1]);
  fields.get('#rp-content-0').checked=true;
  assert.equal(refreshReleasePlanEditor(),true);
  assert.match(preview(),/data-polish-underfill="2"/);
  const one=Number(preview().match(/<span>Projected Polish<\/span><strong>(\d+)\/100/)?.[1]);
  fields.get('#rp-content-1').checked=true;
  assert.equal(refreshReleasePlanEditor(),true);
  assert.match(preview(),/data-polish-underfill="1"/);
  const two=Number(preview().match(/<span>Projected Polish<\/span><strong>(\d+)\/100/)?.[1]);
  fields.get('#rp-content-2').checked=true;
  assert.equal(refreshReleasePlanEditor(),true);
  assert.doesNotMatch(preview(),/data-polish-underfill=/);
  assert.match(preview(),/data-polish-package-count="3"/);
  const three=Number(preview().match(/<span>Projected Polish<\/span><strong>(\d+)\/100/)?.[1]);
  assert.ok(zero<one&&one<two&&two<three,'preview recalculates before saving');
  assert.equal(plan.contentKeys.length,0,'unsaved selections are only a preview');
  assert.equal(plan.initialPolishScore,baseline);
  assert.equal(saveReleasePlanEditor(),true);
  assert.equal(plan.contentKeys.length,3);
  assert.doesNotMatch(releasePlannerScreen(),/data-release-package-empty=/);
  assert.match(releasePlannerScreen(),/data-polish-package-count="3"/);
});

test('Edit package includes reported bug fixing and commits selected repairs to the production queue',t=>{
  const {state,fields,modal}=fixture(t);
  const planned=createUpdatePlan(state,'Emergency repairs','hotfix');
  assert.equal(planned.ok,true,planned.error);
  const plan=planned.plan;
  state.liveHealth={version:1,lastDay:state.d,nextId:3,issues:[
    {id:1,type:'crashes',severity:3,introducedDay:state.d,observedDay:state.d},
    {id:2,type:'interface',severity:1,introducedDay:state.d,observedDay:null}
  ]};
  assert.equal(openReleasePlanEditor(plan.id),true);
  assert.doesNotMatch(modal.innerHTML,/id="rp-bug-0"/,
    'reports do not bypass the Bug Fixing shortlist'); 
  mc(1);
  assert.equal(shortlistBugFix(state,1,true).ok,true);
  assert.equal(openReleasePlanEditor(plan.id),true);
  assert.match(modal.innerHTML,/data-release-package-bugs="true"/);
  assert.match(modal.innerHTML,/Game crashes/);
  assert.match(modal.innerHTML,/id="rp-bug-0"/);
  assert.doesNotMatch(modal.innerHTML,/Interface defects/,'undiscovered bugs cannot be selected');
  assert.equal(state.jobs[bugKey(1)],undefined,'preview cannot queue unsaved work');
  fields.get('#rp-bug-0').checked=true;
  assert.equal(refreshReleasePlanEditor(),true);
  assert.match(fields.get('#release-plan-preview').innerHTML,/Bug fixes<\/span><strong>1 selected/);
  assert.ok(!state.jobs[bugKey(1)],'preview is read-only');
  mc(0);
  assert.deepEqual(plan.bugFixIds,[1]);
  assert.deepEqual(state.jobs[bugKey(1)].roles,['eng']);
  assert.equal(state.jobs[bugKey(1)].prog,0);
  assert.equal(releaseReadiness(state,plan).contentReady,false);
  assert.equal(openReleasePlanEditor(plan.id),true);
  assert.equal(fields.get('#rp-bug-0').checked,true,'package edit restores selected bugs');
  fields.get('#rp-bug-0').checked=false;
  mc(0);
  assert.deepEqual(plan.bugFixIds,[]);
  assert.equal(state.jobs[bugKey(1)],undefined,'removing a bug unassigns the repair');
});

test('new bug reports cannot add work to a tested package',t=>{
  const {state,fields}=fixture(t);
  const key=content(state,1,true),plan=legacyFeatureDraft(state,'Seasonal fixes');
  assert.equal(saveReleasePlan(state,{name:plan.name,notes:'',contentKeys:[key]},plan.id).ok,true);
  passQA(state,plan);
  state.liveHealth={version:1,lastDay:state.d,nextId:2,issues:[
    {id:1,type:'crashes',severity:2,introducedDay:state.d,observedDay:state.d}
  ]};
  assert.equal(shortlistBugFix(state,1,true).ok,false);
  assert.equal(openReleasePlanEditor(plan.id),true);
  assert.equal(fields.has('#rp-bug-0'),false);
  mc(0);
  assert.match(saveReleasePlan(state,{...plan,bugFixIds:[1]},plan.id).error,/locked/);
  assert.deepEqual(plan.bugFixIds,[]);
  assert.equal(releaseReadiness(state,plan).qaPassed,true);
  assert.equal(state.jobs[bugKey(1)],undefined);
});

test('production progress is grouped by type with one Open production action per unfinished group', t => {
  const { state } = fixture(t);
  const active = legacyFeatureDraft(state,'Production groups');
  const patch = content(state,1,false);
  state.updates.push(
    { id:2, type:'feature', name:'Team loadouts', done:false, bonus:4 },
    { id:3, type:'event', name:'Summer festival', done:false, bonus:4 },
    { id:4, type:'cosmetic', name:'Character outfit', done:false, bonus:3, presetId:'outfit' }
  );
  for (const [id, need, prog] of [[2,20,7],[3,12,3],[4,15,6]]) {
    state.jobs['u:' + id] = { need, prog, roles:['eng'],
      lb:'Production item ' + id, releaseManaged:true };
  }
  state.items.push({ id:11, t:'4c', n:'New character', done:false });
  state.jobs['r:11'] = { need:30, prog:9, itemId:11, roles:['art'], releaseManaged:true };
  state.jobs['i:gameplay'] = { need:18, prog:6, roles:['eng'], releaseManaged:true,
    lb:'Gameplay', releaseKey:'improvement:gameplay:1' };
  state.liveHealth = { version:1, lastDay:state.d, nextId:2, issues:[
    { id:1, type:'crashes', severity:2, introducedDay:state.d, observedDay:state.d }
  ] };
  assert.equal(shortlistBugFix(state,1,true).ok,true);
  const saved=saveReleasePlan(state,{name:active.name,contentKeys:[patch,'u:2','r:11','improvement:gameplay:1','u:4','u:3'],bugFixIds:[1]},active.id);
  assert.equal(saved.ok,true,saved.error);
  const release=saved.plan;
  const html=releasePlannerScreen();
  assert.deepEqual([...html.matchAll(/data-release-production-group="([^"]+)"/g)].map(match=>match[1]),
    ['features','roster','improvements','cosmetics','events','bugfix']);
  assert.equal((html.match(/class="release-plan-item"/g)||[]).length,7,
    'every packaged item retains its individual progress bar');
  assert.equal((html.match(/>Open production<\/button>/g)||[]).length,6,
    'one action for each unfinished group, not one per item');
  const section=type=>{
    const start=html.indexOf('data-release-production-group="' + type + '"');
    assert.ok(start>=0,type+' group exists');
    return html.slice(start,html.indexOf('</section>',start));
  };
  const features=section('features');
  assert.match(features,/<h4>Features<\/h4>/);
  assert.match(features,/Patch &lt;1&gt; &amp; &quot;notes&quot;/);
  assert.match(features,/Team loadouts/);
  assert.match(features,/0 \/ 2 ready/);
  assert.match(features,/role="progressbar"/);
  assert.equal((features.match(/>Open production<\/button>/g)||[]).length,1);
  assert.match(features,/onclick="selectLiveTab\('features'\)"/);
  const bugs=section('bugfix');
  assert.match(bugs,/<h4>Bug Fixing<\/h4>/);
  assert.match(bugs,/data-release-bug-progress="1"/);
  assert.match(bugs,/Game crashes/);
  assert.match(bugs,/onclick="selectLiveTab\('bugfix'\)"/);
  assert.equal((bugs.match(/>Open production<\/button>/g)||[]).length,1);
  assert.match(html,/data-release-plan-qa="/,'Release QA remains a separate next step');
  assert.deepEqual(release.bugFixIds,[1],'grouping does not modify package contents');
});

test('production groups show completion without a redundant Open production button', t => {
  const { state } = fixture(t);
  const key=content(state,1,true);
  const release=plan(state,[key]);
  const html=releasePlannerScreen();
  const start=html.indexOf('data-release-production-group="features"');
  const group=html.slice(start,html.indexOf('</section>',start));
  assert.match(group,/1 \/ 1 ready/);
  assert.match(group,/All ready/);
  assert.doesNotMatch(group,/Open production/);
  assert.match(group,/Production complete/);
  assert.deepEqual(release.contentKeys,[key]);
});

test('post-QA scheduling links automatically; unscheduling restores the draft and clears the release',t=>{
  const {state}=fixture(t);
  const key=content(state,1,true);
  state.items=[{id:41,t:'5w',r:5,n:'Skyward weapon',done:1,weaponTier:'limited'}];
  const release=plan(state,[key]);
  passQA(state,release);
  assert.equal(chooseReleaseBanners(release.id,true),true);
  const draft=createBannerDraft(state,{kind:'weapon',name:'Skyward debut',pool:[41],w:3});
  assert.equal(draft.ok,true,draft.error);
  const cash=state.cash;
  const currentWeek=Math.floor(state.d/7)+1;
  const placed=scheduleBannerDraft(state,draft.draft.id,currentWeek+2,0);
  assert.equal(placed.ok,true,placed.error);
  assert.equal(state.cash,cash-C.bannerCost);
  assert.deepEqual(release.bannerIds,[placed.banner.id]);
  assert.equal(placed.banner.releasePlanId,release.id);
  assert.equal(placed.banner.planningPlanId,release.id);
  assert.equal(bannerState(state,placed.banner),'scheduled');
  assert.equal(releaseReadiness(state,release).bannersReady,true);
  const removed=removeBanner(state,placed.banner.id);
  assert.equal(removed.ok,true,removed.error);
  assert.equal(removed.refund,C.bannerCost);
  assert.equal(state.cash,cash);
  assert.deepEqual(state.bans,[]);
  assert.deepEqual(release.bannerIds,[]);
  assert.deepEqual(release.bannerOffsets,{});
  assert.equal(bannerDrafts(state).length,1);
  assert.deepEqual(bannerDrafts(state)[0].pool,[41]);
  assert.equal(removeBanner(state,placed.banner.id).ok,false,'refund is not repeatable');
  const replaced=scheduleBannerDraft(state,bannerDrafts(state)[0].id,currentWeek+3,0);
  assert.equal(replaced.ok,true,replaced.error);
  assert.equal(releaseReadiness(state,release).bannersReady,true);
  assert.deepEqual(release.bannerIds,[replaced.banner.id]);
});

test('invalid release association keeps the unscheduled banner free and intact',t=>{
  const {state}=fixture(t),key=content(state,1,true);
  const release=plan(state,[key]);
  passQA(state,release);
  assert.equal(chooseReleaseBanners(release.id,true),true);
  state.items=[{id:51,t:'5w',r:5,n:'Pending weapon',done:1,weaponTier:'limited',releasePending:true}];
  const draft=createBannerDraft(state,{kind:'weapon',name:'Pending sword',pool:[51],w:3});
  assert.equal(draft.ok,true,draft.error);
  const before=structuredClone(state);
  const rejected=scheduleBannerDraft(state,draft.draft.id,Math.floor(state.d/7)+3);
  assert.equal(rejected.ok,false);
  assert.match(rejected.error,/Include every unreleased roster member/);
  assert.deepEqual(state,before,'failed automatic link must not charge or remove the draft');
});

test('QA moves Events to scheduling and closes commission controls while keeping the calendar',t=>{
  const {state}=fixture(t);
  const release=plan(state,[content(state,1,true)]);
  const screen=tab=>{state.ui.liveTab=tab;return liveScreen();};
  const phases=()=>screen('releases').split('class="release-ring-group"').slice(1)
    .map(group=>[...group.matchAll(/data-live-readiness="([^"]+)"/g)].map(m=>m[1]));
  assert.ok(phases()[1].includes('events'));
  assert.equal(startReleasePlanQA(release.id),true);
  assert.deepEqual(phases(),[['features'],['roster','improvements','cosmetics','endgame','bugfix'],
    ['qa','banners','events','promotions','marketing']]);
  assert.match(screen('releases'),/aria-label="Post-production" aria-current="true"/);
  assert.ok(screen('releases').includes('data-production-project="update-'+release.id+'" data-production-phase="2"'));
  assert.doesNotMatch(screen('releases'),/>Edit package/);
  assert.match(screen('events'),/Event calendar/);
  assert.doesNotMatch(screen('events'),/Commission event|commissionUpdate\(|live:new-updates/);
  assert.doesNotMatch(screen('cosmetics'),/Commission cosmetic|commissionUpdate\(/);
  assert.doesNotMatch(screen('features'),/commissionUpdate\(|toggleLiveFeature\(/);
  assert.doesNotMatch(screen('improvements'),/onclick="improve\(/);
  assert.doesNotMatch(screen('roster'),/data-roster-choice=|onclick="addItem\(/);
  assert.doesNotMatch(screen('bugfix'),/Open Edit package|toggleBugFixShortlist/);
  assert.match(screen('banners'),/QA/);
});

test('an editor opened in production cannot remove content after QA starts',t=>{
  const {state,fields}=fixture(t);
  const release=plan(state,[content(state,1,true),content(state,2,true)]);
  assert.equal(openReleasePlanEditor(release.id),true);
  fields.get('#rp-content-1').checked=false;
  assert.equal(startReleasePlanQA(release.id),true);
  const qa=structuredClone(release.qa);
  assert.equal(saveReleasePlanEditor(),false);
  assert.deepEqual(release.qa,qa);
  assert.deepEqual(release.contentKeys,['u:1','u:2']);
});
