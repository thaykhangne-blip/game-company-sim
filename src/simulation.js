import { C, ASP, STAGE_OPTIONS, INV, MON, BAD, GOOD, NM, UPDATE_TYPES } from './config.js';
import { runtime, rnd, pick, wk, init } from './state.js';
import { n, esc, cl } from './utils.js';
import { currentStage, migrateStages, need, pay, avgQ, launchGame } from './development.js';
import { save } from './storage.js';
import { modal, hud, R } from './ui.js';

function news(t){runtime.S.posts.unshift({t,s:0,sys:1});runtime.S.posts=runtime.S.posts.slice(0,60)}
function post(t,s,a){runtime.S.posts.unshift({t:'"'+t+'" - @'+pick(NM),s,a});runtime.S.posts=runtime.S.posts.slice(0,60)}
function work(){if(runtime.S.ph<1)return;
 migrateStages();const active=Object.fromEntries(Object.entries(runtime.S.jobs).map(([k,j])=>[k,j.stages?currentStage(j):null]));
 ['des','art','eng','cm'].forEach(r=>{const c=runtime.S.st[r];if(!c)return;
  const js=Object.keys(runtime.S.jobs).filter(k=>{const j=runtime.S.jobs[k];return j.prog<j.need&&(j.stages?active[k]?.stage.role===r&&(!STAGE_OPTIONS[active[k].stage.name]||active[k].stage.approved):j.roles.includes(r))&&(k!='qa'||runtime.S.ph>=2)&&(k.slice(0,2)!='i:'||runtime.S.ph==3)});
  if(js.length)js.forEach(k=>{const j=runtime.S.jobs[k],cap=active[k]?.end??j.need;j.prog=Math.min(cap,j.prog+c*C.pts/js.length);if(j.need-j.prog<1e-8)j.prog=j.need;})});
 Object.keys(runtime.S.jobs).forEach(k=>{const j=runtime.S.jobs[k];if(j.prog<j.need)return;
  if(k[0]=='a'){const a=k.slice(2);runtime.S.q[a]=INV[runtime.S.inv[a]][3];news('✔ '+j.lb+' development finished.');delete runtime.S.jobs[k]}
  else if(k[0]=='i'){const a=k.slice(2);runtime.S.q[a]=Math.min(5,runtime.S.q[a]+1);news('⬆ '+j.lb+' improved to '+runtime.S.q[a].toFixed(1)+'.');delete runtime.S.jobs[k]}
  else if(k==='gacha'){delete runtime.S.jobs[k];news('Gacha system development complete.');}
  else if(k.startsWith('u:')){const u=runtime.S.updates.find(x=>x.id===+k.slice(2));if(u){u.done=true;u.completed=wk();runtime.S.sat=cl(runtime.S.sat+u.bonus);runtime.S.updateBoost=Math.max(runtime.S.updateBoost||0,u.bonus);news('Update released: '+esc(u.name));}delete runtime.S.jobs[k]}
  else if(k=='qa'&&!runtime.S.qa){runtime.S.qa=1;news('✔ QA and polish finished.')}});
 const j=runtime.S.jobs.roster;if(j){let cum=0;runtime.S.items.forEach(it=>{cum+=it.need;if(!it.done&&j.prog>=cum){it.done=1;it.pw=Math.min(100,Math.round((it.r==5?60:40)+rnd()*8+((runtime.S.q.gameplay||0)+(runtime.S.q.art||0))*2+(it.appeal||0)));news('✔ Designed '+it.e+' '+esc(it.n)+' ('+it.r+'★ '+(it.t[1]=='w'?'weapon':'character')+').')}})}}
function social(){
 if(runtime.S.ph==2&&runtime.S.mk>0)post('so hyped for '+runtime.S.g.n+', wishlisted!',1);
 if(runtime.S.ph<3)return;
 const rec=ASP.map(a=>[a[0],(runtime.S.q[a[0]]||0)*20]).sort((x,y)=>x[1]-y[1]);
 rec.slice(0,2).forEach(r=>{if(r[1]<65){runtime.S.cmp[r[0]]=(runtime.S.cmp[r[0]]||0)+Math.round(runtime.S.mau/400*(65-r[1])/65)+1;post(BAD[r[0]],-1,r[0])}});
 const b=rec[rec.length-1];if(b[1]>=70)post(GOOD[b[0]],1,b[0]);
 const ab=runtime.S.bans.find(x=>x.id==runtime.S.act);if(ab)post(ab.rate<.6?'these banner rates are brutal':'fair rates on this banner, thank you',ab.rate<.6?-1:1)}
function live(){
 const b=runtime.S.bans.find(x=>wk()>=x.s&&wk()<x.s+x.w);
 if(b&&runtime.S.act!=b.id){runtime.S.act=b.id;const it=runtime.S.items.find(i=>i.id==b.item);runtime.S.hype=25+it.pw*.8;news('🎟 Banner live: '+it.e+' '+esc(it.n)+' ('+b.rate+'% 5★ rate).')}
 if(!b){runtime.S.act=0;runtime.S.hype=0}
 runtime.S.updateBoost=(runtime.S.updateBoost||0)*.96;
 const M=MON[runtime.S.g.mon],m=1+(b?runtime.S.hype/40*(.4/b.rate+.4)*(runtime.S.gacha?.access==='Earned only'?0:runtime.S.gacha?.access==='Tickets only'?.65:1):0);runtime.S.hype*=.97;
 const rev=runtime.S.mau*.15*m*M[1]*(.6+runtime.S.sat/125);runtime.S.drev=rev;runtime.S.cash+=rev;runtime.S.wr+=rev;
 const org=(1+(runtime.S.updateBoost||0)/20)*runtime.S.mau*.003*(runtime.S.sat/50)+15+(b?runtime.S.hype*runtime.S.mau*.00012:0),ch=runtime.S.mau*.005*Math.max(.4,1+(55-runtime.S.sat)/50);
 runtime.S.mau=Math.max(0,runtime.S.mau+org-ch);
 runtime.S.sat+=(cl(avgQ()*20-M[2]+(b?4:0)-(b&&b.rate<.6?3:0))-runtime.S.sat)*.05}
function week(){const k=pay();runtime.S.cash-=k;runtime.S.lc=k;runtime.S.lr=runtime.S.wr;runtime.S.hist.push({rev:runtime.S.wr,mau:runtime.S.mau,sat:runtime.S.sat});runtime.S.wr=0;runtime.S.hist=runtime.S.hist.slice(-100);
 work();social();
 if(runtime.S.ph==2&&runtime.S.lw&&wk()>=runtime.S.lw&&!(runtime.S.qa&&runtime.S.mk!=null))news('⏳ Launch delayed: finish QA and pick pre-launch marketing.');
 save();
 if(runtime.S.cash<C.lose){runtime.S.over=1;setSpeed(0);modal('💸 Bankruptcy','Your studio ran out of money'+(runtime.S.ph<3?' before launch.':'.')+'<p>Weeks survived: '+wk()+'</p>',[['New game',()=>{init();R();hud()}]])}}
function tick(){if(runtime.S.over||runtime.modalOpen||!runtime.S.g||document.hidden)return;runtime.S.d++;
 if(runtime.S.ph==2&&runtime.S.lw&&runtime.S.qa&&runtime.S.mk!=null&&wk()>=runtime.S.lw)launchGame();
 if(runtime.S.ph==3)live();
 if(runtime.S.d%7==0){week();R()}hud()}
function setSpeed(s){if(![0,1,2,3].includes(s))return;runtime.speed=s;clearInterval(runtime.timer);if(s)runtime.timer=setInterval(tick,C.tick[s]);hud()}
function commissionUpdate(type){const u=UPDATE_TYPES[type];if(runtime.S.ph!==3||!u||runtime.S.cash<u.cost)return;runtime.S.updates??=[];const id=(runtime.S.updateId=(runtime.S.updateId||0)+1);runtime.S.cash-=u.cost;runtime.S.updates.push({id,name:u.name,bonus:u.bonus,done:false});runtime.S.jobs['u:'+id]={need:u.need,prog:0,lb:u.name,roles:[],stages:u.stages.map(([name,role,w])=>({name,role,need:u.need*w/100}))};R();hud();}

export { news, post, work, social, live, week, tick, setSpeed, commissionUpdate };
