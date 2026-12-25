// Drive the account screen and disposable practice documents separately.
// Only the account API is mocked. All runs use the real guided controls.
import { runtime, freshState } from '../../src/state.js';
import { accountSubmit, accountLogOut, openAccountPanel, accountView } from '../../src/account-ui.js';
import { flushCloudSave } from '../../src/cloud-save.js';

const get = selector => document.querySelector(selector);
const play = () => get('#account-root .account-practice button');
const child = () => get('dialog.practice-window[open] iframe');
const action = key => child().contentDocument.querySelector('[data-guide="'+key+'"]');
let frame, original, writes=0, reads=0, run=0, offline=false;
const check=(value,message)=>{if(!value)throw Error(message+' (practice run '+run+')');};
async function until(done,message) {
  for(let i=0;i<200;i++) {
    if(done())return;
    await new Promise(resolve=>setTimeout(resolve,20));
  }
  throw Error(message+' · '+(get('.account-error')?.textContent || get('.practice-loading')?.innerText || ''));
}
function returningSave(revision) {
  const state=freshState();
  state.studio={name:'Saved studio',ceo:'Test'};
  state.g={n:'Cloud game '+revision,logo:'⭐',col:'#7c5cff',mon:1,theme:null,mechanics:null};
  state.launchFeatures=[];
  state.firstGameGuide={version:1,intro:1};
  return {revision,snapshot:JSON.stringify(state)};
}

async function enterPractice(replay=false,settings=false,chapter=null) {
  original=runtime.S;
  const previous=frame;
  if(replay==='retry')get('[data-practice-retry]').click();
  else if(replay)action('replay').click();
  else if(chapter!==null) {
    const picker=get((settings?'.settings-tutorial':'#account-root')+' .tutorial-chapters');
    if(!picker.open)picker.querySelector('summary').click();
    const buttons=picker.querySelectorAll('[data-practice-chapter]');
    check(buttons.length===6 && buttons[chapter].getClientRects().length,'Missing chapter picker');
    check(picker.scrollWidth<=picker.clientWidth+2,'Chapters overflow on mobile');
    buttons[chapter].click();
  } else if(settings)get('.settings-tutorial button').click();
  else play().click();
  await until(()=>child() && child()!==previous && child().contentDocument?.querySelector('#first-game-guide') &&
    get('.practice-loading').hidden,'Practice did not open');
  frame=child();
  const doc=frame.contentDocument;
  const script=doc.createElement('script');
  script.type='module';
  script.src='/tests/helpers/practice-steps.js';
  doc.body.append(script);
  await until(()=>frame.contentWindow.practiceTest,'Practice test driver did not load');
  check(frame.contentWindow.runtime!==runtime && !get('#first-game-guide'),'Shared practice runtime');
  if(settings) {
    check(frame.dataset.studioPractice==='current' && !runtime.speed,'Did not pause for Settings practice');
    check(get('.practice-loading button').textContent==='Return to game','Wrong loading exit');
    check(!await window.replayTutorial() && child()===frame,'Nested practice window');
  } else check(play().disabled,'Account controls still enabled during practice');
  await frame.contentWindow.practiceTest.begin(chapter);
}

// From the untouched entry screen, try the full guide, leave, then finish
// an individual chapter. Selecting practice must not select a save slot.
export async function beginGuest() {
  check(!get('#first-game-guide') && runtime.entryPending,'Unexpected game at guest entry');
  await enterPractice();
  check(frame.dataset.studioPractice==='guest','Opened account practice from guest entry');
  action('skip').click();
  check(action('leave').textContent==='Back to guest menu','Guest exit points to an account');
  action('leave').click();
  await until(()=>!child() && play() && !play().disabled,'Guest menu did not return');
  check(runtime.S===original && runtime.storageMode==='account-choice' &&
    !sessionStorage.getItem('gcs-guest-entry-v1'),'Practice selected a guest slot');
  await enterPractice(false,false,1);
  frame.dispatchEvent(new CustomEvent('practice-action',{detail:'error'}));
  check(!child() && document.activeElement===get('[data-practice-retry]') &&
    get('[data-practice-retry]').textContent==='Restart chapter','No focused retry after practice failure');
  await enterPractice('retry',false,1);
  check(runtime.entryPending && runtime.storageMode==='account-choice','Retry opened a guest save');
}

export async function advanceGuest() {
  if(!await frame.contentWindow.practiceTest.advance())return false;
  check(action('ready').textContent==='Continue as guest','Guest chapter requires a login');
  check(runtime.entryPending && runtime.S===original && !runtime.S.g,'Practice leaked into guest progress');
  if(frame.dataset.practiceChapter==='1') {
    check(action('leave')?.textContent==='Back to guest menu','Missing guest menu after chapter completion');
    action('leave').click();
    await until(()=>!child() && document.activeElement===get('#account-root [data-practice-chapter="1"]'),
      'Did not return focus to the guest chapter');
    check(runtime.entryPending && runtime.S===original && !sessionStorage.getItem('gcs-guest-entry-v1'),
      'Returning to the guest menu opened a save');
    await enterPractice(false,false,0);
    return false;
  }
  action('ready').click();
  await until(()=>runtime.accountMode==='guest' && get('#md:not([hidden]) .studio-create-form'),
    'New guest did not reach studio creation');
  check(!runtime.S.g && !runtime.S.firstGameGuide && !runtime.S.d && !runtime.S.staff?.employees.length &&
    !runtime.S.releases.length && !sessionStorage.getItem('gcs-cloud-session-v1'),'Guest inherited practice work');
  window.mclose();
  get('#splash .guest-tutorials').click();
  check(play() && get('#account-root [data-practice-chapter="5"]'),'Title shortcut did not reopen tutorials');
  window.closeAccountPanel();
  return true;
}

async function signIn(view) {
  accountView(view);
  await accountSubmit({currentTarget:get('.account-form')});
  const account=get('#account-root');
  const label=view==='register'?'Create your studio':'Load cloud save';
  check(play() && account.innerText.indexOf(label)>account.innerText.indexOf('Play tutorial'),'Missing account choices');
}

export async function begin() {
  check(!get('#first-game-guide'),'Guest practice started without a request');
  window.fetch=async(url,init)=>{
    const path=new URL(url).pathname;
    if(path==='/api/register'||path==='/api/login')return Response.json({
      token:'local-test',user:{id:'test',name:'Guide Test'},
      save:path==='/api/register'?{revision:0,snapshot:null}:returningSave(4)
    });
    if(path==='/api/logout')return Response.json({});
    if(path==='/api/save' && init.method==='GET'){
      reads++;
      if(offline)return Response.json({error:'Offline'},{status:503});
      return Response.json(run===0?{revision:0,snapshot:null}:returningSave(5));
    }
    if(path==='/api/save' && init.method==='PUT'){
      writes++;
      return Response.json({revision:JSON.parse(init.body).revision+1});
    }
    throw Error('Unexpected request during tutorial test');
  };
  // The preceding mobile journey is in the second title’s Metacritic view.
  const guest=runtime.S, day=guest.d, gameId=guest.gameId, other=guest.otherGame;
  guest.settings.appearance='light';
  guest.settings.reducedMotion=true;
  window.selectTab('settings');
  await enterPractice(false,true);
  check(frame.contentDocument.documentElement.dataset.appearance==='light' &&
    frame.contentDocument.documentElement.dataset.reducedMotion==='true','Practice lost display preferences');
  action('skip').click();
  check(action('leave').textContent==='Return to game','Wrong guest exit');
  action('leave').click();
  await until(()=>!child() && runtime.tab==='department','Guest did not return to the department');
  check(runtime.S===guest && runtime.accountMode==='guest' && guest.d===day && guest.gameId===gameId &&
    guest.otherGame===other && get('[data-department-subtab="critics"] #social-panel') &&
    !writes && !reads && !runtime.speed,'Lost the guest title or social view');
  openAccountPanel();
  await signIn('register');
  await enterPractice();
}

export async function advance() {
  if(!await frame.contentWindow.practiceTest.advance())return false;
  if(run===1 && frame.dataset.practiceChapter==='1') {
    check(action('leave')?.textContent==='Back to account' && action('ready').textContent==='Ready to play',
      'Missing chapter handoff after login');
    action('leave').click();
    await until(()=>!child() && play() && !play().disabled,'Missing login choices after chapter completion');
    check(get('.account-play').innerText.includes('Load cloud save') && !reads && !writes && runtime.S===original,
      'Returning from a chapter changed the pending cloud save');
    await enterPractice();
    return false;
  }
  if(run>=3) {
    check(action('ready').textContent==='Return to game' && action('replay'),'Wrong completion controls in Settings');
    if(run===4) {
      const studio=frame.contentWindow.runtime.S;
      const balance=studio.cash;
      const team=JSON.stringify(studio.staff.employees);
      action('follow').click();
      check(frame.contentWindow.runtime.S===studio && studio.firstGameGuide.chapter===1 &&
        studio.studio.name==='Practice only' && !studio.g && studio.cash===balance &&
        studio.staff.employees.length===7 && JSON.stringify(studio.staff.employees)===team &&
        studio.organization.managerIds.hr && studio.organization.managerIds.finance,
        'Next chapter discarded practice choices');
      action('skip').click();
      action('leave').click();
    } else if(run===8) {
      await enterPractice(true,true,4);
      check(!frame.contentWindow.runtime.S.releasePlans.length,'Replay kept the old update');
      action('skip').click();
      action('leave').click();
    } else action('ready').click();
    await until(()=>!child() && runtime.tab==='dev','Missing original workspace');
    check(runtime.S===original && runtime.S.ui.devTab==='brief' && runtime.S.g.n==='Unsaved title' &&
      !runtime.S.d && !runtime.speed && !runtime.S.firstGameGuide && !get('#first-game-guide') &&
      runtime.accountMode==='cloud' && get('#account-root').hidden && !writes && reads===2,
      'Settings tutorial reloaded the cloud save, changed the session or lost edits');
    if(run===9)return true;
    run++;
    window.selectTab('settings');
    await enterPractice(false,true,run-4);
    return false;
  }
  check(runtime.S===original && runtime.accountMode!=='cloud' && !writes,'Practice affected the account');
  const hint=frame.contentDocument.querySelector('#guide-hint').textContent;
  check(hint.includes(run===0?'Create your own studio':'cloud save'),'Wrong handoff description');
  if(run===0) {
    action('ready').click();
    await until(()=>runtime.accountMode==='cloud' && get('#md:not([hidden]) .studio-create-form'),'Missing real setup');
    check(!child() && !runtime.S.firstGameGuide && !runtime.S.g && !runtime.S.d &&
      !runtime.S.releases.length && !runtime.S.studio && runtime.S.settings.autoSave,'Practice carried into real game');
    check(reads===1 && await flushCloudSave(),'New account failed to open');
    window.mclose();
    check(await accountLogOut(),'Logout failed');
    run++;
    writes=reads=0;
    await signIn('login');
    await enterPractice();
    action('skip').click();
    action('leave').click();
    await until(()=>!child() && play() && !play().disabled,'Exit did not return to account');
    check(!writes && !reads && runtime.S===original,'Exit changed the pending save');
    await enterPractice(false,false,1);
    return false;
  }
  if(run===1) {
    run++;
    await enterPractice(true);
    check(!writes && !reads,'Replay contacted the account API');
    return false;
  }
  offline=true;
  action('ready').click();
  await until(()=>!child() && get('#account-root .account-error'),'Missing offline feedback');
  check(!writes && runtime.S===original && play(),'Offline handoff replaced the account');
  offline=false;
  get('.account-play .bt.on').click();
  await until(()=>runtime.accountMode==='cloud','Retry did not resume the cloud save');
  check(reads===2 && !writes && runtime.S.g?.n==='Cloud game 5' && runtime.S.studio.name==='Saved studio',
    'Did not resume the latest cloud revision');
  check(!runtime.S.firstGameGuide && !get('#first-game-guide') && !get('#md:not([hidden]) .studio-create-form'),
    'Old guide resumed or opened studio creation');
  run++;
  window.selectDevelopmentTab('brief');
  window.selectTab('settings');
  runtime.S.g.n='Unsaved title';
  await enterPractice(false,true);
  return false;
}
