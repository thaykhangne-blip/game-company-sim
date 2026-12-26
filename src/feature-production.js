import { featureTopic, hasTechnology } from './technology-research.js';

// Keep the simulator's role assignments, work boundaries, and automatic
// quality tests. The paid feature selection is the complete production order.
export const isFeatureUpdate=type=>['feature','chapter','patch'].includes(type);
export function featureStatus(job,stage){
  return job.stages[stage.index].qualityTest?.status==='rework'?'Repairs in progress':'In production';
}

export function featureProduction(job) {
  job.autoConfigured=true;
  job.featureProduction=true;
  for(const stage of job.stages)stage.approved=true;
  return job;
}

export function migrateFeatureProduction(state) {
  // Honor existing drafts from before the research paths. Keeping a choice
  // does not grant its tier, and removing it ends the exception.
  for(const plan of state.releasePlans||[]){
    if(plan.status!=='draft' || !plan.featurePicks?.length)continue;
    const retained=plan.featurePicks.filter(id=>{
      const topic=featureTopic(id);
      return topic?.branch.startsWith('area-') && !hasTechnology(state,topic);
    });
    if(retained.length)plan.retainedAspectPicks=retained;
  }
  for(const [key,job] of Object.entries(state.jobs||{})){
    if(!job.stages || job.featureProduction)continue;
    // Only convert real feature orders. Retain any original paid designs,
    // adjusted work, QA results and progress on existing jobs.
    if(key.startsWith('a:') && Array.isArray(state.launchFeatures) ||
       key.startsWith('i:') && job.releaseManaged ||
       key.startsWith('u:') && job.releaseManaged &&
         job.designGroup?.startsWith('update:') && isFeatureUpdate(job.designGroup.slice(7)))
      featureProduction(job);
  }
}
