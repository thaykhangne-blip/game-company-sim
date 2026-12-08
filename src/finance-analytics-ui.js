// Read-only, modeled Live Operations analytics. No wallet rolls, cash changes
// or release publication can happen when visiting Finance → Analytics.
import { liveVersionAnalytics } from './live-analytics.js';
import { financeBannerSales } from './finance-live-report.js';
import { liveOperationsPressure } from './live-operations-balance.js';
import { esc, $f } from './utils.js';

const fmt = value => $f(Number.isFinite(value)?value:0);
const count = value => Math.round(Number.isFinite(value)?value:0).toLocaleString('en-US');
const one = value => Number(value).toFixed(1);
const rate = value => value===null || value===undefined ? '—' : one(value)+'%';
const delta = (value,suffix='') => value===null || value===undefined ? '—' :
  (value>0?'+':'')+one(value)+suffix;
const width = (part,total) => total>0?Math.max(0,Math.min(100,100*part/total)):0;
const moneyDelta = value => value===null || value===undefined ? '—' :
  (value>=0?'+':'−')+fmt(Math.abs(value));
const signedClass = value => value==null?'':value<0?'finance-negative':'ok';
const cell = (value,change,suffix='',money=false) => '<strong>'+esc(value)+'</strong>' +
  (change==null?'':'<small class="'+signedClass(change)+'">'+
  esc(money?moneyDelta(change):delta(change,suffix))+' vs prior</small>');
function versionComparison(state) {
  const list=liveVersionAnalytics(state),latest=list.slice(-12).reverse();
  const max=Math.max(1,...latest.map(row=>row.perDay||0));
  return '<section class="c workspace-panel finance-analytics-section" id="analytics-versions">'+
    '<div class="workspace-header"><div><h3>Release-to-release performance</h3>'+
    '<p class="mu">Track actual simulated days under each published release. Revenue is gross game sales, not studio profit.</p></div>'+
    '<span class="research-status">'+list.length+' release periods tracked</span></div>'+
    (latest.length?'<div class="finance-table-scroll"><table class="finance-table analytics-version-table">'+
      '<thead><tr><th>Version / period</th><th>Audience</th><th>Daily survival</th>'+
      '<th>Avg. satisfaction</th><th>Revenue / day</th><th>Tracked revenue</th></tr></thead><tbody>'+
      latest.map(row=>'<tr data-analytics-version="'+esc(row.key)+'"><td><b>v'+esc(row.version)+'</b>'+
        '<small>'+esc(row.name)+'</small><small>Day '+(row.trackingSinceDay+1)+
        ' · '+row.days+' day'+(row.days===1?'':'s')+(row.partial?' · Partial history':'')+'</small></td>'+
        '<td>'+count(row.endPlayers)+'<small>'+count(row.endPlayers-row.startPlayers)+
        ' net from period start</small></td>'+
        '<td>'+cell(rate(row.retention),row.change.retention,' pp')+'</td>'+
        '<td>'+cell(rate(row.avgSatisfaction),row.change.satisfaction,' pp')+'</td>'+
        '<td>'+cell(row.perDay===null?'—':fmt(row.perDay),row.change.revenuePerDay,'',true)+
        '<div class="analytics-revenue-track"><i style="width:'+width(row.perDay||0,max).toFixed(2)+
        '%" data-motion-chart="analytics:version:'+esc(row.key)+'" data-motion-axis="width"></i></div></td>'+
        '<td>'+fmt(row.grossRevenue)+'</td></tr>').join('')+
      '</tbody></table></div>':
      '<p class="mu">No version observations yet. Publish or load a live game, then advance the clock to start tracking.</p>')+
    '<p class="finance-chart-note">Daily survival = estimated players remaining after that day’s modeled churn ÷ players at risk. '+
    'It is a daily survival proxy, <b>not</b> a measured 7-day or 30-day returning-player cohort. '+
    'Per-version averages compare tracked days, which may differ in length. '+
    (list.some(row=>row.partial)?'Historical days before analytics was enabled are not reconstructed. ':'')+
    (list.length>12?'Showing the latest 12 tracked periods. ':'')+
    'Roster-only releases do not create a new analytics period.</p></section>';
}
function funnelRow(label,value,total,hint) {
  return '<div class="analytics-funnel-row"><div class="analytics-funnel-head"><b>'+esc(label)+
    '</b><span>'+count(value)+' / day</span></div>'+
    '<div class="analytics-funnel-track" role="meter" aria-label="'+esc(label)+
    '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+
    Math.round(width(value,total))+'"><i style="width:'+width(value,total).toFixed(2)+'%"></i></div>'+
    '<small>'+esc(hint)+'</small></div>';
}
function playerFunnel(state) {
  const list=liveVersionAnalytics(state),row=list.at(-1),days=row?.days||0;
  const active=days?row.activePlayerDays/days:0;
  const pulling=days?row.pullerPlayerDays/days:0;
  const buyers=days?row.payerPlayerDays/days:0;
  const earned=row?.earnedPullEquivalent||0,paid=row?.paidPullEquivalent||0;
  const total=earned+paid;
  const remaining=Math.max(0,(row?.pulls||0)-total);
  const samples=state?.playerEconomy?.wallets?.length||64;
  return '<section class="c workspace-panel finance-analytics-section" id="analytics-funnel">'+
    '<div class="workspace-header"><div><h3>Player participation &amp; pull funnel</h3>'+
    '<p class="mu">Most recent tracked version'+(row?' · v'+esc(row.version):'')+
    ' · '+days+' observed days</p></div></div>'+
    (days?'<div class="analytics-funnel-grid"><div><h4>Modeled player participation</h4>'+
      funnelRow('Engaged players',active,active,'Daily active representative wallets, weighted to the game audience')+
      funnelRow('Players who pulled',pulling,active,rate(active?100*pulling/active:null)+' of engaged players')+
      funnelRow('Players who made a purchase',buyers,active,rate(pulling?100*buyers/pulling:null)+
      ' of pulling players · paid currency or ticket purchases')+
      '</div><div><h4>Pull funding mix</h4>'+
      '<div class="analytics-pull-mix"><span style="width:'+width(earned,total).toFixed(2)+'%"></span>'+
      '<i style="width:'+width(paid,total).toFixed(2)+'%"></i></div>'+
      '<div class="analytics-pull-legend"><div><b>Earned resources</b><strong>'+count(earned)+
      '</strong><small>'+rate(total?100*earned/total:null)+' of funded pulls</small></div>'+
      '<div><b>Purchased resources</b><strong>'+count(paid)+
      '</strong><small>'+rate(total?100*paid/total:null)+' of funded pulls</small></div></div>'+
      '<p class="finance-chart-note">Pulls are population-weighted estimates from '+samples+
      ' simulated wallets. A pull funded with both earned and purchased currency is split into '+
      'fractional pull-equivalents; ticket pulls are included. Purchases are counted at the time of payment, '+
      'while resource-funded pulls are counted at redemption. '+
      (remaining>Math.max(1,total*.01)?'Older or incomplete funding reports may leave '+count(remaining)+' unclassified pulls. ':'')+
      'These figures are not separate revenue entries.</p></div></div>':
      '<p class="mu">No player spending days tracked for this version. Advance the live clock to see engagement and pull-funding data.</p>')+
    '</section>';
}
function bannerEconomics(state) {
  const sales=financeBannerSales(state);
  const rows=sales.rows.slice(0,20);
  return '<section class="c workspace-panel finance-analytics-section" id="analytics-banner-roi">'+
    '<div class="workspace-header"><div><h3>Banner economics</h3>'+
    '<p class="mu">Paid banner sales less identifiable banner setup fees. Review completed and active banners together.</p></div>'+
    '<span class="research-status">'+sales.rows.length+' banners</span></div>'+
    (rows.length?'<div class="finance-table-scroll"><table class="finance-table analytics-banner-table">'+
      '<thead><tr><th>Banner</th><th>Status</th><th>Paid sales</th>'+
      '<th>Setup cost</th><th>After setup</th><th>Return on setup</th></tr></thead><tbody>'+
      rows.map(row=>{
        const banner=state.bans?.find(item=>item.id===row.id);
        const known=Number.isFinite(banner?.setupCost)&&banner.setupCost>=0;
        const cost=known?banner.setupCost:null;
        const difference=known?row.revenue-cost:null;
        const roi=cost>0?100*difference/cost:null;
        return '<tr data-analytics-banner="'+row.id+'"><td><strong>'+esc(row.name)+
          '</strong><small>'+esc(row.kind)+' · #'+row.id+'</small></td><td>'+
          esc(row.status)+'</td><td>'+fmt(row.revenue)+'</td><td>'+
          (known?fmt(cost):'—')+'</td><td class="'+signedClass(difference)+'">'+
          (difference===null?'—':(difference<0?'−':'')+fmt(Math.abs(difference)))+
          '</td><td>'+rate(roi)+'</td></tr>';
      }).join('')+'</tbody></table></div>':
      '<p class="mu">No banners yet. Run banners to compare attributed paid sales and setup costs.</p>')+
    '<p class="finance-chart-note">This is <b>contribution after the banner setup fee</b>, not full banner profit: character/weapon development, payroll, events, and marketing are not attributable per banner. '+
    'Older/archived banners without recorded setup fees show “—” instead of invented ROI. '+
    'Paid sales are already included in Finance revenue. '+
    (sales.rows.length>20?'Showing the top 20 by gross sales. ':'')+'</p></section>';
}
function performanceSignals(state) {
  const list=liveVersionAnalytics(state),newest=list.at(-1);
  const drivers=liveOperationsPressure(state),signals=[];
  if(newest?.days){
    const change=newest.change;
    if(change.retention!==null)signals.push({
      heading:change.retention<-.3?'Daily survival weakened':change.retention>.3?
        'Daily survival improved':'Daily survival is steady',
      description:'Modeled daily survival changed '+delta(change.retention,' percentage points')+
        ' against the preceding tracked version. Check content fatigue, bugs and player satisfaction.'});
    if(change.revenuePerDay!==null)signals.push({
      heading:change.revenuePerDay<0?'Revenue pace slowed':'Revenue pace improved',
      description:'Gross sales per tracked day moved '+moneyDelta(change.revenuePerDay)+
        ' from the preceding version. This includes base sales and paid banner purchases once.'});
  }
  if(drivers.releaseFatigue>=.12)signals.push({
    heading:'Repetition is affecting player interest',
    description:'The simulation estimates '+rate(100*drivers.releaseFatigue)+
      ' release fatigue. Larger, more varied updates can help retention and spending demand.'});
  if(drivers.promotionFatigue>=.10)signals.push({
    heading:'Discount saturation is weakening demand',
    description:'Repeated pack campaigns over the last six months have produced '+
      rate(100*drivers.promotionFatigue)+
      ' promotion fatigue. Discounts still lower each sale price, so check campaign cost against actual paid purchases.'});
  if(drivers.shopValueAdjustment<-.10)signals.push({
    heading:'The regular shop is difficult to afford',
    description:'Few accessible offers have competitive currency value. Improve everyday pack pricing or rewards to support sustained purchases.'});
  if(drivers.saturation>=.65)signals.push({
    heading:'Your audience is approaching market capacity',
    description:rate(100*drivers.saturation)+
      ' of the modeled reachable audience is active. Growth slows as this increases, even with strong updates.'});
  const issues=(state.liveHealth?.issues||[]).filter(issue=>issue.observedDay!==null);
  if(issues.length)signals.push({
    heading:issues.length+' unresolved player-reported issue'+(issues.length===1?'':'s'),
    description:'Bug reports contribute to negative player feedback; prioritize high-severity fixes in Live Operations → Bug Fixing.'});
  if(!signals.length)signals.push({
    heading:'Healthy tracking baseline',
    description:drivers.advice+' Compare more published versions as tracked days accumulate.'});
  return '<section class="c workspace-panel finance-analytics-section" id="analytics-drivers">'+
    '<div class="workspace-header"><div><h3>What is driving the trend?</h3>'+
    '<p class="mu">Explanations from the game simulation, not causal proof or real-player analytics.</p></div></div>'+
    '<div class="analytics-signal-list">'+signals.slice(0,5).map(signal=>
      '<article><b>'+esc(signal.heading)+'</b><p>'+esc(signal.description)+'</p></article>').join('')+'</div></section>';
}
function financeAnalytics(state) {
  return '<div class="finance-analytics" id="finance-analytics">'+
    '<div class="finance-analytics-intro"><h3>Advanced Live Analytics</h3>'+
    '<p>Understand version performance, audience survival, monetization, and banner contribution — with transparent model-based estimates.</p></div>'+
    versionComparison(state)+playerFunnel(state)+bannerEconomics(state)+performanceSignals(state)+'</div>';
}
export {financeAnalytics,versionComparison,playerFunnel,bannerEconomics,performanceSignals};
