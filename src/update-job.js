import { featureProduction, isFeatureUpdate } from './feature-production.js';
import { UPDATE_TYPES } from './config.js';
import { recordFinance } from './finance-model.js';
import { pendingReleasePlan } from './release-planning.js';

// Manual and manager commissions share the same paid job, stage and save format.
// Callers validate the scope and budget before committing.
export function commitUpdateJob(state,type,quote,{feature,preset,target}) {
  const update=UPDATE_TYPES[type];
  const launchEvent=type==='event' && state.ph===1;
  const planId=state.ph===3 ? pendingReleasePlan(state).id : null;
  state.updates ??= [];
  const id = state.updateId = Math.max(state.updateId || 0, ...state.updates.map(item => item.id || 0)) + 1;
  const name = feature ? feature.name : preset ?
    (preset.target ? (target?.n + ' · ' + preset.name) : preset.name) : update.name;
  state.cash -= quote.cost;
  recordFinance(state,-quote.cost,'expense','Content development',
    launchEvent ? 'Pre-launch event production' : 'New live update development');
  state.updates.push({ id, type, name, bonus: preset?.bonus ?? feature?.bonus ?? update.bonus, done: false,
    researchSnapshot: { ...quote, sources: [...quote.sources] },
    ...(state.ph===3 ? { commissionPlanId: planId } : {}),
    ...(feature ? { featureId: feature.id, description: feature.description } : {}),
    ...(preset ? { presetId: preset.id, description: preset.description } : {}),
    ...(type === 'event' && preset ? { eventCategory: preset.category } : {}),
    ...(launchEvent ? { launchEvent:true } : {}),
    ...(target ? { cosmeticTargetId: target.id, cosmeticTargetName: target.n } : {}) });
  state.jobs['u:' + id] = {
    need: quote.need, prog: 0, lb: name, designGroup: 'update:' + type, roles: [],
    releaseManaged: !launchEvent, ...(launchEvent ? { launchEvent:true } : {}),
    qualityManaged: true, researchSnapshot: quote,
    ...(preset ? { autoConfigured: true } : {}),
    stages: (feature?.stages || preset?.stages || update.stages).map(([name, role, weight]) => ({
      name, role, need: quote.need * weight / 100, baseNeed: quote.need * weight / 100,
      ...(preset ? { approved: true, choice: 'Preset production' } : {})
    }))
  };
  if(isFeatureUpdate(type))featureProduction(state.jobs['u:'+id]);
}
