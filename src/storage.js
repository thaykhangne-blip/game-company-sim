import { runtime, init } from './state.js';
import { $ } from './utils.js';
import { migrateStages } from './development.js';
import { migrateDesignState } from './design.js';
import { migrateRosterState } from './roster-production.js';
import { modal, hud, R } from './ui.js';

function save() {
  const json = JSON.stringify(runtime.S);
  try { localStorage.setItem('gachaTycoon080', json); }
  catch { runtime.mem = json; }
}

function load(json) {
  const previous = runtime.S;
  try {
    const text = json || (() => {
      try { return localStorage.getItem('gachaTycoon080'); }
      catch { return runtime.mem; }
    })();
    if (!text) return false;
    const state = JSON.parse(text);
    if (!state || !Number.isInteger(state.ph) || state.ph < 0 || state.ph > 3 ||
        !state.st || !state.jobs || !Array.isArray(state.items)) return false;
    runtime.S = state;
    migrateStages();
    migrateDesignState(state);
    migrateRosterState(state);
    if (state.ph >= 2 && !state.gacha) {
      state.gacha = { currency: 'Crystals', access: 'Earned and purchased', cost: 160,
        rate: .8, mid: 5.1, pity: 90, featured: 50, carry: true };
    }
    return true;
  } catch {
    runtime.S = previous;
    return false;
  }
}

function dataModal(){modal('Save data','<p class="mu">Copy this text to back up, or paste a save and press Import.</p><textarea id="sv" rows="6" style="width:100%">'+JSON.stringify(runtime.S).replace(/</g,'&lt;')+'</textarea>',[['Import',()=>{if(load($('#sv').value)){R();hud()}}],['Save now',save],['Reset game',()=>{init();R();hud()}],['Close',()=>{}]])}

export { save, load, dataModal };
