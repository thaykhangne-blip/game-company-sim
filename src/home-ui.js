// Spatial studio Home hub. A navigation room, not a second analytics dashboard.
// Read-only presentation: data comes from existing game state and release models.
import { runtime } from './state.js';
import { esc, n, $f } from './utils.js';
import { marketingHype, marketingActivitiesStatus } from './marketing-activities.js';
import { staffSummary } from './studio-staff.js';
import { pendingDecision } from './pending-decision.js';
import { pendingReleasePlan, releaseReadiness } from './release-planning.js';
import { liveAttentionTabs } from './live-project-readiness.js';
import { readinessSnapshot } from './readiness-dashboard.js';
import { currentGameVersion } from './releases.js';
import { validStudioIdentity } from './studio-identity.js';

const finite = x => typeof x === 'number' && Number.isFinite(x);
const percentage = x => Math.max(0,Math.min(100,finite(x)?Math.round(x):0));
const button = (label,route,cls='') => '<button type="button" class="bt '+cls+
  '" onclick="'+route+'">'+esc(label)+'</button>';
const routes = {
  finance:"selectTab('finance')",settings:"selectTab('settings')",
  marketing:"selectLiveTab('marketing')",releases:"selectLiveTab('releases')",
  banners:"selectLiveTab('banners')",events:"selectLiveTab('events')",
  bugfix:"selectLiveTab('bugfix')",roster:"selectLiveTab('roster')",
  improvements:"selectLiveTab('improvements')",features:"selectLiveTab('features')",
  training:"selectTrainingTab('staff')",qa:"selectLiveTab('releases')",
  chat:"selectTab('social')",social:"selectTab('social')"
};
const routeFor = (area,live) => live ? routes[area] || "selectLiveTab('overview')" :
  area==='marketing' ? "selectDevelopmentTab('marketing')" :
  area==='banners' ? "selectDevelopmentTab('banners')" :
  area==='events' ? "selectDevelopmentTab('events')" :
  "selectDevelopmentTab('overview')";
const statusColor = (count,enabled) => !enabled?'locked':count>0?'alert':'normal';

function hubNode(slot,id,icon,title,summary,route,warning=0,enabled=true) {
  return '<button type="button" class="studio-hub-node studio-hub-node-'+slot+
    ' is-'+statusColor(warning,enabled)+'" data-home-department="'+id+'"'+
    (enabled?' onclick="'+route+'"':' disabled aria-disabled="true"')+
    ' aria-label="'+esc(title+': '+summary+(warning?' · action needed':''))+'">'+
    '<span class="studio-hub-node-icon" aria-hidden="true">'+icon+'</span>'+
    '<span class="studio-hub-node-copy"><strong>'+esc(title)+'</strong><small>'+
      esc(summary)+'</small></span>'+
    (warning?'<span class="studio-hub-node-alert" title="Attention needed">!</span>':'')+
    '<span class="studio-hub-node-arrow" aria-hidden="true">↗</span></button>';
}

function attentionItems(state,live,plan,readiness) {
  const found=[];
  const add=(level,icon,label,detail,route)=>{
    if (!found.some(item=>item.label===label)) found.push({level,icon,label,detail,route});
  };
  const decision=pendingDecision(state);
  if(runtime.saveProtection) add(0,'🛡️','Save recovery required',
    'Protect your progress and review the error.',"selectTab('settings')");
  if(state.salesReports?.pending?.length) add(0,'📊','Sales report ready',
    'Review the latest sales results and acknowledge the report.',"selectTab('finance')");
  if(decision) add(0,'⚠️','Time paused',decision.message,routeFor(decision.area,live));
  if(live) {
    if(!plan) add(1,'🗂️','Plan your next update',
      'Start a new release cycle to keep your game growing.','openNewLiveUpdate()');
    else {
      if(readiness?.qaPassed&&!readiness?.bannersReady)
        add(1,'🎟️','Banner setup needed','Finish the release banner lineup.',
          "selectLiveTab('banners')");
      else if(readiness?.contentReady&&!readiness?.marketingReady)
        add(1,'📣','Marketing milestone','Complete an update-linked marketing campaign.',
          "selectLiveTab('marketing')");
      else if(readiness?.contentReady&&!readiness?.qaPassed&&readiness?.marketingReady)
        add(1,'🧪','Release QA available','Open the release planner to begin QA.',
          "selectLiveTab('releases')");
    }
  } else if(state.ph===2) add(1,'🚀','Launch preparation',
    'Review final QA, marketing, events and launch banners.',
    "selectDevelopmentTab('overview')");
  else if(state.ph===1 && !(state.items||[]).length)
    add(1,'🌟','Create your roster','Commission characters and weapons.',
      "selectDevelopmentTab('roster')");
  else if(state.ph===0) add(1,'🧭','Studio planning',
    'Set your game concept and development investments.',
    "selectDevelopmentTab('overview')");
  if(!found.length) add(2,'✅','Studio running smoothly',
    'Your next milestone is ready whenever you are.',
    live?"selectLiveTab('overview')":"selectDevelopmentTab('overview')");
  return found.sort((a,b)=>a.level-b.level);
}

function hubProgress(state,live,plan,readiness) {
  if(live && plan) {
    const steps=[
      ['📦','Package',Boolean(readiness?.planningReady&&(plan.contentKeys?.length||plan.bugFixIds?.length))],
      ['⚒️','Production',readiness?.contentReady],
      ['📣','Marketing',readiness?.marketingReady],
      ['🧪','QA',readiness?.qaPassed],
      ['🎟️','Banners',readiness?.bannersReady]
    ];
    return {label:'Release '+(plan.name||'in progress'),
      count:steps.filter(row=>row[2]).length,total:steps.length,steps};
  }
  if(!live) {
    const board=readinessSnapshot(state);
    const keys=['gameplay','story','art','roster','economy','banners'];
    const steps=keys.map(key=>{
      const tile=board.tiles.find(row=>row.id===key);
      return [tile?.icon||'◆',tile?.label||key,tile?.percent===100];
    });
    return {label:'Development readiness',count:board.ready,total:board.required,steps,
      percent:board.percent};
  }
  return {label:'No active release',count:0,total:0,steps:[]};
}

function homeScreen() {
  const state=runtime.S;
  if(!state?.g)return '';
  const live=state.ph===3, plan=live?pendingReleasePlan(state):null;
  const readiness=plan?releaseReadiness(state,plan):null;
  const studio=validStudioIdentity(state.studio)?state.studio.name:state.g.n;
  const week=Math.floor((state.d||0)/7)+1;
  const year=Math.floor((state.d||0)/336)+1;
  const staff=staffSummary(state);
  const campaign=marketingActivitiesStatus(state);
  const hype=percentage(marketingHype(state));
  const satisfaction=percentage(state.sat);
  const attention=live?liveAttentionTabs(state):{};
  const alerts=attentionItems(state,live,plan,readiness);
  const progress=hubProgress(state,live,plan,readiness);
  const activeJobs=Object.values(state.jobs||{}).filter(job=>finite(job?.need)&&
    job.need>0&&finite(job.prog)&&job.prog<job.need).length;
  const attentionTotal=Object.values(attention).reduce((sum,items)=>sum+items.length,0);
  const mission=alerts[0], focusRoute=mission.route;
  const centralRoute=live?(plan?"selectLiveTab('releases')":'openNewLiveUpdate()'):
    "selectDevelopmentTab('overview')";
  const phase=live?'LIVE SERVICE':(['PRE-PRODUCTION','PRODUCTION','POST-PRODUCTION'][state.ph]||'DEVELOPMENT');
  const nodes=[
    ['northwest','development','🛠️','Development',activeJobs+' active jobs',
      "selectTab('dev')",0,true],
    ['north','live','🎮','Live Operations',live?
      (plan?'Update '+(plan.name||'in planning'):'No active update'):'Unlocks after launch',
      "selectTab('live')",live?attentionTotal:0,live],
    ['northeast','finance','💰','Finance',$f(state.cash)+' cash',
      "selectTab('finance')",0,true],
    ['west','hr','👥','Human Resources',staff.headcount+' staff · '+(staff.counts?.tester||0)+' testers',
      "selectTab('training')",0,true],
    ['east','market','🌐','Market',live?'Competitor intelligence':'Explore the market',
      "selectTab('market')",0,true],
    ['southwest','social','📱','Social',live?satisfaction+'% satisfaction':'Community & updates',
      "selectTab('social')",0,true],
    ['south','marketing','📣','Marketing',hype+'/100 hype'+
      (campaign.active?.length?' · '+campaign.active.length+' active':''),
      live?"selectLiveTab('marketing')":"selectDevelopmentTab('marketing')",
      live?(attention.marketing?.length||0):0,true],
    ['southeast','settings','⚙️','Settings','Save data & preferences',
      "selectTab('settings')",runtime.saveProtection?1:0,true]
  ];
  const miniature=live?
    [['💰','Cash',$f(state.cash)],['👥','Players',n(state.mau||0)],
      ['😊','Satisfaction',satisfaction+'%'],['✨','Hype',hype+'/100']]:
    [['💰','Cash',$f(state.cash)],['👥','Staff',n(staff.headcount)],
      ['⚒️','Projects',String(activeJobs)],['✨','Hype',hype+'/100']];
  return '<div class="studio-hub" data-studio-home="true" data-home-layout="spatial">' +
    '<div class="studio-hub-heading"><div><span class="home-kicker">STUDIO HQ · YEAR '+year+
    ' / WEEK '+week+'</span><h2>Studio Hub</h2><p class="mu">Choose a department or continue your current objective.</p></div>'+
    '<span class="studio-hub-live-tag">'+esc(phase)+'</span></div>'+
    '<section class="studio-hub-stage" aria-label="Interactive studio hub">' +
    '<div class="studio-hub-orbit studio-hub-orbit-one" aria-hidden="true"></div>'+
    '<div class="studio-hub-orbit studio-hub-orbit-two" aria-hidden="true"></div>'+
    '<div class="studio-hub-spokes" aria-hidden="true">'+
    '<i class="spoke-one"></i><i class="spoke-two"></i><i class="spoke-three"></i>'+
    '<i class="spoke-four"></i><i class="spoke-five"></i><i class="spoke-six"></i>'+
    '</div>'+
    nodes.map(data=>hubNode(...data)).join('')+
    '<section class="studio-hub-core" aria-label="Current studio project">'+
      '<div class="studio-hub-core-halo" aria-hidden="true"></div>'+
      '<span class="home-kicker">YOUR STUDIO · '+esc(phase)+'</span>'+
      '<span class="studio-hub-game-icon" aria-hidden="true">'+esc(state.g.logo||'🎮')+'</span>'+
      '<h3>'+esc(state.g.n)+'</h3>'+
      '<p class="studio-hub-core-company">'+esc(studio)+
        (live?' · Version '+esc(currentGameVersion(state)):'')+'</p>'+
      '<div class="studio-hub-core-progress">'+
        '<span><b>'+esc(progress.label)+'</b><small>'+
        (progress.total?progress.count+' / '+progress.total+' ready':'Ready to plan')+
        '</small></span>'+
        '<div class="studio-hub-progress-track"><i style="width:'+
          (progress.percent ?? (progress.total?Math.round(progress.count/progress.total*100):0))+
        '%"></i></div>'+
      '</div>'+
      button(live?plan?'Open Release Planner':'Plan your next update':'Continue development',
        centralRoute,'on studio-hub-core-action')+
    '</section>'+
    '</section>'+
    '<section class="studio-hub-bottom" aria-label="Studio pulse and actions">'+
      '<div class="studio-hub-mini-stats" aria-label="Live studio statistics">'+
      miniature.map(([icon,label,value])=>
        '<div class="studio-hub-mini-stat"><span>'+icon+' '+esc(label)+'</span><strong>'+
          esc(value)+'</strong></div>').join('')+'</div>'+
      '<div class="studio-hub-action-strip">'+
        '<span class="studio-hub-mission-icon" aria-hidden="true">'+mission.icon+'</span>'+
        '<span class="studio-hub-mission-text"><b>'+esc(mission.label)+'</b><small>'+
          esc(mission.detail)+'</small></span>'+
        button('Take action ↗',focusRoute,'on')+
        (alerts.length>1?'<span class="studio-hub-alert-count">+'+(alerts.length-1)+
          ' more</span>':'')+
      '</div>'+
      '<div class="studio-hub-utility">'+
        '<span>'+esc(live?'Live service management':'Game development')+
          ' · '+activeJobs+' active projects</span>'+
        button('Reports',"selectTab('finance')")+
        button('Save & Settings',"selectTab('settings')")+
      '</div>'+
    '</section></div>';
}
export { homeScreen };
