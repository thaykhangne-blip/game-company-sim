

const $=s=>document.querySelector(s),cl=(v,a=0,b=100)=>Math.min(b,Math.max(a,v));
const n=v=>{const a=Math.abs(v);return a<1e3?Math.round(v)+'':a<1e6?(v/1e3).toFixed(1)+'K':(v/1e6).toFixed(2)+'M'},$f=v=>(v<0?'-$':'$')+n(Math.abs(v));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function options(a){return a.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('')}

export { $, n, esc, options, cl, $f };
