// Called inside the smoke test's isolated browser. Stub only the account API.
// Use real controls and simulation ticks so stale selectors fail this test.
import { runtime } from '../../src/state.js';
import { tick } from '../../src/simulation.js';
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
  if (button('leave')) {
    check(runtime.S.releases.length===2 && runtime.S.releasePlans[0].status==='published','Early completion');
    check(runtime.S.staff.employees.length===5,'Incomplete hiring');
    button('leave').click();
    check(!runtime.S.firstGameGuide && !get('#first-game-guide'),'Guide persisted after completion');
    return true;
  }
  if (runtime.speed) {
    check(!get('#guide-hint'),'Repeated instructions while the clock runs');
    check(target?.matches('.hud-speed-controls'),'Time running during a decision');
    clearInterval(runtime.timer);
    for (let i=0;i<80 && runtime.speed && !runtime.modalOpen;i++) {
      tick();
      await Promise.resolve();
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
