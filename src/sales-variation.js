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
// Players rush in at launch and on substantive update day; demand gradually
// settles toward baseline across subsequent weeks. Small fixes get small lifts.
// Use the published release ledger, not a guessed update schedule or a UI flag.
function releaseSalesMomentum(state) {
  const day=Number.isSafeInteger(state?.d)&&state.d>=0?state.d:0;
  const releases=Array.isArray(state?.releases)?state.releases:[];
  let pulse=0;
  for(const release of releases) {
    if(!Number.isSafeInteger(release?.day)||release.day<0||release.day>day)continue;
    const age=day-release.day;
    if(age>42)continue;
    const kind=release.type;
    const big=release.versionBump==='major'||release.version?.match(/^[2-9][0-9]*\.0\.0$/);
    const lift=kind==='launch'?.65:
      big?.53:
      kind==='feature'||kind==='chapter'?.37:
      kind==='event'?.22:
      kind==='character'||kind==='weapon'||kind==='cosmetic'?.10:
      kind==='improvement'||kind==='patch'?.09:.14;
    const size=lift*Math.exp(-age/(kind==='launch'?10:7.5));
    // Do not stack many small releases into an artificial revenue explosion.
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
export { dailySalesDemand, releaseSalesMomentum };
