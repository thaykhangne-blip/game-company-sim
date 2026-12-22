// Production skill and leadership coaching both affect editorial judgement.
// A level-one manager still respects research, pricing and every CEO pick.
import { managementCoverage } from './manager-coverage.js';

export function featurePlanner(state) {
  const {head}=managementCoverage(state,'development');
  if(!head)return null;
  const {employee,profile}=head;
  const level=(4*employee.skill+3*profile.expertise+2*profile.management+profile.leadership)/10;
  return {name:employee.name,skill:Math.max(0,Math.min(1,(level-1)/4))};
}
const favorites={
  gameplay:['gameplay','tech'],roster:['art','story'],audience:['comm','audio']
};
export function strategyFit(strategy,group) {
  return favorites[strategy]?.includes(group) || false;
}
