import { uiIcon } from './ui-icons.js';
// One navigation contract for the original launch and every subsequent update.
// The launch keeps its historical "overview" identifier for saved games.
import { esc } from './utils.js';
import { ASP } from './config.js';

const LIVE_TABS = [
  ['brief', 'CEO Brief'], ['releases', 'Release Planner'], ['bugfix', 'Bug Fixing'],
  ['features', 'Features'], ['roster', 'Roster'], ['improvements', 'Improvements'],
  ['cosmetics', 'Cosmetics'], ['events', 'Events'], ['endgame', 'End-game'],
  ['promotions', 'Promotion'], ['marketing', 'Marketing'], ['banners', 'Banners']
];
// Keep historical save keys, but derive every visible label and group from
// updates. Feature areas remain addressable from readiness rings and old saves.
const launchId = id => ({ releases:'overview', bugfix:'qa', promotions:'economy' })[id] || id;
const LAUNCH_TABS = LIVE_TABS.map(([id,label]) => [launchId(id),
  id==='bugfix'?'Release QA':id==='promotions'?'Gacha & shop':label]);
const LIVE_ONLY = new Set(['improvements','endgame','cosmetics']);
const isLaunchAspect = key => ASP.some(([id])=>id===key);
function launchDestination(key,phase) {
  if (isLaunchAspect(key)) return phase===0 ? 'brief' : key;
  if (key==='gacha') return 'economy';
  if (key==='updates' || LIVE_ONLY.has(key)) return 'overview';
  return launchId(key);
}
const projectIcons = {
  brief:'brief', releases:'planner', overview:'planner', features:'catalog', improvements:'improve',
  endgame:'trophy', bugfix:'qa', qa:'qa', roster:'people', cosmetics:'star', events:'planner',
  banners:'banners', marketing:'marketing', promotions:'promotions', economy:'promotions',
  Production:'production', Content:'people', Engagement:'marketing'
};
const PROJECT_GROUPS = [
  ['CEO Brief', ['brief']],
  ['Release Planner', ['releases']],
  ['Production', ['features', 'improvements', 'bugfix', 'endgame']],
  ['Content', ['roster', 'cosmetics']],
  ['Engagement', ['events', 'banners', 'promotions', 'marketing']]
];

function projectWorkspaceNav(mode, selected, attention = {}, { rerunRequests = 0, phase, awaitingQA=false } = {}) {
  const launch = mode === 'launch';
  const tabs = launch ? LAUNCH_TABS : LIVE_TABS;
  if(launch && isLaunchAspect(selected))selected='features';
  const handler = launch ? 'selectDevelopmentTab' : 'selectLiveTab';
  const mark = '<span class="pending-design-mark" aria-hidden="true">!</span>';
  const links = new Map(tabs.map(([id, label]) => {
    const reason = (Array.isArray(attention[id]) ? attention[id].join(' · ') : attention[id]) || '';
    const active = selected === id;
    const reasonLocked=launch ?
      phase===0 && ['events','economy'].includes(id) ? 'Opens in production' :
      id==='banners' && phase<2 ? 'Opens in post-production' : '' :
      id==='banners' && awaitingQA ? 'Opens after QA' : '';
    return [id, { label, reason, button:
      '<button type="button" class="bt subnav-button ' + (active ? 'on' : '') +
      '" ' + (active ? 'aria-current="page" ' : '') +
      (reasonLocked ? 'disabled title="'+reasonLocked+'" aria-label="'+esc(label)+', '+reasonLocked+'" ' : '') +
      (!reasonLocked && reason ? 'aria-label="' + esc(label + ': ' + reason) + '" title="' + esc(reason) + '" ' : '') +
      'onclick="' + handler + "('" + id + "')\">" + esc(label) + (reasonLocked ? '<small class="release-locked-label">'+uiIcon('lock')+reasonLocked+'</small>' : reason ? mark : '') +
      uiIcon(projectIcons[id]) +
      (!launch && id === 'banners' && rerunRequests ?
        '<span class="banner-demand-nav" title="Players are asking for reruns" aria-label="Rerun requests">💬</span>' : '') +
      '</button>' }];
  }));
  return '<nav class="subnav grouped-subnav' + (launch ? ' development-subnav' : '') +
    '" aria-label="' + (launch ? 'Launch-a-Game areas' : 'Live operations sections') + '">' +
    PROJECT_GROUPS.map(([name, liveIds]) => {
      const ids = launch ? liveIds.map(launchId).filter(id=>!LIVE_ONLY.has(id)) : liveIds;
      if (ids.length === 1) return links.get(ids[0]).button;
      const active = ids.includes(selected);
      const warningCount = ids.filter(id => links.get(id).reason).length;
      const warningLabel = warningCount === 1 ? ', 1 area needs attention' :
        warningCount ? ', ' + warningCount + ' areas need attention' : '';
      const current = active ? links.get(selected).label : '';
      return '<details class="subnav-dropdown" name="workspace-nav-menu">' +
        '<summary class="bt subnav-button' + (active ? ' on' : '') + '" ' +
        'aria-label="' + esc(name + (current ? ', ' + current : '') + warningLabel) + '">' +
        esc(name) + uiIcon(projectIcons[name]) + (current ? '<small>' + esc(current) + '</small>' : '') +
        (warningCount ? mark : '') +
        '<svg class="subnav-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" ' +
        'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ' +
        'aria-hidden="true" focusable="false"><path d="M4 6l4 4 4-4"/></svg></summary>' +
        '<div class="subnav-dropdown-menu" role="group" aria-label="' + esc(name) + ' sections">' +
        ids.map(id => links.get(id).button).join('') + '</div></details>';
    }).join('') + '</nav>';
}

export { LAUNCH_TABS, LIVE_TABS, isLaunchAspect, launchDestination, PROJECT_GROUPS, projectWorkspaceNav };

// Both planning surfaces use the committed schedule, including extensions.
export function releaseTiming(state,plan=null) {
  const week=plan ? plan.targetWeek : state.lw;
  const scheduled=Number.isSafeInteger(week) && week>0;
  const remaining=scheduled?week-(Math.floor(state.d/7)+1):null;
  const detail=!scheduled?(plan?'Not scheduled':state.ph===2?'Choose a week below':'Set after production'):
    remaining===0?'This week':remaining<0?'Overdue':
      remaining+(remaining===1?' week left':' weeks left');
  return '<div class="project-release-week" data-release-week="'+(scheduled?week:'')+'">'+
    uiIcon('planner')+
    '<strong>Release week '+(scheduled?week:'—')+'</strong><span>'+detail+'</span></div>';
}
