import { C } from './config.js';
import { runtime } from './state.js';
import { $, esc, $f } from './utils.js';
import { bannerDrafts } from './banner-drafts.js';
import { videoForPlan } from './watch-model.js';
import { livestreamQuote } from './release-livestream.js';
import { projectCash } from './company-resources.js';
import { eventCalendarLimit, currentWeek, applyEventDates } from './live-event-calendar.js';
import { releaseReadiness } from './release-planning.js';
import { modal, R, hud } from './ui.js';

const button=(label,run)=>'<button type="button" class="bt" onclick="'+run+'">'+label+'</button>';
const open=(label,tab)=>button(label,"selectLiveTab('"+tab+"')");
const row=(name,text,actions,attr='')=>'<div class="update-setup-row" '+attr+'><div><b>'+name+'</b>'+
  '<small>'+esc(text)+'</small></div><div class="workspace-actions">'+actions+'</div></div>';

export function updateSetupView(state,plan,r) {
  if(!r?.qaPassed)return '';
  const goals=plan.executive?.directives?.goals||{};
  const id=plan.id,week=plan.targetWeek,auto=plan.autoPublish || plan.delayCount;
  const date=!plan.minimumReleaseWeek?button(week?'Change release week':'Choose release week',
    'openReleaseSchedule('+id+')'):'';
  const video=videoForPlan(state,id),premiered=plan.livestreamHosted||video?.premiered;
  const show=livestreamQuote(state,!!plan.livestream);
  const unfunded=show.enabled && !premiered && projectCash(state)<show.cost;
  const complete=r.bannersReady && r.eventsReady && r.livestreamReady && !unfunded && !!week;
  let body='';
  if(plan.updateKind==='hotfix')body='<p class="mu">No banner required.</p>';
  else {
    const optional=plan.bannerRequired!==true;
    const skip=button('Skip banners','chooseReleaseBanners('+id+',false)');
    if(optional && r.bannerChoice!==true){
      body+=row(r.bannerChoice===null?'Include banners?':'Banners skipped','Optional for this version',
        button('Add banners','chooseReleaseBanners('+id+',true)')+(r.bannerChoice===null?skip:''),
        'data-optional-banner-setup="'+id+'"');
    }else{
      const drafts=bannerDrafts(state).filter(d=>d.planId===id);
      const linked=plan.bannerIds.length-r.bannerIssues.length;
      const gap=goals.banners>linked;
      const text=[linked+(goals.banners?' / '+goals.banners+' planned':'')+' linked',
        r.bannerIssues.length?'Review lineup':gap && r.bannersReady?'Minimum met':'',
        drafts.length?drafts.length+' unscheduled · '+$f(drafts.length*C.bannerCost)+' to place all':''].filter(Boolean);
      body+=row(r.bannersReady?'Banner lineup':'Banner lineup required',text.join(' · '),
        open(drafts.length?'Schedule banners':r.bannersReady?'Review Banners':'Open Banners','banners')+
        (optional && !plan.bannerIds.length?skip:''),'data-required-banner-setup="'+id+'"');
    }
    const events=r.eventSchedule;
    if(events?.count)body+=row('Schedule packaged events',events.scheduled+' / '+events.count+' scheduled',
      (week && events.missing.length?button('Set missing dates','reviewEventDates('+id+')'):'')+
      open('Events calendar','events'),'data-release-event-setup="'+id+'"');
    const stream=show.enabled?premiered?'Premiered':(video?'Week '+(Math.floor(video.day/7)+1):'Choose a date')+
      ' · '+$f(show.cost)+' at premiere':goals.livestream===1?'Requested in CEO Brief · Not booked':'Not included';
    const watch="selectSocialTab('watch');openWatchPlanner('livestream')";
    body+=row('Developer livestream',stream,(show.enabled?
      (premiered?'':button(video?'Review on Watch':'Plan livestream',watch)):
      week?button('Plan livestream','if(toggleReleaseLivestream('+id+',true)){'+watch+'}'):'' )+
      button('Release details','openReleasePlanEditor('+id+')'));
    const campaign=r.marketing;
    const ads=campaign.count?campaign.active.length+' active · '+campaign.completed.length+' completed':
      goals.marketing===1?'Requested in CEO Brief · Not booked':'Optional';
    body+=row('Campaign',ads,open('Marketing','marketing'));
    if(goals.promotions===1||plan.versionBump==='major')body+=row('Promotion',
      r.majorScope.counts.promotions+' included',open('Shop offers','promotions'));
    if(unfunded)
      body+='<p class="bad">Insufficient livestream funds. Review Release details.</p>';
  }
  return '<section class="release-plan-setup update-setup" aria-label="Post-QA release setup">'+
    '<div class="workspace-header"><h4>Release setup</h4><strong>'+
    (week?(complete?(auto?'Automatic':'Manual'):'Finish setup')+' · Week '+week:'Release week not set')+
    '</strong>'+date+'</div>'+body+(plan.autoPublishError?'<p class="bad" role="alert">Auto-release waiting: '+
      esc(plan.autoPublishError)+'</p>':'')+'</section>';
}

// A manual alternative to dragging each event. Keep existing dates, including
// dates set in another calendar view. Never apply a stale or partial batch.
export function reviewEventDates(id) {
  const state=runtime.S,plan=state.releasePlans?.find(p=>p.id===id);
  const ready=releaseReadiness(state,plan);
  if(!ready.qaPassed || !plan.targetWeek || !ready.eventSchedule?.missing.length)return false;
  const week=plan.targetWeek,missing=ready.eventSchedule.missing;
  const min=Math.max(currentWeek(state),week),max=eventCalendarLimit(state);
  const form='<p>Release week '+week+' · Existing dates stay in place.</p>'+
    missing.map(item=>'<label class="update-date-row">'+esc(item.name)+
      '<input id="update-week-'+item.id+'" type="number" required step="1" min="'+min+
      '" max="'+max+'" placeholder="Week '+min+'+"></label>').join('')+
    '<p class="bad" id="update-week-error" role="alert"></p>';
  modal('Schedule remaining events',form,[['Save dates',()=>{
    const fresh=releaseReadiness(state,plan);
    if(runtime.S!==state || !fresh.qaPassed || week!==plan.targetWeek ||
        JSON.stringify(fresh.eventSchedule.missing)!==JSON.stringify(missing))return;
    const proposal=[];
    for(const item of missing){
      const field=$('#update-week-'+item.id);
      if(!field?.reportValidity()){
        $('#update-week-error').textContent='Enter a whole week from '+min+' to '+max+' for each event.';
        queueMicrotask(()=>field?.focus?.());
        return false;
      }
      proposal.push({updateId:item.id,week:Number(field.value)});
    }
    const result=applyEventDates(state,{planId:id,proposal});
    if(!result.ok){$('#update-week-error').textContent=result.error;return false;}
    delete state.ui.releasePlanError;
    delete state.ui.releasePlanMessage;
    R();hud();
  }],['Cancel',()=>{}]],'config-dialog');
  return true;
}
