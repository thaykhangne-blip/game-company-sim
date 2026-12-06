import { C, ASP, INV, MON, BAD, GOOD, NM, UPDATE_TYPES, LIVE_FEATURES } from './config.js';
import { runtime, rnd, pick, wk, init } from './state.js';
import { esc, cl } from './utils.js';
import { currentStage, migrateStages, pay, avgQ, launchGame, launchRosterReady } from './development.js';
import { stageCatalog, releaseDesigns, designImpact } from './design.js';
import { rosterCatalog, completeRosterJob, migrateRosterState, rosterImpact } from './roster-production.js';
import { canDevelopLive, requiredResearch, RESEARCH } from './research.js';
import { recordRelease, recordPlayerReview } from './releases.js';
import { save } from './storage.js';
import { modal, hud, R } from './ui.js';

function news(t){runtime.S.posts.unshift({t,s:0,sys:1});runtime.S.posts=runtime.S.posts.slice(0,60)}
function post(t,s,a){runtime.S.posts.unshift({t:'"'+t+'" - @'+pick(NM),s,a});runtime.S.posts=runtime.S.posts.slice(0,60)}
function work() {
  if (runtime.S.ph < 1) return;
  migrateStages();
  if (runtime.S.rosterVersion !== 1 || runtime.S.jobs.roster) migrateRosterState(runtime.S);
  const active = Object.fromEntries(Object.entries(runtime.S.jobs).map(([key, job]) =>
    [key, job.stages ? currentStage(job) : null]));
  for (const role of ['des', 'art', 'eng', 'cm']) {
    const staff = runtime.S.st[role];
    if (!staff) continue;
    const eligible = Object.keys(runtime.S.jobs).filter(key => {
      const job = runtime.S.jobs[key];
      if (job.prog >= job.need) return false;
      if (key === 'qa' && runtime.S.ph < 2) return false;
      if ((key.startsWith('i:') || key.startsWith('u:')) && runtime.S.ph !== 3) return false;
      if (!job.stages) return job.roles.includes(role);
      const current = active[key];
      if (!current || current.stage.role !== role) return false;
      const index = current.index ?? job.stages.indexOf(current.stage);
      if (key.startsWith('r:')) return !!rosterCatalog(job, index) && current.stage.approved;
      return !stageCatalog(key, job, index) || current.stage.approved;
    });
    for (const key of eligible) {
      const job = runtime.S.jobs[key];
      const cap = active[key]?.end ?? job.need;
      job.prog = Math.min(cap, job.prog + staff * C.pts / eligible.length);
      if (job.need - job.prog < 1e-8) job.prog = job.need;
    }
  }
  for (const key of Object.keys(runtime.S.jobs)) {
    const job = runtime.S.jobs[key];
    if (job.prog < job.need) continue;
    if (key.startsWith('r:')) {
      const item = completeRosterJob(runtime.S, key, rnd());
      if (item) {
        news('✔ Finished ' + item.e + ' ' + esc(item.n) + ' (' + item.r + '★ ' +
          (item.t[1] === 'w' ? 'weapon' : 'character') + '). Production quality is ready to review in Development → Roster.');
        if (runtime.S.ph === 3) recordRelease(runtime.S, { key: 'roster:' + item.id,
          type: item.t[1] === 'w' ? 'weapon' : 'character', name: item.n, itemId: item.id,
          notes: [item.r + '★ ' + (item.t[1] === 'w' ? 'weapon' : 'character') + ' released.',
            [item.role, item.type].filter(Boolean).join(' · '), item.lore || 'Individual production pipeline completed.'] });
      }
      continue;
    }
    // Choices reach players only when the whole aspect, system or update ships.
    if (key !== 'qa' || !runtime.S.qa) releaseDesigns(runtime.S, key, job);
    if (key.startsWith('a:')) {
      const aspect = key.slice(2);
      runtime.S.q[aspect] = INV[runtime.S.inv[aspect]][3];
      news('✔ ' + job.lb + ' development finished.');
      delete runtime.S.jobs[key];
    } else if (key.startsWith('i:')) {
      const aspect = key.slice(2);
      runtime.S.q[aspect] = Math.min(5, runtime.S.q[aspect] + 1);
      news('⬆ ' + job.lb + ' improved to ' + runtime.S.q[aspect].toFixed(1) + '.');
      job.releaseKey ??= 'improvement:' + aspect + ':legacy:' + runtime.S.d;
      recordRelease(runtime.S, { key: job.releaseKey, type: 'improvement', name: job.lb + ' improvement',
        notes: ['Quality improved to ' + runtime.S.q[aspect].toFixed(1) + ' / 5.',
          ...job.stages.map(stage => stage.name + ': ' + (stage.choice || 'Completed'))] });
      delete runtime.S.jobs[key];
    } else if (key === 'gacha') {
      delete runtime.S.jobs[key];
      news('Gacha system development complete.');
    } else if (key.startsWith('u:')) {
      const update = runtime.S.updates?.find(item => item.id === +key.slice(2));
      if (update && !update.done) {
        update.done = true;
        update.completed = wk();
        update.production = { need: job.need, stages: JSON.parse(JSON.stringify(job.stages)) };
        runtime.S.sat = cl(runtime.S.sat + update.bonus);
        runtime.S.updateBoost = Math.max(runtime.S.updateBoost || 0, update.bonus);
        recordRelease(runtime.S, { key: 'update:' + update.id, type: update.type, name: update.name,
          notes: [update.description || UPDATE_TYPES[update.type]?.name || 'Live update released.',
            ...job.stages.map(stage => stage.name + ': ' + (stage.choice || 'Completed'))] });
        news('Update released: ' + esc(update.name));
      }
      delete runtime.S.jobs[key];
    } else if (key === 'qa' && !runtime.S.qa) {
      runtime.S.qa = 1;
      news('✔ QA and polish finished.');
    }
  }
}
function social(){
 if(runtime.S.ph==2&&runtime.S.mk>0)post('so hyped for '+runtime.S.g.n+', wishlisted!',1);
 if(runtime.S.ph<3)return;
 const rec=ASP.map(a=>[a[0],(runtime.S.q[a[0]]||0)*20]).sort((x,y)=>x[1]-y[1]);
 rec.slice(0,2).forEach(r=>{if(r[1]<65){runtime.S.cmp[r[0]]=(runtime.S.cmp[r[0]]||0)+Math.round(runtime.S.mau/400*(65-r[1])/65)+1;post(BAD[r[0]],-1,r[0])}});
 const b=rec[rec.length-1];if(b[1]>=70)post(GOOD[b[0]],1,b[0]);
 const ab=runtime.S.bans.find(x=>x.id==runtime.S.act);
 if(ab){
  post(ab.rate<.6?'these banner rates are brutal':'fair rates on this banner, thank you',ab.rate<.6?-1:1);
  const item=runtime.S.items.find(item=>item.id===ab.item),impact=rosterImpact(item);
  if(Number.isFinite(ab.startedDay)&&runtime.S.d-ab.startedDay>=7&&Math.abs(impact.satisfaction)>=1)
   post(esc(item.n)+(impact.satisfaction>0?' feels well balanced and polished':' needs more combat tuning and polish'),impact.satisfaction>0?1:-1,'roster');
 }
 recordPlayerReview(runtime.S);
}
function live() {
  const banner = runtime.S.bans.find(banner => wk() >= banner.s && wk() < banner.s + banner.w &&
    runtime.S.items.some(item => item.id === banner.item && item.done));
  const featured = banner ? runtime.S.items.find(item => item.id === banner.item) : null;
  if (banner && runtime.S.act !== banner.id) {
    runtime.S.act = banner.id;
    runtime.S.hype = 25 + featured.pw * .8;
    news('🎟 Banner live: ' + featured.e + ' ' + esc(featured.n) + ' (' + banner.rate + '% 5★ rate).');
  }
  if (banner && !Number.isFinite(banner.startedDay)) banner.startedDay = runtime.S.d;
  if (!banner) { runtime.S.act = 0; runtime.S.hype = 0; }
  runtime.S.updateBoost = (runtime.S.updateBoost || 0) * .96;
  const monetization = MON[runtime.S.g.mon];
  const impact = designImpact(runtime.S);
  const roster = rosterImpact(featured);
  const reception = banner && runtime.S.d - banner.startedDay >= 7 ? roster.satisfaction : 0;
  const paidAccess = runtime.S.gacha?.access === 'Earned only' ? 0
    : runtime.S.gacha?.access === 'Tickets only' ? .65 : 1;
  const bannerDemand = banner ? runtime.S.hype / 40 * (.4 / banner.rate + .4) * paidAccess : 0;
  const baseRevenue = runtime.S.mau * .15 * monetization[1] * (.6 + runtime.S.sat / 125);
  // The sales modifier affects paid banner demand, not baseline daily revenue.
  runtime.S.bannerRevenue = baseRevenue * bannerDemand * impact.multiplier * roster.multiplier;
  const revenue = baseRevenue + runtime.S.bannerRevenue;
  runtime.S.drev = revenue;
  runtime.S.cash += revenue;
  runtime.S.wr += revenue;
  runtime.S.hype *= .97;
  const organic = (1 + (runtime.S.updateBoost || 0) / 20) * runtime.S.mau * .003 *
    (runtime.S.sat / 50) + 15 + (banner ? runtime.S.hype * runtime.S.mau * .00012 : 0);
  const churn = runtime.S.mau * .005 * Math.max(.4, 1 + (55 - runtime.S.sat) / 50);
  runtime.S.mau = Math.max(0, runtime.S.mau + organic - churn);
  const targetSatisfaction = cl(avgQ() * 20 - monetization[2] + impact.satisfaction +
    (banner ? 4 : 0) - (banner && banner.rate < .6 ? 3 : 0) + reception);
  runtime.S.sat += (targetSatisfaction - runtime.S.sat) * .05;
}
function week(){const k=pay();runtime.S.cash-=k;runtime.S.lc=k;runtime.S.lr=runtime.S.wr;runtime.S.hist.push({rev:runtime.S.wr,mau:runtime.S.mau,sat:runtime.S.sat});runtime.S.wr=0;runtime.S.hist=runtime.S.hist.slice(-100);
 work();social();
 if(runtime.S.ph==2&&runtime.S.lw&&wk()>=runtime.S.lw&&!(runtime.S.qa&&runtime.S.mk!=null&&launchRosterReady()))news('⏳ Launch delayed: finish QA, pick pre-launch marketing and complete at least one roster member.');
 save();
 if(runtime.S.cash<C.lose){runtime.S.over=1;setSpeed(0);modal('💸 Bankruptcy','Your studio ran out of money'+(runtime.S.ph<3?' before launch.':'.')+'<p>Weeks survived: '+wk()+'</p>',[['New game',()=>{init();R();hud()}]])}}
function tick(){if(runtime.S.over||runtime.modalOpen||!runtime.S.g||(document.hidden&&runtime.S.settings?.pauseOnHidden!==false))return;runtime.S.d++;
 if(runtime.S.ph==2&&runtime.S.lw&&runtime.S.qa&&runtime.S.mk!=null&&launchRosterReady()&&wk()>=runtime.S.lw)launchGame();
 if(runtime.S.ph==3)live();
 if(runtime.S.d%7==0){week();R()}hud()}
function setSpeed(s){if(![0,1,2,3].includes(s))return;runtime.speed=s;clearInterval(runtime.timer);if(s)runtime.timer=setInterval(tick,C.tick[s]);hud()}
function commissionUpdate(type, featureId) {
  const update = UPDATE_TYPES[type];
  runtime.S.ui ??= {};
  let error = '';
  const feature = type === 'feature' ? LIVE_FEATURES.find(item => item.id === featureId) : null;
  if (runtime.S.ph !== 3 || !update) error = 'Updates become available after the game goes live.';
  else if (!canDevelopLive(runtime.S, type)) {
    const topic = RESEARCH.find(item => item.id === requiredResearch(type));
    error = 'Complete ' + (topic?.name || 'the required research') + ' in Training first.';
  } else if (type === 'feature' && !feature) error = 'Choose a predefined feature to develop.';
  else if (feature && runtime.S.updates?.some(item => item.featureId === feature.id)) {
    error = 'This feature is already in development or released.';
  } else if (runtime.S.cash < update.cost) error = 'The studio cannot afford this update.';
  if (error) { runtime.S.ui.updateError = error; R(); return false; }
  delete runtime.S.ui.updateError;
  runtime.S.updates ??= [];
  const id = runtime.S.updateId = Math.max(runtime.S.updateId || 0, ...runtime.S.updates.map(item => item.id || 0)) + 1;
  const name = feature ? feature.name : update.name;
  runtime.S.cash -= update.cost;
  runtime.S.updates.push({ id, type, name, bonus: update.bonus, done: false,
    ...(feature ? { featureId: feature.id, description: feature.description } : {}) });
  runtime.S.jobs['u:' + id] = {
    need: update.need, prog: 0, lb: name, designGroup: 'update:' + type, roles: [],
    stages: update.stages.map(([name, role, weight]) => ({
      name, role, need: update.need * weight / 100, baseNeed: update.need * weight / 100
    }))
  };
  R(); hud();
  return true;
}

export { news, post, work, social, live, week, tick, setSpeed, commissionUpdate };
