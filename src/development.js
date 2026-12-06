import { C, ASP, ASPECT_STAGES, STAGE_OPTIONS, INV, MK, MON } from './config.js';
import { runtime, wk } from './state.js';
import { $, n, options, cl } from './utils.js';
import { news, post, social, live, week, setSpeed } from './simulation.js';
import { modal, hud, team, aspects, R } from './ui.js';

function configureStage(key,i){const j=runtime.S.jobs[key],st=j?.stages?.[i];if(!st||st.approved||!STAGE_OPTIONS[st.name])return;const opts=STAGE_OPTIONS[st.name];modal('Design: '+st.name,'<p>Choose a predefined approach or enter your own. Advanced scope adds 25% stage workload and $2,000.</p><label>Approach<select id="stage-choice">'+options([...opts,'Custom'])+'</select></label><label>Custom approach<input id="stage-custom" maxlength="60"></label><label>Scope<select id="stage-scope"><option value="0">Standard</option><option value="1">Advanced</option></select></label>',[['Approve design',()=>approveStage(key,i)],['Cancel',()=>{}]]);}
function approveStage(key,i){const j=runtime.S.jobs[key],st=j?.stages?.[i];if(!st||st.approved)return;const choice=$('#stage-choice').value==='Custom'?$('#stage-custom').value.trim():$('#stage-choice').value,advanced=$('#stage-scope').value==='1';if(!choice||runtime.S.cash<(advanced?2000:0)){alert('Enter a design and ensure sufficient funds.');return;}if(advanced){runtime.S.cash-=2000;const extra=st.need*.25;st.need+=extra;j.need+=extra;}st.approved=true;st.choice=choice;(runtime.S.designChoices??={})[key+':'+i]={stage:st.name,choice,advanced};R();hud();}
function stagedJob(key,need,lb,progress=0){const stages=ASPECT_STAGES[key].map(([name,role,weight])=>({name,role,need:need*weight/100}));return {need,prog:Math.min(need,progress),lb,stages,roles:[]};}
function currentStage(j){let end=0;for(const stage of j.stages){const start=end;end+=stage.need;if(j.prog<end-1e-8)return {stage,start,end};}return null;}
function migrateStages(){for(const [k,j] of Object.entries(runtime.S.jobs||{})){if(/^[ai]:/.test(k)&&!j.stages&&ASPECT_STAGES[k.slice(2)])runtime.S.jobs[k]=stagedJob(k.slice(2),j.need,j.lb,j.prog);}}
const need=()=>{const r={des:1,art:1,eng:1};ASP.forEach(a=>{if(runtime.S.inv[a[0]]>0)r[a[3]]=1});return r};
const missing=()=>Object.keys(need()).filter(r=>!runtime.S.st[r]);
const planCost=()=>ASP.reduce((t,a)=>t+INV[runtime.S.inv[a[0]]||0][1],0),invSet=()=>ASP.every(a=>runtime.S.inv[a[0]]!=null);
const pay=()=>Object.values(runtime.S.st).reduce((a,b)=>a+b,0)*C.sal+(runtime.S.ph==3?runtime.S.mau*C.server:0);
const avgQ=()=>ASP.reduce((t,a)=>t+(runtime.S.q[a[0]]||0),0)/ASP.length;
const prodDone=()=>!!runtime.S.gacha&&!runtime.S.jobs.gacha&&!Object.keys(runtime.S.jobs).some(k=>k[0]=='a')&&runtime.S.items.length>0&&runtime.S.jobs.roster.prog>=runtime.S.jobs.roster.need;
function hire(r,v){if(v>0){if(runtime.S.cash<C.fee||runtime.S.st[r]>=C.maxRole)return;runtime.S.cash-=C.fee;runtime.S.st[r]++}else if(runtime.S.st[r]>0)runtime.S.st[r]--;R();hud()}
function beginProd(){if(runtime.S.ph||missing().length||!invSet()||runtime.S.cash<planCost())return;runtime.S.cash-=planCost();
 ASP.forEach(a=>{const i=runtime.S.inv[a[0]];if(i>0)runtime.S.jobs['a:'+a[0]]=stagedJob(a[0],INV[i][2],a[1]);else runtime.S.q[a[0]]=0});
 runtime.S.ph=1;news('🚧 Production started. Your team is building the game.');R();hud()}
function toPost(){if(runtime.S.ph!=1||!prodDone())return;runtime.S.ph=2;runtime.S.jobs.qa={roles:['eng'],need:30,prog:0,lb:'QA and polish'};news('🎬 Post-production: you can now schedule banners.');R();hud()}
function setMk(i){if(runtime.S.ph!=2||runtime.S.mk!=null||runtime.S.cash<MK[i][1])return;runtime.S.cash-=MK[i][1];runtime.S.mk=i;news('📣 Pre-launch marketing: '+MK[i][0]+'.');R();hud()}
function setLaunch(){const w=+$('#launch-week').value;if(runtime.S.ph!=2||!(w>wk()))return;runtime.S.lw=w;news('📅 Launch date set: week '+w+'.');R();hud()}
function launchGame(){runtime.S.ph=3;runtime.S.mau=1e3+MK[runtime.S.mk][2]+avgQ()*1500;runtime.S.sat=cl(avgQ()*20-MON[runtime.S.g.mon][2]);
 news('🚀 '+runtime.S.g.n+' is live!');post('just downloaded '+runtime.S.g.n+', let\'s go',1);setSpeed(0);R();hud();
 modal('🚀 Launch day','<b>'+runtime.S.g.logo+' '+runtime.S.g.n+'</b> is live with '+n(runtime.S.mau)+' players. Watch the social feed for reception, schedule banners, and improve weak aspects.',[['Let\'s go',()=>{}]])}
function improve(a){if(runtime.S.ph<3||runtime.S.jobs['i:'+a]||runtime.S.q[a]>=5)return;const c=12e3*(1+Math.floor(runtime.S.q[a]));if(runtime.S.cash<c)return;runtime.S.cash-=c;const A=ASP.find(x=>x[0]==a);
 runtime.S.jobs['i:'+a]=stagedJob(a,20+Math.round(runtime.S.q[a])*10,A[1]);R();hud()}

export { configureStage, approveStage, stagedJob, currentStage, migrateStages, need, missing, planCost, pay, avgQ, prodDone, hire, beginProd, toPost, setMk, setLaunch, launchGame, improve, invSet };
