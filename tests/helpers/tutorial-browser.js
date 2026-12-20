// Called inside the smoke test's isolated browser. Stub only the account API.
// Use real controls and simulation ticks so stale selectors fail this test.
import { launchQuote } from '../../src/launch-features.js';
import { aspectQualityLoss } from '../../src/update-timing.js';
import { runtime } from '../../src/state.js';
import { tick } from '../../src/simulation.js';
import { flushCloudSave } from '../../src/cloud-save.js';
import { startTutorial } from '../../src/tutorial.js';
import { R, hud } from '../../src/ui.js';
import { accountSubmit, accountOpenCloud, openAccountPanel, accountView } from '../../src/account-ui.js';

const get = selector => document.querySelector(selector);
const button = key => get('[data-guide="'+key+'"]');
const settle = () => new Promise(resolve=>setTimeout(resolve,0));
function check(value, message) {
  if (!value) throw Error(message+' at '+get('#first-game-guide h2')?.textContent+' on day '+runtime.S.d);
}

export async function begin() {
  check(!get('#first-game-guide'),'Guest should not have a tutorial');
  window.fetch = async (url,init) => {
    if (init.method==='PUT') return Response.json({revision:JSON.parse(init.body).revision+1});
    if (new URL(url).pathname==='/api/register') return Response.json({
      token:'local-test',user:{id:'test',name:'Guide Test'},save:{revision:0,snapshot:null}
    });
    throw Error('Unexpected request during tutorial test');
  };
  openAccountPanel();
  accountView('register');
  await accountSubmit({currentTarget:get('.account-form')});
  await accountOpenCloud();
  check(get('#first-game-guide'),'Missing guide on new account');
  get('#splash #account-indicator').click();
  check(get('#account-root').hidden,'Unrelated account action was allowed');
  button('menus').click();
  button('Departments').click();
  check(get('#first-game-guide dl').innerText.includes('Finance'),'Missing menu reference');
  button('back').click();
  button('skip').click();
  button('back').click();
  get('[data-guide-target]').click();
  await settle();
  get('#md .modal-actions button:last-child').click();
  check(get('[data-guide-target]')?.id==='studio-name','Cancel closed a required step');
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
  check(areas.length===6 && areas.every(area=>area.quality>=3),'Incomplete starter package');
  check(areas.every(({key,quality})=>completed.q[key]>=quality-loss-1e-8 &&
    completed.q[key]<=5-loss+1e-8),'Incorrect post-update quality');
  const era=completed.liveAnalytics.eras.find(row=>row.key==='plan:'+completed.releasePlans[0].id);
  check(era?.opening?.discovery>0 && era.opening.returningPlayers>0,'Missing new or returning players');
  check(Math.abs((era.endPlayers-era.startPlayers)-(era.acquiredPlayers-era.lostPlayers))<1e-5,
    'Update audience does not match the change in active players');
  check(completed.staff.employees.length===5 && !runtime.speed,'Incomplete hiring or clock still running');
  const beforeChoice=structuredClone(completed);
  button('restart').click();
  check(button('reset') && runtime.S===completed,'Restart did not wait for confirmation');
  button('back').click();
  button('continue').click();
  check(await flushCloudSave(),'Could not save live game');
  await settle();
  check(!get('#first-game-guide') && !completed.firstGameGuide && runtime.S===completed,'Did not keep the studio');
  check(runtime.tab==='ceo' && get('[aria-label="Normal speed"]'),'Live service did not resume at normal speed');

  // Replay the same end-of-guide save to exercise the other choice.
  runtime.S=beforeChoice;
  runtime.tab=beforeChoice.ui.tab;
  R({persist:false});hud();startTutorial();
  const send=window.fetch;
  window.fetch=async()=>Response.json({error:'Offline'},{status:503});
  button('restart').click();
  button('reset').click();
  await flushCloudSave();
  await settle();
  window.fetch=send;
  check(runtime.S===beforeChoice && button('continue') && get('#first-game-guide [role=alert]'),'Failed reset lost the studio');
  button('restart').click();
  button('reset').click();
  check(await flushCloudSave(),'Could not save new game');
  await settle();
  check(runtime.S.d===0 && !runtime.S.g && !runtime.S.releases.length && !runtime.S.firstGameGuide,'Tutorial progress carried over');
  check(runtime.accountMode==='cloud' && runtime.S.settings.reducedMotion && !get('#first-game-guide') &&
    get('#md:not([hidden]) .studio-create-form'),'Missing unguided studio creation or settings');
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
  if (button('continue')) {
    await completeTutorial();
    return true;
  }
  if (get('#md:not([hidden]) #framework-package')) {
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
