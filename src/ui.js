import { C, ASP, ASPECT_STAGES, GACHA_STAGES, ROLE, RD, INV, MK, RO, PHASES, MON, GENRES, LOGOS, UPDATE_TYPES, COLS } from './config.js';
import { runtime, wk } from './state.js';
import { $, n, esc, cl, $f } from './utils.js';
import { currentStage, need, missing, planCost, pay, prodDone, hire, beginProd, toPost, setMk, setLaunch, improve, invSet, launchRosterReady } from './development.js';
import { frameworkCard, addItem, commission, rosterDetails, delItem } from './roster.js';
import { gachaCard, schedBan, cancelBan } from './gacha.js';
import { news, post, work, social, live, week, setSpeed, commissionUpdate } from './simulation.js';
import { save, dataModal } from './storage.js';
import { stageCatalog, designImpact } from './design.js';
import { designImpactCard, stageDesignSummary } from './design-ui.js';
import { rosterCatalog, rosterProgress, rosterImpact } from './roster-production.js';
import { rosterCard, rosterStageSummary } from './roster-production-ui.js';
import { stageEditStatus } from './stage-edit.js';

function stageView(job, key) {
  if (!Array.isArray(job.stages)) return '';
  const jobKey = key.replace(/^aspect:/, 'a:').replace(/^improve:/, 'i:').replace(/^update:/, 'u:');
  let end = 0;
  return '<div class="stage-list">' + job.stages.map((stage, index) => {
    const start = end;
    end += stage.need;
    const progress = cl((job.prog - start) / stage.need * 100);
    const edit = stageEditStatus(job, index);
    const done = edit.complete;
    const active = edit.active;
    const roster = jobKey.startsWith('r:');
    const catalog = roster ? rosterCatalog(job, index) : stageCatalog(jobKey, job, index);
    const needsDesign = !!catalog && !stage.approved;
    const status = done ? 'Complete · locked' : active ? (needsDesign ? 'Awaiting design' :
      runtime.S.st[stage.role] ? 'In progress' : 'Blocked: hire ' + ROLE[stage.role]) : 'Queued';
    return '<div class="stage-row ' + (done ? 'stage-done' : active ? 'stage-active' : '') + '">' +
      '<span class="stage-number">' + (done ? '✓' : index + 1) + '</span><div><b>' + esc(stage.name) + '</b>' +
      '<small>' + ROLE[stage.role] + ' · ' + status + '</small>' + bars(progress, 100, key + ':' + index) +
      (stage.choice ? '<small>' + esc(stage.choice) + '</small>' +
        (roster ? rosterStageSummary(stage, job, index) : stageDesignSummary(stage)) : '') +
      (edit.editable && catalog ? '<button class="bt" onclick="' +
        (roster ? 'configureRosterStage(' + job.itemId + ',' + index + ')' : 'configureStage(\'' + jobKey + '\',' + index + ')') +
        '">' + (stage.approved ? 'Reconfigure stage' : 'Configure design') + '</button>' : '') +
      '</div><span>' + Math.floor(done ? 100 : progress) + '%</span></div>';
  }).join('') + '</div>';
}
function modal(title, body, buttons, className = '') {
  runtime.MB = buttons.map(item => item[1]);
  runtime.modalOpen = true;
  $('#md').hidden = false;
  $('#md').innerHTML = '<div class="' + esc(className) + '" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
    '<h2 id="modal-title" style="margin-top:0">' + title + '</h2><div>' + body + '</div><p class="modal-actions">' +
    buttons.map((item, index) => '<button class="bt" onclick="mc(' + index + ')">' + item[0] + '</button>').join('') + '</p></div>';
}
function mc(index) {
  const callback = runtime.MB[index];
  if (typeof callback !== 'function') return;
  mclose();
  if (callback() === false) {
    runtime.modalOpen = true;
    $('#md').hidden = false;
  }
}
function mclose(){runtime.modalOpen=false;$('#md').hidden=true}
function setup(){modal('Create your game','<p>Name <input id="gn" maxlength="22" value="Starfall Chronicles"></p><p>Logo<br>'+LOGOS.map((l,i)=>'<label class="opt"><input type="radio" name="lg" value="'+l+'" '+(i?'':'checked')+'><span>'+l+'</span></label>').join('')+'</p><p>Brand color<br>'+COLS.map((c,i)=>'<label class="opt"><input type="radio" name="cl" value="'+c+'" '+(i?'':'checked')+'><span style="background:'+c+'">&nbsp;&nbsp;&nbsp;</span></label>').join('')+'</p><p>Genre <select id="gg">'+GENRES.map(g=>'<option>'+g+'</option>').join('')+'</select></p><p>Monetization <select id="gm">'+MON.map((m,i)=>'<option value="'+i+'" '+(i==1?'selected':'')+'>'+m[0]+': '+m[3]+'</option>').join('')+'</select></p>',
 [['Create game',()=>{const nme=($('#gn').value||'').replace(/[<>&"]/g,'').trim()||'Untitled Game';
  runtime.S.g={n:nme,logo:$('input[name=lg]:checked').value,col:$('input[name=cl]:checked').value,genre:$('#gg').value,mon:+$('#gm').value};
  news('🎮 '+nme+' ('+runtime.S.g.genre+') enters pre-production.');R();hud()}],['Cancel',()=>{}]])}
function feedModal(){const impact=designImpact(runtime.S),live=runtime.S.ph==3,sat=runtime.S.sat|0,cr=.005*Math.max(.4,1+(55-runtime.S.sat)/50);
 const rec=ASP.map(a=>{const v=(runtime.S.q[a[0]]||0)*20,c=runtime.S.cmp[a[0]];return'<div>'+a[2]+' '+a[1]+': '+(runtime.S.q[a[0]]!=null&&(live||runtime.S.ph>1)?(v|0)+'%':'not built yet')+(c?' · '+c+' complaints':'')+'<div class="bar"><i style="width:'+v+'%;background:'+(v<50?'var(--bad)':v<70?'var(--g)':'var(--ok)')+'"></i></div></div>'}).join('');
 const M=live?[['Players',n(runtime.S.mau)],['Daily active',n(runtime.S.mau*.35)],['Satisfaction',sat+'%'],['Design satisfaction',(impact.satisfaction>=0?'+':'')+impact.satisfaction+' pts'],['Banner sales modifier',(impact.sales>=0?'+':'')+impact.sales+'%'],['Banner revenue today',$f(runtime.S.bannerRevenue||0)],['Sentiment',sat>=70?'Mostly positive':sat>=45?'Mixed':'Mostly negative'],['30-day retention',((1-cr)**30*100|0)+'%'],['Revenue last week',$f(runtime.S.lr)],['Costs last week',$f(runtime.S.lc)],['Profit last week',$f(runtime.S.lr-runtime.S.lc)]]:[['Phase',PHASES[runtime.S.ph]],['Pre-launch hype',runtime.S.mk!=null?MK[runtime.S.mk][0]:'none yet']];
 modal('📱 Social feed and player reception',(live?'':'<p class="mu">Metrics appear after launch.</p>')+'<div class="m">'+M.map(x=>'<div><span class="mu">'+x[0]+'</span><b>'+x[1]+'</b></div>').join('')+'</div><h3>Reception by aspect</h3>'+rec+'<h3>Posts</h3>'+runtime.S.posts.slice(0,25).map(p=>'<p class="f '+(p.sys?'sys':'')+'">'+(p.sys?'📢 ':p.s>0?'🟢 ':p.s<0?'🔴 ':'')+p.t+'</p>').join(''),[['Close',()=>{}]])}
function hint(){const ms=missing();let t;
 const waiting=Object.entries(runtime.S.jobs).filter(([key,job])=>{const active=job.stages?currentStage(job):null;return active&&(key.startsWith('r:')?rosterCatalog(job,active.index):stageCatalog(key,job,active.index))&&!active.stage.approved;}).length;
 if(runtime.S.ph==0)t=ms.length?'Hire at least: '+ms.map(r=>ROLE[r]).join(', ')+'. Without them the game cannot be made.':!invSet()?'Choose an investment level for every aspect of your game.':runtime.S.cash<planCost()?'You cannot afford this plan. Lower an investment.':'Plan complete. Press Begin production.';
 else if(runtime.S.ph==1)t=!runtime.S.items.length?'The Roster is now unlocked. Open Roster and choose which characters and weapons to design.':prodDone()?'Production is finished. Move to post-production.':runtime.speed==0?'Press 1x, 3x or 10x so your team can work. Hire more staff to go faster.':'Your team is building the game. Hire more staff to go faster.';
 else if(runtime.S.ph==2)t=!launchRosterReady()?'Complete at least one roster member before launch. Open Roster to commission and configure a replacement.':!runtime.S.qa?'Wait for QA to finish (Engineers).':runtime.S.mk==null?'Choose pre-launch marketing.':!runtime.S.lw?'Set a launch date. You can also schedule banners now in Banners.':'Launching in week '+runtime.S.lw+'. Schedule banners in the meantime.';
 else{const w=ASP.map(a=>[a,(runtime.S.q[a[0]]||0)]).sort((x,y)=>x[1]-y[1])[0];t=w[1]<3?'Players complain about '+w[0][1]+'. Improve it in Development.':runtime.S.bans.some(b=>b.s+b.w>wk())?'Keep players happy and watch your cash.':'No banner is scheduled. Open Banners to plan one.'}
 if(waiting&&runtime.S.ph>=1)t='Configure '+waiting+' waiting development stage'+(waiting===1?'':'s')+' to continue. Each choice affects workload, satisfaction and banner sales.';
 return'💡 '+t}
function hud(){const g=runtime.S.g;if(!g){$('#top').innerHTML='';$('#hint').innerHTML='';return}
 const T=[['💰','Cash',$f(runtime.S.cash)],['🚧','Phase',PHASES[runtime.S.ph]],['👥','Players',runtime.S.ph==3?n(runtime.S.mau):'-'],['😊','Satisfaction',runtime.S.ph==3?(runtime.S.sat|0)+'%':'-'],['📅','Date','Week '+wk()+', day '+(runtime.S.d%7+1)]];
 $('#top').innerHTML='<div class="brand"><i>'+g.logo+'</i>'+g.n+'</div>'+T.map(t=>'<div class="st"><span>'+t[0]+' '+t[1]+'</span><b>'+t[2]+'</b></div>').join('')+
 '<div style="margin-left:auto">'+['⏸','1x','3x','10x'].map((l,i)=>'<button class="bt '+(runtime.speed==i?'on':'')+'" onclick="setSpeed('+i+')">'+l+'</button>').join('')+'</div>';
 $('#hint').innerHTML=hint();const bannerRevenue=$('#banner-revenue-today');if(bannerRevenue)bannerRevenue.textContent=$f(runtime.S.bannerRevenue||0)}
const chk=(ok,t)=>'<div>'+(ok?'✅':'⬜')+' '+t+'</div>';
const bars=(p,m,key='')=>'<div class="bar"'+(key?' data-progress="'+esc(key)+'"':'')+' role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(m?cl(p/m*100):0)+'"><i style="width:'+(m?cl(p/m*100):0)+'%"></i></div>';
function rosterTotals() {
  return runtime.S.items.reduce((total, item) => {
    const progress = rosterProgress(runtime.S, item);
    total.need += progress.need;
    total.prog += progress.prog;
    return total;
  }, { need: 0, prog: 0 });
}
function phaseProgress(index) {
  if (index < 3 && index < runtime.S.ph) return 100;
  if (index > runtime.S.ph) return 0;
  if (index === 0) return 100 * [!missing().length, invSet(), runtime.S.cash >= planCost()].filter(Boolean).length / 3;
  if (index === 1) {
    let total = 0, done = 0;
    for (const [aspect] of ASP) {
      const key = 'a:' + aspect, job = runtime.S.jobs[key], base = INV[runtime.S.inv[aspect] || 0][2];
      const completedNeed = ASPECT_STAGES[aspect].reduce((sum, stage, i) =>
        sum + (runtime.S.designChoices?.[key + ':' + i]?.need ?? base * stage[2] / 100), 0);
      total += job?.need ?? completedNeed;
      done += job?.prog ?? (runtime.S.q[aspect] != null ? completedNeed : 0);
    }
    const gacha = runtime.S.jobs.gacha;
    const gachaNeed = gacha?.need ?? GACHA_STAGES.reduce((sum, stage, i) =>
      sum + (runtime.S.designChoices?.['gacha:' + i]?.need ?? 30 * stage[2] / 100), 0);
    total += gachaNeed;
    done += gacha?.prog ?? (runtime.S.gacha ? gachaNeed : 0);
    const roster = rosterTotals();
    total += roster.need;
    done += roster.prog;
    return Math.min(prodDone() ? 100 : 99, total ? 100 * done / total : 0);
  }
  if (index === 2) {
    const qa = runtime.S.jobs.qa;
    return (runtime.S.qa ? 40 : qa ? 40 * cl(qa.prog / qa.need * 100) / 100 : 0) +
      (launchRosterReady() ? 20 : 0) + (runtime.S.mk != null ? 20 : 0) + (runtime.S.lw ? 20 : 0);
  }
  return 100;
}
function stepper(){return '<div class="lifecycle">'+PHASES.map((p,i)=>{const v=phaseProgress(i),active=i===runtime.S.ph,done=i<runtime.S.ph,live=i===3&&active;return '<div class="life-stage '+(done?'life-done':active?'life-active':'')+'"><div class="life-title"><b>'+(done?'✓ ':live?'● ':'')+p+'</b><span>'+(live?'Ongoing':Math.floor(v)+'%')+'</span></div>'+bars(v,100,'phase:'+i)+'<small>'+(done?'Completed':live?'Continuous development':active?(v>=100?'Ready':'In progress'):'Upcoming')+'</small></div>'}).join('')+'</div>'+(runtime.S.ph>=1?designImpactCard():'')+(runtime.S.ph===3?liveCycle():'');}
function liveCycle(){const jobs=Object.entries(runtime.S.jobs).filter(([k,j])=>(k.startsWith('i:')||k.startsWith('u:')||k.startsWith('r:'))&&j.prog<j.need);const total=jobs.reduce((n,[k,j])=>n+j.need,0),done=jobs.reduce((n,[k,j])=>n+j.prog,0);return '<div class="live-cycle"><b>Live-service cycle</b><div class="live-loop"><span>Feedback</span><span>Planning</span><span>Development</span><span>Release</span></div><div class="life-title"><span>Active content workload · '+jobs.length+' jobs</span><b>'+(total?Math.floor(100*done/total)+'%':'Idle')+'</b></div>'+bars(done,total,'live:workload')+'<small>Updates, individual roster pipelines and aspect improvements continue after launch.</small></div>';}

function team(){const nd=need();return'<div class="c"><h3>'+(runtime.S.ph?'':'1. ')+'Team ('+$f(pay())+'/week)</h3>'+Object.keys(ROLE).map(r=>'<p><button class="bt" onclick="hire(\''+r+'\',-1)">−</button> <b>'+ROLE[r]+': '+runtime.S.st[r]+'</b> <button class="bt" onclick="hire(\''+r+'\',1)" '+(runtime.S.cash<C.fee||runtime.S.st[r]>=C.maxRole?'disabled':'')+'>+ Hire '+$f(C.fee)+'</button><br><span class="mu">'+(nd[r]?'Required. ':'')+'Works on '+RD[r]+'.</span></p>').join('')+'</div>'}
function invCard(){return'<div class="c"><h3>2. Investment plan</h3><p class="mu">Higher investment gives better quality but costs more and takes longer. Weak aspects draw complaints later, and you can improve them after launch.</p>'+ASP.map(a=>'<div><b>'+a[2]+' '+a[1]+'</b> <span class="mu">('+ROLE[a[3]]+')</span><br>'+INV.map((v,i)=>'<button class="bt '+(runtime.S.inv[a[0]]===i?'on':'')+'" onclick="runtime.S.inv[\''+a[0]+'\']='+i+';R();hud()">'+v[0]+(v[1]?' '+$f(v[1]):'')+'</button>').join('')+'</div>').join('')+'<p>Total: <b>'+$f(planCost())+'</b></p></div>'}
function rosterCtl(){return Object.keys(RO).map(t=>{const o=RO[t],c=runtime.S.items.filter(i=>i.t==t).length;return'<p><button class="bt" onclick="delItem(\''+t+'\')" '+(runtime.S.ph||!c?'disabled':'')+'>−</button> <b>'+o[0]+': '+c+'</b> <button class="bt" onclick="addItem(\''+t+'\')" '+(runtime.S.cash<o[2]?'disabled':'')+'>+ '+$f(o[2])+'</button> <span class="mu">'+o[3]+' work points each</span></p>'}).join('')}
function liveWorkspace(){const us=runtime.S.updates||[];return '<div class="c"><h3>Content updates</h3><p class="mu">Commission updates alongside roster and aspect improvements. All tasks share weekly staff capacity. Completed updates release automatically and boost satisfaction and acquisition.</p>'+Object.entries(UPDATE_TYPES).map(([k,u])=>'<button class="bt" onclick="commissionUpdate(\''+k+'\')" '+(runtime.S.cash<u.cost?'disabled':'')+'>'+u.name+' · '+$f(u.cost)+'</button>').join('')+us.slice().reverse().map(u=>{const j=runtime.S.jobs['u:'+u.id];return '<div class="aspect-block"><b>'+esc(u.name)+'</b> · '+(u.done?'Released week '+u.completed:'In development')+(j?bars(j.prog,j.need,'update:'+u.id)+stageView(j,'update:'+u.id):'')+'</div>'}).join('')+'</div>';}
function aspects(){return gachaCard()+'<div class="c"><h3>Game aspects</h3>'+ASP.map(a=>{const k=a[0],j=runtime.S.jobs['a:'+k],ij=runtime.S.jobs['i:'+k],q=runtime.S.q[k];let b;
 if(j)b='In development: '+j.prog.toFixed(0)+' / '+j.need+' pts'+bars(j.prog,j.need,'aspect:'+k)+stageView(j,'aspect:'+k);
 else if(q!=null){const v=q*20,c=12e3*(1+Math.floor(q));b='Quality '+q.toFixed(1)+'/5'+(runtime.S.ph==3?' · reception '+(v|0)+'%':'')+'<div class="bar"><i style="width:'+v+'%;background:'+(v<50?'var(--bad)':v<70?'var(--g)':'var(--ok)')+'"></i></div>'+(ij?'Improving: '+ij.prog.toFixed(0)+' / '+ij.need+' pts'+bars(ij.prog,ij.need,'improve:'+k)+stageView(ij,'improve:'+k):runtime.S.ph==3&&q<5?'<button class="bt" onclick="improve(\''+k+'\')" '+(runtime.S.cash<c?'disabled':'')+'>Improve ('+$f(c)+')</button>':'')}
 else b='<span class="mu">Not started</span>';
 return'<div class="aspect-block"><b>'+a[2]+' '+a[1]+'</b> <span class="mu">invested: '+(runtime.S.inv[k]!=null?INV[runtime.S.inv[k]][0]:'-')+'</span><br>'+b+'</div>'}).join('')+'</div>'}
const V={
dev(){
 if(runtime.S.ph==0){const ok1=!missing().length,ok2=invSet(),ok4=runtime.S.cash>=planCost();
  return stepper()+'<div class="c"><h3>Pre-production checklist</h3>'+chk(ok1,'1. Hire the core team')+chk(ok2,'2. Choose an investment for every aspect')+chk(ok4,'Cash covers the plan ('+$f(planCost())+')')+'<p class="mu">The Roster unlocks when production begins. Banners unlock in post-production.</p><button class="bt on" onclick="beginProd()" '+(ok1&&ok2&&ok4?'':'disabled')+'>Begin production</button></div>'+team()+invCard()}
 if(runtime.S.ph==1){const j=rosterTotals();return stepper()+'<div class="c"><h3>Production</h3><p class="mu">Specialists split weekly capacity across approved stages. Configure each item’s next stage in Roster.</p>'+(runtime.S.items.length?'Roster: '+j.prog.toFixed(1)+' / '+Number(j.need.toFixed(2))+' pts ('+runtime.S.items.filter(i=>i.done).length+' of '+runtime.S.items.length+' ready)'+bars(j.prog,j.need,'roster:total'):'<p class="bad">No roster yet. Open the Roster tab and commission characters or weapons.</p>')+'<button class="bt" onclick="runtime.tab=\'ros\';R()">Open roster production</button> <button class="bt on" onclick="toPost()" '+(prodDone()?'':'disabled')+'>Move to post-production</button></div>'+aspects()+team()}
 if(runtime.S.ph==2){const q=runtime.S.jobs.qa;return stepper()+'<div class="c"><h3>Post-production</h3>'+chk(runtime.S.qa,'QA and polish ('+(q?q.prog.toFixed(0)+' / '+q.need:'done')+' pts)')+(q&&!runtime.S.qa?bars(q.prog,q.need)+stageView(q,'qa'):'')+chk(launchRosterReady(),'At least one completed roster member')+chk(runtime.S.mk!=null,'Pre-launch marketing')+chk(!!runtime.S.lw,'Launch date'+(runtime.S.lw?': week '+runtime.S.lw:''))+'<p class="mu">The game launches on the chosen week once QA and marketing are done and at least one roster member is complete. Resetting the framework requires a replacement roster member before launch. Banners are unlocked: schedule them in Banners.</p></div>'+
  '<div class="c"><h3>Pre-launch marketing</h3>'+(runtime.S.mk==null?MK.map((m,i)=>'<button class="bt" onclick="setMk('+i+')" '+(runtime.S.cash<m[1]?'disabled':'')+'>'+m[0]+(m[1]?' '+$f(m[1]):'')+'</button>').join('')+'<p class="mu">More marketing means more players on launch day.</p>':'<b>'+MK[runtime.S.mk][0]+'</b>')+'</div>'+
  '<div class="c"><h3>Launch date</h3><p>Week <input id="launch-week" type="number" min="'+(wk()+1)+'" value="'+(runtime.S.ui.lw||runtime.S.lw||wk()+4)+'" style="width:80px" onchange="runtime.S.ui.lw=+this.value"> <button class="bt on" onclick="setLaunch()">'+(runtime.S.lw?'Change date':'Set date')+'</button></p><p class="mu">Now: week '+wk()+'. Pick a week after this one.</p></div>'+aspects()+team()}
 return stepper()+'<div class="c"><h3>Live operations</h3><p class="mu">Check the social feed for reception, then improve weak aspects.</p><div class="m"><div><span class="mu">Players</span><b>'+n(runtime.S.mau)+'</b></div><div><span class="mu">Satisfaction</span><b>'+(runtime.S.sat|0)+'%</b></div><div><span class="mu">Last week revenue</span><b>'+$f(runtime.S.lr)+'</b></div><div><span class="mu">Last week costs</span><b>'+$f(runtime.S.lc)+'</b></div></div></div>'+liveWorkspace()+aspects()+team()},
ros(){if(runtime.S.ph<1)return frameworkCard()+'<div class="c"><h3>🔒 Roster is locked</h3><p>The roster unlocks when you press Begin production. Finish your team and investment plan first.</p></div>';const it=runtime.S.items;return frameworkCard()+'<div class="c"><h3>Roster ('+it.filter(i=>i.done).length+' ready, '+it.length+' planned)</h3><p class="mu">Characters have eight stages; weapons have six. Each stage needs an approved approach and its specialist before work begins.</p>'+(it.length?'<div class="g roster-grid">'+it.map(rosterCard).join('')+'</div>':'<p class="mu">Your roster is empty. Commission characters and weapons below.</p>')+'</div><div class="c"><h3>Commission more</h3>'+rosterCtl()+'</div>'},
ban() {
  if (runtime.S.ph < 2) return '<div class="c"><h3>🔒 Banners are locked</h3><p>Banners unlock in post-production. Finish planning and production first.</p></div>';
  const done = runtime.S.items.filter(item => item.done && item.r >= 4);
  const minimum = runtime.S.ph === 3 ? wk() : runtime.S.lw;
  const rows = [...runtime.S.bans].sort((a, b) => a.s - b.s).map(banner => {
    const item = runtime.S.items.find(item => item.id === banner.item);
    if (!item) return '';
    const status = runtime.S.ph < 3 || wk() < banner.s ? 'Scheduled' : wk() < banner.s + banner.w ? 'Live' : 'Ended';
    const quality = rosterImpact(item);
    const signed = value => (value > 0 ? '+' : '') + value;
    const reception = status === 'Live' && Number.isFinite(banner.startedDay)
      ? Math.max(0, 7 - (runtime.S.d - banner.startedDay)) : null;
    return '<p>' + item.e + ' <b>' + esc(item.n) + '</b> · week ' + banner.s + ' to ' + (banner.s + banner.w - 1) +
      ' · ' + banner.rate + '% · <span class="mu">' + status + '</span> ' +
      (status === 'Scheduled' ? '<button class="bt" onclick="cancelBan(' + banner.id + ')">Cancel</button>' : '') +
      '<br><small class="mu">Item quality: ' + signed(quality.sales) + '% paid sales · ' + signed(quality.satisfaction) +
      ' reception pts' + (reception === null ? ' after seven live banner days' : reception ?
        ' · feedback in ' + reception + ' day' + (reception === 1 ? '' : 's') : ' · feedback active') +
      '.</small> <button class="bt" onclick="rosterDetails(' + item.id + ')">Quality report</button></p>';
  }).join('');
  const rate = runtime.S.gacha?.rate ?? .8;
  const form = !minimum ? '<p class="mu">Set a launch date in Development first. Banners start on or after launch.</p>' :
    !done.length ? '<p class="mu">Finish designing a character or weapon first.</p>' :
    '<p>Featured <select id="bi">' + done.map(item => { const sales = rosterImpact(item).sales; return '<option value="' + item.id + '">' + item.e + ' ' + esc(item.n) + ' (' + item.r + '★ · ' + (sales > 0 ? '+' : '') + sales + '% item sales)</option>'; }).join('') +
    '</select></p><p>Start week <input id="bs" type="number" min="' + minimum + '" value="' + (runtime.S.ui.bs >= minimum ? runtime.S.ui.bs : minimum) +
    '" style="width:80px"> Duration <select id="bw"><option>1</option><option>2</option><option selected>3</option><option>4</option></select> weeks</p>' +
    '<p>5★ rate: <b>' + rate + '%</b><br><span class="mu">Uses the rate approved in your gacha system. Completed development choices modify paid banner sales separately. The featured item’s released quality adds its own sales multiplier. Combat and polish feedback begins after seven live days while its banner remains active.</span></p>' +
    '<button class="bt on" onclick="schedBan()">Schedule banner</button>' + (runtime.S.ui.err ? '<p class="bad">' + esc(runtime.S.ui.err) + '</p>' : '');
  return designImpactCard() + '<div class="c"><h3>Schedule a banner (' + $f(C.bannerCost) + ')</h3>' + form +
    '</div><div class="c"><h3>Banner calendar</h3>' + (rows || '<span class="mu">No banners yet.</span>') + '</div>';
}
};

const TABS={dev:'🛠 Development',ros:'🧑‍🎤 Roster',ban:'🎟 Banners'};
function splash(){return'<div id="splash"><h1>Gacha Tycoon</h1><p>v0.8.12 · Configuration and rework</p><p>Plan, build, launch and run your own gacha game.</p><button class="big" onclick="setup()">MAKE A GAME</button></div>'}
function R(){
 const previous=new Map([...document.querySelectorAll('#main [data-progress]')].map(e=>[e.dataset.progress,e.querySelector('i')?.getBoundingClientRect().width/(e.getBoundingClientRect().width||1)*100]));
 save();
 $('#side').hidden=!runtime.S.g;$('#wrap').style.gridTemplateColumns=runtime.S.g?'':'1fr';
 if(!runtime.S.g){$('#nav').innerHTML=Object.keys(TABS).map(k=>'<button class="bt '+(runtime.tab==k?'on':'')+'" onclick="runtime.tab=\''+k+'\';R()">'+TABS[k]+' 🔒</button>').join('');$('#main').innerHTML=(runtime.tab=='dev'?'':'<div class="c"><h3>🔒 '+TABS[runtime.tab]+' is locked</h3><p>Make a game first. Pre-production starts after you create your game, and the roster is planned there.</p></div>')+splash();return}
 document.documentElement.style.setProperty('--brand',runtime.S.g.col);
 $('#nav').innerHTML=Object.keys(TABS).map(k=>'<button class="bt '+(runtime.tab==k?'on':'')+'" onclick="runtime.tab=\''+k+'\';R()">'+TABS[k]+(k=='ban'&&runtime.S.ph<2||k=='ros'&&runtime.S.ph<1?' 🔒':'')+'</button>').join('')+'<button class="bt" onclick="dataModal()">💾 Data</button>';
 $('#feed').innerHTML='<h3>Social feed</h3><button class="bt on" onclick="feedModal()">⤢ Expand: metrics and reception</button><div style="margin-top:8px">'+runtime.S.posts.slice(0,6).map(p=>'<p class="'+(p.sys?'sys':'')+'">'+(p.sys?'📢 ':p.s>0?'🟢 ':p.s<0?'🔴 ':'')+p.t+'</p>').join('')+'</div>';
 $('#main').innerHTML=V[runtime.tab]();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.querySelectorAll('#main [data-progress]').forEach(e=>{const fill=e.querySelector('i'),target=fill.style.width,old=previous.get(e.dataset.progress);if(Number.isFinite(old)&&Math.abs(old-parseFloat(target))>.01){fill.style.width=old+'%';fill.getBoundingClientRect();fill.style.width=target;}});
}

export { stageView, modal, mc, mclose, setup, feedModal, hint, hud, chk, bars, phaseProgress, stepper, liveCycle, team, invCard, rosterCtl, liveWorkspace, aspects, V, TABS, splash, R };
