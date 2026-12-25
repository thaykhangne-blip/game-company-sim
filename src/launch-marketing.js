import { MARKETING_CAMPAIGNS, commitMarketingCampaign } from './marketing.js';
import { scheduleLaunchLivestream, videoMetrics } from './watch-model.js';
import { LIVESTREAM_COST, hostReleaseLivestream, grantLivestreamHype } from './release-livestream.js';
import { $f } from './utils.js';

// "Later" keeps the manual post-production choice. Organic is an explicit
// zero-cost booking and satisfies the launch requirement.
export function launchMarketingChoices() {
  return {
    campaigns: {later:'Choose later',...Object.fromEntries(MARKETING_CAMPAIGNS.map(c=>
      [c.id,c.name+' · '+$f(c.cost)]))},
    streams: {no:'Leave out',yes:'On launch day · '+$f(LIVESTREAM_COST)}
  };
}

export function validLaunchMarketing(value) {
  return !!value && typeof value==='object' && !Array.isArray(value) &&
    typeof value.livestream==='boolean' &&
    (value.campaign==='later'||MARKETING_CAMPAIGNS.some(c=>c.id===value.campaign));
}

export function setLaunchMarketing(directives,campaign,stream) {
  if (campaign==='later' && stream==='no') delete directives.launchMarketing;
  else directives.launchMarketing={campaign,livestream:stream==='yes'};
}

export function launchMarketingCost(directives) {
  const plan=directives?.launchMarketing;
  if (!plan) return 0;
  const campaign=MARKETING_CAMPAIGNS.find(c=>c.id===plan.campaign);
  return (campaign?.cost||0)+(plan.livestream?LIVESTREAM_COST:0);
}

export function bookBriefCampaign(state) {
  const auth=state.executivePlanning?.launch;
  const id=auth?.directives.launchMarketing?.campaign;
  if (auth?.status!=='approved' || !id || id==='later' || state.mk!=null) return;
  const result=commitMarketingCampaign(state,id);
  if (!result.ok) {
    state.ui ||= {};
    state.ui.marketingError=result.error;
  }
}

// Match update premieres. If cash ran short after approval the stream can
// still premiere organically, without buying promotion or going into debt.
export function premiereLaunchLivestream(state,release) {
  if (release?.type!=='launch' || state.ph!==3) return;
  const video=scheduleLaunchLivestream(state);
  if (!video) return;
  video.premiered=true;
  if (!hostReleaseLivestream(state,release))
    grantLivestreamHype(state,videoMetrics(state,video).views);
}
