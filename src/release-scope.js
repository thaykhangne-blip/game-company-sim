// Content commitments for a new x.0 major series. A 1.x feature-series
// update remains distinct from a 2.0/3.0 expansion.
import { getEventPreset } from './live-content-catalog.js';
import { MAX_LIMITED_PAIRS,pairedRelease } from './release-roster-policy.js';

const REQUIREMENTS = Object.freeze([
  {key:'features',label:'New features',minimum:5,tab:'features'},
  {key:'limitedCharacters',label:'Limited characters',minimum:2,tab:'roster'},
  {key:'limitedWeapons',label:'Limited weapons',minimum:2,tab:'roster'},
  {key:'cosmetics',label:'Cosmetic items',minimum:1,tab:'cosmetics'},
  {key:'flagshipEvents',label:'Flagship events',minimum:1,tab:'events'},
  {key:'smallEvents',label:'Smaller events',minimum:6,tab:'events'},
  {key:'promotions',label:'Promotion item or discount',minimum:1,tab:'promotions'}
]);
// Every newly planned non-hotfix update has one headline event. Legacy
// feature drafts without the marker keep their original QA eligibility.
const requiresFlagshipEvent=plan=>plan?.updateKind==='major'&&
  (plan.flagshipRequired===true||plan.versionBump==='major');
function flagshipPackageStatus(state,plan,keys=plan?.contentKeys||[]) {
  const selected=new Set(keys);
  const events=(state?.updates||[]).filter(update=>
    update?.type==='event'&&
    (update.eventCategory==='flagship'||
      !update.eventCategory&&getEventPreset(update.presetId)?.category==='flagship')&&
    selected.has('u:'+update.id));
  return {required:requiresFlagshipEvent(plan),count:events.length,
    ready:!requiresFlagshipEvent(plan)||events.length===1,
    names:events.map(row=>row.name)};
}
const validId=id=>Number.isSafeInteger(id)&&id>0;
const isMajorSeries=plan=>plan?.updateKind==='major'&&plan?.versionBump==='major';
const record=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
// An explicit production blueprint is required for *new* x.0 versions only.
// Pre-existing major-series saves remain on their original workflow.
const CHECKPOINT_LIMITS=Object.freeze({
  features:16,limitedCharacters:6,limitedWeapons:6,cosmetics:8,
  flagshipEvents:1,smallEvents:18,promotions:12
});
// Only previously confirmed blueprints remain binding. Older unfinished
// blueprints no longer block production after removal of the planning panel.
const checkpointRequired=plan=>isMajorSeries(plan)&&
  plan?.planningRequired===true&&plan?.majorCheckpointPlan?.confirmed===true;
const checkpointReady=plan=>!checkpointRequired(plan)||plan.majorCheckpointPlan?.confirmed===true;
function checkpointTargetValid(key,value,plan=null) {
  const rule=REQUIREMENTS.find(item=>item.key===key);
  const capped=pairedRelease(plan)&&['limitedCharacters','limitedWeapons'].includes(key);
  const maximum=capped?MAX_LIMITED_PAIRS:CHECKPOINT_LIMITS[key];
  return !!rule&&Number.isSafeInteger(value)&&value>=rule.minimum&&value<=maximum;
}
function checkpointPlanValid(plan,day=Infinity) {
  if (plan?.planningRequired===undefined&&plan?.majorCheckpointPlan===undefined)return true;
  if (!isMajorSeries(plan)||plan.planningRequired!==true||
      !record(plan.majorCheckpointPlan))return false;
  const saved=plan.majorCheckpointPlan;
  if (typeof saved.confirmed!=='boolean'||!record(saved.targets)||
      Object.keys(saved.targets).some(key=>!checkpointTargetValid(key,saved.targets[key],plan)))return false;
  if (saved.confirmed&&REQUIREMENTS.some(rule=>!checkpointTargetValid(rule.key,saved.targets[rule.key],plan)))
    return false;
  if (saved.confirmedDay!==undefined&&(!Number.isSafeInteger(saved.confirmedDay)||
      saved.confirmedDay<plan.createdDay||saved.confirmedDay>day||!saved.confirmed))
    return false;
  return !saved.confirmed||Number.isSafeInteger(saved.confirmedDay);
}
function checkpointPlanningStatus(plan) {
  const required=checkpointRequired(plan),ready=checkpointReady(plan);
  const saved=plan?.majorCheckpointPlan?.targets||{};
  const requirements=REQUIREMENTS.map(rule=>({...rule,
    maximum:pairedRelease(plan)&&['limitedCharacters','limitedWeapons'].includes(rule.key)?
      MAX_LIMITED_PAIRS:CHECKPOINT_LIMITS[rule.key],
    target:checkpointTargetValid(rule.key,saved[rule.key],plan)?saved[rule.key]:null}));
  return {required,ready,confirmed:required&&ready,requirements,
    progress:requirements.filter(rule=>rule.target!==null).length,
    total:requirements.length};
}
function majorScopeStatus(state,plan,keys=plan?.contentKeys||[]) {
  const counts=Object.fromEntries(REQUIREMENTS.map(row=>[row.key,0]));
  const selected=new Set(keys);
  for(const key of selected) {
    if(/^u:[1-9]\d*$/.test(key)) {
      const update=(state?.updates||[]).find(row=>row.id===Number(key.slice(2)));
      if(!update)continue;
      if(update.type==='feature')counts.features++;
      if(update.type==='cosmetic')counts.cosmetics++;
      if(update.type==='event') {
        if(update.eventCategory==='flagship'||
          !update.eventCategory&&getEventPreset(update.presetId)?.category==='flagship')
          counts.flagshipEvents++;
        else counts.smallEvents++;
      }
    } else if(/^r:[1-9]\d*$/.test(key)) {
      const item=(state?.items||[]).find(row=>row.id===Number(key.slice(2)));
      if(!item)continue;
      if(item.t?.endsWith('c')&&['limited','special'].includes(item.bannerTier))
        counts.limitedCharacters++;
      // Limited weapons must actually be marked for timed weapon banners.
      // Imported weapons without a classification remain Standard.
      if(item.t==='5w'&&item.weaponTier==='limited')counts.limitedWeapons++;
    }
  }
  // The promotional component is owned by the update plan, not historical
  // campaigns or globally discounted packs. New custom packs are also valid.
  const campaigns=(state?.livePromotions||[]).filter(row=>row.planId===plan?.id&&
    ['discount','bonus','combo'].includes(row.presetId));
  const packs=(state?.economyPacks?.packs||[]).filter(pack=>pack.source==='live'&&
    pack.createdPlanId===plan?.id&&pack.enabled!==false);
  counts.promotions=campaigns.length+packs.length;
  const targets=plan?.majorCheckpointPlan?.confirmed===true?
    plan.majorCheckpointPlan.targets:null;
  const requirements=REQUIREMENTS.map(rule=>{
    const minimum=checkpointTargetValid(rule.key,targets?.[rule.key],plan)?targets[rule.key]:rule.minimum;
    return {...rule,minimum,count:counts[rule.key],
      remaining:Math.max(0,minimum-counts[rule.key]),ready:counts[rule.key]>=minimum};
  });
  const missing=requirements.filter(r=>!r.ready);
  // Five features is the hard floor; content breadth above that floor further
  // improves reception. Shipping the minimum is intentionally less rewarding.
  const featureDeficit=Math.max(0,8-counts.features);
  return {required:isMajorSeries(plan),ready:missing.length===0,counts,
    requirements,missing,featureDeficit,
    reviewPenalty:Math.min(16,featureDeficit*4)};
}


// Planner counts must use the actual package, not the number of projects
// in the studio. A mismatched signature can fail QA even with both counts met.
function packageGaps(plan,readiness) {
  const {majorScope,flagship,limitedRoster}=readiness;
  const rows=majorScope.required ? [...majorScope.missing] : [];
  if (!flagship.ready && !rows.some(row=>row.key==='flagshipEvents'))
    rows.push({key:'flagshipEvents',label:'Flagship event',tab:'events',count:flagship.count,minimum:1,remaining:1});
  if (!limitedRoster.ready && !rows.some(row=>row.tab==='roster')) {
    const minimum=plan.versionBump==='major'?2:1;
    const count=limitedRoster.pairs.length;
    rows.push({key:'signaturePairs',label:'5★ signature pairs',tab:'roster',
      count,minimum,remaining:Math.max(0,minimum-count)});
  }
  return rows;
}

// New x.0 updates may not start their clock with only part of the promised
// package. All seven confirmed targets must be included (not merely created).
// The content picker accepts unfinished commissions, so this does not require
// waiting for production before packaging.
function majorPackageDecision(state, plan) {
  if (state?.ph !== 3 || !['draft', 'qa', 'ready'].includes(plan?.status) ||
      !isMajorSeries(plan) || !checkpointRequired(plan) || !checkpointReady(plan)) return null;
  const scope = majorScopeStatus(state, plan);
  return scope.ready ? null : scope.missing;
}

// A feature or major-series release can finish its commissioned production
// while still missing a flagship, signature pair or other required scope. That is a
// player decision, not more autonomous work. Keep the clock running while
// commissioned production is still underway and never freeze an empty plan.
function majorScopeDecision(state,plan,readiness) {
  if (state?.ph !== 3 || !['draft','qa','ready'].includes(plan?.status) ||
      !readiness?.majorScope || readiness.scopeReady ||
      !plan.contentKeys?.length || readiness.missing?.length ||
      readiness.unfinished?.length || !readiness.bugsReady ||
      !readiness.endgameReady || readiness.qa?.status !== 'idle')
    return null;
  const working=Object.entries(state.jobs || {}).some(([key,job]) =>
    /^(r:|u:|i:)/.test(key) && job?.releaseManaged === true &&
    Number.isFinite(job.need) && job.need > 0 &&
    Number.isFinite(job.prog) && job.prog < job.need - 1e-8);
  const gaps=packageGaps(plan,readiness);
  return working || !gaps.length ? null : gaps;
}

export {REQUIREMENTS,packageGaps,CHECKPOINT_LIMITS,isMajorSeries,requiresFlagshipEvent,flagshipPackageStatus,
  majorScopeStatus,majorPackageDecision,majorScopeDecision,
  checkpointRequired,checkpointReady,checkpointTargetValid,checkpointPlanValid,checkpointPlanningStatus};
