import { managerHeadFor } from './organization-model.js';
import { currentProfile, isOnLeave } from './employee-wellbeing.js';

export function managementCoverage(state, id) {
  const head = managerHeadFor(state,id);
  if (!head) return {mode:'manual',available:false,reason:'CEO-managed'};
  if (isOnLeave(state,head.employee)) return {mode:'manual',available:false,reason:'Manager on leave'};
  if (head.employee.training) return {mode:'manual',available:false,reason:'Manager in training'};
  if (currentProfile(state,head.employee).noticeUntilWeek != null)
    return {mode:'manual',available:false,reason:'Manager departure pending'};
  return {mode:'assisted',available:true,reason:'Manager proposes; CEO approves',head};
}
