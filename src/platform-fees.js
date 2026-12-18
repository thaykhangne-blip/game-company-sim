// Digital distribution and transaction processing. A single blended rate is
// a game-balance assumption, NOT an assertion about a real app store contract.
// Only actual recorded Base game sales and Gacha purchases are charged. Since
// the daily revenue ledger already captures all payouts, the fee is an expense,
// never a reduction to the recorded gross sale or a second sales transaction.
const PLATFORM_FEE_RATE=.22;
const MONEY_CATEGORIES=new Set(['Base game sales','Gacha purchases']);
const wholeDay=n=>Number.isSafeInteger(n)&&n>=0;
const money=n=>Math.round((n+Number.EPSILON)*100)/100;
function weeklyPlatformFees(state) {
  if(state?.ph!==3 || !wholeDay(state.d) || !Array.isArray(state.finance?.entries))
    return 0;
  const first=Math.max(0,state.d-6);
  const gross=state.finance.entries.reduce((total,entry)=>
    entry&&(!state.gameId || (entry.gameId??1)===state.gameId)&&entry.kind==='revenue'&&MONEY_CATEGORIES.has(entry.category)&&
      wholeDay(entry.day)&&entry.day>=first&&entry.day<=state.d&&
      Number.isFinite(entry.amount)&&entry.amount>0?
      total+entry.amount:total,0);
  return money(Math.max(0,gross)*PLATFORM_FEE_RATE);
}
export {PLATFORM_FEE_RATE,weeklyPlatformFees};
