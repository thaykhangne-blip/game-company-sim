import assert from 'node:assert/strict';

export async function createStudio(evaluate,key) {
  const identity = await evaluate(`({
    company: document.querySelector('#studio-name')?.maxLength,
    ceo: document.querySelector('#ceo-name')?.maxLength,
    game: !!document.querySelector('#gn, #pitch-room, [data-pitch], .pitch-brand')
  })`);
  assert.deepEqual(identity, {company:40,ceo:60,game:false});
  await evaluate(`document.querySelector('#studio-name').value='Nova & Aster Studios';
    document.querySelector('#ceo-name').value='';
    window.mc(0)`);
  assert.equal(await evaluate('window.runtime.S.studio'),null);
  assert.match(await evaluate('document.querySelector("#studio-create-error")?.textContent'),/company name and CEO name/);
  await evaluate(`document.querySelector('#ceo-name').value='Jordan Vale';
    document.querySelector('#md .modal-actions button').focus()`);
  await key('Enter');
  assert.equal(await evaluate(`!window.runtime.S.g && !window.runtime.modalOpen &&
    !!document.querySelector('[data-studio-office] #create-first-game') &&
    !document.querySelector('.project-workspace-tab, .hud-speed-controls')`),true);
}

export async function openFirstPitch(evaluate,key) {
  await evaluate("document.querySelector('#create-first-game').focus()");
  await key('Enter');
  assert.equal(await evaluate(`!!document.querySelector('#pitch-room #gn') &&
    !document.querySelector('#studio-name, #ceo-name')`),true);
  await evaluate('document.querySelector("#gn").value="Browser Smoke RPG"');
}
