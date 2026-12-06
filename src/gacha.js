import { C, GACHA_STAGES } from './config.js';
import { runtime, wk } from './state.js';
import { $, n, esc, options, $f } from './utils.js';
import { need } from './development.js';
import { news, week } from './simulation.js';
import { stageView, modal, hud, bars, R } from './ui.js';

function gachaConfig() {
  if (runtime.S.ph !== 1 || runtime.S.gacha) return;
  const g = runtime.S.gacha || { currency: 'Crystals', access: 'Earned and purchased', cost: 160,
    rate: .8, mid: 5.1, pity: 90, featured: 50, carry: true };
  const affordable = runtime.S.cash >= 15000;
  const body = '<div class="config-form"><p class="design-brief">Define how players access the gacha, then set its rarity and guarantee rules.</p>' +
    '<fieldset class="config-frame"><legend><span class="config-step">1</span> Currency and access</legend>' +
    '<p class="config-caption">Choose the currency and how players obtain their pulls.</p><div class="config-fields">' +
    '<label class="config-field config-field-wide"><span>Currency name</span><input id="gc" maxlength="30" value="' + esc(g.currency) + '"><small>Use the name players will see in your game.</small></label>' +
    '<label class="config-field"><span>Access model</span><select id="ga">' + options(['Earned and purchased', 'Earned only', 'Tickets only']) + '</select><small>Choose earned currency, paid access or tickets.</small></label>' +
    '<label class="config-field"><span>Currency per pull</span><input id="gp" type="number" min="1" max="10000" value="' + esc(g.cost) + '"><small>Amount spent for one pull · 1–10,000.</small></label>' +
    '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">2</span> Rarity rates</legend>' +
    '<p class="config-caption">Set the base chance for each high-rarity reward. The remaining probability belongs to 3-star rewards.</p><div class="config-fields">' +
    '<label class="config-field"><span>5-star rate (%)</span><input id="gr" type="number" min=".3" max="2" step=".1" value="' + esc(g.rate) + '"><small>Allowed range: 0.3%–2%.</small></label>' +
    '<label class="config-field"><span>4-star rate (%)</span><input id="gm" type="number" min="1" max="30" step=".1" value="' + esc(g.mid) + '"><small>Allowed range: 1%–30%.</small></label>' +
    '</div></fieldset>' +
    '<fieldset class="config-frame"><legend><span class="config-step">3</span> Guarantees and featured rewards</legend>' +
    '<p class="config-caption">Define the guarantee rules and featured share for your system.</p><div class="config-fields">' +
    '<label class="config-field"><span>Hard pity</span><input id="gh" type="number" min="0" max="200" value="' + esc(g.pity) + '"><small>Pull count · use 0 for no hard pity, up to 200.</small></label>' +
    '<label class="config-field"><span>Featured share (%)</span><input id="gf" type="number" min="1" max="100" value="' + esc(g.featured) + '"><small>Share assigned to featured rewards · 1%–100%.</small></label>' +
    '<label class="design-option config-field-wide"><input id="gy" type="checkbox" ' + (g.carry ? 'checked' : '') + '><span class="design-option-body"><b>Carry pity between banners</b><span class="design-description">Enable pity carryover in this system’s rules.</span></span></label>' +
    '</div></fieldset>' +
    '<section class="design-quote config-summary" aria-label="Gacha development summary"><h3>Development summary</h3>' +
    '<div class="design-quote-metrics"><div><span>Pay on approval</span><strong>$15,000</strong></div><div><span>Base workload</span><strong>30 pts</strong></div></div>' +
    '<p class="' + (affordable ? 'mu' : 'bad') + '">' + (affordable ? 'Cash after approval: ' + $f(runtime.S.cash - 15000) : 'Need ' + $f(15000 - runtime.S.cash) + ' more to approve this system.') + '</p>' +
    '<p class="mu">Five production stages follow approval. Their selected approaches can add cost and workload.</p></section></div>';
  modal('Gacha system design', body, [['Approve system', saveGacha], ['Cancel', () => {}]], 'design-dialog config-dialog');
  $('#ga').value = g.access;
}
function saveGacha(){const g={currency:$('#gc').value.trim(),access:$('#ga').value,cost:+$('#gp').value,rate:+$('#gr').value,mid:+$('#gm').value,pity:+$('#gh').value,featured:+$('#gf').value,carry:$('#gy').checked};if(!g.currency||!Number.isInteger(g.cost)||g.cost<1||g.cost>10000||!(g.rate>=.3&&g.rate<=2&&g.mid>=1&&g.mid<=30&&g.featured>=1&&g.featured<=100)||!Number.isInteger(g.pity)||g.pity<0||g.pity>200){alert('Invalid gacha settings. Check the displayed ranges.');return;}if(runtime.S.ph!==1||runtime.S.gacha||runtime.S.cash<15000){alert('Gacha design requires production and $15,000.');return;}runtime.S.cash-=15000;runtime.S.gacha=g;runtime.S.jobs.gacha={need:30,prog:0,roles:[],lb:'Gacha system',stages:GACHA_STAGES.map(([name,role,w])=>({name,role,need:30*w/100,baseNeed:30*w/100}))};R();hud();}
function gachaCard(){const g=runtime.S.gacha,j=runtime.S.jobs.gacha;return '<div class="c"><h3>Gacha system</h3>'+(g?'<p>'+esc(g.currency)+' · '+esc(g.access)+' · '+g.cost+' per pull</p><p>5★ '+g.rate+'% · 4★ '+g.mid+'% · 3★ '+(100-g.rate-g.mid).toFixed(1)+'% · Pity '+(g.pity||'None')+' · Featured '+g.featured+'% · Carryover '+(g.carry?'Yes':'No')+'</p>'+(j?bars(j.prog,j.need,'gacha')+stageView(j,'gacha'):'<p>System complete</p>'):runtime.S.ph===1?'<button class="bt" onclick="gachaConfig()">Design gacha system ($15,000)</button>':'<p>Legacy system</p>')+'</div>';}
function schedBan(){const it=runtime.S.items.find(i=>i.id==+$('#bi').value),s=+$('#bs').value,w=+$('#bw').value,r=runtime.S.gacha?.rate??.8,min=runtime.S.ph==3?wk():runtime.S.lw;runtime.S.ui.err='';
 if(!it||!it.done)runtime.S.ui.err='Pick a finished character or weapon.';
 else if(!(s>=min))runtime.S.ui.err='The banner must start on or after week '+min+(runtime.S.ph==2?' (your launch week).':'.');
 else if(!runtime.S.bans.every(b=>s+w<=b.s||s>=b.s+b.w))runtime.S.ui.err='That overlaps another banner.';
 else if(runtime.S.cash<C.bannerCost)runtime.S.ui.err='Not enough cash.';
 else{runtime.S.cash-=C.bannerCost;runtime.S.bans.push({id:++runtime.S.bid,item:it.id,s,w,rate:r});runtime.S.ui.bs=s+w;news('🗓 Banner scheduled: '+esc(it.n)+' from week '+s+' for '+w+' week(s).')}
 R();hud()}
function cancelBan(id){const b=runtime.S.bans.find(x=>x.id==id);if(b&&b.s>wk()){runtime.S.bans=runtime.S.bans.filter(x=>x!=b);runtime.S.cash+=C.bannerCost}R();hud()}

export { gachaConfig, saveGacha, gachaCard, schedBan, cancelBan };
