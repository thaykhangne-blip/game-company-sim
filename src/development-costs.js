// One simulated year is 336 days (12 months of 28 days). New development
// commitments become more expensive as the studio and industry mature.
// Capture the price at quote/approval time: never reprice existing jobs,
// completed stages, historical transactions or research snapshots on load.
// Gacha setup has a fixed price, independent of annual feature pricing.
export const GACHA_SETUP_COST = 15000;
const DAYS_PER_YEAR = 336;
const BASE_DEVELOPMENT_MULTIPLIER = 1.5;
const ANNUAL_DEVELOPMENT_GROWTH = 1.15;
const MAX_ESCALATION_YEARS = 20;

function developmentYear(state) {
  const day = Number.isSafeInteger(state?.d) && state.d >= 0 ? state.d : 0;
  return Math.floor(day / DAYS_PER_YEAR) + 1;
}
function developmentCostMultiplier(state) {
  const years = Math.min(MAX_ESCALATION_YEARS, developmentYear(state) - 1);
  return BASE_DEVELOPMENT_MULTIPLIER * Math.pow(ANNUAL_DEVELOPMENT_GROWTH, years);
}
function developmentCost(state, baseCost) {
  if (!Number.isFinite(baseCost) || baseCost < 0) return NaN;
  if (baseCost === 0) return 0;
  return Math.round(baseCost * developmentCostMultiplier(state));
}
export { DAYS_PER_YEAR, BASE_DEVELOPMENT_MULTIPLIER, ANNUAL_DEVELOPMENT_GROWTH,
  MAX_ESCALATION_YEARS, developmentYear, developmentCostMultiplier, developmentCost };
