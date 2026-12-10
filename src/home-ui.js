// Visual, phase-aware studio Home. Read-only: all figures come from existing
// game state, saved weekly history, readiness and finance data.
import { runtime } from './state.js';
import { esc, n, $f } from './utils.js';
import { marketingHype, marketingActivitiesStatus } from './marketing-activities.js';
import { financeLifetime } from './finance-model.js';
import { staffSummary } from './studio-staff.js';
import { pendingDecision } from './pending-decision.js';
import { pendingReleasePlan, releaseReadiness } from './release-planning.js';
import { liveProjectReadiness, liveAttentionTabs } from './live-project-readiness.js';
import { readinessSnapshot } from './readiness-dashboard.js';
import { currentGameVersion } from './releases.js';
import { operatingPulse } from './operating-pulse.js';
import { validStudioIdentity } from './studio-identity.js';

const finite = x => typeof x === 'number' && Number.isFinite(x);
const bounded = (x, lo=0, hi=100) => Math.min(hi, Math.max(lo, finite(x) ? x : lo));
const action = (label, route, klass = '') =>
  '<button type="button" class="bt ' + klass + '" onclick="' + route + '">' + esc(label) + '</button>';
const routeFor = area => ({
  finance:"selectTab('finance')", settings:"selectTab('settings')",
  marketing:"selectLiveTab('marketing')", releases:"selectLiveTab('releases')",
  banners:"selectLiveTab('banners')", events:"selectLiveTab('events')",
  bugfix:"selectLiveTab('bugfix')", roster:"selectLiveTab('roster')",
  social:"selectTab('social')", improvements:"selectLiveTab('improvements')",
  features:"selectLiveTab('features')", training:"selectTrainingTab('staff')"
})[area] || "selectLiveTab('overview')";

function svgTrend(values, title, color = 'violet', height=60) {
  const valid = (values || []).filter(finite).slice(-12);
  if (valid.length < 2) return '<div class="home-no-trend">Not enough weekly data</div>';
  const lo = Math.min(...valid), hi = Math.max(...valid), span = Math.max(1, hi-lo);
  const coords = valid.map((value, index) => [
    4 + index * 192 / (valid.length-1),
    6 + (1-(value-lo)/span) * (height-16)
  ]);
  const points = coords.map(([x,y]) => x.toFixed(1)+','+y.toFixed(1)).join(' ');
  const area = 'M ' + coords[0][0].toFixed(1) + ' ' + (height-3) + ' L ' +
    coords.map(([x,y]) => x.toFixed(1)+' '+y.toFixed(1)).join(' L ') +
    ' L ' + coords.at(-1)[0].toFixed(1) + ' ' + (height-3) + ' Z';
  return '<svg class="home-trend home-trend-' + color + '" viewBox="0 0 200 ' + height +
    '" preserveAspectRatio="none" role="img" aria-label="' + esc(title) +
    ' across ' + valid.length + ' recorded weeks">' +
    '<path class="home-trend-fill" d="' + area + '"/>' +
    '<polyline points="' + points + '" fill="none" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<circle cx="' + coords.at(-1)[0].toFixed(1) + '" cy="' + coords.at(-1)[1].toFixed(1) +
    '" r="3.5"/></svg>';
}
function movement(values, suffix = '') {
  const v = (values || []).filter(finite);
  if (v.length < 2) return { label:'Awaiting trend', tone:'neutral' };
  const delta = v.at(-1) - v.at(-2);
  const base = Math.abs(v.at(-2));
  const percent = base > 0 ? Math.round(delta / base * 100) : null;
  return { label: (delta > 0 ? '▲ ' : delta < 0 ? '▼ ' : '— ') +
    (percent === null ? 'new activity' : Math.abs(percent) + '%') + suffix,
    tone:delta > 0 ? 'up' : delta < 0 ? 'down' : 'neutral' };
}
function statCard(icon,label,value,detail,route,values,color='violet') {
  const trend=movement(values);
  return '<button type="button" class="home-v2-stat home-v2-stat-' + color +
    '" onclick="' + route + '"><span class="home-v2-stat-top"><span class="home-v2-stat-icon">' +
    icon + '</span><span class="home-v2-stat-arrow">↗</span></span>' +
    '<span class="home-v2-stat-label">' + esc(label) + '</span>' +
    '<strong>' + esc(value) + '</strong><span class="home-v2-stat-foot"><small>' +
    esc(detail) + '</small>' +
    (values ? '<em class="home-v2-delta is-' + trend.tone + '">' + esc(trend.label) + '</em>' : '') +
    '</span>' + (values ? svgTrend(values,label,color,42) : '') + '</button>';
}
function meter(label,value,detail,color,route) {
  const percent = Math.round(bounded(value));
  return '<button type="button" class="home-v2-meter" onclick="' + route + '">' +
    '<span class="home-v2-meter-ring home-v2-color-' + color + '" style="--home-meter:' +
    percent + '%" role="img" aria-label="' + esc(label + ': ' + percent + '%') +
    '"><b>' + percent + '<small>%</small></b></span><span class="home-v2-meter-label"><b>' +
    esc(label) + '</b><small>' + esc(detail) + '</small></span></button>';
}
function trendPanel(title,detail,values,format,color,route) {
  const valid=(values || []).filter(finite).slice(-12);
  const last=valid.at(-1);
  return '<button type="button" class="home-v2-chart" onclick="' + route + '">' +
    '<span class="home-v2-chart-head"><span><b>' + esc(title) +
    '</b><small>' + esc(detail) + '</small></span><strong>' +
    (last == null ? '—' : esc(format(last))) + '</strong></span>' +
    svgTrend(valid,title,color,95) +
    '<span class="home-v2-chart-bottom"><small>' +
    (valid.length < 2 ? 'Weekly data will appear as you play' : 'Last ' + valid.length + ' recorded weeks') +
    '</small><span class="home-v2-delta is-' + movement(valid).tone + '">' +
    esc(movement(valid).label) + '</span></span></button>';
}
function priorityBoard(state,plan,readiness,live,pulse) {
  const entries=[];
  const add=(level,icon,title,description,route)=> {
    if(entries.some(x=>x.title===title))return;
    entries.push({level,icon,title,description,route});
  };
  const decision=pendingDecision(state);
  if (runtime.saveProtection) add(0,'🛡️','Save protection active',
    'Resolve the recovery problem before continuing automatic saves.',"selectTab('settings')");
  if (state.salesReports?.pending?.length) add(0,'📊','Sales report awaiting review',
    'A completed sales report must be acknowledged before time can resume.',
    "selectTab('finance')");
  if (decision) add(0,'⚠️','Time paused · action required',decision.message,
    decision.area==='chat' ? "selectTab('social')" :
    live ? routeFor(decision.area) : "selectDevelopmentTab('overview')");
  if (live) {
    if (!plan) add(1,'🗂️','No update in production',
      'Create a release plan to commission the next cycle of content.','openNewLiveUpdate()');
    else {
      if (readiness?.contentReady && !readiness?.marketingReady)
        add(1,'📣','Marketing milestone','Finish at least one campaign linked to this update.',
          "selectLiveTab('marketing')");
      if (readiness?.qaPassed && !readiness?.bannersReady)
        add(0,'🎟️','Banner setup incomplete',
          'Create, schedule and link the required banner lineup.',"selectLiveTab('banners')");
      if (readiness?.qaPassed && !readiness?.eventsReady)
        add(1,'🗓️','Schedule release events',
          'Place the planned events onto the release calendar.',"selectLiveTab('events')");
    }
    for(const signal of pulse?.signals || []) {
      if(signal.level==='warning' || signal.level==='attention')
        add(signal.level==='warning'?1:2,'📡',signal.title,signal.detail,routeFor(signal.area));
    }
  } else {
    if(state.ph===0) add(1,'🧭','Set up your game',
      'Choose the theme, mechanics and development investments.',
      "selectDevelopmentTab('overview')");
    if(state.ph===1 && !(state.items || []).length)
      add(1,'🌟','Build a launch roster',
        'Commission your first characters and weapons.',"selectDevelopmentTab('roster')");
    if(state.ph===2) add(1,'🚀','Prepare for launch',
      'Review launch QA, marketing, banners and scheduled launch week.',
      "selectDevelopmentTab('overview')");
  }
  if(!entries.length) add(2,'✅','Studio is on track',
    'No urgent decisions. Explore the departments or review your performance.',
    live ? "selectLiveTab('overview')" : "selectDevelopmentTab('overview')");
  entries.sort((a,b)=>a.level-b.level);
  return '<section class="home-v2-panel home-v2-priorities"><div class="home-v2-panel-heading">' +
    '<div><span class="home-kicker">NEXT MOVES</span><h3>Mission control</h3></div>' +
    '<span class="home-v2-number">' + entries.length + ' signals</span></div>' +
    '<div class="home-v2-priority-list">' + entries.slice(0,4).map(row=>
      '<button type="button" class="home-v2-priority home-v2-priority-' + row.level +
      '" onclick="' + row.route + '"><span class="home-v2-priority-icon">' + row.icon +
      '</span><span class="home-v2-priority-copy"><strong>' + esc(row.title) +
      '</strong><small>' + esc(row.description) + '</small></span>' +
      '<span class="home-v2-priority-go">↗</span></button>').join('') + '</div></section>';
}
function sprintBoard(state,plan,readiness,live) {
  if(live && !plan) return '<section class="home-v2-panel home-v2-sprint"><div class="home-v2-panel-heading">' +
    '<div><span class="home-kicker">RELEASE PIPELINE</span><h3>No active sprint</h3></div></div>' +
    '<p class="mu">Create your next update to activate the release milestones.</p>' +
    action('＋ Plan new update','openNewLiveUpdate()','on') + '</section>';
  const stages=live ? [
    ['📦','Package',readiness?.planningReady && !!(plan?.contentKeys?.length || plan?.bugFixIds?.length), 'releases'],
    ['⚒️','Production',readiness?.contentReady,'releases'],
    ['📣','Marketing',readiness?.marketingReady,'marketing'],
    ['🧪','Release QA',readiness?.qaPassed,'releases'],
    ['🎟️','Banners',readiness?.bannersReady,'banners']
  ] : (() => {
    const board=readinessSnapshot(state);
    return ['gameplay','story','art','roster','economy','banners'].map((key,index)=>{
      const tile=board.tiles.find(t=>t.id===key);
      return [['⚔️','Mechanics'],['📖','Story'],['🎨','Art'],['🌟','Roster'],['💎','Economy'],['🎟️','Banners']][index]
        .concat([tile?.percent===100,key,tile?.percent ?? 0]);
    });
  })();
  return '<section class="home-v2-panel home-v2-sprint"><div class="home-v2-panel-heading">' +
    '<div><span class="home-kicker">' + (live?'CURRENT RELEASE':'LAUNCH PIPELINE') +
    '</span><h3>' + esc(live ? plan.name : 'Development readiness') +
    '</h3><p class="mu">' + (live ? 'Target week ' + esc(plan.targetWeek ?? 'TBD') +
    ' · Tap any milestone to continue.' : 'A live snapshot of the game development stages.') +
    '</p></div>' + action('View planner',live?"selectLiveTab('releases')":"selectDevelopmentTab('overview')") +
    '</div><div class="home-v2-milestones">' + stages.map(stage=>{
      const [icon,label,complete,key,progress]=stage;
      const pct=live ? complete?100:0 : bounded(progress);
      const target=live ? routeFor(key) : "selectDevelopmentTab('" + key + "')";
      return '<button type="button" class="home-v2-milestone ' + (complete?'is-done':'') +
        '" onclick="' + target + '"><span class="home-v2-milestone-icon">' + icon +
        '</span><strong>' + esc(label) + '</strong><small>' + (complete?'Complete':live?'Needs work':Math.round(pct)+'% ready') +
        '</small><span class="home-v2-milestone-track"><i style="width:' + pct + '%"></i></span></button>';
    }).join('') + '</div></section>';
}
function departmentPanel(state,live) {
  const activeJobs=Object.values(state.jobs || {}).filter(job=>finite(job?.need)&&job.need>0&&finite(job.prog)&&job.prog<job.need).length;
  const attention=live?liveAttentionTabs(state):{};
  const departments=[
    ['🛠️','Development',activeJobs+' active jobs',"selectTab('dev')",'development'],
    ...(live?[['🎮','Live Operations',
      Object.values(attention).reduce((sum,rows)=>sum+rows.length,0)+' alerts',"selectTab('live')",'live']]:[]),
    ['💰','Finance','Cash and sales',"selectTab('finance')",'finance'],
    ['🌐','Market','Competition intel',"selectTab('market')",'market'],
    ['📱','Social','Community feedback',"selectTab('social')",'social'],
    ['👥','Human Resources','Recruit & train',"selectTab('training')",'hr']
  ];
  return '<section class="home-v2-panel home-v2-launcher"><div class="home-v2-panel-heading">' +
    '<div><span class="home-kicker">ONE-TAP ACCESS</span><h3>Studio departments</h3></div></div>' +
    '<div class="home-v2-departments">' + departments.map(([icon,name,description,route,id])=>
      '<button type="button" class="home-v2-department" data-home-department="' + id +
      '" onclick="' + route + '"><span class="home-v2-department-icon">' + icon +
      '</span><strong>' + esc(name) + '</strong><small>' + esc(description) +
      '</small><span aria-hidden="true">↗</span></button>').join('') + '</div></section>';
}
function homeScreen() {
  const state=runtime.S;
  if(!state?.g)return '';
  const live=state.ph===3, year=Math.floor((state.d||0)/336)+1;
  const week=Math.floor((state.d||0)/7)+1;
  const studio=validStudioIdentity(state.studio) ? state.studio.name : state.g.n;
  const plan=live?pendingReleasePlan(state):null;
  const readiness=plan?releaseReadiness(state,plan):null;
  const hype=marketingHype(state);
  const staff=staffSummary(state);
  const finances=financeLifetime(state);
  const pulse=live?operatingPulse(state):null;
  const history=Array.isArray(state.hist)?state.hist.slice(-12):[];
  const series=key=>history.map(row=>row?.[key]).filter(finite);
  const sat=bounded(state.sat), hypeScore=bounded(hype);
  const launchProgress=!live ? readinessSnapshot(state).percent : 0;
  const priority=pendingDecision(state);
  const focus=priority?.message || (live ?
    plan ? 'Stay on top of release production, QA and campaign milestones.' :
      'Keep the live game growing: start planning your next update.' :
    ['Choose a direction for your studio and prepare your first game.',
      'Bring your world, roster and systems through production.',
      'Finish launch QA, marketing and banner scheduling.'][state.ph] ||
    'Your next studio milestone is ready.');
  const focusRoute=priority && live ? routeFor(priority.area) :
    live ? plan?"selectLiveTab('releases')":'openNewLiveUpdate()' :
    "selectDevelopmentTab('overview')";
  const activeJobs=Object.values(state.jobs||{}).filter(job=>
    finite(job?.need)&&job.need>0&&finite(job.prog)&&job.prog<job.need).length;
  const campaigns=marketingActivitiesStatus(state);
  return '<div class="home-v2" data-studio-home="true">' +
    '<section class="home-v2-hero"><div class="home-v2-hero-copy">' +
    '<span class="home-kicker">🎮 STUDIO CONTROL CENTER · YEAR ' + year + ' / WEEK ' + week +
    '</span><h2>' + esc(studio) + '</h2>' +
    '<p>' + esc(state.g.n) + ' <span aria-hidden="true">·</span> ' +
    esc(live?'Live version '+currentGameVersion(state):
      ['Pre-production','In production','Post-production'][state.ph] || 'Development') +
    '</p><div class="home-v2-hero-actions">' +
    action(live?plan?'Open release planner':'Plan next update':'Continue development',
      live?plan?"selectLiveTab('releases')":'openNewLiveUpdate()':"selectDevelopmentTab('overview')",'on') +
    action('View finances',"selectTab('finance')") +
    '</div></div><div class="home-v2-hero-focus"><span class="home-kicker">YOUR NEXT MOVE</span>' +
    '<strong>' + esc(focus) + '</strong>' +
    action('Take action ↗',focusRoute) + '</div></section>' +
    '<div class="home-v2-stats" aria-label="Live studio KPIs">' +
    statCard('💰','Cash balance',$f(state.cash),'Available funds',
      "selectTab('finance')",null,'gold') +
    statCard('📈',live?'Weekly revenue':'Lifetime cashflow',
      live?$f(state.lr||0):$f(finances.profit),live?'Gross sales':'Net profit / loss',
      live?"selectFinanceTab('live')":"selectTab('finance')",live?series('rev'):null,'cyan') +
    statCard('👥',live?'Active players':'Studio staff',
      live?n(state.mau||0):String(staff.headcount),live?'Current audience':'Hired employees',
      live?"selectLiveTab('overview')":"selectTrainingTab('staff')",
      live?series('mau'):null,'violet') +
    statCard('🔧','Active projects',String(activeJobs),'Jobs in production',
      live?"selectLiveTab('releases')":"selectDevelopmentTab('overview')",null,'rose') +
    '</div>' +
    '<div class="home-v2-dashboard">' +
      '<div class="home-v2-main-stack">' +
        priorityBoard(state,plan,readiness,live,pulse) +
        sprintBoard(state,plan,readiness,live) +
      '</div><div class="home-v2-side-stack">' +
        '<section class="home-v2-panel home-v2-vitals"><div class="home-v2-panel-heading">' +
          '<div><span class="home-kicker">AT A GLANCE</span><h3>' +
          (live?'Player health':'Studio health') + '</h3></div>' +
          '<span class="home-v2-live-dot">' + (live?'● LIVE':'● BUILDING') + '</span></div>' +
          '<div class="home-v2-vital-meters">' +
          meter(live?'Satisfaction':'Launch progress',
            live?sat:launchProgress,
            live?'Player sentiment':'Current stage',
            'cyan',live?"selectSocialTab('reviews')":"selectDevelopmentTab('overview')") +
          meter('Public hype',hypeScore,live?'Campaign momentum':'Launch awareness',
            'violet',live?"selectLiveTab('marketing')":"selectDevelopmentTab('marketing')") +
          '</div><div class="home-v2-vital-foot">' +
          '<div><span>Team</span><strong>' + staff.headcount + ' staff</strong></div>' +
          '<div><span>QA Testers</span><strong>' + (staff.counts.tester||0) + '</strong></div>' +
          '<div><span>Campaigns</span><strong>' + (campaigns.active?.length||0) + ' active</strong></div>' +
          '</div></section>' +
        '<section class="home-v2-panel home-v2-trends"><div class="home-v2-panel-heading">' +
          '<div><span class="home-kicker">WEEKLY SIGNALS</span><h3>' +
          (live?'Live trends':'Studio snapshot') + '</h3></div></div>' +
          (live?trendPanel('Players','Weekly active players',series('mau'),n,'cyan',"selectLiveTab('overview')") +
            trendPanel('Sales','Gross revenue',series('rev'),$f,'gold',"selectFinanceTab('live')") +
            trendPanel('Satisfaction','Community sentiment',series('sat'),v=>Math.round(v)+'%','violet',"selectSocialTab('reviews')") :
            '<div class="home-v2-prelaunch-note"><span>⚒️</span><b>Build toward launch</b>' +
            '<p class="mu">Player and revenue trends unlock once your game goes live. Focus on your development milestones.</p></div>') +
        '</section></div></div>' +
    departmentPanel(state,live) + '</div>';
}
export { homeScreen };
