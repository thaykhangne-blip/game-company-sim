// One navigation contract for the original launch and every subsequent update.
// The launch keeps its historical "overview" identifier for saved games.
import { esc } from './utils.js';

const LAUNCH_TABS = [
  ['brief', 'CEO Brief'], ['overview', 'Release Planner'],
  ['features', 'Features'], ['gameplay', 'Gameplay'], ['story', 'Story'],
  ['art', 'Art'], ['audio', 'Audio'], ['tech', 'Technology'], ['comm', 'Community'],
  ['qa', 'QA & Polish'], ['roster', 'Roster'], ['economy', 'Economy'],
  ['events', 'Events'], ['banners', 'Banners'], ['marketing', 'Marketing']
];
const LIVE_TABS = [
  ['brief', 'CEO Brief'], ['releases', 'Release Planner'], ['bugfix', 'Bug Fixing'],
  ['features', 'Features'], ['roster', 'Roster'], ['improvements', 'Improvements'],
  ['cosmetics', 'Cosmetics'], ['events', 'Events'], ['endgame', 'End-game'],
  ['promotions', 'Promotion'], ['marketing', 'Marketing'], ['banners', 'Banners']
];
const PROJECT_GROUPS = [
  ['CEO Brief', ['brief'], ['brief']],
  ['Release Planner', ['overview'], ['releases']],
  ['Production', ['features', 'gameplay', 'story', 'art', 'audio', 'tech', 'comm', 'qa'],
    ['bugfix', 'features', 'improvements', 'endgame']],
  ['Content', ['roster', 'economy'], ['roster', 'cosmetics']],
  ['Engagement', ['events', 'banners', 'marketing'], ['events', 'banners', 'promotions', 'marketing']]
];

function projectWorkspaceNav(mode, selected, attention = {}, { rerunRequests = 0 } = {}) {
  const launch = mode === 'launch';
  const tabs = launch ? LAUNCH_TABS : LIVE_TABS;
  const handler = launch ? 'selectDevelopmentTab' : 'selectLiveTab';
  const mark = '<span class="pending-design-mark" aria-hidden="true">!</span>';
  const links = new Map(tabs.map(([id, label]) => {
    const reason = (Array.isArray(attention[id]) ? attention[id].join(' · ') : attention[id]) || '';
    const active = selected === id;
    return [id, { label, reason, button:
      '<button type="button" class="bt subnav-button ' + (active ? 'on' : '') +
      '" ' + (active ? 'aria-current="page" ' : '') +
      (reason ? 'aria-label="' + esc(label + ': ' + reason) + '" title="' + esc(reason) + '" ' : '') +
      'onclick="' + handler + "('" + id + "')\">" + esc(label) + (reason ? mark : '') +
      (!launch && id === 'banners' && rerunRequests ?
        '<span class="banner-demand-nav" title="Players are asking for reruns" aria-label="Rerun requests">💬</span>' : '') +
      '</button>' }];
  }));
  return '<nav class="subnav grouped-subnav' + (launch ? ' development-subnav' : '') +
    '" aria-label="' + (launch ? 'Launch-a-Game areas' : 'Live operations sections') + '">' +
    PROJECT_GROUPS.map(([name, launchIds, liveIds]) => {
      const ids = launch ? launchIds : liveIds;
      if (ids.length === 1) return links.get(ids[0]).button;
      const active = ids.includes(selected);
      const warnings = ids.filter(id => links.get(id).reason);
      const current = active ? links.get(selected).label : '';
      return '<details class="subnav-dropdown" name="workspace-nav-menu">' +
        '<summary class="bt subnav-button' + (active ? ' on' : '') + '" ' +
        'aria-label="' + esc(name + (current ? ', ' + current : '') +
          (warnings.length ? ', ' + warnings.length + ' areas need attention' : '')) + '">' +
        esc(name) + (current ? '<small> · ' + esc(current) + '</small>' : '') +
        (warnings.length ? mark : '') +
        '<svg class="subnav-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" ' +
        'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ' +
        'aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4"/></svg></summary>' +
        '<div class="subnav-dropdown-menu" role="group" aria-label="' + esc(name) + ' sections">' +
        ids.map(id => links.get(id).button).join('') + '</div></details>';
    }).join('') + '</nav>';
}

export { LAUNCH_TABS, LIVE_TABS, PROJECT_GROUPS, projectWorkspaceNav };

// Both planning surfaces use the committed schedule, including extensions.
export function releaseTiming(state,plan=null) {
  const week=plan ? plan.targetWeek : state.lw;
  const scheduled=Number.isSafeInteger(week) && week>0;
  const remaining=scheduled?week-(Math.floor(state.d/7)+1):null;
  const detail=!scheduled?(plan?'Not scheduled':'Set after production'):
    remaining===0?'This week':remaining<0?'Overdue':
      remaining+(remaining===1?' week left':' weeks left');
  return '<div class="project-release-week" data-release-week="'+(scheduled?week:'')+'">'+
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">'+
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4M8 15h3"/></svg>'+
    '<strong>Release week '+(scheduled?week:'—')+'</strong><span>'+detail+'</span></div>';
}
