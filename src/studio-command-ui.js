import { esc, n, $f } from './utils.js';
import { readinessSnapshot } from './readiness-dashboard.js';
import { marketingHype } from './marketing-activities.js';
import { staffSummary } from './studio-staff.js';
import { RESEARCH, researchStatus } from './research.js';

const clamp = value => Math.max(0, Math.min(100, Number.isFinite(value) ? Math.round(value) : 0));
const tile = (label,value,sub,icon) => '<div class="command-stat"><span class="command-stat-label">'+icon+' '+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small></div>';

function developmentCommand(state) {
  if (!state?.g || state.ph === 3) return '';
  const snapshot = readinessSnapshot(state);
  const staff = staffSummary(state);
  const jobs = Object.values(state.jobs || {}).filter(job => job?.need > 0 && Number.isFinite(job.prog) && job.prog < job.need).length;
  const phaseName = ['Concept & investment','Building your game','Release preparation'][state.ph] || 'Development';
  const next = state.ph === 0 ? ['Shape the game','gameplay','Choose gameplay and investment'] :
    state.ph === 1 ? ['Review production','roster','Build the launch roster'] :
    ['Prepare for launch','banners','Review the launch lineup'];
  const percent = clamp(snapshot.percent);
  const areas = [
    ['✦','Creative','Gameplay · Story · Art','gameplay'],
    ['⚒','Production','Pipelines & roster','roster'],
    ['◈','Economy','Gacha & monetization','economy'],
    ['✧','Audience','Marketing & events','marketing']
  ];
  return '<section class="command-deck" aria-label="Studio command dashboard" data-command-dashboard="true">'+
    '<div class="command-hero"><div class="command-hero-copy"><span class="command-eyebrow">R&D LAB / LAUNCH-A-GAME</span>'+
    '<h2>'+esc(state.g.n || 'Your next big game')+'</h2><p>'+esc(phaseName)+' · Your studio at a glance</p>'+
    '<div class="command-progress-caption"><span>Launch readiness</span><strong>'+percent+'%</strong></div>'+
    '<div class="command-progress" role="progressbar" aria-label="Launch readiness" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+percent+'"><i style="width:'+percent+'%"></i></div>'+
    '<div class="command-hero-actions"><button class="bt on" type="button" onclick="selectDevelopmentTab(\''+next[1]+'\')">'+esc(next[0])+'</button>'+
    '<span>'+esc(next[2])+'</span></div></div>'+
    '<div class="command-emblem" aria-hidden="true"><span>✦</span><small>PROJECT<br>STATUS</small><strong>'+percent+'%</strong></div></div>'+
    '<div class="command-stats">'+
      tile('Available cash',$f(state.cash),'Studio funds','◆')+
      tile('Team',n(staff.headcount),'Employees','♟')+
      tile('Active jobs',n(jobs),'Production pipelines','⚒')+
      tile('Hype',clamp(marketingHype(state))+'/100','Community interest','✧')+
    '</div>'+
    '<div class="command-section-heading"><h3>Studio departments</h3><small>Open a workspace to make decisions</small></div>'+
    '<div class="command-departments">'+areas.map(([icon,title,desc,route])=>
      '<button type="button" class="command-department" onclick="selectDevelopmentTab(\''+route+'\')"><span class="command-department-icon">'+icon+'</span><span><b>'+title+'</b><small>'+desc+'</small></span><span aria-hidden="true">↗</span></button>').join('')+
    '</div></section>';
}

function researchCommand(state) {
  const live = state?.ph === 3;
  const points = Math.max(0, Number(state?.research?.points) || 0);
  const available = RESEARCH.map(topic => ({topic,status:researchStatus(state,topic.id)}))
    .filter(entry=>!entry.status.unlocked);
  const ready = available.filter(entry=>entry.status.available);
  const next = (ready.length ? ready : available.filter(entry=>!entry.status.missing.length).length ?
    available.filter(entry=>!entry.status.missing.length) : available)
    .sort((a,b)=>a.status.missing.length-b.status.missing.length || a.topic.cost-b.topic.cost).slice(0,3);
  const links = [
    ['✦','Launch-a-Game','Original development','dev'],
    ['◈','Live Operations','Current release work','live'],
    ['⌁','Research','Technology unlocks','research']
  ];
  return '<section class="command-research" aria-label="R&D lab overview">'+
    '<div class="command-research-banner"><div><span class="command-eyebrow">R&D LAB / RESEARCH</span>'+
    '<h3>Build tomorrow\'s studio</h3><p>Spend research points on permanent capabilities. Each choice unlocks new content or improves future production.</p></div>'+
    '<div class="command-research-points"><strong>'+n(points)+'</strong><small>RP available</small></div></div>'+
    '<div class="command-research-nav">'+links.map(([icon,name,sub,route])=>
      '<button type="button" class="command-research-link'+(route==='research'?' is-selected':'')+'" onclick="selectTab(\''+route+'\')"><span>'+icon+'</span><b>'+name+'</b><small>'+sub+'</small></button>').join('')+'</div>'+
    '<div class="command-section-heading"><h3>Next technology choices</h3><small>'+(live?'Based on your currently available research and RP':'Preview · unlocks after launch')+'</small></div>'+
    '<div class="command-research-choices">'+(next.length ? next.map(({topic,status},i)=>
      '<div class="command-research-choice"><span class="command-choice-index">0'+(i+1)+'</span><div><b>'+esc(topic.name)+'</b>'+
      '<small>'+esc((topic.description||'').slice(0,160))+'</small></div>'+
      '<span class="command-choice-price">'+topic.cost+' RP</span><span class="command-choice-state">'+
      (status.available?'Ready':status.missing.length?'Prerequisites needed':live?'Earn more RP':'After launch')+'</span></div>').join('') :
      '<p class="mu">All available research technologies have been completed.</p>')+'</div></section>';
}

export { developmentCommand, researchCommand };
