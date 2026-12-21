// Deterministic market noise for the *actual* daily base game revenue and
// gacha purchase demand. It is not chart smoothing or additional phantom sales.
// Multiday market moods and smaller daily surprises coexist with a deterministic
// post-release opening surge. No new save data, wallet RNG, or chart-only smoothing.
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
// Publication is sometimes after the day's sales tick (manual publish and
// post-QA auto-release). The first *full* selling day must still receive the
// opening peak. No earlier Finance entries are rewritten or synthetic sales made.
function releaseSalesLift(release) {
  const version=typeof release?.version==='string'?release.version:'';
  const generational=release?.versionBump==='major' || /^[2-9]\d*\.0\.0$/.test(version);
  if(release?.type==='launch') return .8;
  // Packaged 1.x updates are genuine version releases even when the first
  // selected content is a character, improvement or Quality patch. Previously
  // that content's type assigned only a 9-10% boost to the whole update.
  if(release?.updateKind==='hotfix') return .07;
  if(release?.updateKind==='major') return generational ? .72 : .56;
  if(generational && release?.planId) return .72;
  if(release?.type==='feature'||release?.type==='chapter') return .36;
  if(release?.type==='event') return .22;
  if(['character','weapon','cosmetic'].includes(release?.type)) return .1;
  if(['patch','improvement'].includes(release?.type)) return .07;
  return .12;
}
function releaseSalesMomentum(state) {
  const day=Number.isSafeInteger(state?.d)&&state.d>=0?state.d:0;
  const releases=Array.isArray(state?.releases)?state.releases:[];
  let pulse=0;
  for(const release of releases) {
    // A record synthesized while importing an old save is historical.
    // Replaying its launch surge would grant new sales on the next tick.
    if(release?.legacy||!Number.isSafeInteger(release?.day)||release.day<0||release.day>day)continue;
    const age=day-release.day;
    if(age>42)continue;
    const lift=releaseSalesLift(release);
    // Hold the opening effect through the first full selling day. Automatic
    // week-start publications benefit immediately; manual releases, which
    // occur after daily sales, get their complete surge on the next tick.
    const fullDays=Math.max(0,age-1);
    const size=lift*Math.exp(-fullDays/(release.type==='launch'?10:7.5));
    // At most the strongest recent release affects the same selling day.
    pulse=Math.max(pulse,size);
  }
  return Math.round(pulse*10000)/10000;
}
function dailySalesDemand(state) {
  const day=Number.isSafeInteger(state?.d)&&state.d>=0?state.d:0;
  const seed=stringHash(state?.g?.n||'Gacha Tycoon');
  const block=Math.floor(day/13),fraction=(day%13)/13;
  const smooth=fraction*fraction*(3-2*fraction);
  const trend=(sample(seed,block,0x51ba3d11)*(1-smooth)+
    sample(seed,block+1,0x51ba3d11)*smooth-.5)*.14;
  const daily=(sample(seed,day,0x3dc94e57)-.5)*.055;
  const weekday=[-.004,-.012,-.016,-.006,.009,.025,.02][day%7];
  const surprise=sample(seed,day,0x70b5e119);
  const shock=surprise>.989?.045:surprise<.008?-.04:0;
  const baseline=clamp(1+trend+daily+weekday+shock,.84,1.16);
  // Multiplying after the bounded market noise preserves release-day peaks.
  return Math.round(baseline*(1+releaseSalesMomentum(state))*10000)/10000;
}
export { dailySalesDemand, releaseSalesMomentum, releaseSalesLift };
