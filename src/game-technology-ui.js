import { projectResearch } from './company-resources.js';
import { researchStep, selectFeatureResearch } from './feature-research-ui.js';
import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { R, hud, toggleLaunchFeature } from './ui.js';
import { pendingReleasePlan } from './release-planning.js';
import { uiIcon } from './ui-icons.js';
import { tiersFor, optionTopic, hasTechnology, tierName } from './technology-research.js';
import { canDevelopLive, researchStatus } from './research.js';
import { researchProductionQuote } from './research-progression.js';
import { developmentCost } from './development-costs.js';
import { launchQuote, selectedLaunchFeatures } from './launch-features.js';
import { canPickFeatures, featureHistory, liveFeatureById, liveFeatureQuote, planTechnology, toggleFeaturePick } from './live-feature-plan.js';
import { technologyGroups, options, languages, baseTier, tier, forGroup, optionById,
  shippedTechnology, mergeTechnology, technologyCost, technologySummary, incrementalImpact } from './game-technology.js';

function changeTechnology(planId,id) {
  const state=runtime.S,plan=state.ph===3?pendingReleasePlan(state):null;
  if((plan?.id??0)!==planId || ![0,3].includes(state.ph))return false;
  const isBase=technologyGroups.some(group=>group.id===id);
  if(!optionById(id) && !isBase)return false;
  if(isBase && state.ph===0)return toggleLaunchFeature(id);
  const result=isBase ? toggleFeaturePick(state,plan,id) : planTechnology(state,plan,id);
  state.ui.technologyError=result.error||'';
  state.ui.technologyErrorGroup=result.error ? optionById(id)?.group || id : '';
  if(result.ok){
    delete state.ui.executiveMessage;
    delete state.ui.executiveError;
    delete state.ui.updateError;
  }
  R();hud();
  $('[data-tech-option="'+id+'"]')?.focus?.({preventScroll:true});
  return result.ok;
}

function quoteLabel(state,cost,work){
  const base=developmentCost(state,cost);
  const amount=state.ph===3 ? researchProductionQuote(state,'feature',base,work) : {cost:base,need:work};
  return $f(amount.cost)+' · '+Number(amount.need.toFixed(2))+' WP';
}

function tierProgress(state,group){
  const technologyTiers=tiersFor(group.branch);
  const completed=technologyTiers.filter(topic=>hasTechnology(state,topic)).length;
  const balance=projectResearch(state)+' RP';
  const lab=completed===technologyTiers.length?'All tiers unlocked':balance+' available';
  return '<div class="tech-research" data-tier-path="'+group.branch+'"><div><strong>'+group.label+' research</strong><span>'+lab+
    '</span><button type="button" class="bt" onclick="openTechnologyResearch(\''+group.branch+'\')">View research</button></div>'+
    '<ol>'+technologyTiers.map(topic=>{
      const status=researchStatus(state,topic.id);
      const price=status.cost+' RP';
      const title=tierName(topic);
      const action=status.unlocked?'<b>✓ Unlocked</b>':
        '<button type="button" class="bt'+(status.available?' on':'')+'" data-research-tech="'+topic.id+
        '" onclick="researchTopic(\''+topic.id+'\')"'+(status.available?'':' disabled')+
        ' aria-label="Research '+group.label+' '+title+' for '+price+'">'+
        (status.available?'Research':status.missing.length?'Requires '+tierName(technologyTiers[topic.tier-2]):'Need RP')+
        ' · '+price+'</button>';
      return '<li class="'+(status.unlocked?'is-done':status.available?'is-next':'')+'">'+
        '<strong>'+title+'</strong><small>'+esc(status.topic.effectDescription)+'</small>'+action+'</li>';
    }).join('')+'</ol></div>';
}
const lockIcon=uiIcon('lock');

function techOption(ctx,item){
  const {state,plan,previous,combined,locked}=ctx;
  const {id,section,requires}=item;
  const level=!!baseTier[section];
  const floor=level?tier(previous,section):null;
  const active=level?tier(combined,section).id===id:combined.includes(id);
  const shipped=level?item.cost<floor.cost || (ctx.shipped && floor.id===id):previous.includes(id);
  const missing=requires && !combined.includes(requires);
  const topic=optionTopic(id);
  const gated=!shipped && !hasTechnology(state,topic);
  const disabled=locked || gated || (!level && shipped) || missing || (level && (active || item.cost<floor.cost));
  const cost=item.cost-(floor?.cost||0),work=item.work-(floor?.work||0);
  const caption=shipped?'In game':gated?
    (ctx.live?tierName(topic)+' · '+researchStatus(state,topic.id).cost+' RP':'After launch · '+tierName(topic)):missing?'Requires DLSS':cost>0?quoteLabel(state,cost,work):'Included';
  const label=section==='text'?'Text':section==='voice'?'Voice':item.label;
  const accessible=label===item.label?label:item.label+' '+label.toLowerCase();
  return '<button type="button" class="bt tech-option" data-tech-option="'+id+'" aria-label="'+esc(accessible)+
    (gated?' · '+esc(caption):'')+'" aria-pressed="'+!!active+'"'+(gated?' data-tier-locked':'')+(disabled?' disabled':'')+' onclick="changeTechnology('+(plan?.id||0)+',\''+id+'\')">'+
    '<strong>'+esc(label)+'<span aria-hidden="true">'+(gated?lockIcon:shipped||active?'✓':missing?'':'＋')+'</span></strong>'+
    '<small>'+esc(caption)+'</small></button>';
}

function optionGrid(ctx,section,label){
  return '<fieldset class="tech-choice"><legend>'+label+'</legend><div class="tech-options" data-tech-section="'+section+'">'+
    options.filter(item=>item.section===section).map(item=>techOption(ctx,item)).join('')+'</div></fieldset>';
}
function languageSettings(ctx){
  return '<div class="tech-languages"><div class="tech-language tech-language-head">'+
    '<strong>Language</strong><strong>Text &amp; subtitles</strong><strong>Voice acting</strong></div>'+
    '<div class="tech-language"><b>English</b><span>Included</span><span>'+
    (ctx.shipped?'In game':ctx.picked?'Included':'With voice lines')+'</span></div>'+
    languages.map(([code,name])=>'<div class="tech-language"><b>'+esc(name)+'</b>'+
      techOption(ctx,optionById('text-'+code))+techOption(ctx,optionById('voice-'+code))+'</div>').join('')+'</div>';
}
function packagePrice(context,group){
  const {state,live,areas}=context;
  const price=live?liveFeatureQuote(state,liveFeatureById(group.id)):
    areas?.find(area=>area.key===group.area)?.next;
  return price?$f(price.cost)+' · '+Number((price.work??price.need).toFixed(2))+' WP':'';
}
function techGroup(context,group){
  const {state,plan,live,history,editing,planned,previous}=context;
  const {id}=group;
  const picked=planned.has(id);
  const shipped=history?.shipped.has(id)||false;
  const inProgress=history?.active.get(id);
  const researched=!live || canDevelopLive(state,'feature');
  const locked=!editing || !!inProgress || !researched;
  const ctx={...context,shipped,picked,locked};
  const owned=forGroup(previous,id);
  const status=inProgress?'In production':shipped?'In game':picked?'Selected':'';
  const step=editing && !researched?researchStep(state,'feature-lab'):null;
  const note=inProgress?[inProgress.name,technologySummary(inProgress.technology||[])].filter(Boolean).join(' · '):
    step?'Next · '+step.label:owned.length?technologySummary(owned):!editing?'':
    !picked && !shipped?'First selection adds the base feature for '+packagePrice(context,group)+'.':'';
  const control=!editing || inProgress?'':!researched?
    (step?.button||''):
    shipped && !picked?'':'<button type="button" class="bt" data-tech-option="'+id+
    '" onclick="changeTechnology('+(plan?.id||0)+',\''+id+'\')">'+
    (picked?shipped?'Clear upgrades':'Remove feature':'+ Add feature')+'</button>';
  return '<section data-tech-group="'+id+'" class="tech-group">'+
    '<div class="tech-group-heading"><div><strong>'+esc(liveFeatureById(id).name)+(status?' · '+status:'')+'</strong>'+
    (note?'<small>'+esc(note)+'</small>':'')+'</div>'+control+'</div>'+
    (id==='graphics'?optionGrid(ctx,'resolution','Maximum resolution')+
      optionGrid(ctx,'fps','Frame rate')+optionGrid(ctx,'gpu','Rendering & display'):
      id==='sound-effects'?optionGrid(ctx,'mix','Speaker mix')+optionGrid(ctx,'audio','Audio features'):
      optionGrid(ctx,'localization','Localization')+languageSettings(ctx))+'</section>';
}

// One read of the shipped and pending specs per render. Each parent category
// owns its details element so saved expansion, prices and unlocks stay local.
function technologyPanels(state,plan=null,{history=null,areas=null}={}){
  const live=state.ph===3;
  if(!state.g || plan?.updateKind==='hotfix')return {};
  const editing=live?canPickFeatures(plan):state.ph===0;
  if(live && !history)history=featureHistory(state);
  if(!live && editing && !areas)areas=launchQuote(state).areas;
  const planned=new Set(live?plan?.featurePicks||[]:selectedLaunchFeatures(state));
  const previous=live?shippedTechnology(state):[];
  const choices=(live?plan?.technologyPicks:state.launchTechnology)||[];
  const purchased=live?[...history.active.values()].filter(row=>plan?.contentKeys?.includes('u:'+row.id)):[];
  const pending=purchased.flatMap(row=>row.technology||[]);
  const combined=mergeTechnology(previous,[...pending,...choices]);
  const voice=planned.has('voices')||history?.shipped.has('voices')||purchased.some(row=>row.featureId==='voices');
  const textCount=1+combined.filter(id=>id.startsWith('text-')).length;
  const voiceCount=Number(!!voice)+combined.filter(id=>id.startsWith('voice-')).length;
  const summaries={
    graphics:[tier(combined,'resolution').label,tier(combined,'fps').label,...forGroup(combined,'graphics')
      .map(optionById).filter(item=>item.section==='gpu').map(item=>item.label)],
    'sound-effects':[tier(combined,'mix').label,...forGroup(combined,'sound-effects')
      .map(optionById).filter(item=>item.section==='audio').map(item=>item.label)],
    voices:[textCount===1?'English text':textCount+' text languages',
      voiceCount===0?'No voice acting':voiceCount===1?'English voices':voiceCount+' voice languages',
      ...forGroup(combined,'voices').map(optionById).filter(item=>item.section==='localization').map(item=>item.label)]
  };
  const context={state,plan,live,history,editing,planned,previous,combined,areas};
  const before=mergeTechnology(previous,pending);
  const panels={};
  for(const group of technologyGroups){
    const {id,label,area,branch,icon}=group;
    const selected=forGroup(choices,id);
    const {cost,work}=technologyCost(selected,previous);
    const effect=incrementalImpact(before,mergeTechnology(before,selected));
    const benefits=[effect.reach?'+'+effect.reach+'% audience reach':'',
      effect.satisfaction?'+'+effect.satisfaction+' satisfaction':''].filter(Boolean);
    const unlocked=tiersFor(branch).filter(topic=>hasTechnology(state,topic));
    const level=unlocked.length?tierName(unlocked.at(-1)):'Basic';
    const error=state.ui?.technologyErrorGroup===id && state.ui.technologyError;
    const summary=summaries[id].join(' · ');
    panels[area]='<details class="c tech-panel" data-tech-track="'+branch+'" data-detail-key="tech:'+
      (plan?.id||'launch')+':'+id+'">'+
      '<summary><span><strong>'+uiIcon(icon)+label+'<em>'+level+'</em></strong><small>'+esc(summary)+'</small></span>'+
      '<b>'+(editing?'Configure':'View')+'<span class="rnd-nav-chevron" aria-hidden="true"></span></b></summary>'+
      (selected.length && editing?'<div class="tech-impact" role="status"><span>Options · '+
        quoteLabel(state,cost,work)+'</span><b>'+benefits.join(' · ')+'</b></div>':'')+
      (error?'<p class="bad" role="alert">'+esc(error)+'</p>':'')+
      (live && editing?tierProgress(state,group):'')+techGroup(context,group)+'</details>';
  }
  return panels;
}

function openTechnologyResearch(branch){
  if(runtime.S.ph!==3 || !technologyGroups.some(group=>group.branch===branch))return;
  return selectFeatureResearch(branch);
}

export { technologyPanels, changeTechnology, openTechnologyResearch };
