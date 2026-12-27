// Build only the selected practice scenario, in a freshly initialized child
// runtime. Resolve prior milestones without advancing the player's calendar.
import { runtime, rnd, wk } from './state.js';
import { guideChapter, guidedLaunchFeatures, nextRecruit, starterTeam, starterManagers, validChapter } from './tutorial-model.js';
import { approveExecutivePlan } from './executive-planning.js';
import { hireManagerCandidate } from './department-managers.js';
import { pitchAgenda, preparePitch } from './pitch-meeting.js';
import { chooseGameTheme, chooseGameMechanics } from './game-concept.js';
import { setLaunchSelection } from './launch-features.js';
import { refreshCandidates, recruitEmployee } from './studio-staff.js';
import { beginProd, toPost, launchGame } from './development.js';
import { approveDesignPlan, strategyDesignChoices } from './design-plan.js';
import { autoCommissionRosterModel } from './roster-auto.js';
import { work, commissionUpdate } from './simulation.js';
import { commitMarketingCampaign } from './marketing.js';
import { saveBanner } from './banners.js';
import { unlockResearch } from './research.js';
import { createUpdatePlan, saveReleasePlan } from './release-planning.js';
import { managerRosterBlueprint } from './manager-roster-blueprint.js';
import { quoteRosterScope, quoteRosterCommissionPlan, defaultRosterCommissionPlan } from './roster-commission-plan.js';
import { recordFinance } from './finance-model.js';
import { GACHA_SETUP_COST } from './development-costs.js';

function requireStep(result) {
  if (result!==true && !result?.ok) throw Error(result?.error || 'Could not prepare this practice chapter.');
  return result;
}

function hireTeam(s) {
  s.studio={name:'Aurora Games',ceo:'Alex Morgan'};
  s.ui={tab:'ceo',ceoTab:'overview'};
  requireStep(refreshCandidates(s));
  for (const _ of starterTeam) requireStep(recruitEmployee(s,nextRecruit(s)?.candidate?.id));
  for (const {id} of starterManagers) {
    const candidate=s.staff.candidates.find(person=>person.role===id);
    requireStep(hireManagerCandidate(s,id,candidate?.id));
  }
}

function firstPitch(s) {
  const result=preparePitch(s,pitchAgenda(s,'first'),{
    game:{n:'Starfall Chronicles',logo:'⭐',col:'#7c5cff'}
  });
  if (!result.next) throw Error(result.error || 'Could not prepare the first pitch.');
  Object.assign(s,result.next);
  s.firstGameGuide.intro=3;
  s.ui.devTab='overview';
  requireStep(chooseGameTheme(s,'space'));
  requireStep(chooseGameMechanics(s,'action-rpg'));
  requireStep(setLaunchSelection(s,[...guidedLaunchFeatures('bosses'),'aspect-gameplay-combat-sandbox']));
  requireStep(approveExecutivePlan(s));
  requireStep(beginProd());
}

// Use the same design approvals, character commissions, job completion and
// quality checks as a full run. The sample game already has its gacha setup.
function finishWork(s,ready) {
  for (const key of Object.keys(s.jobs)) {
    const choices=strategyDesignChoices(s,key);
    if (choices.length) requireStep(approveDesignPlan(s,key,choices));
  }
  for (let step=0;!ready() && step<160;step++) work();
  requireStep(ready());
}

function production(s) {
  s.gacha={currency:'Crystals',access:'Earned and purchased',cost:160,rate:0.8,
    mid:5.1,pity:90,featured:50,carry:true,featuredGuarantee:false};
  s.cash-=GACHA_SETUP_COST;
  recordFinance(s,-GACHA_SETUP_COST,'expense','Game development','Gacha system');
  s.framework={elements:['Flame','Frost','Storm'],roles:['Damage','Support','Tank'],
    types:['Sword','Staff','Bow'],functions:['Attack','Healing']};
  for (let i=0;i<8;i++) requireStep(autoCommissionRosterModel(s,'auto',rnd));
  finishWork(s,()=>!Object.keys(s.jobs).length);
  requireStep(toPost());
}

function launch(s) {
  finishWork(s,()=>!!s.qa);
  requireStep(commitMarketingCampaign(s,'community'));
  s.lw=wk()+1;
  requireStep(saveBanner(s,{name:'Standard',kind:'standard',pool:s.items.map(item=>item.id),s:s.lw,w:null}));
  s.d+=7;
  requireStep(launchGame({deferResults:true}));
  delete s.pendingResultId;
  s.ui.tab='ceo';
  s.ui.ceoTab='overview';
}

function prepareUpdate(s) {
  for (const id of ['roster-expansion','signature-weapons','events']) requireStep(unlockResearch(s,id));
  const {plan}=requireStep(createUpdatePlan(s,'Starlight Festival','major','minor',wk()+10));
  requireStep(approveExecutivePlan(s,plan.id));
  const pair=managerRosterBlueprint(s,plan,{targets:{characters:1,weapons:1}});
  requireStep(pair.valid);
  const contentKeys=[];
  for (const {item} of pair.entries) {
    const hero=item.t==='5c';
    Object.assign(item,quoteRosterScope(s,item.t),{done:0,pw:0,e:hero?'⭐':'⚔️'});
    const {job,extraCost}=quoteRosterCommissionPlan(item,defaultRosterCommissionPlan(hero?'character':'weapon'),s);
    item.need=job.need;
    item.productionCost=item.cost+extraCost;
    s.iid=item.id;
    s.items.push(item);
    const key='r:'+item.id;
    s.jobs[key]={...job,qualityManaged:true,releaseManaged:true,researchSnapshot:item.researchSnapshot};
    contentKeys.push(key);
    s.cash-=item.productionCost;
    recordFinance(s,-item.productionCost,'expense','Roster production','Commission '+item.n);
  }
  requireStep(commissionUpdate('event','headline-story'));
  contentKeys.push('u:'+s.updateId);
  requireStep(saveReleasePlan(s,{name:plan.name,notes:'',contentKeys,targetWeek:plan.targetWeek,autoPublish:true},plan.id));
  s.ui.tab='live';
  s.ui.liveTab='brief';
  s.ui.activeReleasePlanId=plan.id;
}

export function prepareChapter(chapter) {
  const s=runtime.S;
  if (!validChapter(chapter) || runtime.accountMode!=='practice' || runtime.storageMode!=='practice' ||
      !s?.firstGameGuide || s.g || s.d) throw Error('A fresh practice studio is required.');
  const milestones=[hireTeam,firstPitch,production,launch,prepareUpdate];
  for (const prepare of milestones.slice(0,chapter)) prepare(s);
  requireStep(guideChapter(s)===chapter);
  s.firstGameGuide.chapter=chapter;
  runtime.tab=s.ui.tab || 'dev';
}
