import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { R, hud, toggleLaunchFeature } from './ui.js';
import { pendingReleasePlan } from './release-planning.js';
import { technologyTiers, optionTopic, hasTechnology, tierName } from './technology-research.js';
import { canDevelopLive, researchStatus } from './research.js';
import { researchProductionQuote } from './research-progression.js';
import { developmentCost } from './development-costs.js';
import { launchQuote, selectedLaunchFeatures } from './launch-features.js';
import { canPickFeatures, featureHistory, liveFeatureById, liveFeatureQuote, planTechnology, toggleFeaturePick } from './live-feature-plan.js';
import { technologyGroups, options, languages, baseTier, tier, forGroup, optionById,
  shippedTechnology, mergeTechnology, technologyCost, technologySummary, incrementalImpact } from './game-technology.js';

function setTechnologyView(group){
  if(!technologyGroups.some(item=>item.id===group))return;
  runtime.S.ui.technologyView=group;
  for(const tab of document.querySelectorAll('[data-tech-tab]'))
    tab.setAttribute('aria-pressed',String(tab.dataset.techTab===group));
  for(const panel of document.querySelectorAll('[data-tech-group]'))
    panel.hidden=panel.dataset.techGroup!==group;
}

function changeTechnology(planId,id) {
  const state=runtime.S,plan=state.ph===3?pendingReleasePlan(state):null;
  if((plan?.id??0)!==planId || ![0,3].includes(state.ph))return false;
  const isBase=technologyGroups.some(group=>group.id===id);
  if(!optionById(id) && !isBase)return false;
  if(isBase && state.ph===0)return toggleLaunchFeature(id);
  const result=isBase ? toggleFeaturePick(state,plan,id) : planTechnology(state,plan,id);
  state.ui.technologyError=result.error||'';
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

function tierProgress(state){
  const completed=technologyTiers.filter(topic=>hasTechnology(state,topic)).length;
  const balance=(state.research?.points||0)+' RP';
  const lab=completed===technologyTiers.length?'All tiers unlocked':balance+' available';
  return '<div class="tech-research"><div><strong>Game technology</strong><span>'+lab+
    '</span><button type="button" class="bt" onclick="selectTab(\'research\')">Research</button></div>'+
    '<ol>'+technologyTiers.map(topic=>{
      const status=researchStatus(state,topic.id);
      const price=topic.cost+' RP';
      const title=tierName(topic);
      const action=status.unlocked?'<b>✓ Unlocked</b>':
        '<button type="button" class="bt'+(status.available?' on':'')+'" data-research-tech="'+topic.id+
        '" onclick="researchTopic(\''+topic.id+'\')"'+(status.available?'':' disabled')+
        ' aria-label="Research '+title+' for '+price+'">'+
        (status.available?'Research':status.missing.length?'Requires '+tierName(technologyTiers[topic.tier-2]):'Need RP')+
        ' · '+price+'</button>';
      return '<li class="'+(status.unlocked?'is-done':status.available?'is-next':'')+'">'+
        '<strong>'+title+'</strong><small>'+esc(topic.description)+'</small>'+action+'</li>';
    }).join('')+'</ol></div>';
}
const lockIcon='<svg width="14" height="16" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">'+
  '<rect x="2.5" y="7" width="11" height="9" rx="2"/><path d="M5 7V5a3 3 0 0 1 6 0v2m-3 4v1.5"/></svg>';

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
    (ctx.live?tierName(topic)+' · '+topic.cost+' RP':'After launch · '+tierName(topic)):missing?'Requires DLSS':cost>0?quoteLabel(state,cost,work):'Included';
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
  const {state,plan,live,history,editing,planned,area,previous}=context;
  const {id,name}=group;
  const picked=planned.has(id);
  const shipped=history?.shipped.has(id)||false;
  const inProgress=history?.active.get(id);
  const researched=!live || canDevelopLive(state,'feature');
  const locked=!editing || !!inProgress || !researched;
  const ctx={...context,shipped,picked,locked};
  const owned=forGroup(previous,id);
  const status=inProgress?'In production':shipped?'In game':picked?'Selected':'';
  const note=inProgress?[inProgress.name,technologySummary(inProgress.technology||[])].filter(Boolean).join(' · '):
    editing && !researched?'Unlock Feature laboratory in Research.':owned.length?technologySummary(owned):!editing?'':
    !picked && !shipped?'First selection adds the base feature for '+packagePrice(context,group)+'.':'';
  const control=!editing || inProgress?'':!researched?
    '<button type="button" class="bt" onclick="selectTab(\'research\')">Research</button>':
    shipped && !picked?'':'<button type="button" class="bt" data-tech-option="'+id+
    '" onclick="changeTechnology('+(plan?.id||0)+',\''+id+'\')">'+
    (picked?shipped?'Clear upgrades':'Remove feature':'+ Add feature')+'</button>';
  return '<section data-tech-group="'+id+'" class="tech-group"'+(area===id?'':' hidden')+'>'+
    '<div class="tech-group-heading"><div><strong>'+esc(name)+(status?' · '+status:'')+'</strong>'+
    (note?'<small>'+esc(note)+'</small>':'')+'</div>'+control+'</div>'+
    (id==='graphics'?optionGrid(ctx,'resolution','Maximum resolution')+
      optionGrid(ctx,'fps','Frame rate')+optionGrid(ctx,'gpu','Rendering & display'):
      id==='sound-effects'?optionGrid(ctx,'mix','Speaker mix')+optionGrid(ctx,'audio','Audio features'):
      optionGrid(ctx,'localization','Voice production')+languageSettings(ctx))+'</section>';
}

function technologyPanel(state,plan=null,{history=null,areas=null}={}){
  const live=state.ph===3;
  if(!state.g || plan?.updateKind==='hotfix')return '';
  const editing=live?canPickFeatures(plan):state.ph===0;
  if(live && !history)history=featureHistory(state);
  if(!live && editing && !areas)areas=launchQuote(state).areas;
  const planned=new Set(live?plan?.featurePicks||[]:selectedLaunchFeatures(state));
  const previous=live?shippedTechnology(state):[];
  const choices=(live?plan?.technologyPicks:state.launchTechnology)||[];
  const purchased=live?[...history.active.values()].filter(row=>plan?.contentKeys?.includes('u:'+row.id)):[];
  const pending=purchased.flatMap(row=>row.technology||[]);
  const combined=mergeTechnology(previous,[...pending,...choices]);
  const area=technologyGroups.find(group=>group.id===state.ui?.technologyView)?.id || 'graphics';
  const voice=planned.has('voices')||history?.shipped.has('voices')||purchased.some(row=>row.featureId==='voices');
  const textCount=1+combined.filter(id=>id.startsWith('text-')).length;
  const voiceCount=Number(!!voice)+combined.filter(id=>id.startsWith('voice-')).length;
  const summary=[tier(combined,'resolution').label,tier(combined,'fps').label,tier(combined,'mix').label,
    textCount===1?'English text':textCount+' text languages',
    voiceCount===0?'No voice acting':voiceCount===1?'English voices':voiceCount+' voice languages'];
  const effect=incrementalImpact(mergeTechnology(previous,pending),combined);
  if(pending.length)summary.unshift('Planned');
  const context={state,plan,live,history,editing,planned,area,previous,combined,areas};
  const {cost,work}=technologyCost(choices,previous);
  const benefits=[effect.reach?'+'+effect.reach+'% audience reach':'',
    effect.satisfaction?'+'+effect.satisfaction+' satisfaction':''].filter(Boolean);
  return '<details class="c tech-panel" data-detail-key="tech:'+(plan?.id||'launch')+'">'+
    '<summary><span><strong>Graphics, sound &amp; languages</strong><small>'+summary.join(' · ')+'</small></span>'+
    '<b>'+(editing?'Configure':'View')+'<span class="rnd-nav-chevron" aria-hidden="true"></span></b></summary>'+
    (live && editing?tierProgress(state):'')+
    '<div class="tech-nav" role="group" aria-label="Technology">'+technologyGroups.map(group=>
      '<button type="button" class="bt" data-tech-tab="'+group.id+'" aria-pressed="'+(area===group.id)+
      '" onclick="setTechnologyView(\''+group.id+'\')">'+group.label+'</button>').join('')+'</div>'+
    (choices.length && editing?'<div class="tech-impact" role="status"><span>Options · '+
      quoteLabel(state,cost,work)+'</span><b>'+benefits.join(' · ')+'</b></div>':'')+
    (state.ui?.technologyError?'<p class="bad" role="alert">'+esc(state.ui.technologyError)+'</p>':'')+
    technologyGroups.map(group=>techGroup(context,group)).join('')+'</details>';
}

export { technologyPanel, changeTechnology, setTechnologyView };
