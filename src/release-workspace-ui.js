import { uiIcon } from './ui-icons.js';
import { esc, $f } from './utils.js';
import { ROLE, C } from './config.js';
import { projectCash } from './company-resources.js';
import { launchEvents } from './launch-workflow.js';
import { launchStandardBannerStatus } from './banners.js';
import { bannerDrafts } from './banner-drafts.js';
import { stages } from './release-flow.js';

function lifecycle(current,approved,mode){
  const items=stages.map((label,index)=>{
    // Scope can be selected before the CEO has signed off on the brief.
    const passed=index<current && (index!==0 || approved);
    const status=index===current?' aria-current="step"':passed?' class="passed"':'';
    const number=' data-stage="'+(index+1)+'"';
    return '<li'+number+status+'><span aria-hidden="true">'+(passed?'✓':index+1)+'</span>'+label+'</li>';
  });
  return '<ol class="release-steps" aria-label="Release stages">'+items.join('')+'</ol>';
}

const actionIcons = {
  brief:'brief', features:'catalog', start:'play', roster:'people', staff:'hire', qa:'qa',
  events:'planner', date:'planner', schedule:'planner', banners:'banners', production:'bars',
  marketing:'marketing', package:'update', publish:'launch', economy:'promotions', bugfix:'qa'
};

function plannerActions({mode,title,detail,approved,editable,catalog=true,brief,action}){
  const handler=mode==='launch'?'selectDevelopmentTab':'selectLiveTab';
  const catalogAttr=' data-open-catalog="'+mode+'"';
  const opensCatalog=action.run===handler+"('features')";
  return lifecycle(action.step,approved,mode)+'<div class="planner-actions" data-planner-actions="'+mode+'">'+
    '<div class="planner-scope"><strong>'+esc(title)+'</strong><span>'+esc(detail)+'</span></div>'+
    '<div class="workspace-actions">'+
    (catalog && !opensCatalog?'<button type="button" class="bt"'+catalogAttr+
      ' onclick="'+handler+'(\'features\')">'+(editable?'Open catalog':'View features')+uiIcon('catalog')+'</button>':'')+
    (action.area==='brief'?'':brief)+
    '<button type="button" class="bt on" data-release-next="'+action.area+'"'+
    (opensCatalog?catalogAttr:'')+' onclick="'+action.run+'">'+esc(action.label)+uiIcon(actionIcons[action.area]||'right')+'</button>'+
    '</div></div>';
}

const metric=(icon,label,value,detail,tone='')=>'<div class="forecast-stat '+tone+'"><dt>'+uiIcon(icon)+esc(label)+
  '</dt><dd>'+esc(value)+'</dd><small>'+esc(detail)+'</small></div>';

export function launchScheduleView(state,f) {
  const {rows,scheduled}=launchEvents(state);
  const drafts=bannerDrafts(state).length;
  const {remaining}=launchStandardBannerStatus(state);
  const stream=state.executivePlanning?.launch?.directives?.launchMarketing?.livestream;
  return '<dl class="release-forecast" data-release-forecast="launch">'+
    metric('qa','Final testing',state.qa?'Passed':f.missing?.length?'Needs staff':f.finish?'Week '+f.finish:'Pending',
      state.qa?'Setup unlocked':f.testing+' WP left',f.missing?.length?'risk':'')+
    metric('banners','Banner drafts',drafts,remaining?remaining+' placements left':'Schedule complete')+
    metric('planner','Event dates',rows.length?scheduled+' / '+rows.length:'None',
      rows.length?rows.filter(row=>row.done).length+' developed':'No events planned')+
    metric('marketing','Livestream',!stream?'Off':state.lw?'Week '+state.lw:'Launch day',
      stream?'Premieres on Watch':'No premiere')+
    metric('budget','Placement fees',$f(remaining*C.bannerCost),'Remaining bookings',
      remaining*C.bannerCost>projectCash(state)?'risk':'')+'</dl>';
}

function forecastView(f,cleared=null) {
  const gap=f.buffer;
  const funds=f.budget!=null;
  const over=funds && f.cost>f.budget;
  const staffing=f.missing?.map(role=>ROLE[role]||role).join(', ');
  const booked=f.launch?'Feature cost':'Production cost';
  return '<dl class="release-forecast" data-release-forecast="'+(f.launch?'launch':'update')+'">'+
    metric('budget',booked,$f(f.cost),funds?(over?$f(f.cost-f.budget)+' over budget':'of '+$f(f.budget)+' budget'):'Selected scope',over?'risk':'')+
    metric('bars','Workload',f.work+' WP',f.left+' WP left')+
    (cleared?
      metric('qa','Release QA','Passed','Production locked','ahead')+
      metric('planner','Release week',cleared.targetWeek?'Week '+cleared.targetWeek:'Choose week',
        cleared.autoPublish||cleared.delayCount?'Automatic release':'Manual release'):
    metric('planner','Est. finish',staffing?'Needs staff':f.long?'Over 520 weeks':f.finish?'Week '+f.finish:'—',
      staffing||(!f.finish?'Awaiting scope':f.partial?'Excludes uncommissioned roster':'Current scope + QA'),staffing?'risk':'')+
    metric('clock','Schedule buffer',gap==null?'—':gap===0?'On target':
      Math.abs(gap)+(Math.abs(gap)===1?' week':' weeks')+(gap<0?' late':' spare'),
      gap==null?'Awaiting schedule':'After QA',gap<0?'risk':gap>0?'ahead':''))+
    (f.launch?metric('qa','Release QA',f.testing?f.testing+' WP':'Passed',f.testing?'Testing remaining':'Ready for setup'):
      metric('star','Polish',f.polish==null?'Pending':f.polish+'/100',cleared?'Final build':f.testing==null?'After packaging':f.testing+' QA points left'))+
    '</dl>';
}

function proposalView(proposal,id){
  if(!proposal)return '';
  if(proposal.error)return '<p role="alert" class="bad">'+esc(proposal.error)+'</p>';
  const {managed,charge,additions,extras,gaps}=proposal;
  const labels={endgame:'End-game',promotions:'Promotion',marketing:'Campaign',livestream:'Livestream',bugfix:'Bug fixes'};
  const names=[...additions.map(item=>item.name),...extras.map(key=>labels[key]||key)];
  if(!managed)return '<p class="release-charge">'+$f(charge)+' on approval</p>';
  return '<details class="release-proposal" data-detail-key="release:proposal:'+id+'">'+
    '<summary><b>Manager package</b><span>'+$f(charge)+' on approval'+
    (gaps.length?' · '+gaps.length+' to review':'')+'</span></summary>'+
    (names.length?'<ul>'+names.map(name=>'<li>'+esc(name)+'</li>').join('')+'</ul>':
      '<p>No additional work is ready to start.</p>')+
    (gaps.length?'<h4>Needs your attention</h4><ul>'+gaps.map(gap=>'<li>'+esc(gap)+'</li>').join('')+'</ul>':'')+
    '</details>';
}

// One ring per area. Events and promotion packs are produced before QA.
// Their dates and offers can still be scheduled during post-production.
export const phaseLabels=['Pre-production','Production','Post-production'];
function ringGroups(tiles,phase,render){
  const scheduling=['events','promotions'];
  const production=['roster','economy','improvements','cosmetics','endgame',
    ...(phase===2?[]:scheduling),'bugfix'];
  const setup=['qa','banners',...(phase===2?scheduling:[]),'marketing'];
  const map=new Map(tiles.map(tile=>[tile.id,tile]));
  return [['features'],production,setup].map((ids,index)=>{
    const label=phaseLabels[index];
    const rows=ids.filter(id=>map.has(id));
    if(!rows.length)return '';
    return '<div class="release-ring-group" role="group" aria-label="'+label+'"'+
      (phase===index?' aria-current="true"':'')+' style="--group-size:'+rows.length+'">'+
      '<span class="ring-heading" aria-hidden="true">'+label+'</span>'+
      rows.map(key=>render(map.get(key))).join('')+'</div>';
  }).join('');
}
function ringState(tile,action,locked,complete,active){
  if(locked)return 'locked';
  if(action?.blocking && (tile.id===action.area ||
      tile.id==='features' && ['gameplay','story','art','audio','tech','comm'].includes(action.area)))return 'blocked';
  if(tile.pending || tile.alert || tile.scopeMissing?.length)return 'attention';
  return complete?'done':active?'working':'available';
}

function focusReleaseSection(section){
  const targets={date:'#launch-week',qa:'[data-release-plan-qa]',production:'.release-plan-content-list, [data-overview-section="production-controls"]',
    schedule:'.release-plan-setup, [data-overview-section="launch-planning"]'};
  const node=document.querySelector(targets[section]);
  if(!node)return;
  if(node.tabIndex<0)node.tabIndex=-1;
  node.focus({preventScroll:true});
  node.scrollIntoView({block:'center',behavior:document.documentElement.dataset.reducedMotion==='true'?'instant':'smooth'});
}
export { plannerActions, forecastView, proposalView, ringGroups, ringState, focusReleaseSection };
