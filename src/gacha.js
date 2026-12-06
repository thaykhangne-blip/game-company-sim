import { C, GACHA_STAGES } from './config.js';
import { runtime, wk } from './state.js';
import { $, n, esc, options } from './utils.js';
import { need } from './development.js';
import { news, week } from './simulation.js';
import { stageView, modal, hud, bars, R } from './ui.js';

function gachaConfig(){const g=runtime.S.gacha||{currency:'Crystals',access:'Earned and purchased',cost:160,rate:.8,mid:5.1,pity:90,featured:50,carry:true};modal('Gacha system design','<label>Currency<input id="gc" maxlength="30" value="'+esc(g.currency)+'"></label><label>Access<select id="ga">'+options(['Earned and purchased','Earned only','Tickets only'])+'</select></label><label>Currency per pull<input id="gp" type="number" min="1" max="10000" value="'+g.cost+'"></label><label>5-star rate (%)<input id="gr" type="number" min=".3" max="2" step=".1" value="'+g.rate+'"></label><label>4-star rate (%)<input id="gm" type="number" min="1" max="30" step=".1" value="'+g.mid+'"></label><label>Hard pity (0 = none)<input id="gh" type="number" min="0" max="200" value="'+g.pity+'"></label><label>Featured share (%)<input id="gf" type="number" min="1" max="100" value="'+g.featured+'"></label><label><input id="gy" type="checkbox" '+(g.carry?'checked':'')+'> Carry pity between banners</label>',[['Approve system',saveGacha],['Cancel',()=>{}]]);$('#ga').value=g.access;}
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
