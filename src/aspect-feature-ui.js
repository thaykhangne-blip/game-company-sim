import { orderCards } from './feature-orders-ui.js';
import { aspectFeature, aspectTracks, aspectSelections, aspectPrice, aspectScore } from './aspect-features.js';
import { featurePanelSummary, aspectIcons } from './feature-area-ui.js';
import { developmentCost } from './development-costs.js';
import { liveFeatureQuote, qualityFeatures } from './live-feature-plan.js';
import { canDevelopLive } from './research.js';
import { tierProgress, tierName } from './technology-research.js';
import { tierBadge, studyRows } from './feature-tier-ui.js';
import { researchStep } from './feature-research-ui.js';
import { esc, $f } from './utils.js';

const points=value=>Number(value.toFixed(2)).toString();
export const qualityText=value=>value.toFixed(2).replace(/(\.\d)0$/,'$1');

// Selections share the regular catalog, approval and package paths. Each
// button quotes the change to the current plan, including integration work.
export function aspectPanels(state,group,context){
  const {area,plan,history,editing,panels,remaining=Infinity,full=false}=context;
  const live=state.ph===3;
  if(plan?.updateKind==='hotfix')return '';
  const improvement=plan?.contentKeys?.some(key=>key.startsWith('improvement:'+group+':'));
  const base=live?Math.min(5,(state.q?.[group]||0)+Number(!!improvement)):area.baseQuality;
  const choices=live?aspectSelections(plan?.featurePicks,group):area.features;
  const selected=new Set(choices.map(item=>item.id));
  const pending=live?qualityFeatures(state,plan,true).filter(item=>item.group===group && !selected.has(item.id)):[];
  const score=aspectScore(base,[...pending,...choices]);
  const studying=live && (editing || !plan);
  const lab=live && canDevelopLive(state,'feature');
  const research=studying && !lab?researchStep(state,'feature-lab'):null;
  const capped=score>=5;
  const technology=panels[group]||'';
  // Rank only choices that can actually be added now. Use the incremental
  // score and workload on this draft, including integration and efficiency.
  let best=null;
  const groups=aspectTracks(group).map((track,index)=>{
    const chosen=track.features.filter(item=>selected.has(item.id));
    const owned=track.features.filter(item=>history?.shipped.has(item.id));
    const active=track.features.filter(item=>history?.active.has(item.id));
    if(!live && !editing && !chosen.length)return '';
    const status=[owned.length && owned.length+' in game',active.length && active.length+' in production',
      chosen.length && chosen.length+' selected'].filter(Boolean).join(' · ');
    const included=[...chosen,...active,...owned];
    const tiers=tierProgress(state,track.path);
    const badge=tierBadge(tiers);
    const preview=included.length?included:track.features.slice(0,3);
    const summary=[status,...preview.slice(0,3).map(item=>item.name),
      preview.length>3?'+'+(preview.length-3)+' more':''].filter(Boolean).join(' · ');
    const card=item=>{
      const {id,name}=item;
      const picked=selected.has(id);
      const existing=history?.active.get(id);
      const shipped=history?.shipped.has(id);
      if(!live && !editing && !picked)return '';
      if(existing)return orderCards(context,item);
      const liveState=shipped?'shipped':picked?'selected':lab?'available':'locked';
      const enabled=editing && !shipped && (!live || lab && !full && !picked);
      const attr=live?'data-pick-feature':'data-feature';
      const action=live?"toggleLiveFeature("+plan?.id+",'"+id+"')":"toggleLaunchFeature('"+id+"')";
      // Picked cards show their share of the approved total in selection
      // order. Unpicked cards preview the next addition to this area.
      const count=picked?choices.indexOf(item):choices.length;
      let detail=shipped?'In game':
        research?'Requires Feature laboratory':full && !picked?'All slots filled':!editing?(live?'Planning closed':'Included at launch'):'';
      if(!detail){
        const price=live?liveFeatureQuote(state,item,count):aspectPrice(item,count);
        const cost=live?price.cost:developmentCost(state,price.cost);
        const before=[...pending,...choices.slice(0,count)];
        const delta=aspectScore(base,[...before,item])-aspectScore(base,before);
        if(enabled && !picked && cost<=remaining && delta>0){
          const rate=delta/price.need;
          if(!best || rate>best.rate || rate===best.rate && cost<best.cost)
            best={id,name,rate,cost,delta,work:price.need};
        }
        detail=(live && picked?'Added to update · ':'')+$f(cost)+' · '+points(price.need)+' WP';
        detail+='<span class="aspect-gain">'+(delta?'+'+points(delta)+' pts':capped?'At maximum':'&lt;0.01 pts')+'</span>';
      }
      return '<button type="button" class="bt tech-option" data-aspect-option="'+id+'" '+
        (live?'data-live-feature="'+id+'" data-feature-state="'+liveState+'" ':'')+
        (enabled || live && editing && picked?attr+'="'+id+'" ':'')+
        (enabled?'onclick="'+action+'"':'disabled')+
        ' aria-pressed="'+!!(picked||shipped)+'">'+
        '<strong>'+esc(name)+
        '<span aria-hidden="true">'+(picked||shipped?'✓':enabled?'＋':'')+'</span></strong>'+
        '<small>'+detail+'</small></button>';
    };
    const retainedLaunch=chosen.some(item=>item.researchTier);
    const render=topic=>card(aspectFeature(topic.features[0]));
    const sets=live || editing && retainedLaunch?studyRows(state,tiers,{allowed:studying && lab,tracking:studying,
      production:render,retained:topic=>included.some(item=>item.id===topic.features[0])}):
      '<section class="study-tier" data-tier-level="1"><div class="tier-heading"><strong>Tier I</strong>'+
      '<span>Available at launch</span></div><div class="tech-options">'+
      (editing?tiers[0].starters.map(render):chosen.map(card)).join('')+'</div></section>'+
      (editing?'<details class="catalog-future" data-detail-key="future:'+track.path+'"><summary>After launch · '+
        tiers.reduce((sum,tier)=>sum+tier.studies.length,0)+' upgrades</summary>'+
        tiers.map(tier=>'<small>'+tierName(tier)+' · '+tier.studies.map(topic=>esc(topic.name)).join(' · ')+'</small>').join('')+
        '</details>':'');
    return '<details class="c tech-panel aspect-track" data-aspect-track="'+track.key+
      '" data-detail-key="aspect:'+(plan?.id||'launch')+':'+track.key+'">'+
      featurePanelSummary(aspectIcons[group][index],track.title,badge,summary,editing)+
      sets+'</details>';
  }).join('');
  if(!groups)return technology;
  const core=area?.next;
  const preferCore=!live && editing && core && core.cost<=remaining && core.points>0 &&
    (!best || core.points/core.work>=best.rate);
  const tip=preferCore?'Core features give the most points per WP here.':best?
    'Best gain per WP · <button type="button" class="catalog-link" onclick="showFeature(\''+best.id+
    '\')">'+esc(best.name)+'</button> · +'+points(best.delta)+' pts · '+$f(best.cost)+' · '+points(best.work)+' WP':
    capped?'Score at maximum':full?'Remove a selection to free a slot.':'';

  return '<div class="aspect-features" data-aspect-features="'+group+'">'+
    '<div class="aspect-score"><strong>Quality score</strong><b>'+
    (live && score!==(state.q?.[group]||0)?qualityText(state.q?.[group]||0)+' → ':'')+
    qualityText(score)+' / 5</b></div>'+
    '<div class="aspect-meter" aria-hidden="true"><i style="width:'+score*20+'%"></i></div>'+
    (research?'<div class="workspace-actions"><small>'+esc(research.label)+'</small>'+research.button+'</div>':
    editing?'<small class="mu">'+(live?'Before release maintenance. ':'')+
      (tip||'Each extra feature takes more work and costs more. Gains taper near 5.')+'</small>':'')+
    technology+groups+'</div>';
}
