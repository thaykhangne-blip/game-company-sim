import { runtime, init } from './state.js';
import { $ } from './utils.js';
import { migrateStages, need } from './development.js';
import { modal, hud, R } from './ui.js';

function save(){const j=JSON.stringify(runtime.S);try{localStorage.setItem('gachaTycoon080',j)}catch(e){runtime.mem=j}}
function load(j){try{const t=j||(()=>{try{return localStorage.getItem('gachaTycoon080')}catch(e){return runtime.mem}})();if(!t)return false;const o=JSON.parse(t);if(!o||typeof o.ph!='number'||!o.st)return false;runtime.S=o;migrateStages();if(runtime.S.ph>=2&&!runtime.S.gacha)runtime.S.gacha={currency:'Crystals',access:'Earned and purchased',cost:160,rate:.8,mid:5.1,pity:90,featured:50,carry:true};for(const j of Object.values(runtime.S.jobs))if(j.stages){let end=0;for(const st of j.stages){if(j.prog>end)st.approved=true;end+=st.need;}}return true}catch(e){return false}}
function dataModal(){modal('Save data','<p class="mu">Copy this text to back up, or paste a save and press Import.</p><textarea id="sv" rows="6" style="width:100%">'+JSON.stringify(runtime.S).replace(/</g,'&lt;')+'</textarea>',[['Import',()=>{if(load($('#sv').value)){R();hud()}}],['Save now',save],['Reset game',()=>{init();R();hud()}],['Close',()=>{}]])}

export { save, load, dataModal };
