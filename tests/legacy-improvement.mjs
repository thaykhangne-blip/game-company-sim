// Simulate previously paid work from saves made before feature-only production.
import { runtime } from '../src/state.js';
import { ASP } from '../src/config.js';
import { stagedJob } from '../src/development.js';
import { featureProduction } from '../src/feature-production.js';
import { recordFinance } from '../src/finance-model.js';
import { projectCash } from '../src/company-resources.js';
import { researchProductionQuote } from '../src/research-progression.js';
import { developmentCost } from '../src/development-costs.js';
import { canCommissionForRelease } from '../src/release-planning.js';

function improvementQuote(state, aspect) {
  const quality = state?.q?.[aspect];
  return state?.ph === 3 && ASP.some(([key]) => key === aspect) && Number.isFinite(quality) && quality >= 0 && quality < 5
    ? researchProductionQuote(state, 'improvement', developmentCost(state, 12000 * (1 + Math.floor(quality))), 20 + Math.round(quality) * 10) : null;
}
function improve(key) {
  const state=runtime.S, quote=improvementQuote(state,key);
  if(!quote || !canCommissionForRelease(state,'feature') ||
     state.jobs['i:'+key] || projectCash(state)<quote.cost)return false;
  state.cash-=quote.cost;
  recordFinance(state,-quote.cost,'expense','Game development','Live game quality improvement');
  const name=ASP.find(row=>row[0]===key)[1];
  const job=state.jobs['i:'+key]=featureProduction(stagedJob(key,quote.need,name));
  state.improvementId=(state.improvementId||0)+1;
  Object.assign(job,{researchSnapshot:quote,releaseKey:'improvement:'+key+':'+state.improvementId,
    releaseManaged:true,qualityManaged:true});
  return true;
}

export { improve, improvementQuote };
