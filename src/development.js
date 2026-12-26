import { featureProduction } from './feature-production.js';
import { prepareManagerBanners, clearManagerBanners } from './manager-banners.js';
import { launchProduction, launchEvents } from './launch-workflow.js';
import { MAX_EVENT_WEEK } from './live-event-calendar.js';
import { selectDevelopmentTab } from './navigation.js';
import { configureManagerLaunchStages } from './department-automation.js';
import { projectCash } from './company-resources.js';
import { technologyImpact, technologyAudience } from './game-technology.js';
import { launchQuote, selectedLaunchFeatures, validLaunchFeatures } from './launch-features.js';
import { developmentCost } from './development-costs.js';
import { C, ASP, ASPECT_STAGES, MK, MON } from './config.js';
import { runtime, wk } from './state.js';
import { designImpact } from './design.js';
import { bookBriefCampaign, launchMarketingCost, premiereLaunchLivestream } from './launch-marketing.js';
import { scheduleLaunchLivestream } from './watch-model.js';
import { initialLaunchRelease } from './releases.js';
import { launchSocialReach } from './social-publicity.js';
import { recordFinance } from './finance-model.js';
import { weeklyPlatformFees } from './platform-fees.js';
import { weeklyLiveOperationsCost } from './live-operations-balance.js';
import { rescheduleLaunchBanners, launchStandardBannerStatus } from './banners.js';
import { researchProductionQuote } from './research-progression.js';
import { canCommissionForRelease } from './release-planning.js';
import { recordManagementDecision } from './management-legacy.js';
import { MARKETING_CAMPAIGNS, commitMarketingCampaign, marketingLaunchPlayers } from './marketing.js';
import { rosterComposition } from './quality.js';
import { launchRosterStatus } from './launch-roster.js';
import { postProductionAttention } from './post-production-attention.js';
import { gameConceptStatus } from './game-concept.js';
import { $, cl, esc } from './utils.js';
import { news, post, setSpeed } from './simulation.js';
import { hud, R, modal } from './ui.js';
import { showReleaseResults } from './release-results-ui.js';
import { roleCapacity, staffPayroll, staffEffects, staffSummary, hireBaselineEmployee } from './studio-staff.js';
import { isExecutiveAuthorized } from './executive-planning.js';
import { weeklyBenefitsCost } from './hr-careers.js';
import { confirmDismissStaff } from './staff-ui.js';

function stagedJob(key,need,lb,progress=0){const stages=ASPECT_STAGES[key].map(([name,role,weight])=>({name,role,need:need*weight/100,baseNeed:need*weight/100}));return {need,prog:Math.min(need,progress),lb,stages,roles:[]};}
function currentStage(j){let end=0;for(const [index,stage] of j.stages.entries()){const start=end;end+=stage.need;if(j.prog<end-1e-8)return {stage,start,end,index};}return null;}
function migrateStages(state=runtime.S){for(const [k,j] of Object.entries(state.jobs||{})){if(/^[ai]:/.test(k)&&!j.stages&&ASPECT_STAGES[k.slice(2)])state.jobs[k]={...j,...stagedJob(k.slice(2),j.need,j.lb,j.prog)};}}
const need=(state=runtime.S)=>{const r={des:1,art:1,eng:1};ASP.forEach(a=>{if(state.inv[a[0]]>0)r[a[3]]=1});return r};
const missing=(state=runtime.S)=>Object.keys(need(state)).filter(r=>roleCapacity(state,r)<=0);
const planCost=()=>launchQuote(runtime.S).cost+launchMarketingCost(runtime.S.executivePlanning?.launch?.directives);
const invSet=()=>selectedLaunchFeatures(runtime.S).length>0;
const pay=()=>{const effects=staffEffects(runtime.S);return staffPayroll(runtime.S)+
 weeklyBenefitsCost(runtime.S)+effects.facilityUpkeep+
 (runtime.S.ph==3?(runtime.S.mau*C.server * Math.pow(1.13,Math.min(25,Math.floor(runtime.S.d/336))) +
 (runtime.S.d>=336 ? 250 * Math.pow(1.16,Math.min(24,Math.floor(runtime.S.d/336)-1)) : 0) +
 weeklyLiveOperationsCost(runtime.S)) * effects.serverCostMultiplier:0)+weeklyPlatformFees(runtime.S)};
const avgQ=()=>ASP.reduce((t,a)=>t+(runtime.S.q[a[0]]||0),0)/ASP.length;
const prodDone=(state=runtime.S)=>launchProduction(state).complete;
const launchRosterReady=(state=runtime.S)=>launchRosterStatus(state).ready;
function hire(role, change) {
 if (change === -1) {
  const employee = staffSummary(runtime.S).employees.filter(employee => employee.role === role).at(-1);
  return employee ? confirmDismissStaff(employee.id) : false;
 }
 if (change !== 1) return false;
 const result = hireBaselineEmployee(runtime.S, role);
 runtime.S.ui ||= {};
 runtime.S.ui.staffError = result.ok ? '' : result.error;
 runtime.S.ui.staffMessage = result.ok ? result.employee.name + ' joined as a skill-1 employee. Weekly salary: $' + result.employee.salary + '.' : '';
 R();hud();return result.ok;
}
function beginProd(){
 const state=runtime.S;
 if(state.ph || !state.g || !gameConceptStatus(state).ready || missing().length ||
    !validLaunchFeatures(state) || !invSet() || !isExecutiveAuthorized(state))return false;
 const {cost,areas}=launchQuote(state);
 const approval=state.executivePlanning?.launch;
 const total=cost+launchMarketingCost(approval?.directives);
 if(projectCash(state)<total || (approval?.status==='approved' && total>approval.directives.budget))return false;
 state.launchFeatures=selectedLaunchFeatures(state);
 state.cash-=cost;
 recordFinance(state,-cost,'expense','Game development','Launch features');
 for(const {key,name,need,quality} of areas){
   if(need>0)state.jobs['a:'+key]=featureProduction({...stagedJob(key,need,name),launchQuality:quality,qualityManaged:true});
   else state.q[key]=0;
 }
 runtime.S.ph=1;recordManagementDecision(runtime.S, { kind: 'launch-production',
   summary: 'Approved production of ' + runtime.S.g.n,
   details: { investment: cost, aspects: ASP.map(a => a[0] + ':' + (runtime.S.inv[a[0]] || 0)) } });
 configureManagerLaunchStages(state);
 news('🚧 Production started. Your team is building the game.');R();hud();return true;}
function toPost(){
 const state=runtime.S;
 if(state.ph!==1 || !launchProduction(state).ready)return false;
 const {rows,target,missing}=launchEvents(state);
 if(!missing)return startLaunchQA(state);
 setSpeed(0);
 modal('Review launch events','<p>The CEO Brief calls for <b>'+target+'</b>. Your team has commissioned <b>'+
   rows.length+'</b>. Starting QA locks new commissions.</p>',[
   ['Open Events',()=>selectDevelopmentTab('events')],
   ['Start QA with '+rows.length+(rows.length===1?' event':' events'),()=>startLaunchQA(state)],
   ['Cancel',()=>{}]
 ]);
 return false;
}
function startLaunchQA(state){
 if(runtime.S!==state || state.ph!==1 || !launchProduction(state).ready)return false;
 state.ph=2;
 state.jobs.qa={roles:[],need:30,prog:0,qualityManaged:true,lb:'QA and polish',stages:[{name:'QA and polish',role:'eng',need:30,baseNeed:30}]};
 bookBriefCampaign(runtime.S);
 configureManagerLaunchStages(runtime.S);
 news('🎬 Post-production: new commissions are locked. Finish QA and schedule launch banners and prepared events.');R();hud();return true;}
function setMk(i){const campaign=Number.isInteger(i)?MARKETING_CAMPAIGNS[i]:null;if(!campaign)return false;const result=commitMarketingCampaign(runtime.S,campaign.id);if(!result.ok)return false;news('📣 Launch campaign committed: '+campaign.name+'.');R();hud();return true}
// Preserve each calendar offset on both a manual date change and late QA.
function moveLaunch(state,week) {
 const previous=state.lw;
 if(previous){
   rescheduleLaunchBanners(state,previous,week);
   for(const event of launchEvents(state).rows){
     if(event.eventStartWeek)event.eventStartWeek=Math.min(MAX_EVENT_WEEK,week+Math.max(0,event.eventStartWeek-previous));
   }
 }
 state.lw=week;
 scheduleLaunchLivestream(state);
}
function setLaunch() {
 const field=$('#launch-week'), state=runtime.S;
 if(state.ph!==2 || !field)return false;
 const week=Number(field.value);
 if(!Number.isSafeInteger(week) || week<=wk() || week>MAX_EVENT_WEEK){
   field.setCustomValidity?.('Choose week '+(wk()+1)+' through '+MAX_EVENT_WEEK+'.');
   field.reportValidity?.();
   return false;
 }
 if(week===state.lw)return true;
 const firstDate=!state.lw;
 moveLaunch(state,week);
 if(firstDate && state.qa)prepareManagerBanners(state);
 delete state.ui.lw;
 news('📅 Launch date set: week '+week+'.');
 R();hud();
 return true;
}
function launchGame({deferResults=false}={}){if(runtime.S.ph!==2||!runtime.S.g||!runtime.S.qa||runtime.S.mk==null||!runtime.S.lw||wk()<runtime.S.lw||!launchRosterReady()||!launchStandardBannerStatus(runtime.S).ready||postProductionAttention(runtime.S).events)return false;if(wk()>runtime.S.lw)moveLaunch(runtime.S,wk());
 clearManagerBanners(runtime.S,0);runtime.S.launchPublishedWeek=wk();runtime.S.ph=3;runtime.S.mau=1e3+marketingLaunchPlayers(runtime.S)+avgQ()*1500+launchSocialReach(runtime.S);runtime.S.sat=cl(avgQ()*20-MON[runtime.S.g.mon][2]+designImpact(runtime.S).satisfaction+rosterComposition(runtime.S).satisfactionDelta);
 const technology=runtime.S.launchTechnology||[];
 runtime.S.mau=technologyAudience(runtime.S.mau,[],technology);
 runtime.S.sat=cl(runtime.S.sat+technologyImpact(technology).satisfaction);
 const release=initialLaunchRelease(runtime.S);
 premiereLaunchLivestream(runtime.S,release);
 news('🚀 '+esc(runtime.S.g.n)+' is live!');post('just downloaded '+esc(runtime.S.g.n)+', let\'s go',1);
 if(deferResults){runtime.S.pendingResultId=release.id;return true}
 setSpeed(0);R();hud();
 showReleaseResults(runtime.S, { ok: true, release });return true}
function improvementQuote(state, aspect) {
  const quality = state?.q?.[aspect];
  return state?.ph === 3 && ASP.some(([key]) => key === aspect) && Number.isFinite(quality) && quality >= 0 && quality < 5
    ? researchProductionQuote(state, 'improvement', developmentCost(state, 12000 * (1 + Math.floor(quality))), 20 + Math.round(quality) * 10) : null;
}
function improve(a){const A=ASP.find(x=>x[0]===a),quote=improvementQuote(runtime.S,a);if(!A||!quote||!canCommissionForRelease(runtime.S,'improvement')||runtime.S.jobs['i:'+a]||projectCash(runtime.S)<quote.cost)return false;runtime.S.cash-=quote.cost;recordFinance(runtime.S,-quote.cost,'expense','Game development','Live game quality improvement');
 const job=runtime.S.jobs['i:'+a]=featureProduction(stagedJob(a,quote.need,A[1]));job.researchSnapshot=quote;
 runtime.S.improvementId=(runtime.S.improvementId||0)+1;
 job.releaseKey='improvement:'+a+':'+runtime.S.improvementId;job.releaseManaged=true;job.qualityManaged=true;R();hud();return true}

export { stagedJob, currentStage, migrateStages, need, missing, planCost, pay, avgQ, prodDone, launchRosterReady, hire, beginProd, toPost, setMk, setLaunch, launchGame, improve, improvementQuote, invSet };
