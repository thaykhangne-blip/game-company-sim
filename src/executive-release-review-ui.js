import { esc, $f } from './utils.js';
import { TARGETS, executiveReleaseHistory, reviewLesson } from './executive-release-review.js';

const LABELS={features:'Features',patches:'Quality patches',characters:'5★ characters',
  weapons:'5★ weapons',events:'Events',improvements:'Improvements'};
const money=n=>n===null?'Not recorded':$f(n);
function releaseReviewMarkup({plan,review},index){
  const delay=review.originalWeek!==null?
    review.publishedWeek-review.originalWeek:null;
  const goals=TARGETS.filter(key=>
    review.objectives===null?review.actual[key]>0:
      review.objectives[key]>0||review.actual[key]>0);
  const scopeRows=goals.map(key=>{
    const actual=review.actual[key],proposed=review.objectives?.[key];
    return '<tr><th scope="row">'+esc(LABELS[key])+'</th>'+
      '<td>'+(proposed===undefined?'—':proposed)+'</td>'+
      '<td>'+actual+'</td>'+
      '<td>'+(proposed===undefined?'Not recorded':
        actual>=proposed?'Met':'Below target')+'</td></tr>';
  }).join('');
  return '<details class="ceo-release-review" data-detail-key="ceo:release-review:'+plan.id+'"'+
    (index===0?' open':'')+'><summary><strong>'+esc(plan.version||plan.name)+'</strong>'+
    ' · Week '+review.publishedWeek+
    ' · '+(review.satisfactionGain===null?'Satisfaction not recorded':
      (review.satisfactionGain>=0?'+':'')+review.satisfactionGain.toFixed(2)+' satisfaction')+
    '</summary><div class="ceo-release-review-body">'+
    '<div class="ceo-brief-summary-grid">'+
      '<div class="ceo-brief-fact"><span class="mu">Scheduled</span><strong>'+
        (review.originalWeek===null?'Unknown':'Week '+review.originalWeek)+'</strong></div>'+
      '<div class="ceo-brief-fact"><span class="mu">Published</span><strong>'+
        'Week '+review.publishedWeek+
        (delay===null?'':delay>0?' · +'+delay+' weeks':delay<0?' · '+delay+' weeks':' · on time')+
      '</strong></div>'+
      '<div class="ceo-brief-fact"><span class="mu">Release QA</span><strong>'+
        (review.qaPassed?'Passed':'Not recorded')+'</strong></div>'+
      '<div class="ceo-brief-fact"><span class="mu">Polish</span><strong>'+
        (review.polishScore===null?'Not recorded':review.polishScore+'/100')+
      '</strong></div></div>'+
    '<div class="staff-table-scroll" role="region" tabindex="0" aria-label="Approved release objectives versus actual content">'+
      '<table class="staff-table"><thead><tr><th>Release content</th>'+
      '<th>Approved</th><th>Delivered</th><th>Result</th></tr></thead>'+
      '<tbody>'+(scopeRows||'<tr><td colspan="4">No scope totals available.</td></tr>')+
      '</tbody></table></div>'+
    (review.objectives===null?
      '<p class="mu">This older update has no recorded CEO objective snapshot. Only actual delivered content is shown.</p>':'')+
    '<div class="ceo-release-meta">'+
      '<span><b>'+review.deliveredCount+'</b> delivered items</span>'+
      '<span><b>'+review.fixedBugs+'</b> fixed bugs</span>'+
      '<span><b>'+review.bannerCount+'</b> banners</span>'+
      '<span><b>'+review.managerDepartments+'</b> manager-led departments</span>'+
      '<span><b>'+review.delayCount+'</b> mandatory extensions</span>'+
    '</div>'+
    (review.approvedBudget!==null||review.cashAtPublication!==null?
      '<p class="mu">CEO budget cap: '+money(review.approvedBudget)+
      ' · Cash at publication: '+money(review.cashAtPublication)+
      '. Cash is company-wide, not a per-update spending total.</p>':'')+
    '<p class="ceo-review-lesson"><b>For the next update:</b> '+
      esc(reviewLesson(review))+'</p></div></details>';
}
function executiveReleaseReviewScreen(state){
  if(state?.ph!==3)return '';
  const history=executiveReleaseHistory(state,4);
  if(!history.length)return '';
  return '<section class="c workspace-panel ceo-release-reviews" data-executive-release-reviews>'+
    '<div class="workspace-header"><div><h3>Post-release reviews</h3>'+
    '<p class="mu">Approved CEO targets compared with published results.</p></div>'+
    '<span class="research-status">'+history.length+' recent</span></div>'+
    history.map(releaseReviewMarkup).join('')+
    '</section>';
}
export {executiveReleaseReviewScreen};
