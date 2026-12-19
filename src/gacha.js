import { GACHA_SETUP_COST } from './development-costs.js';
import { configureManagerLaunchStages } from './department-automation.js';
import { projectCash } from './company-resources.js';
import { recordFinance } from './finance-model.js';
import { C, GACHA_STAGES } from './config.js';
import { runtime, wk } from './state.js';
import { $, n, esc, options, $f } from './utils.js';
import { need } from './development.js';
import { news, week } from './simulation.js';
import { stageView, modal, hud, bars, R } from './ui.js';
import { saveBanner, removeBanner } from './banners.js';

const setupPrice = '$' + GACHA_SETUP_COST.toLocaleString('en-US');
function gachaConfig() {
  if (runtime.S.ph !== 1 || runtime.S.gacha) return;
  const g = runtime.S.gacha || { currency: 'Crystals', access: 'Earned and purchased', cost: 160,
    rate: .8, mid: 5.1, pity: 90, featured: 50, carry: true };
  const affordable = projectCash(runtime.S) >= GACHA_SETUP_COST;
  const body = '<div class="config-form"><p class="design-brief">Define how players access the gacha, then set its rarity and guarantee rules.</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Currency and access</legend>' +
    '<p class="config-caption">Choose the currency and how players obtain their pulls.</p><div class="config-fields">' +
    '<label class="config-field config-field-wide"><span>Currency name</span><input id="gc" maxlength="30" value="' + esc(g.currency) + '"><small>Use the name players will see in your game.</small></label>' +
    '<label class="config-field"><span>Access model</span><select id="ga">' + options(['Earned and purchased', 'Earned only', 'Tickets only']) + '</select><small>Choose earned currency, paid access or tickets.</small></label>' +
    '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Pull pricing and rarity rates</legend>' +
    '<p class="config-caption">This is the shared pull-cost and rarity configuration displayed in Launch-a-Game → Promotion. The remaining chance belongs to 3-star rewards.</p><div class="config-fields">' +
    '<label class="config-field config-field-wide"><span>Currency per pull</span><input id="gp" type="number" min="1" max="10000" value="' + esc(g.cost) + '"><small>Amount charged for a single pull · 1–10,000.</small></label>' +
    '<label class="config-field"><span>5-star rate (%)</span><input id="gr" type="number" min=".3" max="2" step=".1" value="' + esc(g.rate) + '"><small>Allowed range: 0.3%–2%.</small></label>' +
    '<label class="config-field"><span>4-star rate (%)</span><input id="gm" type="number" min="1" max="30" step=".1" value="' + esc(g.mid) + '"><small>Allowed range: 1%–30%.</small></label>' +
    '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> Guarantees and featured rewards</legend>' +
    '<p class="config-caption">Define the guarantee rules and featured share for your system.</p><div class="config-fields">' +
    '<label class="config-field"><span>Hard pity</span><input id="gh" type="number" min="0" max="200" value="' + esc(g.pity) + '"><small>Pull count · use 0 for no hard pity, up to 200.</small></label>' +
    '<label class="config-field"><span>Featured share (%)</span><input id="gf" type="number" min="1" max="100" value="' + esc(g.featured) + '"><small>Share assigned to featured rewards · 1%–100%.</small></label>' +
    '<label class="design-option config-field-wide"><input id="gg" type="checkbox"' + (g.featuredGuarantee ? ' checked' : '') + '><span class="design-option-body"><b>Guarantee featured after a miss</b><span class="design-description">On limited character and weapon banners, an off-featured 5-star reward guarantees the next 5-star reward is featured. This does not change its rarity rate.</span></span></label>' +
    '<label class="design-option config-field-wide"><input id="gy" type="checkbox" ' + (g.carry ? 'checked' : '') + '><span class="design-option-body"><b>Carry pity between banners</b><span class="design-description">Carry pity and pending featured guarantees between banners of the same type. Character and weapon counters remain separate.</span></span></label>' +
    '</div></fieldset>' +
    '<section class="design-quote config-summary" aria-label="Gacha development summary"><h3>Development summary</h3>' +
    '<div class="design-quote-metrics"><div><span>Pay on approval</span><strong>' + setupPrice + '</strong></div><div><span>Base workload</span><strong>30 pts</strong></div></div>' +
    '<p class="' + (affordable ? 'mu' : 'bad') + '">' + (affordable ? 'Cash after approval: ' + $f(projectCash(runtime.S) - GACHA_SETUP_COST) : 'Need ' + $f(GACHA_SETUP_COST - projectCash(runtime.S)) + ' more to approve this system.') + '</p>' +
    '<p class="mu">Five production stages follow approval. Their selected approaches can add cost and workload.</p></section></div>';
  modal('Gacha system design', body, [['Approve system', saveGacha], ['Cancel', () => {}]], 'design-dialog config-dialog');
  $('#ga').value = g.access;
}
function saveGacha(){
 const g={currency:$('#gc').value.trim(),access:$('#ga').value,cost:+$('#gp').value,rate:+$('#gr').value,mid:+$('#gm').value,pity:+$('#gh').value,featured:+$('#gf').value,carry:$('#gy').checked,featuredGuarantee:$('#gg')?.checked===true};
 if(!g.currency||!Number.isInteger(g.cost)||g.cost<1||g.cost>10000||!(g.rate>=.3&&g.rate<=2&&g.mid>=1&&g.mid<=30&&g.featured>=1&&g.featured<=100)||!Number.isInteger(g.pity)||g.pity<0||g.pity>200){alert('Invalid gacha settings. Check the displayed ranges.');return;}
 if(runtime.S.ph!==1||runtime.S.gacha||projectCash(runtime.S)<GACHA_SETUP_COST){alert('Gacha design requires production and ' + setupPrice + '.');return;}
 runtime.S.cash-=GACHA_SETUP_COST;
 recordFinance(runtime.S,-GACHA_SETUP_COST,'expense','Game development','Gacha system');
 runtime.S.gacha=g;
 runtime.S.jobs.gacha={need:30,prog:0,roles:[],qualityManaged:true,lb:'Gacha system',stages:GACHA_STAGES.map(([name,role,w])=>({name,role,need:30*w/100,baseNeed:30*w/100}))};
 configureManagerLaunchStages(runtime.S);
 R();hud();}
function gachaCard(embedded = false) {
  const g = runtime.S.gacha, j = runtime.S.jobs.gacha;
  const content = g ? '<p>' + esc(g.currency) + ' · ' + esc(g.access) + ' · ' + g.cost + ' per pull</p>' +
    '<p>5★ ' + g.rate + '% · 4★ ' + g.mid + '% · 3★ ' + (100 - g.rate - g.mid).toFixed(1) +
    '% · Pity ' + (g.pity || 'None') + ' · Featured ' + g.featured + '% · Carryover ' +
    (g.carry ? 'Yes' : 'No') + ' · Featured after miss ' +
    (g.featuredGuarantee ? 'Guaranteed' : 'Not guaranteed') + '</p>' +
    (j ? bars(j.prog, j.need, 'gacha') + stageView(j, 'gacha') : '<p>System complete · rules locked</p>') :
    runtime.S.ph === 1 ?
      '<button class="bt on" onclick="gachaConfig()">Configure Gacha pull cost and rates · ' + setupPrice + '</button>' :
      '<p class="mu">Gacha design is available after production begins.</p>';
  return embedded ? content : '<div class="c"><h3>Gacha system</h3>' + content + '</div>';
}
// Compatibility actions use the same planning gates as the Development editor.
function schedBan(){const item=runtime.S.items.find(entry=>entry.id===+$('#bi')?.value);
 const s=+$('#bs')?.value,w=+$('#bw')?.value;
 const result=saveBanner(runtime.S,{kind:item?.t?.[1]==='w'?'weapon':'limited',name:(item?.n||'Limited')+' banner',pool:item?[item.id]:[],item:item?.id,s,w});
 runtime.S.ui??={};runtime.S.ui.err=result.ok?'':result.error;
 if(result.ok){runtime.S.ui.bs=s+w;news('🗓 Banner scheduled: '+esc(result.banner.name)+' from week '+s+' for '+w+' week(s).')}
 R();hud();return result.ok}
function cancelBan(id){const result=removeBanner(runtime.S,id);runtime.S.ui??={};runtime.S.ui.err=result.ok?'':result.error;R();hud();return result.ok}

export { gachaConfig, saveGacha, gachaCard, schedBan, cancelBan };
