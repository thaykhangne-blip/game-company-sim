import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameFixture } from './helpers/game-fixture.mjs';
import { practiceDialog } from './helpers/practice-dialog.mjs';
import { runtime, freshState } from '../src/state.js';
import { settingsScreen } from '../src/settings.js';
import { activateCloudSession, clearCloudSession } from '../src/cloud-save.js';
import { bootAccountMode, renderAccountPanel, openAccountPanel, accountView, accountContinueGuest,
  accountLogOut, accountSubmit, accountCancelLogin, accountStartTutorial, accountOpenCloud } from '../src/account-ui.js';

const TOKEN='Z'.repeat(43);
const USER={id:'507f1f77bcf86cd799439011',email:'player@example.com',name:'Player'};
function browser(t) {
  const old=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  const values=new Map(),root={hidden:true,innerHTML:''},classes=new Set();
  globalThis.sessionStorage={
    getItem:key=>values.get(key)??null,
    setItem:(key,value)=>values.set(key,String(value)),
    removeItem:key=>values.delete(key)
  };
  globalThis.document.getElementById=id=>id==='account-root'?root:null;
  globalThis.document.body={classList:{
    toggle(key,enabled){enabled?classes.add(key):classes.delete(key);},
    contains:key=>classes.has(key)
  }};
  t.after(()=>{
    clearCloudSession();
    if(old)Object.defineProperty(globalThis,'sessionStorage',old);
    else delete globalThis.sessionStorage;
  });
  return {root,classes,values};
}

test('first visit presents account choices before studio setup and removes blank chrome',async t=>{
  gameFixture(t,0);
  const {root,classes,values}=browser(t);
  assert.equal(await bootAccountMode(),'entry');
  assert.equal(runtime.storageMode,'account-choice');
  assert.equal(runtime.accountMode,'entry');
  assert.equal(runtime.entryPending,true);
  renderAccountPanel();
  assert.equal(root.hidden,false);
  assert.ok(classes.has('account-gateway'));
  assert.match(root.innerHTML,/Create account/);
  assert.match(root.innerHTML,/Log in/);
  assert.match(root.innerHTML,/Play as guest/);
  assert.doesNotMatch(root.innerHTML,/Your studio\. Your progress\. Your choice/);
  assert.doesNotMatch(root.innerHTML,/account-entry-footer/);
  assert.match(root.innerHTML,/<footer class="creator-credit">\(c\) Khang<\/footer>/);
  assert.match(root.innerHTML,
    /Sign in to play across devices\./);
  assert.doesNotMatch(root.innerHTML,/Cloud accounts sync with MongoDB/);
  assert.doesNotMatch(root.innerHTML,/MAKE A GAME/);
  assert.match(root.innerHTML,/account-hero/);
  assert.equal(accountView('register'),true);
  assert.match(root.innerHTML,/name="name"/);
  assert.match(root.innerHTML,/name="email"/);
  assert.match(root.innerHTML,/name="password"/);
  assert.match(root.innerHTML,/minlength="8"/);
  assert.match(root.innerHTML,/Use at least 8 characters/);
  assert.match(root.innerHTML,/value="register"/);
  assert.doesNotMatch(root.innerHTML,/Save your progress across devices/);
  assert.doesNotMatch(root.innerHTML,/MongoDB|IndexedDB/);
  assert.equal(accountView('login'),true);
  assert.match(root.innerHTML,/value="login"/);
  assert.doesNotMatch(root.innerHTML,/minlength="8"/,
    'logging into an existing account does not apply the registration password minimum');
  assert.doesNotMatch(root.innerHTML,/Log in to continue your game/);
  assert.match(root.innerHTML,/<footer class="creator-credit">\(c\) Khang<\/footer>/);
  assert.doesNotMatch(root.innerHTML,/MongoDB|IndexedDB/);
  assert.doesNotMatch(root.innerHTML,/name="name"/);
  assert.equal(accountView('guest-warning'),true);
  assert.match(root.innerHTML,/role="alert"/);
  assert.match(root.innerHTML,/Guest saves stay in this browser/);
  assert.doesNotMatch(root.innerHTML,/MongoDB|IndexedDB/);
  assert.match(root.innerHTML,/Continue as guest/);
  assert.equal(await accountContinueGuest(),true);
  assert.equal(runtime.accountMode,'guest');
  assert.equal(runtime.entryPending,false);
  assert.equal(values.get('gcs-guest-entry-v1'),'yes');
  assert.equal(classes.has('account-gateway'),false);
  assert.equal(root.hidden,true);
  const css=readFileSync(new URL('../src/account.css',import.meta.url),'utf8');
  assert.match(css,/body\.account-gateway :is\(#top,#nav,#hint,#wrap,#sticky-menu-frost\)/);
  assert.match(css,/#top:empty\{display:none!important\}/);
  assert.match(css,/body\.account-gateway #account-root\{[^}]*overflow:hidden/s);
  assert.match(css,/#account-root \.account-gateway-layout\{[^}]*min-height:100%/s);
  assert.match(css,/#account-root \.account-entry-content\{[^}]*overflow:hidden/s);
  assert.match(css,/@media\(max-height:720px\)/);
});

test('guest choice persists within the same tab, never into saved game state',async t=>{
  const {state,stored}=gameFixture(t,3);
  const {values}=browser(t);
  values.set('gcs-guest-entry-v1','yes');
  const guest=JSON.stringify(state);
  stored.set('gachaTycoon080',guest);
  assert.equal(await bootAccountMode(),'guest');
  assert.equal(runtime.entryPending,false);
  assert.equal(runtime.accountMode,'guest');
  assert.equal(runtime.S.g.n,state.g.n);
  assert.equal(stored.get('gachaTycoon080'),guest);
  assert.equal(JSON.parse(guest).accountMode,undefined,
    'the entry decision is transient, not injected into legacy saves');
});

test('Settings exposes a direct Log out control only for cloud accounts',t=>{
  gameFixture(t,3);
  browser(t);
  assert.doesNotMatch(settingsScreen(),/onclick="accountLogOut\(this\)"/);
  assert.match(settingsScreen(),/<footer class="creator-credit">\(c\) Khang<\/footer>/);
  activateCloudSession(TOKEN,USER,1);
  const html=settingsScreen();
  assert.match(html,/<footer class="creator-credit">\(c\) Khang<\/footer>/);
  assert.match(html,/onclick="accountLogOut\(this\)"/);
  assert.match(html,/player@example\.com/);
  assert.match(html,/Progress saved across devices/);
  assert.doesNotMatch(html,/MongoDB|IndexedDB/);
});

test('Account dialog uses saved-progress language without technical storage names',t=>{
  gameFixture(t,3);
  const {root}=browser(t);
  activateCloudSession(TOKEN,USER,1);
  assert.equal(openAccountPanel(),true);
  assert.match(root.innerHTML,/Progress saved across devices/);
  assert.match(root.innerHTML,/Log out/);
  assert.doesNotMatch(root.innerHTML,/MongoDB|IndexedDB|cloud saves are separate/i);
  runtime.cloudSync={status:'syncing',error:''};
  renderAccountPanel();
  assert.match(root.innerHTML,/Saving progress/);
  assert.doesNotMatch(root.innerHTML,/MongoDB|IndexedDB/);
});

test('a failed save explains the error and offers a separate download without claiming success',t=>{
  gameFixture(t,3);
  const {root}=browser(t);
  activateCloudSession(TOKEN,USER,4);
  runtime.cloudSync={status:'error',error:'The request took too long. <Retry>'};
  openAccountPanel();
  assert.match(root.innerHTML,/The request took too long\. &lt;Retry&gt;/);
  assert.match(root.innerHTML,/Retry saving/);
  assert.match(root.innerHTML,/Download backup/);
  assert.doesNotMatch(settingsScreen(),/Progress saved across devices/);
  runtime.cloudSync={status:'conflict',error:'Cloud progress has changed.'};
  renderAccountPanel();
  assert.match(root.innerHTML,/Download backup/);
  assert.doesNotMatch(root.innerHTML,/Retry saving/);
});

test('logging out returns to account choices, without overwriting guest progress',async t=>{
  const {state,stored}=gameFixture(t,3);
  const {values,root,classes}=browser(t);
  stored.set('gachaTycoon080',JSON.stringify(state));
  values.set('gcs-guest-entry-v1','yes');
  activateCloudSession(TOKEN,USER,3,JSON.stringify(runtime.S));
  const oldFetch=Object.getOwnPropertyDescriptor(globalThis,'fetch');
  globalThis.fetch=async(url,options)=>{
    assert.match(url,/\/api\/logout$/);
    assert.equal(options.method,'POST');
    assert.equal(options.headers.Authorization,'Bearer '+TOKEN);
    return Response.json({ok:true});
  };
  t.after(()=>{
    if(oldFetch)Object.defineProperty(globalThis,'fetch',oldFetch);
    else delete globalThis.fetch;
  });
  const original=stored.get('gachaTycoon080');
  assert.equal(await accountLogOut(),true);
  assert.equal(runtime.accountMode,'entry');
  assert.equal(runtime.storageMode,'account-choice');
  assert.equal(runtime.entryPending,true);
  assert.ok(classes.has('account-gateway'));
  assert.equal(values.has('gcs-guest-entry-v1'),false);
  assert.equal(values.has('gcs-cloud-session-v1'),false);
  assert.equal(stored.get('gachaTycoon080'),original);
  assert.match(root.innerHTML,/Create account/);
  assert.match(root.innerHTML,/Play as guest/);
});

test('login and registration offer optional practice before the real game and guest import',async t=>{
  const {state}=gameFixture(t);
  const {root,values}=browser(t);
  runtime.accountMode='guest';
  runtime.storageMode='indexeddb';
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original;});
  for(const [view,save,label] of [
    ['register',{revision:0,snapshot:null},'Create your studio'],
    ['login',{revision:2,snapshot:JSON.stringify(state)},'Load cloud save']
  ]) {
    globalThis.fetch=async()=>Response.json({token:TOKEN,user:USER,save});
    openAccountPanel();
    accountView(view);
    await accountSubmit({currentTarget:{elements:{namedItem:()=>null}}});
    const html=root.innerHTML;
    assert.match(html,/aria-label="Tutorial".*Play tutorial.*aria-label="Your game"/);
    assert.equal(html.match(/data-practice-chapter=/g).length,6);
    assert.ok(html.indexOf(label)>html.indexOf('Play tutorial'));
    assert.match(html,/guest save/);
    assert.equal(values.has('gcs-cloud-session-v1'),false);
    assert.equal(runtime.S,state);
    assert.equal(state.firstGameGuide,undefined);
    const dialog=practiceDialog();
    for(let index=0;index<6;index++) {
      const opening=accountStartTutorial(null,index);
      assert.equal(dialog.frame.dataset.studioPractice,view==='login'?'resume':'create');
      assert.equal(dialog.frame.dataset.practiceChapter,String(index));
      dialog.send('exit');
      assert.equal(await opening,false);
      assert.equal(root.innerHTML,html);
      assert.equal(runtime.S,state);
      assert.equal(values.has('gcs-cloud-session-v1'),false);
    }
    await accountCancelLogin();
  }
});

test('a studio without a game can be imported or reopened without starting a pitch',async t=>{
  const {fields}=gameFixture(t,0);
  const {root}=browser(t);
  runtime.accountMode='guest';
  runtime.storageMode='indexeddb';
  runtime.S=freshState();
  runtime.S.studio={name:'Guest company',ceo:'Rei'};
  const remote=freshState();
  remote.studio={name:'Cloud company',ceo:'Aya'};
  remote.settings.autoSave=false;
  const save={revision:3,snapshot:JSON.stringify(remote)};
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original;});
  globalThis.fetch=async()=>Response.json({token:TOKEN,user:USER,save});
  openAccountPanel();
  accountView('login');
  await accountSubmit({currentTarget:{elements:{namedItem:()=>null}}});
  assert.match(root.innerHTML,/guest save/);
  assert.equal(await accountOpenCloud(),true);
  assert.equal(runtime.S.studio.name,remote.studio.name);
  assert.equal(runtime.S.g,null);
  assert.equal(runtime.modalOpen,false);
  assert.match(fields.get('#main').innerHTML,/create-first-game/);
});

test('guest practice offers every chapter without opening a save or signing in',async t=>{
  const {state,stored}=gameFixture(t);
  state.settings.autoSave=false;
  const snapshot=JSON.stringify(state);
  stored.set('gachaTycoon080',snapshot);
  const {root,values}=browser(t);
  const requests=[];
  const fetch=globalThis.fetch;
  globalThis.fetch=async url=>{requests.push(url);throw Error('Unexpected account request');};
  t.after(()=>{globalThis.fetch=fetch;});
  assert.equal(await bootAccountMode(),'entry');
  const before=runtime.S;
  accountView('guest-warning');
  assert.match(root.innerHTML,/Play tutorial.*Choose a chapter.*Continue as guest/);
  assert.equal(root.innerHTML.match(/data-practice-chapter=/g).length,6);
  assert.equal(await accountStartTutorial(null,6),false);
  const dialog=practiceDialog();
  for(const chapter of [null,0,1,2,3,4,5]) {
    const opening=accountStartTutorial(null,chapter);
    assert.equal(dialog.frame.dataset.studioPractice,'guest');
    assert.equal(dialog.frame.dataset.practiceChapter,chapter===null?undefined:String(chapter));
    assert.equal(await accountContinueGuest(),false);
    dialog.send('replay');
    assert.equal(dialog.frame.dataset.practiceChapter,chapter===null?undefined:String(chapter));
    dialog.send('exit');
    assert.equal(await opening,false);
    assert.equal(runtime.S,before);
    assert.equal(runtime.storageMode,'account-choice');
    assert.equal(runtime.entryPending,true);
    assert.equal(root.hidden,false);
    assert.equal(values.has('gcs-guest-entry-v1'),false);
    assert.deepEqual([...stored],[['gachaTycoon080',snapshot]]);
  }
  const ready=accountStartTutorial(null,5);
  dialog.send('ready');
  assert.equal(await ready,true);
  assert.equal(runtime.accountMode,'guest');
  assert.equal(runtime.S.g.n,state.g.n);
  assert.equal(runtime.S.d,state.d);
  assert.equal(runtime.S.cash,state.cash);
  assert.equal(runtime.S.firstGameGuide,undefined);
  assert.equal(stored.get('gachaTycoon080'),snapshot);
  assert.equal(values.get('gcs-guest-entry-v1'),'yes');
  assert.equal(values.has('gcs-cloud-session-v1'),false);
  const current=runtime.S;
  current.g.n='Unwritten changes';
  openAccountPanel('guest-warning');
  const resume=accountStartTutorial();
  dialog.send('ready');
  assert.equal(await resume,true);
  assert.equal(runtime.S,current);
  assert.equal(runtime.S.g.n,'Unwritten changes');
  assert.deepEqual(requests,[]);
});

test('finishing a chapter refreshes cloud progress, rejects an older revision and retries without uploading',async t=>{
  const {state,stored}=gameFixture(t);
  const {root,values}=browser(t);
  const dialog=practiceDialog();
  runtime.accountMode='guest';
  state.settings.autoSave=false;
  const snapshot=JSON.stringify(state);
  const original=globalThis.fetch,requests=[];
  t.after(()=>{globalThis.fetch=original;});
  let revision=3;
  globalThis.fetch=async(url,options)=>{
    const path=new URL(url).pathname;
    requests.push(options.method+' '+path);
    if(path==='/api/login')return Response.json({token:TOKEN,user:USER,save:{revision:4,snapshot}});
    const current=JSON.parse(snapshot);
    current.g.n='Cloud game '+revision;
    return Response.json({revision,snapshot:JSON.stringify(current)});
  };
  openAccountPanel();
  accountView('login');
  await accountSubmit({currentTarget:{elements:{namedItem:()=>null}}});
  const starting=accountStartTutorial(null,4);
  dialog.send('error');
  dialog.retry.onclick();
  assert.equal(dialog.frame.dataset.practiceChapter,'4');
  assert.deepEqual(requests,['POST /api/login']);
  dialog.send('ready');
  assert.equal(await starting,false);
  assert.match(root.innerHTML,/latest progress is unavailable/);
  assert.equal(runtime.S,state);
  assert.equal(values.has('gcs-cloud-session-v1'),false);
  revision=5;
  const next=accountStartTutorial(null,5);
  dialog.send('ready');
  assert.equal(await next,true);
  assert.equal(runtime.S.g.n,'Cloud game 5');
  assert.equal(runtime.accountMode,'cloud');
  assert.deepEqual(requests,['POST /api/login','GET /api/save','GET /api/save']);
  assert.equal(stored.size,0);
});

test('an unreadable guest save remains protected after chapter completion',async t=>{
  const {stored}=gameFixture(t);
  browser(t);
  const dialog=practiceDialog();
  stored.set('gachaTycoon080','truncated');
  assert.equal(await bootAccountMode(),'entry');
  accountView('guest-warning');
  const opening=accountStartTutorial(null,2);
  dialog.send('ready');
  assert.equal(await opening,true);
  assert.equal(runtime.saveProtection?.kind,'unreadable');
  assert.equal(runtime.modalOpen,false,'Do not offer to create over a damaged save');
  assert.equal(stored.get('gachaTycoon080'),'truncated');
});
