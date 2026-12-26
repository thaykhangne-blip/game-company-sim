import { aspectFeature, aspectTracks, aspectSelections, aspectPrice, aspectScore, plannedAspectFeatures } from './aspect-features.js';
import { featurePanelSummary } from './feature-area-ui.js';
import { developmentCost } from './development-costs.js';
import { liveFeatureQuote } from './live-feature-plan.js';
import { canDevelopLive } from './research.js';
import { tierProgress } from './technology-research.js';
import { tierBadge, studyRows } from './feature-tier-ui.js';
import { researchStep } from './feature-research-ui.js';
import { esc, $f } from './utils.js';

const icons={
  gameplay:['launch','trophy','chart','planner','sliders'],
  story:['globe','book','banners','chat','brief'],
  art:['art','catalog','update','play','production'],
  audio:['music','play','sound','sliders','headphones'],
  tech:['globe','settings','server','bars','qa'],
  comm:['chat','people','headphones','news','heart']
};
const points=value=>Number(value.toFixed(2)).toString();
export const qualityText=value=>value.toFixed(2).replace(/(\.\d)0$/,'$1');

// Selections share the regular catalog, approval and package paths. Each
// button quotes the change to the current plan, including integration work.
export function aspectPanels(state,group,{area,plan,history,editing,panels}){
  const live=state.ph===3;
  if(plan?.updateKind==='hotfix')return '';
  const pending=live?plannedAspectFeatures(state,plan,group):[];
  const improvement=plan?.contentKeys?.some(key=>key.startsWith('improvement:'+group+':'));
  const base=live?Math.min(5,(state.q?.[group]||0)+Number(!!improvement)):area.baseQuality;
  const choices=live?aspectSelections(plan?.featurePicks,group):area.features;
  const selected=new Set(choices.map(item=>item.id));
  const score=aspectScore(base,[...pending,...choices]);
  const studying=live && (editing || !plan);
  const lab=live && canDevelopLive(state,'feature');
  const research=studying && !lab?researchStep(state,'feature-lab'):null;
  const capped=score>=5;
  const technology=panels[group]||'';
  const table=aspectTracks(group).map((track,index)=>{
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
      const enabled=editing && !existing && !shipped && (!live || lab);
      const attr=live?'data-pick-feature':'data-feature';
      const action=live?"toggleLiveFeature("+plan?.id+",'"+id+"')":"toggleLaunchFeature('"+id+"')";
      // Picked cards show their share of the approved total in selection
      // order. Unpicked cards preview the next addition to this area.
      const count=picked?choices.indexOf(item):choices.length;
      let detail=shipped?'In game':existing?(existing.ready?'Ready for release':'In production'):
        research?research.label:!editing?(live?'Planning closed':'Included at launch'):'';
      if(!detail){
        const price=live?liveFeatureQuote(state,item,count):aspectPrice(item,count);
        const cost=live?price.cost:developmentCost(state,price.cost);
        const before=[...pending,...choices.slice(0,count)];
        const delta=aspectScore(base,[...before,item])-aspectScore(base,before);
        detail=$f(cost)+' · '+points(price.need)+' WP';
        detail+='<span class="aspect-gain">'+(delta?'+'+points(delta)+' pts':capped?'At maximum':'&lt;0.01 pts')+'</span>';
      }
      return '<button type="button" class="bt tech-option" data-aspect-option="'+id+'" '+
        (enabled?attr+'="'+id+'" onclick="'+action+'"':'disabled')+
        ' aria-pressed="'+!!(picked||existing||shipped)+'">'+
        '<strong>'+esc(name)+
        '<span aria-hidden="true">'+(picked||existing||shipped?'✓':enabled?'＋':'')+'</span></strong>'+
        '<small>'+detail+'</small></button>';
    };
    const basic=track.features.filter(item=>!item.researchTier).map(card).join('');
    const sets=!live && !editing?chosen.filter(item=>item.researchTier).map(card).join(''):
      studyRows(state,tiers,{allowed:studying && lab,
        production:topic=>card(aspectFeature(topic.features[0])),
        retained:topic=>included.some(item=>item.id===topic.features[0])});
    return '<details class="c tech-panel aspect-track" data-aspect-track="'+track.key+
      '" data-detail-key="aspect:'+(plan?.id||'launch')+':'+track.key+'">'+
      featurePanelSummary(icons[group][index],track.title,badge,summary,editing)+
      (basic?'<section class="study-tier"><div class="tier-heading"><strong>Basic</strong></div>'+
        '<div class="tech-options">'+basic+'</div></section>':'')+sets+'</details>';
  }).join('');
  if(!table)return technology;
  return '<div class="aspect-features" data-aspect-features="'+group+'">'+
    '<div class="aspect-score"><strong>Improvement score</strong><b>'+
    (live && score!==(state.q?.[group]||0)?qualityText(state.q?.[group]||0)+' → ':'')+
    qualityText(score)+' / 5</b></div>'+
    '<div class="aspect-meter" aria-hidden="true"><i style="width:'+score*20+'%"></i></div>'+
    (research?'<div class="workspace-actions"><small>'+esc(research.label)+'</small>'+research.button+'</div>':
    editing?'<small class="mu">'+(live?'Before release maintenance. ':'')+
      'Each extra feature takes more work and costs more. Gains taper near 5.</small>':'')+
    technology+table+'</div>';
}
