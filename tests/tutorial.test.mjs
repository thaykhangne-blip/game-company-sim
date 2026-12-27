import test from 'node:test';
import assert from 'node:assert/strict';
import { settingsScreen, replayTutorial } from '../src/settings.js';
import { selectTab, selectSocialTab, tabBeforeSettings } from '../src/navigation.js';
import { gameFixture } from './helpers/game-fixture.mjs';
import { practiceDialog } from './helpers/practice-dialog.mjs';
import { runtime, init } from '../src/state.js';
import { parseGameSave, startupLoad, save, savePersisted, saveResetGame, autosaveAfterSimulation, hasStoredSnapshot, storedSaveText } from '../src/storage.js';
import { beginPractice, clockPace, guidedStudio, guideChapter, guideChapters, nextRecruit, queuedHeroes } from '../src/tutorial-model.js';
import { initialLaunchRelease, RELEASE_REWARDS } from '../src/releases.js';
import { prepareChapter } from '../src/tutorial-chapters.js';
import { pendingDecision } from '../src/pending-decision.js';
import { launchRosterStatus } from '../src/launch-roster.js';
import { limitedRosterStatus } from '../src/release-roster-policy.js';
import { unlockResearch } from '../src/research.js';
import { RESEARCH_COST_STEP } from '../src/research-pricing.js';

test('practice runs from day one and cannot read or overwrite guest slots', async t => {
  const {state,stored}=gameFixture(t);
  const snapshot=JSON.stringify(state);
  stored.set('gachaTycoon080',snapshot);
  init();
  assert.equal(guidedStudio(runtime.S),false);
  beginPractice(runtime);
  assert.equal(runtime.accountMode,'practice');
  assert.equal(runtime.storageMode,'practice');
  assert.equal(runtime.S.settings.autoSave,false);
  assert.equal(guideChapter(runtime.S),0);
  assert.equal(clockPace(runtime.S),5);
  assert.equal(await startupLoad(),false);
  assert.equal(runtime.S.d,0);
  assert.equal(hasStoredSnapshot(),false);
  assert.ok(!storedSaveText());
  runtime.S.settings.autoSave=true;
  assert.equal(autosaveAfterSimulation(),null);
  assert.equal(save({force:true}),false);
  assert.equal(await savePersisted({force:true,replace:true}),false);
  assert.equal(await saveResetGame(),false);
  assert.deepEqual([...stored],[['gachaTycoon080',snapshot]]);
});

test('a legacy guided save keeps its studio, purchases and normal clock', t => {
  const {state}=gameFixture(t);
  state.firstGameGuide={version:1,intro:3};
  const saved=parseGameSave(JSON.stringify(state));
  assert.equal(saved.firstGameGuide,undefined);
  assert.equal(clockPace(saved),1);
  assert.equal(saved.g.n,state.g.n);
  assert.equal(saved.cash,state.cash);
  assert.equal(saved.d,state.d);
  assert.equal(saved.ph,state.ph);
});

test('the walkthrough resumes with the missing employee and includes commissioned heroes', () => {
  const staff={employees:[{role:'des'}],candidates:[{role:'art',skill:1},{role:'art',skill:3}]};
  const state={staff,items:[{t:'5c',done:0},{t:'5w',done:1},{t:'4c',done:1}]};
  assert.equal(nextRecruit(state).candidate.skill,3);
  assert.equal(staff.candidates[0].skill,1);
  staff.employees.push({role:'art'});
  assert.equal(nextRecruit(state).role,'eng');
  assert.deepEqual(queuedHeroes(state),{four:1,five:1});
});

test('the practice launch funds the required unlocks once, including older saved bonuses', t => {
  const {state}=gameFixture(t);
  state.firstGameGuide={version:1,intro:3};
  const launch=initialLaunchRelease(state);
  assert.equal(launch.guideBonus,RESEARCH_COST_STEP);
  assert.equal(launch.researchPoints,RELEASE_REWARDS.launch+RESEARCH_COST_STEP);
  assert.equal(unlockResearch(state,'roster-expansion').ok,true);
  const saved=parseGameSave(JSON.stringify(state));
  assert.equal(initialLaunchRelease(saved),null);
  assert.equal(unlockResearch(saved,'signature-weapons').ok,true);
  assert.equal(unlockResearch(saved,'events').ok,true);
  assert.equal(saved.research.points,15);
  assert.equal(saved.research.earned,launch.researchPoints);
});

test('ordinary saves keep their normal launch reward', t => {
  const {state}=gameFixture(t);
  assert.equal(initialLaunchRelease(state).researchPoints, RELEASE_REWARDS.launch);
  assert.equal(state.releases[0].guideBonus,undefined);
});

test('Settings practice pauses time and returns unsaved work to the same game and tab',async t=>{
  const {state,stored}=gameFixture(t);
  state.settings.autoSave=false;
  runtime.accountMode='guest';
  selectSocialTab('watch');
  selectTab('settings');
  selectTab('settings');
  assert.match(settingsScreen(),/onclick="replayTutorial\(\)">Replay tutorial/);
  assert.equal(tabBeforeSettings(state),'department');
  assert.equal(tabBeforeSettings(structuredClone(state)),'ceo','a new save must not reuse the old tab');
  assert.equal(tabBeforeSettings({ui:{}}),'dev');
  const snapshots=[...stored];
  const day=state.d;
  const dialog=practiceDialog();
  runtime.speed=2;
  runtime.timer=setInterval(()=>assert.fail('Clock ran during practice'),1000);
  const pending=replayTutorial();
  assert.equal(runtime.speed,0);
  assert.equal(runtime.timer,null);
  const first=dialog.frame;
  assert.equal(first.dataset.studioPractice,'current');
  dialog.send('replay');
  assert.notEqual(dialog.frame,first);
  assert.equal(dialog.frame.dataset.studioPractice,'current');
  dialog.send('ready');
  assert.equal(await pending,true);
  assert.equal(runtime.S,state);
  assert.equal(runtime.tab,'department');
  assert.equal(state.ui.socialTab,'watch');
  assert.equal(state.ui.departmentTab,'watch');
  assert.equal(runtime.speed,0);
  assert.equal(state.d,day);
  assert.deepEqual([...stored],snapshots);
});

test('a stalled chapter can restart, ignores late signals and only inherits display options',async t=>{
  const {state,stored}=gameFixture(t);
  state.settings.autoSave=false;
  runtime.accountMode='guest';
  selectTab('settings');
  document.documentElement.dataset={appearance:'light',reducedMotion:'true',unrelated:'private'};
  const dialog=practiceDialog();
  t.mock.timers.enable({apis:['setTimeout']});
  const result=replayTutorial(1);
  const first=dialog.frame;
  assert.deepEqual(first.dataset,{studioPractice:'current',practiceChapter:'1',appearance:'light',reducedMotion:'true'});
  const sample={S:{settings:{autoSave:true}}};
  beginPractice(sample,first.dataset);
  assert.deepEqual(sample.S.settings,{autoSave:false,appearance:'light',reducedMotion:true});
  t.mock.timers.tick(30001);
  assert.ok(first.removed && !dialog.retry.hidden && !dialog.loading.hidden);
  dialog.retry.onclick();
  assert.notEqual(first,dialog.frame);
  assert.deepEqual(dialog.frame.dataset,first.dataset);
  dialog.send('ready',first);
  dialog.send('started');
  t.mock.timers.tick(60000);
  assert.ok(dialog.loading.hidden && !dialog.frame.removed);
  // A failure after Next should restart the current chapter.
  dialog.frame.dataset.practiceChapter='2';
  dialog.send('error');
  assert.equal(dialog.retry.textContent,'Restart chapter');
  dialog.retry.onclick();
  assert.equal(dialog.frame.dataset.practiceChapter,'2');
  dialog.leave.onclick();
  assert.equal(await result,true);
  t.mock.timers.tick(60000);
  assert.equal(runtime.S,state);
  assert.equal(runtime.speed,0);
  assert.equal(stored.size,0);
});

test('chapter choices prepare complete milestones in a fresh practice game only',async t=>{
  const {state,stored}=gameFixture(t);
  const original=JSON.stringify(state);
  assert.throws(()=>prepareChapter(5),/fresh practice/);
  assert.equal(JSON.stringify(state),original);
  const html=settingsScreen();
  assert.equal(guideChapters.length,6);
  assert.equal(html.match(/data-practice-chapter=/g).length,guideChapters.length);
  for(const invalid of [-1,6,0.5,'1',NaN]) {
    assert.equal(await replayTutorial(invalid),false);
    assert.throws(()=>prepareChapter(invalid),/fresh practice/);
  }
  for(const [chapter,name] of guideChapters.entries()) {
    init();
    beginPractice(runtime);
    prepareChapter(chapter);
    const s=runtime.S;
    assert.equal(guideChapter(s),chapter,name);
    assert.equal(s.firstGameGuide.chapter,chapter);
    assert.equal(runtime.speed,0);
    assert.equal(s.settings.autoSave,false);
    assert.equal(s.staff?.employees.length||0,chapter>=1?7:0);
    if(chapter>=1) {
      assert.equal(nextRecruit(s),null);
      for (const id of ['hr','finance']) {
        const head=s.staff.employees.find(e=>e.id===s.organization.managerIds[id]);
        assert.equal(head.role,id);
        assert.equal(s.organization.managerProfiles[head.id].source,'hire');
        if(chapter>=2)assert.equal(s.executivePlanning.launch.pitch.find(p=>p.id===id).speaker,head.name);
      }
    }
    if(chapter===1) {
      assert.equal(s.ui.tab,'ceo');
      assert.ok(s.studio && !s.g);
      assert.equal(s.d,0);
      assert.ok(s.cash<10_000_000);
    }
    if(chapter===2)assert.ok(s.jobs['a:gameplay'] && !s.gacha);
    if(chapter>=3)assert.ok(launchRosterStatus(s).ready);
    if(chapter===3)assert.ok(s.jobs.qa && !s.qa);
    if(chapter===4)assert.equal(s.research.points,RELEASE_REWARDS.launch+RESEARCH_COST_STEP);
    if(chapter===5) {
      const plan=s.releasePlans[0];
      assert.equal(pendingDecision(s).kind,'executive-approval');
      assert.deepEqual(plan.executive.directives.targets,
        {features:0,patches:0,characters:1,weapons:1,events:1,improvements:0});
      assert.equal(limitedRosterStatus(s,plan).pairs.length,1);
      assert.ok(s.updates.some(event=>event.eventCategory==='flagship' && plan.contentKeys.includes('u:'+event.id)));
    }
    assert.doesNotThrow(()=>parseGameSave(JSON.stringify(s)),name);
    assert.equal(stored.size,0);
  }
});
