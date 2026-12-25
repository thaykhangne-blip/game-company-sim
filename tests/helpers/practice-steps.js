// Loaded by the browser test in the practice document, with its own simulation.
// Use real controls and simulation ticks so stale selectors fail this test.
import { INV } from '../../src/config.js';
import { launchQuote } from '../../src/launch-features.js';
import { aspectQualityLoss } from '../../src/update-timing.js';
import { runtime } from '../../src/state.js';
import { guideChapter, guideChapters } from '../../src/tutorial-model.js';
import { tick } from '../../src/simulation.js';
const get = selector => document.querySelector(selector);
const button = key => get('[data-guide="'+key+'"]');
const settle = () => new Promise(resolve=>setTimeout(resolve,0));
function check(value, message) {
  if (!value) throw Error(message+' at '+get('#first-game-guide h2')?.textContent+' on day '+runtime.S.d);
}

export async function begin(chapter=null) {
  check(runtime.storageMode==='practice' && runtime.accountMode==='practice','Incorrect mode');
  check((runtime.S.firstGameGuide.chapter ?? null)===chapter,'Unexpected chapter selection');
  if(chapter!==null) {
    check(guideChapter(runtime.S)===chapter && get('[data-guide-target]') && !button('retry'),'Wrong chapter start');
    runtime.S.settings.reducedMotion=true;
    return;
  }
  check(!runtime.S.g && !runtime.S.d && !runtime.S.releases.length,'Tutorial did not start fresh');
  check(!get('#splash #account-indicator') && !window.openAccountPanel(),'Account access during practice');
  button('menus').click();
  button('Departments').click();
  check(get('#first-game-guide dl').innerText.includes('Finance'),'Missing menu reference');
  button('back').click();
  button('skip').click();
  button('back').click();
  get('[data-guide-target]').click();
  await settle();
  get('#md .modal-actions button:last-child').click();
  check(get('[data-guide-target]')?.matches('#md > div') && get('#studio-name'),'Cancel closed a required step');
  runtime.S.settings.reducedMotion=true;
}

async function editFramework() {
  const picker=get('#framework-package');
  const save=get('#md .modal-actions button:first-child');
  check(getComputedStyle(get('#advisor-chat-fab')).visibility==='hidden','Chat covers the framework editor');
  get('#md .modal-actions button:last-child').click();
  check(runtime.modalOpen,'Left the framework before saving');
  picker.value='custom';
  picker.dispatchEvent(new Event('change',{bubbles:true}));
  for (const field of ['elements','roles','types','functions']) {
    save.click();
    await settle();
    check(!runtime.S.framework && get('#framework-error').textContent,'Saved empty '+field);
    get('#fw-'+field).value='Custom';
  }
  picker.selectedIndex=1;
  picker.dispatchEvent(new Event('change',{bubbles:true}));
  const elements=get('#fw-elements');
  elements.focus();
  check(document.activeElement===elements,'Preset cannot be customized');
  elements.value+=', Starlight';
  elements.dispatchEvent(new Event('input',{bubbles:true}));
  get('[data-framework-icon-name="Starlight"]').value='🌟';
  save.click();
  check(runtime.S.framework?.icons.elements.Starlight==='🌟','Lost custom preset edits');
}

async function completeTutorial() {
  const completed=runtime.S;
  check(completed.releases.length===2 && completed.releasePlans[0].status==='published','Early completion');
  check(completed.releases[1].name==='Update '+completed.releases[1].version,'Incorrect update version in report');
  const loss=aspectQualityLoss(completed.releases[1].polishScore);
  check(loss>0 && completed.releases[1].aspectQualityLoss===loss,'Missing first update quality change');
  const areas=launchQuote(completed).areas;
  check(areas.length===6 && areas.every(area=>area.selected.length>=2 && area.quality>=INV[2][3]),'Incomplete starter package');
  check(areas.every(({key,quality})=>completed.q[key]>=quality-loss-1e-8 &&
    completed.q[key]<=5-loss+1e-8),'Incorrect post-update quality');
  const era=completed.liveAnalytics.eras.find(row=>row.key==='plan:'+completed.releasePlans[0].id);
  check(era?.opening?.discovery>0 && era.opening.returningPlayers>0,'Missing new or returning players');
  check(Math.abs((era.endPlayers-era.startPlayers)-(era.acquiredPlayers-era.lostPlayers))<1e-5,
    'Update audience does not match the change in active players');
  check(completed.staff.employees.length===7 && !runtime.speed,'Incomplete hiring or clock still running');
  check(button('ready') && button('replay'),'Missing real game or replay option');
  check(!button('reset') && !button('continue'),'Practice still offers to replace a save');
}

export async function advance() {
  const target=get('[data-guide-target]');
  check(get('#first-game-guide')&&!button('retry'),'Lost the next tutorial control');
  check(get('#guide-title')?.textContent.trim(),'Missing tutorial action');
  if (target) {
    const ids=target.getAttribute('aria-describedby')?.split(/\s+/) || [];
    check(ids.includes('guide-title') && ids.includes('guide-hint')===!!get('#guide-hint'),'Incorrect tutorial description');
    if (button('peek')) {
      button('peek').click();
      check(!target.getAttribute('aria-describedby')?.includes('guide-'),'Hidden tip still referenced');
      button('unpeek').click();
      check(target.getAttribute('aria-describedby')===ids.join(' '),'Missing restored tutorial description');
    }
  }
  if (button('ready')) {
    const chapter=runtime.S.firstGameGuide.chapter;
    if(chapter===undefined)await completeTutorial();
    else {
      check(!runtime.speed && button('replay').textContent==='Replay chapter','Missing chapter completion controls');
      check(get('#guide-title').textContent===guideChapters[chapter]+' complete','Wrong chapter ended');
      if(chapter===guideChapters.length-1) {
        check(!button('follow') && runtime.S.releasePlans[0].status==='published','Skipped publication');
      } else check(button('follow') && guideChapter(runtime.S)===chapter+1,'Missed chapter boundary');
    }
    return true;
  }
  if (get('#md:not([hidden]) #pitch-results:not([hidden])')) {
    check(get('#pitch-results').querySelectorAll('[data-pitch]').length===6,'Missing department pitches');
    get('#md .modal-actions button:first-child').click();
  } else if (get('#md:not([hidden]) #studio-name')) {
    check(!get('#pitch-room, #gn'),'Studio creation opened a game pitch');
    get('#studio-name').value='Practice only';
    get('#md .modal-actions button:first-child').click();
  } else if (target?.matches('.manager-appointment-row')) {
    check(!runtime.S.g && runtime.S.staff.employees.length>=5,'Manager hire before staff or after game creation');
    const select=target.querySelector('select');
    select.selectedIndex=1;
    const candidate=runtime.S.staff.candidates.find(c=>c.id===Number(select.value));
    select.dispatchEvent(new Event('change',{bubbles:true}));
    target.querySelector('button').click();
    check(runtime.S.staff.employees.at(-1).name===candidate.name,'Manager selection was lost');
  } else if (target?.matches('#create-first-game')) {
    check(runtime.S.studio && !runtime.S.g && !runtime.S.d && runtime.S.staff.employees.length===7,
      'First pitch must follow hiring');
    target.click();
    for (const id of ['hr','finance']) {
      const head=runtime.S.staff.employees.find(e=>e.id===runtime.S.organization.managerIds[id]);
      check(head?.role===id && get('#pitch-list [data-pitch="'+id+'"] .pitch-by').textContent===head.name,
        'Hired manager missing from the pitch');
    }
  } else if (target?.matches('#gn')) {
    target.value='Practice title';
    button('next').click();
  } else if (target?.matches('#pitch-list [data-pitch]')) {
    target.querySelector('[data-pitch-action="ok"]').click();
  } else if (get('#md:not([hidden]) #gn')) {
    check(get('#gn').value==='Practice title' && get('#pitch-list [data-pitch="hr"][data-agreed="true"]') &&
      get('#pitch-list [data-pitch="finance"][data-agreed="true"]'),'Skipped manager pitches');
    target.click();
  } else if (get('#md:not([hidden]) #framework-package')) {
    await editFramework();
  } else if (runtime.speed) {
    check(!get('#guide-hint'),'Repeated instructions while the clock runs');
    check(target?.matches('.hud-speed-controls'),'Time running during a decision');
    clearInterval(runtime.timer);
    for (let i=0;i<80 && runtime.speed && !runtime.modalOpen;i++) {
      tick();
      await Promise.resolve();
      if (runtime.speed && !runtime.modalOpen)
        check(target.isConnected,'Fast clock replaced Pause during a tap');
    }
    clearInterval(runtime.timer);
  } else if (target?.matches('.launch-feature-options')) {
    target.querySelector('[data-feature="dodge-counter"]').click();
    check(runtime.S.launchFeatures.includes('dodge-counter') && runtime.S.launchFeatures.length>1,
      'New gameplay pick did not build the tutorial package');
  } else if (button('next')) {
    button('next').click();
  } else if (target.matches('select')) {
    target.selectedIndex=1;
    target.dispatchEvent(new Event('change',{bubbles:true}));
  } else if (target.matches('button,summary,label,[onclick]')) {
    target.click();
  } else {
    target.querySelector('button:not(:disabled):not([aria-label="Pause"])').click();
  }
  await settle();
  return false;
}

window.practiceTest={begin,advance};
