import { postProduction, scopeLockMessage } from './production-phase.js';
import { prepareManagerBanners } from './manager-banners.js';
import { projectCash, concurrentQA } from './company-resources.js';
import { resetSchedulePage } from './schedule-calendar.js';
import { otherDecision } from './game-portfolio.js';
import { swapTitles } from './portfolio-state.js';
import { developmentCost } from './development-costs.js';
import { clockPace } from './tutorial-model.js';
import { C, ASP, INV, MON, BAD, GOOD, NM, UPDATE_TYPES } from './config.js';
import { featureBlocker, liveFeatureById, liveFeatureQuote } from './live-feature-plan.js';
import { runtime, rnd, pick, wk, init } from './state.js';
import { esc, cl } from './utils.js';
import { currentStage, migrateStages, pay, avgQ, launchGame, launchRosterReady } from './development.js';
import { launchRosterStatus, launchRosterSummary } from './launch-roster.js';
import { stageCatalog, releaseDesigns, designImpact } from './design.js';
import { rosterCatalog, completeRosterJob, migrateRosterState, rosterImpact } from './roster-production.js';
import { canDevelopLive, requiredResearch, researchStatus, RESEARCH } from './research.js';
import { researchProductionQuote } from './research-progression.js';
import { recordRelease, recordPlayerReview } from './releases.js';
import { completeReleaseContent, completeReleaseQA, reconcileReleasePlanning, canCommissionForRelease, pendingReleasePlan, processScheduledReleases, acknowledgeReleaseDelay, cosmeticTargetAvailable } from './release-planning.js';
import { assignedFlagships, eventAcquisitionBonus } from './live-event-calendar.js';
import { getEventPreset, getCosmeticPreset } from './live-content-catalog.js';
import { activeBanners, availableBannerPool, launchStandardBannerStatus } from './banners.js';
import { rerunForecast } from './banner-reruns.js';
import { issueOf } from './live-bugfixes.js';
import { recordCashChange } from './cash-feedback.js';
import { runPlayerEconomyDay } from './player-economy.js';
import { resolvePlayerPulls, gachaPlayerResponse } from './gacha-pulls.js';
import { finishStageTest, finishReleaseQATest, qualityJobReady, rosterComposition } from './quality.js';
import { roleCapacity, liveUpdateRoleCapacity, staffEffects, staffPayroll, migrateStaffState, advanceStaffWeek, dismissEmployee, qaWorkRate } from './studio-staff.js';
import { weeklyBenefitsCost } from './hr-careers.js';
import { migrateWorkforce, prepareWorkforceWeek } from './workforce-teams.js';
import { workPriorityWeight } from './cross-department-coordination.js';
import { activeWorkRoles, advanceEmployeeWellbeingWeek } from './employee-wellbeing.js';
import { save, autosaveAfterSimulation } from './storage.js';
import { advanceSocialActivity } from './social-model.js';
import { refreshSocialTimeline } from './social-ui.js';
import { decaySocialPublicity, liveSocialAcquisition } from './social-publicity.js';
import { advanceMarketingActivities, hypeDemandMultiplier, marketingHype,
  marketingExpectationRisk } from './marketing-activities.js';
import { recordFinance, accrueFinanceInterest, reconcileFinance } from './finance-model.js';
import { dailySalesDemand } from './sales-variation.js';
import { weeklyPlatformFees } from './platform-fees.js';
import { advanceMarket } from './market-model.js';
import { recordMarketShare } from './market-competition.js';
import { modal, hud, R } from './ui.js';
import { advanceLiveHealth, livePressure, satisfactionAfterRelease } from './live-pressure.js';
import { advanceLivePromotions } from './live-promotions.js';
import { pendingDecision } from './pending-decision.js';
import { advanceDepartmentAutomationWeek, processHRCaseBacklog, resumeLaunchStages } from './department-automation.js';
import { continueManagerMarketing } from './manager-marketing-continuity.js';
import { advanceWatch, nextWatchPremiere, videoMetrics } from './watch-model.js';
import { livestreamQuote, hostReleaseLivestream, grantLivestreamHype, grantShowcaseHype } from './release-livestream.js';
import { advanceEndgameDay } from './live-endgame.js';
import { liveOperationsPressure,weeklyLiveOperationsCost } from './live-operations-balance.js';
import { recordLiveAnalyticsDay } from './live-analytics.js';
import { releaseDiscovery } from './release-audience.js';
import { advanceCEOEvents, ceoSalesMultiplier } from './ceo-events.js';
import { renderAdvisorChat } from './advisor-chat-view.js';
import { showReleaseResults } from './release-results-ui.js';
import { queueCompletedSalesReports, hasPendingSalesReports, currentSalesReport,
  rememberSalesReportSpeed, acknowledgeSalesReport } from './sales-reports.js';
import { showSalesReport } from './sales-report-ui.js';

// Internal simulation notifications no longer clutter the social timeline.
function news(t){return false}
function post(t,s,a){return false}
function work(splitLab) {
  if (runtime.S.ph < 1) return;
  reconcileReleasePlanning(runtime.S);
  migrateStages();
  if (runtime.S.rosterVersion !== 1 || runtime.S.jobs.roster) migrateRosterState(runtime.S);
  const qaRate = qaWorkRate(runtime.S,splitLab);
  const active = Object.fromEntries(Object.entries(runtime.S.jobs).map(([key, job]) =>
    [key, job.stages ? currentStage(job) : null]));
  for (const role of ['des', 'art', 'eng', 'cm']) {
    const capacity = roleCapacity(runtime.S, role);
    if (capacity <= 0) continue;
    const eligible = Object.keys(runtime.S.jobs).filter(key => {
      const job = runtime.S.jobs[key];
      if (job.prog >= job.need) return false;
      if (key === 'qa' && runtime.S.ph < 2) return false;
      if (key.startsWith('i:') && runtime.S.ph !== 3) return false;
      if (key.startsWith('u:') && runtime.S.ph !== 3 && job.launchEvent !== true) return false;
      if (!job.stages) return job.roles.includes(role);
      const current = active[key];
      if (!current || current.stage.role !== role) return false;
      const index = current.index ?? job.stages.indexOf(current.stage);
      if (key.startsWith('r:')) return !!rosterCatalog(job, index) && current.stage.approved;
      return !stageCatalog(key, job, index) || current.stage.approved;
    });
    const sprintCapacity = liveUpdateRoleCapacity(runtime.S, role);
    const plan = runtime.S.ph === 3 ? pendingReleasePlan(runtime.S) : null;
    // Prioritize selected repairs, especially urgent reported bugs close to
    // the release date. Capacity is shared, never invented or duplicated.
    const weeksLeft = plan?.targetWeek ? plan.targetWeek - wk() : Infinity;
    const weights = eligible.map(key => {
      if (!key.startsWith('bugfix:'))
        return workPriorityWeight(runtime.S,plan,key);
      const id = Number(key.slice(7));
      const severity = Math.max(1, Math.min(4, issueOf(runtime.S, id)?.severity || 1));
      return 1.55 + severity * .2 + (weeksLeft <= 3 ? .65 : weeksLeft <= 6 ? .3 : 0);
    });
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    for (const [index, key] of eligible.entries()) {
      const job = runtime.S.jobs[key];
      const cap = active[key]?.end ?? job.need;
      const liveSprint = runtime.S.ph === 3 && (job.releaseManaged === true ||
        key.startsWith('releaseqa:') || key.startsWith('bugfix:'));
      const rate = key === 'qa' || key.startsWith('releaseqa:') ? qaRate : 1;
      const throughput = (liveSprint ? sprintCapacity : capacity) * rate;
      job.prog = Math.min(cap, job.prog + throughput * weights[index] / totalWeight);
      if (job.need - job.prog < 1e-8) job.prog = job.need;
    }
  }
  // Check every reached stage boundary, not just the stage active this week.
  // An earlier missed QA result must not strand fully worked cosmetics or events.
  // Tests still run in order, and a failure adds real repair work before release.
  for (const [key, job] of Object.entries(runtime.S.jobs)) {
    if (job?.qualityManaged !== true || !Array.isArray(job.stages)) continue;
    let boundary = 0;
    for (const [index, stage] of job.stages.entries()) {
      boundary += stage.need;
      if (job.prog < boundary - 1e-8) break;
      if (qualityJobReady({ qualityManaged: true, stages: [stage] })) continue;
      // Older saves may have advanced beyond an untested earlier stage.
      // If its recovered QA found defects, first finish the added workload.
      if (stage.qualityTest?.status === 'rework' && job.prog > boundary + 1e-8 &&
          job.prog < job.need - 1e-8) break;
      const result = finishStageTest(runtime.S, key, index, {
        qualityBonus: staffEffects(runtime.S,splitLab).qualityBonus / 100,
        recoverMissed: job.prog > boundary + 1e-8
      });
      if (result.changed && result.status === 'rework') news('🔎 ' + esc(job.lb) + ': ' + esc(result.feedback));
      else if (result.changed && result.record?.defects > 0) news('✔ ' + esc(job.lb) + ': ' + esc(result.feedback));
      if (result.status !== 'passed') break;
    }
  }
  for (const key of Object.keys(runtime.S.jobs)) {
    const job = runtime.S.jobs[key];
    if (job.prog < job.need) continue;
    if (job.releaseReady) continue;
    if (key.startsWith('releaseqa:')) {
      const quality = finishReleaseQATest(runtime.S, Number(key.slice(10)), { qualityBonus: staffEffects(runtime.S,splitLab).qualityBonus / 100 });
      if (quality.changed && quality.status === 'rework') news('🔎 ' + esc(job.lb) + ': ' + esc(quality.feedback));
      if (!qualityJobReady(job) || job.prog < job.need) continue;
      const result = completeReleaseQA(runtime.S, Number(key.slice(10)));
      if (result.ok) news('✔ Release QA passed. Time paused: choose a banner lineup (or No banners) and schedule every packaged event in Live Operations → Events before publication.');
      continue;
    }
    if (!qualityJobReady(job)) continue;
    if (runtime.S.ph === 3 && job.releaseManaged === true) {
      if (completeReleaseContent(runtime.S, key, job, { roll: rnd() })) {
        news('✔ ' + esc(job.lb) + ' development finished. Check the package in Release Planner.');
      }
      continue;
    }
    if (key.startsWith('r:')) {
      const item = completeRosterJob(runtime.S, key, rnd());
      if (item) {
        news('✔ Finished ' + item.e + ' ' + esc(item.n) + ' (' + item.r + '★ ' +
          (item.t[1] === 'w' ? 'weapon' : 'character') + '). Review production quality in Roster.');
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
        if (update.launchEvent === true) {
          // Launch activities are prepared in Development, not released as an
          // unrelated version. Their player effects begin only after launch
          // and their scheduled week, when the game is actually live.
          news('✔ Launch event ready: ' + esc(update.name) + '. It will run after launch on the Event calendar.');
        } else {
          runtime.S.sat = cl(runtime.S.sat + update.bonus);
          runtime.S.updateBoost = Math.max(runtime.S.updateBoost || 0, update.bonus);
          recordRelease(runtime.S, { key: 'update:' + update.id, type: update.type, name: update.name,
            notes: [update.description || UPDATE_TYPES[update.type]?.name || 'Live update released.',
              ...job.stages.map(stage => stage.name + ': ' + (stage.choice || 'Completed'))] });
          news('Update released: ' + esc(update.name));
        }
      }
      delete runtime.S.jobs[key];
    } else if (key === 'qa' && !runtime.S.qa) {
      runtime.S.qa = 1;
      if(runtime.S.lw)prepareManagerBanners(runtime.S);
      news('✔ QA and polish finished.');
    }
  }
}
// Player complaints still affect the model, and App Store reviews continue
// on their original cadence. Only promotional moments become social posts.
function social(){
  if(runtime.S.ph!==3)return;
  const rec=ASP.map(a=>[a[0],(runtime.S.q[a[0]]||0)*20]).sort((a,b)=>a[1]-b[1]);
  for(const [aspect,quality] of rec.slice(0,2))if(quality<65)
    runtime.S.cmp[aspect]=(runtime.S.cmp[aspect]||0)+
      Math.round(runtime.S.mau/400*(65-quality)/65)+1;
  recordPlayerReview(runtime.S);
}
function live() {
  if (Number.isFinite(runtime.S.playerEconomy?.lastDay) && runtime.S.playerEconomy.lastDay >= runtime.S.d) return;
  advanceLivePromotions(runtime.S);
  const playerResponse = gachaPlayerResponse(runtime.S);
  const beforePlayers = runtime.S.mau;
  const pressure = livePressure(runtime.S);
  const endgame = advanceEndgameDay(runtime.S);
  const lifecycle = liveOperationsPressure(runtime.S);
  const banners = activeBanners(runtime.S);
  runtime.S.updateBoost = (runtime.S.updateBoost || 0) * .96;
  const monetization = MON[runtime.S.g.mon];
  const impact = designImpact(runtime.S);
  const composition = rosterComposition(runtime.S);
  const incidentDemand = ceoSalesMultiplier(runtime.S);
  const publicHype = marketingHype(runtime.S);
  const marketingDemand = hypeDemandMultiplier(runtime.S);
  const expectations = marketingExpectationRisk(runtime.S);
  // Use real, seeded player-market variation in both spending channels.
  // Daily reports/cash follow the resulting transactions, not a fake chart.
  const salesDemand=dailySalesDemand(runtime.S);
  const baseRevenue = runtime.S.mau * .15 * monetization[1] * (.6 + runtime.S.sat / 125) *
    pressure.polishRevenueMultiplier * pressure.marketRevenueMultiplier *
    lifecycle.baseRevenueMultiplier * incidentDemand *
    (1 + .16 * publicHype / 100) * salesDemand;
  let reception = 0, hype = 0, poolAppeal = 0;
  for (const banner of runtime.S.bans) banner.dailyRevenue = 0;
  for (const banner of banners) {
    const pool = availableBannerPool(runtime.S, banner);
    const power = pool.reduce((sum, item) => sum + (Number.isFinite(item.pw) ? item.pw : 0), 0) / pool.length;
    const kind = banner.kind || (pool[0]?.t?.[1] === 'w' ? 'weapon' : 'limited');
    if (!Number.isFinite(banner.hype)) {
      banner.hype = runtime.S.act === banner.id && runtime.S.hype > 0 ? runtime.S.hype : 25 + power * .8;
    }
    if (!Number.isFinite(banner.startedDay)) {
      banner.startedDay = runtime.S.d;
      const rerun = rerunForecast(runtime.S, banner);
      if (rerun) {
        // One reception reaction per run. startedDay survives save/load and
        // prevents weekly or daily reapplication.
        runtime.S.sat = cl(runtime.S.sat + rerun.satisfaction);
      }
      news('🎟 Banner live: ' + esc(banner.name || pool[0].n) + ' (' + banner.rate + '% 5★ rate).');
    }
    const quality = pool.reduce((sum, item) => {
      const value = rosterImpact(item);
      sum.multiplier += value.multiplier;
      sum.satisfaction += value.satisfaction;
      return sum;
    }, { multiplier: 0, satisfaction: 0 });
    poolAppeal += quality.multiplier / pool.length;
    if (runtime.S.d - banner.startedDay >= 7) reception += quality.satisfaction / pool.length;
    banner.hype = Math.max(kind === 'standard' ? 20 : 0, banner.hype * .97);
    hype += banner.hype;
  }
  runtime.S.activeBannerIds = banners.map(banner => banner.id);
  runtime.S.act = banners[0]?.id || 0;
  runtime.S.hype = hype;
  const economy = runPlayerEconomyDay(runtime.S, { interest: impact.multiplier * monetization[1] * playerResponse.demandMultiplier * pressure.demandMultiplier * pressure.polishRevenueMultiplier *
    (banners.length ? poolAppeal / banners.length : 1) * composition.demandMultiplier * lifecycle.gachaDemandMultiplier * incidentDemand * marketingDemand *
    expectations.paidDemandMultiplier * salesDemand });
  resolvePlayerPulls(runtime.S, economy);
  for (const row of economy.byBanner) {
    const banner = runtime.S.bans.find(banner => banner.id === row.id);
    if (banner) banner.dailyRevenue = row.revenue;
  }
  // Currency/ticket purchases are the paid banner revenue. Design and roster
  // appeal affect demand before spending; purchased cash is never multiplied.
  runtime.S.bannerRevenue = economy.revenue;
  const revenue = baseRevenue + runtime.S.bannerRevenue;
  runtime.S.drev = revenue;
  runtime.S.cash += baseRevenue;
  recordFinance(runtime.S, baseRevenue, 'revenue', 'Base game sales', 'Daily base game spending');
  runtime.S.cash += runtime.S.bannerRevenue;
  recordFinance(runtime.S, runtime.S.bannerRevenue, 'revenue', 'Gacha purchases', 'Daily player pack purchases');
  recordCashChange(runtime.S, revenue, 'Sales');
  runtime.S.wr += revenue;
  const organic = ((1 + (runtime.S.updateBoost || 0) / 20) * runtime.S.mau * .003 *
    (runtime.S.sat / 50) + 15 + (banners.length ? hype * runtime.S.mau * .00012 : 0)) *
    pressure.acquisitionMultiplier * lifecycle.acquisitionMultiplier;
  const churn = runtime.S.mau * .005 * Math.max(.4, 1 + (55 - runtime.S.sat) / 50) *
    pressure.churnMultiplier * endgame.churnMultiplier * lifecycle.churnMultiplier *
    expectations.churnMultiplier;
  // All discovery channels face the same competitive and audience limits.
  // Previously marketing bypassed saturation, making constant advertising
  // overwhelm churn and produce unrealistic runaway growth.
  const socialDiscovery = liveSocialAcquisition(runtime.S) *
    pressure.acquisitionMultiplier * lifecycle.acquisitionMultiplier;
  const acquiredPlayers = (organic * (1 + eventAcquisitionBonus(runtime.S)) +
    socialDiscovery) * staffEffects(runtime.S).marketingMultiplier + releaseDiscovery(runtime.S,lifecycle);
  runtime.S.mau = Math.max(0, runtime.S.mau + acquiredPlayers - churn);
  const targetSatisfaction = cl(avgQ() * 20 - monetization[2] + impact.satisfaction +
    (banners.length ? 4 : 0) - (banners.some(banner => banner.rate < .6) ? 3 : 0) +
    reception / (banners.length || 1) + (economy.satisfactionDelta || 0) + playerResponse.satisfactionDelta +
    composition.satisfactionDelta + pressure.satisfactionDelta + endgame.satisfactionDelta +
    lifecycle.satisfactionDelta - expectations.satisfactionPenalty);
  runtime.S.sat = satisfactionAfterRelease(runtime.S, targetSatisfaction);
  recordLiveAnalyticsDay(runtime.S,{beforePlayers,acquiredPlayers,lostPlayers:churn,
    baseRevenue,gachaRevenue:runtime.S.bannerRevenue,economyReport:economy});
}
function week(deferStudio=false,splitLab){
 if(runtime.S.lastProcessedWeek>=wk())return false;
 const busyRoles = activeWorkRoles(runtime.S);
 migrateStaffState(runtime.S);
 migrateWorkforce(runtime.S);
 // Plan contractor coverage once per week before production advances.
 // The baseline already accounts for the rotating squads and paid interns.
 const roleCapacities=Object.fromEntries(['des','art','eng','cm'].map(role =>
   [role,{base:roleCapacity(runtime.S,role),live:liveUpdateRoleCapacity(runtime.S,role)}]));
 const workforceWeek=prepareWorkforceWeek(runtime.S,roleCapacities);
 if(!workforceWeek.ok){setSpeed(0);return false;}
 runtime.S.lastProcessedWeek=wk();
 const k=pay(), effects=staffEffects(runtime.S);
 const payroll=staffPayroll(runtime.S), benefits=weeklyBenefitsCost(runtime.S), facility=effects.facilityUpkeep;
 const service=runtime.S.ph===3 ? weeklyLiveOperationsCost(runtime.S)*effects.serverCostMultiplier : 0;
 const platform=weeklyPlatformFees(runtime.S);
 const servers=Math.max(0,k-payroll-benefits-facility-service-platform);
 runtime.S.cash-=payroll;
 recordFinance(runtime.S,-payroll,'expense','Payroll','Weekly employee salaries and career pay');
 if(benefits>0){
   runtime.S.cash-=benefits;
   recordFinance(runtime.S,-benefits,'expense','Staff benefits','Weekly employee benefit coverage');
 }
 runtime.S.cash-=facility;
 recordFinance(runtime.S,-facility,'expense','Facilities','Weekly studio facility upkeep');
 runtime.S.cash-=servers;
 recordFinance(runtime.S,-servers,'expense','Servers','Weekly online game hosting');
 if(service>0){
   runtime.S.cash-=service;
   recordFinance(runtime.S,-service,'expense','Live service operations','Weekly support and content maintenance');
 }
 if(platform>0){
   runtime.S.cash-=platform;
   recordFinance(runtime.S,-platform,'expense','Platform fees','Blended digital distribution and payment processing on last seven days of game sales');
 }
 recordCashChange(runtime.S,-k-workforceWeek.cost,'Payroll, interns, contractors, hosting and operations');
 if(!deferStudio)accrueFinanceInterest(runtime.S);
 runtime.S.lc=k;runtime.S.lr=runtime.S.wr;runtime.S.hist.push({rev:runtime.S.wr,mau:runtime.S.mau,sat:runtime.S.sat});runtime.S.wr=0;runtime.S.hist=runtime.S.hist.slice(-100);
 // The elapsed week's salary and work use the pre-completion skill. Training
 // ends after that work, so its higher capacity and salary begin next week.
 work(splitLab);social();
 migrateStaffState(runtime.S);
 const staffWeek=advanceStaffWeek(runtime.S);
 const hrWeek=advanceEmployeeWellbeingWeek(runtime.S, wk(), busyRoles);
 if (hrWeek.casesAdded) news('HR: ' + hrWeek.casesAdded + ' employee concern(s) need attention.');
 for (const id of hrWeek.departures || []) {
   const resigned = dismissEmployee(runtime.S, id);
   if (resigned.ok) news('HR: ' + esc(resigned.employee.name) + ' resigned after their notice period.');
 }
 const managerWeek=advanceDepartmentAutomationWeek(runtime.S);
 if (managerWeek.count) news('Management: '+managerWeek.count+' department action(s) proposed or executed within CEO policies.');
 for (const employee of staffWeek.completed || []) news('Training completed: '+esc(employee.name)+', skill '+employee.skill+', salary '+employee.salary+' per week.');
 if (staffWeek.raises?.length) news('Annual salary review: '+staffWeek.raises.length+' automatic employee raises.');
 if(runtime.S.ph==2&&runtime.S.lw&&wk()>=runtime.S.lw&&!(runtime.S.qa&&runtime.S.mk!=null&&launchRosterReady()&&launchStandardBannerStatus(runtime.S).ready))news('⏳ Launch delayed: finish QA, choose marketing, prepare the launch roster (' + launchRosterSummary(launchRosterStatus(runtime.S)) + '), and schedule one Standard launch banner.');
 if(!deferStudio){save();checkBankruptcy()}
 return true}
function checkBankruptcy(){
 if(runtime.S.cash<C.lose){runtime.S.over=1;setSpeed(0);modal('💸 Bankruptcy','Your studio ran out of money'+(runtime.S.ph<3?' before launch.':'.')+'<p>Weeks survived: '+wk()+'</p>',[['New game',()=>{init();R();hud()}]])}}
function showMandatoryReleaseDelay(requestedSpeed = 0) {
  const choice = pendingDecision(runtime.S);
  if (runtime.modalOpen || choice?.kind !== 'release-extension') return false;
  const name = esc(runtime.S.releasePlans?.find(plan => plan.id === choice.planId)?.name || 'this update');
  const body = '<p><b>' + name + '</b> cannot meet its original release deadline. ' +
    'The remaining development stages and final Release QA must be completed before publication.</p>' +
    '<p>The date is extended from <b>Week ' + choice.oldWeek +
    '</b> to <b>Week ' + choice.newWeek + '</b> (two weeks). ' +
    'This is extension #' + choice.count + ', with <b>-' + choice.satisfactionPenalty +
    ' player satisfaction</b>. The delay will be announced on Social.</p>' +
    '<p class="mu">The extension is mandatory. A further two-week delay and larger penalty ' +
    'will apply if QA is still incomplete one week before the next deadline. ' +
    'Once final QA passes, publication happens automatically.</p>';
  modal('⏳ Release delay required', body, [['Acknowledge extension', () => {
    const result = acknowledgeReleaseDelay(runtime.S, choice.planId);
    if (!result.ok) return false;
    R(); hud();
    if (requestedSpeed > 0) setSpeed(requestedSpeed);
    return true;
  }]], 'release-extension-dialog');
  return true;
}
// A launch and a scheduled update can land on the same day. Results are
// acknowledged one at a time, ahead of the single studio sales report.
function presentPortfolioResult() {
  const state=runtime.S;
  if (!state?.otherGame || runtime.modalOpen || state.over ||
      !(state.pendingResultId || state.otherGame.pendingResultId)) return false;
  setSpeed(0);
  if (!state.pendingResultId) {
    resetSchedulePage(state);
    swapTitles(state);
    runtime.tab = state.ui.tab = 'ceo';
    state.ui.ceoTab = 'overview';
  }
  const release=state.releases.find(r=>r.id===state.pendingResultId);
  const plan=state.releasePlans.find(p=>p.releaseId===state.pendingResultId);
  R();hud();
  return showReleaseResults(state,{ok:true,release,plan},()=>{
    delete state.pendingResultId;
    save();
    hud();
  });
}
function presentPendingSalesReports(options = {}) {
  if (presentPortfolioResult()) return true;
  const state = runtime.S;
  if (!state || !hasPendingSalesReports(state) || state.over) return false;
  // The pause notice can remain visible after a release-results modal was
  // closed while its runtime flag became stale. Recover only for a direct
  // user click and only when the actual modal is hidden.
  if (runtime.modalOpen && options.userInitiated === true &&
      document.querySelector('#md')?.hidden === true)
    runtime.modalOpen = false;
  if (runtime.modalOpen) return false;
  if (runtime.speed) {
    rememberSalesReportSpeed(state, runtime.speed);
    setSpeed(0);
  }
  return showSalesReport(state, () => {
    if (runtime.S !== state || !currentSalesReport(state)) return false;
    const acknowledged = acknowledgeSalesReport(state);
    save();
    if (acknowledged.more) presentPendingSalesReports();
    else if (acknowledged.resumeSpeed) setSpeed(acknowledged.resumeSpeed);
    hud();
    return true;
  });
}
// Resolve spending and random events in founding order, independently of
// which workspace the player has open. Never render or save a half-day.
function eachGame(action) {
  const state=runtime.S, selected=state.gameId;
  if (!state.otherGame) return action();
  try {
    if (selected===2) swapTitles(state);
    action();
    swapTitles(state);
    action();
  } finally {
    if (state.gameId!==selected) swapTitles(state);
  }
}

function handleStaffBacklog() {
  if (![runtime.S,runtime.S.otherGame].some(game=>game?.employeeWellbeing?.cases?.some(c=>c.status==='open'))) return;
  let handled=0;
  eachGame(()=>{
    if(runtime.S.employeeWellbeing?.cases?.some(c=>c.status==='open') &&
       runtime.S.departmentAutomation?.policies?.hr?.mode==='autonomous')
      handled+=processHRCaseBacklog(runtime.S);
  });
  if(handled)save();
}
function advanceTitle(portfolio,splitLab) {
 const newlyPublished = [];
 advanceMarket(runtime.S);decaySocialPublicity(runtime.S);advanceMarketingActivities(runtime.S);
 // An approved release authorizes the manager to replace finished campaigns
 // without another CEO click; the normal quote and budget rules still apply.
 const nextCampaign=continueManagerMarketing(runtime.S);
 if(nextCampaign.started)
   news('📣 Marketing manager launched '+esc(nextCampaign.activity.name)+
     ' for update #'+nextCampaign.planId+'.');
 if (runtime.S.ph===3) {
   for (const video of advanceWatch(runtime.S)) {
     if (video.type==='livestream') {
       const plan=runtime.S.releasePlans?.find(p=>p.id===video.planId);
       if(plan) {
         const quoted=livestreamQuote(runtime.S,true);
         const result=hostReleaseLivestream(runtime.S,{name:plan.name,version:plan.version ||
           ('Update '+plan.id)});
         if(result) {
           plan.livestreamHosted=true;
           plan.livestreamViewers=result.viewers;
         } else {
           // The premiere itself still builds community hype even when the
           // studio cannot pay for the separate marketing/hosting package.
           plan.livestreamViewers=quoted.viewers;
           grantLivestreamHype(runtime.S,quoted.viewers);
         }
       } else {
         // Showcases create a smaller, organic publicity boost on premiere.
         // advanceWatch returns each video only once, so replaying it
         // or opening the Watch page never creates duplicate hype.
         grantShowcaseHype(runtime.S,videoMetrics(runtime.S,video).views);
       }
     }
     news('📺 Watch premiere now available: '+esc(video.title));
   }
 }
 if (runtime.speed > 0) advanceCEOEvents(runtime.S);
 if(runtime.S.ph===3) {
   const discovered=advanceLiveHealth(runtime.S);
   if(discovered.length) news('🐛 Players discovered ' + discovered.length + ' live issue(s). Neglecting them harms satisfaction.');
 }
 if(runtime.S.ph==2&&runtime.S.lw&&runtime.S.qa&&runtime.S.mk!=null&&launchRosterReady()&&launchStandardBannerStatus(runtime.S).ready&&wk()>=runtime.S.lw)launchGame({deferResults:portfolio});
 if(runtime.S.ph===3) {
   for (const result of processScheduledReleases(runtime.S)) {
     newlyPublished.push(result);
     news('🚀 Scheduled update published automatically: ' + esc(result.release?.name || result.plan.name) +
       ' · v' + esc(result.plan.version) + '.');
   }
 }
 if(runtime.S.ph==3){live();recordMarketShare(runtime.S)}
 // Simulated player activity does not use the gameplay RNG.
 advanceSocialActivity(runtime.S);
 if(runtime.S.d%7==0){week(portfolio,splitLab);
   // Publish in the same tick as the final QA check.
   if(runtime.S.ph===3)newlyPublished.push(...processScheduledReleases(runtime.S));
 }
 if (portfolio && newlyPublished.length) runtime.S.pendingResultId=newlyPublished.at(-1).release.id;
 return newlyPublished;
}

function tick(){if(runtime.S.over||runtime.modalOpen||!runtime.S.g||(document.hidden&&runtime.S.settings?.pauseOnHidden!==false))return;
 if (presentPortfolioResult()) return;
 if (hasPendingSalesReports(runtime.S)) {
   presentPendingSalesReports();
   return;
 }
 const runningAtStart = runtime.speed;
 // Autonomous HR managers resolve permitted cases before the global pause gate.
 if(runtime.speed) handleStaffBacklog();
 if (runtime.speed && (pendingDecision(runtime.S) || otherDecision(runtime.S))) {
   const wasRunning = runtime.speed;
   setSpeed(0);
   showMandatoryReleaseDelay(wasRunning);
   return;
 }
 const state=runtime.S;
 const portfolio=!!state.otherGame;
 state.d++;
 // Freeze contention before either game can finish QA and release the lab.
 const splitLab=state.d%7===0 && concurrentQA(state);
 const newlyPublished = eachGame(()=>advanceTitle(portfolio,splitLab)) || [];
 if (state.d%7===0) {
   if (portfolio) {
     accrueFinanceInterest(state);
     checkBankruptcy();
   }
   if (runningAtStart && !state.over && queueCompletedSalesReports(state).length) {
     if (runtime.speed>0 && !newlyPublished.length && !state.pendingResultId &&
         !state.otherGame?.pendingResultId) rememberSalesReportSpeed(state,runtime.speed);
     setSpeed(0);
     save();
   }
   R()}
 else if(runtime.tab === 'department' && runtime.S.ui?.departmentId === 'market-research' &&
   ['ranking','games'].includes(runtime.S.ui.departmentTab)) R({persist:false});
 else if(runtime.tab === 'social' && runtime.S.ui?.socialTab === 'media') refreshSocialTimeline(runtime.S);
 else if(runtime.tab === 'ceo' && (runtime.S.ui?.ceoTab === 'performance' || portfolio && runtime.S.ui?.ceoTab === 'overview')) R({ persist: false });
 else if((runtime.tab === 'live' && runtime.S.ui?.liveTab === 'marketing') ||
   (runtime.tab === 'dev' && runtime.S.ui?.devTab === 'marketing')) R();
 else if((runtime.tab === 'finance' && ['live','analytics'].includes(runtime.S.ui?.financeTab)) ||
   (runtime.tab === 'department' && runtime.S.ui?.departmentId === 'finance' &&
    ['live','analytics'].includes(runtime.S.ui?.departmentTab))) R();
 if (runtime.speed && (pendingDecision(runtime.S) || otherDecision(runtime.S))) {
   const wasRunning=runtime.speed;
   setSpeed(0);
   showMandatoryReleaseDelay(wasRunning);
 }
 renderAdvisorChat();hud();
 if (newlyPublished.length) {
   setSpeed(0);
   showReleaseResults(runtime.S, newlyPublished.at(-1));
 }
 presentPendingSalesReports();
 if (!runtime.modalOpen && runtime.S.ph===3) {
   const premiere=nextWatchPremiere(runtime.S);
   if(premiere) {
     // Mark the invitation as shown before opening the dialog. Watching is
     // optional; the premiere and engagement are already recorded.
     premiere.prompted=true;
     save();
     modal('📺 Watch premiere is live',
       '<p><b>'+esc(premiere.title)+'</b> is premiering now on your official Watch channel.</p>'+
       '<p>Watch the countdown finale, reveals and simulated live chat, or continue managing your studio.</p>',
       [['Watch premiere',()=>{window.visitPremiere?.(premiere.id);return true}],
        ['Maybe later',()=>{window.dismissPremiere?.(premiere.id);return true}]],
       'watch-premiere-dialog');
   }
 }
 // Only a completed in-game day may trigger periodic account autosave.
 // Idle time, hidden tabs and early exits never reach this hook.
 if(runningAtStart>0)void autosaveAfterSimulation();
}
function setSpeed(s){if(![0,1,2].includes(s))return false;
 if (s>0 && (runtime.S.over || presentPortfolioResult())) return false;
 if (s>0 && hasPendingSalesReports(runtime.S)) {
   runtime.speed=0;
   clearInterval(runtime.timer);runtime.timer=null;
   presentPendingSalesReports();
   hud();
   return false;
 }
 if (s>0) {
   handleStaffBacklog();
   if (resumeLaunchStages(runtime.S)) R();
 }
 const blocked=s>0 ? pendingDecision(runtime.S) || otherDecision(runtime.S) : null;
 runtime.speed=blocked?0:s;
 clearInterval(runtime.timer);runtime.timer=null;
 if(runtime.speed)runtime.timer=setInterval(tick,C.tick[runtime.speed]/clockPace(runtime.S));
 if(blocked?.kind==='release-extension')showMandatoryReleaseDelay(s);
 if(blocked?.kind==='ceo-event')renderAdvisorChat();
 hud();return !blocked}
function commissionUpdate(type, featureId, targetId = null) {
  const update = typeof type === 'string' && Object.hasOwn(UPDATE_TYPES, type) ? UPDATE_TYPES[type] : null;
  runtime.S.ui ??= {};
  let error = '';
  const feature = type === 'feature' ? liveFeatureById(featureId) : null;
  const preset = type === 'event' && featureId != null ? getEventPreset(featureId) :
    type === 'cosmetic' ? getCosmeticPreset(featureId) : null;
  const target = preset?.target ? runtime.S.items?.find(item =>
    item.id === Number(targetId) && cosmeticTargetAvailable(runtime.S,item,preset.target)) : null;
  const quote = feature ? liveFeatureQuote(runtime.S,feature) : update ? researchProductionQuote(runtime.S,type,
    developmentCost(runtime.S,preset?.cost ?? update.cost),
    preset?.need ?? update.need) : null;
  const launchEvent = type === 'event' && [1,2].includes(runtime.S.ph);
  if (!update || runtime.S.ph !== 3 && !launchEvent)
    error = 'Updates become available after the game goes live.';
  else if (runtime.S.ph === 3 && postProduction(runtime.S)) error = scopeLockMessage;
  else if (!canCommissionForRelease(runtime.S,type)) error = runtime.S.ph === 2 ?
    'New event commissions are locked in post-production. Schedule existing events instead.' :
    'Create a new update in Live Operations → Overview before commissioning content.';
  else if (!launchEvent && !canDevelopLive(runtime.S, type)) {
    const topic = RESEARCH.find(item => item.id === requiredResearch(type));
    error = 'Complete ' + (topic?.name || 'the required research') + ' in Research first' +
      (topic ? ' (' + researchStatus(runtime.S,topic.id).cost + ' RP).' : '.');
  } else if (type === 'feature' && !feature) error = 'Choose a predefined feature to develop.';
  else if (type === 'event' && !preset && launchEvent) error = 'Choose a launch event format.';
  else if (type === 'event' && featureId != null && !preset) error = 'Choose a valid event format.';
  else if (type === 'event' && preset?.category === 'flagship' &&
      assignedFlagships(runtime.S,launchEvent ? 0 : pendingReleasePlan(runtime.S)?.id).length >= 1)
    error = 'Only one flagship event can be commissioned per update version.';
  else if (type === 'cosmetic' && !preset) error = 'Choose a cosmetic type.';
  else if (type === 'cosmetic' && preset?.target && !target)
    error = 'Choose a released or currently planned ' + preset.target + ' for this cosmetic.';
  else if (feature) error = featureBlocker(runtime.S,pendingReleasePlan(runtime.S),feature);
  if (!error && (!quote || projectCash(runtime.S) < quote.cost)) error = 'The studio cannot afford this update.';
  if (error) { runtime.S.ui.updateError = error; R(); return false; }
  delete runtime.S.ui.updateError;
  runtime.S.updates ??= [];
  const id = runtime.S.updateId = Math.max(runtime.S.updateId || 0, ...runtime.S.updates.map(item => item.id || 0)) + 1;
  const name = feature ? feature.name : preset ?
    (preset.target ? (target?.n + ' · ' + preset.name) : preset.name) : update.name;
  runtime.S.cash -= quote.cost;
  recordFinance(runtime.S,-quote.cost,'expense','Content development',
    launchEvent ? 'Pre-launch event production' : 'New live update development');
  runtime.S.updates.push({ id, type, name, bonus: preset?.bonus ?? feature?.bonus ?? update.bonus, done: false,
    researchSnapshot: { ...quote, sources: [...quote.sources] },
    ...(runtime.S.ph===3 ? { commissionPlanId: pendingReleasePlan(runtime.S).id } : {}),
    ...(feature ? { featureId: feature.id, description: feature.description } : {}),
    ...(preset ? { presetId: preset.id, description: preset.description } : {}),
    ...(type === 'event' && preset ? launchEvent ?
      { eventCategory: preset.category, launchEvent:true } :
      { eventCategory: preset.category, commissionPlanId: pendingReleasePlan(runtime.S).id } : {}),
    ...(target ? { cosmeticTargetId: target.id, cosmeticTargetName: target.n } : {}) });
  runtime.S.jobs['u:' + id] = {
    need: quote.need, prog: 0, lb: name, designGroup: 'update:' + type, roles: [],
    releaseManaged: !launchEvent, ...(launchEvent ? { launchEvent:true } : {}),
    qualityManaged: true, researchSnapshot: quote,
    ...(preset ? { autoConfigured: true } : {}),
    stages: (feature?.stages || preset?.stages || update.stages).map(([name, role, weight]) => ({
      name, role, need: quote.need * weight / 100, baseNeed: quote.need * weight / 100,
      ...(preset ? { approved: true, choice: 'Preset production' } : {})
    }))
  };
  R(); hud();
  return true;
}

export { news, post, work, social, live, week, tick, setSpeed, commissionUpdate,
  presentPendingSalesReports };
