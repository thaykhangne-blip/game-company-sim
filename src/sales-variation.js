// Deterministic market noise for the *actual* daily base game revenue and
// gacha purchase demand. It is not chart smoothing or additional phantom sales.
// Multiday market moods, weekly activity and occasional outliers coexist
// without an alternating-day sine wave or any extra saved state.
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
function stringHash(value) {
  let h=2166136261;
  for(const ch of String(value)) {
    h=Math.imul(h^ch.codePointAt(0),16777619);
  }
  return h>>>0;
}
function sample(seed,index,salt) {
  let x=(seed^Math.imul(index+1,0x9e3779b1)^salt)>>>0;
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296;
}
function dailySalesDemand(state) {
  const day=Number.isSafeInteger(state?.d)&&state.d>=0?state.d:0;
  // The title is stable over a save/load. Do not consume gameplay or wallet
  // RNG: reloading, opening Finance, and re-rendering cannot reroll sales.
  const seed=stringHash(state?.g?.n||'Gacha Tycoon');
  const block=Math.floor(day/11),fraction=(day%11)/11;
  const smooth=fraction*fraction*(3-2*fraction);
  const trend=(sample(seed,block,0x51ba3d11)*(1-smooth)+
    sample(seed,block+1,0x51ba3d11)*smooth-.5)*.18;
  const daily=(sample(seed,day,0x3dc94e57)-.5)*.11;
  const weekday=[0,-.014,-.022,-.010,.004,.037,.032][day%7];
  const surprise=sample(seed,day,0x70b5e119);
  const shock=surprise>.984?.085:surprise<.008?-.055:0;
  return Math.round(clamp(1+trend+daily+weekday+shock,.78,1.24)*10000)/10000;
}
export { dailySalesDemand };
