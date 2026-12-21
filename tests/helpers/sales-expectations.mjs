import { livePressure } from '../../src/live-pressure.js';
import { dailySalesDemand } from '../../src/sales-variation.js';
import { marketingHype } from '../../src/marketing-activities.js';
import { ceoSalesMultiplier } from '../../src/ceo-events.js';
import { liveOperationsPressure } from '../../src/live-operations-balance.js';

// Factor the independently quoted market and content effects into the
// expected base sale. Paid pulls are reconciled separately in each test.
export function baseSalesFactor(state) {
  const pressure=livePressure(state);
  return pressure.marketRevenueMultiplier * pressure.polishRevenueMultiplier *
    liveOperationsPressure(state).baseRevenueMultiplier * dailySalesDemand(state) *
    (1 + .16 * marketingHype(state)/100) * ceoSalesMultiplier(state);
}
