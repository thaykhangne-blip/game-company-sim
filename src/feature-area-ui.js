import { ASP } from './feature-areas.js';
import { technologyGroups } from './game-technology.js';
import { runtime } from './state.js';
import { esc } from './utils.js';
import { uiIcon } from './ui-icons.js';

export const aspectIcons={
  gameplay:['launch','trophy','chart','planner','sliders'],
  story:['globe','book','banners','chat','brief'],
  art:['art','catalog','update','play','production'],
  audio:['music','play','sound','sliders','headphones'],
  tech:['globe','settings','server','bars','qa'],
  comm:['chat','people','headphones','news','heart']
};

export function featurePanelSummary(icon,label,badge,summary,editing) {
  return '<summary><span><strong>'+uiIcon(icon)+esc(label)+'<em>'+esc(badge)+'</em></strong>'+
    '<small>'+esc(summary)+'</small></span><b><span class="panel-action">'+(editing?'Configure':'View')+
    '</span><span class="rnd-nav-chevron" aria-hidden="true"></span></b></summary>';
}

const titles = {audio:'Audio & Music',tech:'Game Technology',comm:'Community & Support'};
function catalogArea(state) {
  return ASP.some(([key])=>key===state.ui?.featureArea) ? state.ui.featureArea : 'gameplay';
}

function areaButton(id, name, icon, active, detail, pending=false, research=false) {
  const settings = !research && technologyGroups.find(group=>group.area===id);
  const target=research?'data-lab-area="'+id+'" aria-controls="research-groups" onclick="setResearchFocus(\'area-'+id+'\')"':
    'data-live-area="'+id+'" aria-controls="catalog-'+id+'" onclick="chooseFeatureArea(\''+id+'\')"';
  return '<button type="button" class="bt live-area" '+target+' aria-pressed="'+active+'">'+
    '<strong><span aria-hidden="true">'+icon+'</span> '+esc(titles[id]||name)+
    (pending?'<span class="pending-design-mark" aria-label="Action required">!</span>':'')+'</strong>'+
    '<small>'+(settings?settings.label+' · ':'')+esc(detail)+'</small></button>';
}

function chooseFeatureArea(area) {
  if(!ASP.some(([key])=>key===area))return false;
  runtime.S.ui.featureArea=area;
  for(const button of document.querySelectorAll('[data-live-area]'))
    button.setAttribute('aria-pressed',String(button.dataset.liveArea===area));
  for(const panel of document.querySelectorAll('[data-feature-group]'))
    panel.hidden=panel.dataset.featureGroup!==area;
  return true;
}
export { areaButton, catalogArea, chooseFeatureArea };
