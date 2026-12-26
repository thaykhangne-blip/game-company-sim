import { esc } from './utils.js';
import { uiIcon } from './ui-icons.js';
import { tierName } from './technology-research.js';
import { researchByKey, researchStatus } from './research.js';

export function tierBadge(tiers){
  const started=tiers.filter(t=>t.count).at(-1);
  return started?tierName(started)+(started.complete?'':' · '+started.count+'/'+started.total):'Basic';
}

// One row per tier. Future sets preview their names without presenting a
// purchase action. A learned aspect becomes a normal production choice.
export function studyRows(state,tiers,{allowed,production,retained,unlockPath}={}){
  const live=state.ph===3;
  const lab=!!unlockPath;
  return tiers.map((tier,i)=>{
    const {count,total,complete,studies}=tier;
    const previous=tiers[i-1];
    const gated=previous && !previous.complete;
    const locked=!live?'Research after launch':gated?'Finish '+tierName(previous):
      !allowed && !complete?(studies[0].requires.includes('feature-lab') &&
        !state.research?.unlocked?.['feature-lab']?'Requires Feature laboratory':'Planning closed'):'';
    const learned=count+'/'+total+' learned';
    const status=complete?'✓ '+learned:locked?(lab?learned+' · ':'')+locked:
      learned+(tiers[i+1]?' · Learn all to open '+tierName(tiers[i+1]):'');
    const retainedItems=studies.filter(topic=>retained?.(topic));
    const compact=(locked && !count && !retainedItems.length) || (complete && !production);
    const items=studies.map(topic=>{
      const name=esc(researchByKey(topic.id).name);
      const target=html=>lab?'<span class="lab-study" data-research-topic="'+topic.id+'">'+html+'</span>':html;
      if(compact)return target(name);
      const info=researchStatus(state,topic.id);
      if(info.unlocked && production)return production(topic);
      if(info.unlocked)return target('<span class="tier-learned">'+name+' ✓</span>');
      const canLearn=allowed && info.available;
      const label=locked|| (canLearn?'Learn · '+info.cost+' RP':
        (lab?info.cost+' RP · ':'')+'Need '+(info.cost-info.points)+' more RP');
      const button='<button type="button" class="bt tech-option" data-tier-locked '+
        (allowed && !gated?'data-research-tech="'+topic.id+'" ':'')+
        (canLearn?'onclick="researchTopic(\''+topic.id+'\')"':'disabled')+
        '><strong>'+name+'<span aria-hidden="true">'+uiIcon(lab && canLearn?'research':'lock')+'</span></strong><small>'+
        esc(label)+'</small></button>';
      return retainedItems.includes(topic)?'<div class="tier-retained">'+production(topic)+
        (live && !locked?button:'')+'</div>':target(button);
    });
    return '<section class="study-tier'+(compact?' is-compact':'')+'" data-tier-level="'+tier.tier+'">'+
      '<div class="tier-heading"><strong>'+tierName(tier)+'</strong><span>'+status+'</span>'+
      (lab && locked?unlockPath(state,tier):'')+'</div>'+
      (compact?'<small>'+items.join(' · ')+'</small>':
        '<div class="tech-options" style="--tier-size:'+total+'">'+items.join('')+'</div>')+'</section>';
  }).join('');
}
