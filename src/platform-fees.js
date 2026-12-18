// Digital distribution and transaction processing. A single blended rate is
// a game-balance assumption, NOT an assertion about a real app store contract.
// Only actual recorded Base game sales and Gacha purchases are charged. Since
// the daily revenue ledger already captures all payouts, the fee is an expense,
// never a reduction to the recorded gross sale or a second sales transaction.
import { managerHeadFor, managerCapacityFraction } from './organization-model.js';
import { currentProfile, effectiveMultiplier, isOnLeave } from './employee-wellbeing.js';

const PLATFORM_FEE_RATE=.22;
const MONEY_CATEGORIES=new Set(['Base game sales','Gacha purchases']);
const wholeDay=n=>Number.isSafeInteger(n)&&n>=0;
const money=n=>Math.round((n+Number.EPSILON)*100)/100;
// Calculate the rate for this game's team, in hundredths of a percentage
// point. The manager's negotiation bonus is separate from specialist work.
export function financeTeamSupport(state) {
  const staff = (state.staff?.employees || []).filter(person => person.role === 'finance' &&
    (state.organization?.assignments?.[person.id] ?? 'finance') === 'finance');
  const skill = staff.reduce((sum, person) => sum + person.skill *
    (person.training ? .5 : 1) * effectiveMultiplier(state,person) *
    managerCapacityFraction(state,person), 0);
  const head = managerHeadFor(state,'finance');
  const leading = head?.employee.role === 'finance' && !head.employee.training &&
    !isOnLeave(state,head.employee) && currentProfile(state,head.employee).noticeUntilWeek == null;
  const specialistBps = Math.min(150, Math.round(skill * 15));
  const managerBps = leading ? 10 * head.profile.expertise : 0;
  const rate = (PLATFORM_FEE_RATE * 10000 - specialistBps - managerBps) / 10000;
  return { headcount:staff.length, rate, rateLabel:(rate * 100).toFixed(2) + '%', specialistBps, managerBps };
}

function weeklyPlatformFees(state) {
  if(state?.ph!==3 || !wholeDay(state.d) || !Array.isArray(state.finance?.entries))
    return 0;
  const first=Math.max(0,state.d-6);
  const gross=state.finance.entries.reduce((total,entry)=>
    entry&&(!state.gameId || (entry.gameId??1)===state.gameId)&&entry.kind==='revenue'&&MONEY_CATEGORIES.has(entry.category)&&
      wholeDay(entry.day)&&entry.day>=first&&entry.day<=state.d&&
      Number.isFinite(entry.amount)&&entry.amount>0?
      total+entry.amount:total,0);
  return money(Math.max(0,gross)*financeTeamSupport(state).rate);
}
export {PLATFORM_FEE_RATE,weeklyPlatformFees};
