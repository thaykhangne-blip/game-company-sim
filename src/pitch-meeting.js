import { managerForRing } from './manager-release-commission.js';
import { estimateUpdate } from './update-estimate.js';
import { GOAL_LIMITS } from './proposal-goals.js';
import { launchMarketingChoices, setLaunchMarketing } from './launch-marketing.js';
import { validStudioIdentity } from './studio-identity.js';
import { projectCash } from './company-resources.js';
import { DEPARTMENTS } from './organization-model.js';
import { managementCoverage } from './manager-coverage.js';
import { startSecondGame } from './game-portfolio.js';
import { GAME_THEMES, RPG_TYPES } from './game-concept.js';
import { launchQuote, setLaunchSelection } from './launch-features.js';
import { launchFeatureProposal } from './manager-launch-features.js';
import { guidedStudio } from './tutorial-model.js';
import { createUpdatePlan } from './release-planning.js';
import { TARGETS, STRATEGIES, WORKFORCE_POLICIES, QUALITY_POLICIES, initApproval,
  initialLiveApproval, migrateExecutivePlanning, saveExecutiveDirectives } from './executive-planning.js';
import { $f } from './utils.js';

const choices = rows => Object.fromEntries(rows.map(row=>[row.id,row.name]));
const yesNo = {yes:'Include',no:'Leave out'};
const campaign = {auto:'Optional',yes:'Include',no:'Leave out'};
const bundles = {
  core:['tutorial','prologue','portraits','sound-effects','graphics','notices'],
  expanded:['tutorial','bosses','prologue','bond-stories','portraits','battle-effects','sound-effects','graphics','notices','friends'],
  manual:[]
};
const count = (n,label) => n+' '+label+(n===1?'':'s');
const money = n => '$'+n.toLocaleString('en-US');
const pick = (key,label,options) => ({key,label,options});
const number = (key,label,min=0,max=TARGETS[key]?.max) => ({key,label,min,max});

// The pitch is an offer, never a commission. Use the same strategy history,
// team availability and pairing policy as the corresponding production draft.
export function pitchAgenda(state,mode,series='minor',week) {
  const live=mode==='update', major=live && series==='major', practice=guidedStudio(state);
  const plan=live ? {id:(state.releasePlanId||0)+1,status:'draft',versionBump:series,updateKind:'major',
    targetWeek:week,flagshipRequired:true,limitedRosterPolicy:1,bannerRequired:true,contentKeys:[],bugFixIds:[],bannerIds:[]} : null;
  const source=live ? {...state,releasePlans:[...state.releasePlans,plan]} :
    {...state,ph:0,g:{mechanics:'action-rpg'},launchFeatures:[],items:[],jobs:{}};
  const auth=live ? initialLiveApproval(source,plan) : initApproval(source);
  const d=auth.directives;
  const v={...d.targets,budget:d.budget,quality:d.quality,strategy:d.strategy,workforce:d.workforce};
  const packs={...bundles};
  if(live) {
    v.characters=Math.max(major?2:1,v.characters);
    v.events=Math.max(major?7:1,v.events);
    v.features=Math.max(major?5:0,v.features);
    v.characters4=d.rosterExtras.characters4?'yes':'no';
    v.weapons4=d.rosterExtras.weapons4?'yes':'no';
    v.banners='auto';
    v.cosmetics=major?'yes':'auto';
    v.promotions=major?'yes':'auto';
    v.endgame='auto';
    v.marketing='auto';
    v.livestream='auto';
  } else {
    v.limited=0;
    v.weapon=0;
    v.marketing='later';
    v.livestream='no';
    v.characters=Math.max(3,v.characters);
    v.theme=state.g?.theme==='fantasy'?'space':'fantasy';
    v.mechanics=state.g?.mechanics==='action-rpg'?'turn-based-rpg':'action-rpg';
    source.g={theme:v.theme,mechanics:v.mechanics};
    const suggested=managementCoverage(state,'development').available &&
      launchFeatureProposal({...source,executivePlanning:{launch:auth}});
    if(suggested)packs.manager=suggested.picks;
    v.pack=practice?'manual':suggested?'manager':'core';
  }
  const packChoices=Object.fromEntries(Object.entries(live?{}:packs).map(([key,ids])=>{
    const cost=launchQuote({...source,launchFeatures:ids}).cost;
    return [key,ids.length?({manager:'Manager picks',core:'Core',expanded:'Expanded'}[key])+
      ' · '+ids.length+' features · '+$f(cost):'Choose in Features'];
  }));
  const delivery=live && managerForRing(state,'marketing')?
    {...campaign,auto:'Manager decides'}:campaign;
  const slots={auto:'Automatic',...Object.fromEntries(Array.from({length:GOAL_LIMITS.banners},(_,i)=>
    [String(i+1),count(i+1,'banner')]))};
  const {campaigns,streams}=launchMarketingChoices();
  const areas=[];
  function offer(id,fields,say) {
    const dept=DEPARTMENTS.find(row=>row.id===id);
    const fallback=live && (id==='operations'?'events':id==='marketing'?'marketing':null);
    const speaker=fallback?managerForRing(state,fallback)?.name || null:
      managementCoverage(state,id).head?.employee.name || null;
    areas.push({id,label:dept.name,speaker,fields,say});
  }
  offer('development', live ? [
    number('features','Features',major?5:0),number('characters','5★ pairs',major?2:1,2),
    pick('characters4','4★ character',yesNo),pick('weapons4','4★ weapon',yesNo),
    number('improvements','Improvements')
  ] : [
    ...(!practice?[pick('theme','World theme',choices(GAME_THEMES)),pick('mechanics','Combat',choices(RPG_TYPES)),
      pick('pack','Launch features',packChoices)]:[]),
    number('characters','5★ characters',3),number('weapons','5★ weapons')
  ], a=>live ?
    [a.features && count(a.features,'feature'),a.improvements && count(a.improvements,'improvement'),
      a.characters+' 5★ '+(a.characters===1?'hero with signature weapon':'heroes with signature weapons'),
      a.characters4==='yes' && '4★ hero',a.weapons4==='yes' && '4★ weapon'].filter(Boolean).join(' · ') :
    (practice?'Pick the concept and features in practice. ':choices(GAME_THEMES)[a.theme]+' · '+choices(RPG_TYPES)[a.mechanics]+
      ' · '+packChoices[a.pack]+'. ')+count(a.characters,'five-star character')+' and '+count(a.weapons,'five-star weapon')+'.');
  offer('operations',[number('events','Events',live?(major?7:1):0),
    ...(live?[pick('banners','Planned banners',slots),pick('endgame','End-game',campaign),
      ...(major?[]:[pick('cosmetics','Cosmetic',campaign),pick('promotions','Shop offer',campaign)])]:
      practice?[]:[number('limited','Limited character banners',0,2),number('weapon','Limited weapon banners',0,2)])], a=>live ?
    'Run one flagship event'+(a.events>1?' and '+count(a.events-1,'smaller event'):'')+
      ' · '+(a.banners==='auto'?'At least 1 banner':slots[a.banners])+
      (a.cosmetics==='yes'?' · Cosmetic':'')+(a.promotions==='yes'?' · Shop offer':'')+
      (a.endgame==='yes'?' · End-game':'') :
    (a.limited||a.weapon?'Standard banner · '+a.limited+' Limited character · '+a.weapon+' Limited weapon · '+count(a.events,'event'):
      a.events?'Open with '+count(a.events,'event')+'.':'Focus on the standard banner, with no launch events.'));
  offer('marketing',[pick('strategy','Strategy',STRATEGIES),...(live?[
    pick('marketing','Campaign',delivery),pick('livestream','Livestream',delivery)]:practice?[]:[
    pick('marketing','Launch campaign',campaigns),pick('livestream','Livestream',streams)])],
    a=>STRATEGIES[a.strategy]+(live?' · Campaign: '+delivery[a.marketing]+' · Livestream: '+delivery[a.livestream]:
      !practice?' · '+(a.marketing==='later'?'Choose campaign later':campaigns[a.marketing])+
        (a.livestream==='yes'?' · Livestream on launch day':' · No livestream'):
      '. '+({balanced:'Introduce the world and its heroes together.',audience:'Build a community before launch.',
        gameplay:'Show the combat in action.',roster:'Lead with the launch cast.'}[a.strategy])));
  offer('qa',[pick('quality','Quality policy',QUALITY_POLICIES),...(live?[number('patches','Quality patches')]:[])],
    a=>QUALITY_POLICIES[a.quality]+(live?' · '+a.patches+' quality '+(a.patches===1?'patch':'patches')+'.':
      '. Test the launch build before scheduling banners.'));
  offer('hr',[pick('workforce','Workload',WORKFORCE_POLICIES)],a=>WORKFORCE_POLICIES[a.workforce]+'. '+
    ({sustainable:'Keep overtime to a minimum.',flexible:'Use overtime for short bottlenecks.',ambitious:'Prioritize the deadline.'}[a.workforce]));
  offer('finance',[number('budget','Budget ceiling ($)',1,1000000000)],
    a=>'Cap spending at '+money(a.budget)+' against '+money(Math.floor(projectCash(source)))+' available.');
  return {mode,series,areas,values:{...v},defaults:v,packs,practice};
}

export function pitchProblem(area,values) {
  for(const {key,label,min,max,options} of area.fields) {
    const val=values[key];
    if(options ? !Object.hasOwn(options,val) : !Number.isSafeInteger(val)||val<min||val>max)
      return {key,error:options?'Choose '+label.toLowerCase()+'.':label+' must be a whole number from '+min+' to '+max+'.'};
  }
}

function liveTerms(v) {
  const goals={};
  for(const key of ['marketing','livestream','endgame','cosmetics','promotions']){
    if(v[key]!=='auto' && !(v.series==='major' && ['cosmetics','promotions'].includes(key)))
      goals[key]=Number(v[key]==='yes');
  }
  if(v.banners!=='auto')goals.banners=Number(v.banners);
  return {targets:{features:v.features,characters:v.characters,weapons:v.characters,
      events:v.events,patches:v.patches,improvements:v.improvements},
    rosterExtras:{characters4:v.characters4==='yes',weapons4:v.weapons4==='yes'},
    ...(Object.keys(goals).length?{goals}:{})};
}
export function pitchEstimate(state,agenda,targetWeek) {
  return estimateUpdate(state,{id:(state.releasePlanId||0)+1,updateKind:'major',
    versionBump:agenda.series,targetWeek},liveTerms({...agenda.values,series:agenda.series}));
}

// Stage the real creation path in isolation. Only an explicit wrap-up can
// publish this copy, so even crew fees and the next plan ID are cancellable.
export function preparePitch(state,agenda,details) {
  for(const area of agenda.areas) {
    const problem=pitchProblem(area,agenda.values);
    if(problem)return problem;
  }
  const {mode,values:v}=agenda;
  const next=structuredClone(state);
  let plan=null;
  if(mode==='update') {
    if(!next.g || next.ph!==3 || agenda.series!==details.series)return {error:'Reopen the update for this game.'};
    migrateExecutivePlanning(next);
    const result=createUpdatePlan(next,details.name,'major',details.series,details.targetWeek);
    if(!result.ok)return result;
    plan=result.plan;
  } else {
    if(mode==='second') {
      const error=startSecondGame(next,details.game,details.hire);
      if(error)return {error};
    } else {
      if(next.g || next.ph!==0 || !validStudioIdentity(next.studio))
        return {error:'Open the first game from your studio.'};
      next.g={...details.game,mon:1,theme:null,mechanics:null};
      next.launchFeatures=[];
      next.executivePlanning={version:1,launch:initApproval(next)};
      next.ui={...next.ui,tab:'dev',devTab:'brief'};
    }
    if(!agenda.practice)Object.assign(next.g,{theme:v.theme,mechanics:v.mechanics});
    if(!setLaunchSelection(next,agenda.packs[v.pack]))return {error:'Review the launch features.'};
  }
  const auth=plan?plan.executive:next.executivePlanning.launch;
  const directives={...auth.directives,strategy:v.strategy,quality:v.quality,workforce:v.workforce,budget:v.budget,
    targets:{features:plan?v.features:next.launchFeatures.length,characters:v.characters,weapons:plan?v.characters:v.weapons,
      events:v.events,patches:plan?v.patches:0,improvements:plan?v.improvements:0}};
  if(plan) {
    Object.assign(directives,liveTerms({...v,series:agenda.series}));
  } else if (!agenda.practice) {
    directives.launchBanners={limited:v.limited,weapon:v.weapon};
    setLaunchMarketing(directives,v.marketing,v.livestream);
  }
  const saved=saveExecutiveDirectives(next,directives,plan?.id??null);
  if(!saved.ok)return saved;
  auth.pitch=agenda.areas.map(area=>({id:area.id,speaker:area.speaker,
    edited:area.fields.some(({key})=>v[key]!==agenda.defaults[key])}));
  return {next,plan,details,auth,quote:plan?null:launchQuote(next)};
}
