// Read-only operating review based on real Finance and Live Analytics data.
// No invented sales, guessed retention cohorts or extra save fields.
import { financePeriod } from './finance-model.js';
import { liveVersionAnalytics } from './live-analytics.js';
import { liveOperationsPressure } from './live-operations-balance.js';
import { marketingActivitiesStatus } from './marketing-activities.js';

const finite = n => typeof n === 'number' && Number.isFinite(n);
const number = n => finite(n) ? n : 0;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = n => Math.round(n * 100) / 100;

function operatingPulse(state) {
  const day = Number.isSafeInteger(state?.d) ? state.d : 0;
  const fromDay = Math.max(0, day - 27);
  const observed = Object.keys(state?.finance?.revenueDays || {}).map(Number)
    .filter(d => Number.isSafeInteger(d) && d >= fromDay && d <= day).sort((a,b) => a-b);
  const days = observed.length;
  const from = days ? observed[0] : fromDay;
  // Wait until a full week of tracked sales before presenting money totals.
  const money = days >= 7 ? financePeriod(state, from, day) : null;
  const current = liveVersionAnalytics(state).at(-1);
  const players = (current?.days || current?.opening) ? {
    since: current.version, days: current.days,
    gained: round(number(current.acquiredPlayers)),
    ...(current.opening ? {returning:current.opening.returningPlayers} : {}),
    lost: round(number(current.lostPlayers)),
    net: round(number(current.acquiredPlayers) - number(current.lostPlayers))
  } : null;
  const lifecycle = liveOperationsPressure(state);
  const marketing = marketingActivitiesStatus(state);
  const weeklyCosts = money && days > 0 ? money.expense / days * 7 : 0;
  // An expense-only reserve illustration, not a bankruptcy forecast.
  const reserveWeeks = weeklyCosts > 0 ?
    clamp(Math.floor(Math.max(0, number(state.cash)) / weeklyCosts), 0, 999) : null;
  const signals = [];
  function add(level, title, action, area, detail) {
    if (area === 'finance' && signals.some(row => row.area === area)) return;
    signals.push({ level, title, action, area, detail });
  }
  if (money && money.profit < 0)
    add('warning','Costs are higher than income','View finances','finance',
      'Review payroll, campaign costs and upcoming release spending.');
  if (reserveWeeks !== null && reserveWeeks < 7)
    add('warning','Cash reserves are running low','View finances','finance',
      'Recent costs would use your reserves in fewer than seven weeks without sales.');
  if (players && players.net < 0)
    add('warning','More players left than joined','Improve retention','improvements',
      'Since version ' + players.since + ', losses exceed new arrivals. Check quality and bugs.');
  if (marketing.expectations.risk >= .15)
    add('warning','High hype is raising expectations','Improve the game','improvements',
      'Players are unhappy despite heavy promotion. Improve the experience before advertising more.');
  if (lifecycle.releaseFatigue >= .18)
    add('warning','Recent updates feel repetitive','Plan fresh content','features',
      'A larger, more varied update can help player interest recover.');
  if (marketing.fatigue >= .14)
    add('attention','Repeated campaigns are losing impact','Review marketing','marketing',
      'Space out campaigns and try different activities.');
  if (lifecycle.shopValueAdjustment < -.10)
    add('attention','Everyday shop offers have poor value','Review promotions','promotions',
      'Improve accessible packs before relying on another sale.');
  if (marketing.score < 20 && !marketing.active.length && number(state.sat) >= 55)
    add('info','Public hype is quiet','Open Marketing','marketing',
      'Share a Social post or run a suitable campaign to attract new players.');
  if (lifecycle.saturation >= .75)
    add('info','The game is reaching its audience limit','Plan fresh content','features',
      'Prioritize player retention and substantial updates over unlimited growth.');
  if (!signals.length && money && money.profit >= 0)
    add('info','Recent operations are profitable','View finances','finance',
      'Keep reserves for QA, service costs and your next release.');
  if (!signals.length)
    add('info','Build a sustainable studio','Open Release Planner','releases',
      'Balance content quality, staffing, revenue and player satisfaction.');
  return { day, from, days, money, players, reserveWeeks, marketing, lifecycle,
    signals: signals.slice(0, 3) };
}
export { operatingPulse };
