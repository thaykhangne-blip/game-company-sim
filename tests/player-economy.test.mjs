import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PLAYER_ECONOMY, PLAYER_ECONOMY_POLICIES, SPENDING_PROFILES, MAX_DAILY_PULLS,
  migratePlayerEconomy, validatePlayerEconomyState, setPlayerEconomyPolicy,
  runPlayerEconomyDay, playerEconomySummary } from '../src/player-economy.js';

function fixture(access = 'Earned and purchased') {
  return { rs: 48121, d: 0, ph: 3, g: { n: 'Economy test', mon: 1 }, mau: 10000, sat: 60,
    cash: 9000000, wr: 123, drev: 45, bannerRevenue: 20,
    gacha: { currency: 'Crystals', access, cost: 160, rate: .8, mid: 5.1, pity: 90, featured: 50, carry: true },
    items: [{ id: 1, t: '5c', r: 5, n: 'Featured hero', done: 1, pw: 70 },
      { id: 2, t: '4c', r: 4, n: 'Support hero', done: 1, pw: 45 },
      { id: 3, t: '5w', r: 5, n: 'Featured weapon', done: 1, pw: 65 }],
    bans: [{ id: 1, kind: 'limited', name: 'Hero banner', pool: [1], item: 1, s: 1, w: 12, rate: .8 }],
    jobs: {}, releasePlans: [] };
}

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} differs from ${expected}`);
const daily = (state, day, options = { random: () => 0 }) => { state.d = day; return runPlayerEconomyDay(state, options); };

test('migration creates bounded representative wallets without granting currency or replaying studio revenue', () => {
  const state = fixture(), original = structuredClone(state);
  migratePlayerEconomy(state);
  assert.equal(state.playerEconomy.wallets.length, 64);
  assert.ok(state.playerEconomy.wallets.every(wallet => wallet.earned === 0 && wallet.paid === 0 && wallet.spentCents === 0));
  assert.equal(state.playerEconomy.lastDay, null);
  assert.equal(state.playerEconomy.totals.revenue, 0);
  for (const key of Object.keys(original)) assert.deepEqual(state[key], original[key]);
  const once = structuredClone(state);
  migratePlayerEconomy(state);
  assert.deepEqual(state, once);
  assert.equal(validatePlayerEconomyState(state), true);
});

test('reward policies are predefined, require a game and do not grant another reward when changed', () => {
  const empty = { ph: 0, g: null, cash: 10000000 };
  assert.equal(setPlayerEconomyPolicy(empty, 'generous').ok, false);
  assert.equal(Object.hasOwn(empty, 'playerEconomy'), false);
  const state = fixture();
  assert.equal(setPlayerEconomyPolicy(state, 'custom').ok, false);
  assert.equal(Object.hasOwn(state, 'playerEconomy'), false);
  assert.equal(setPlayerEconomyPolicy(state, 'generous').ok, true);
  const report = daily(state, 0);
  const coins = state.playerEconomy.wallets.map(wallet => wallet.earned);
  assert.equal(report.satisfactionDelta, 3);
  setPlayerEconomyPolicy(state, 'lean');
  assert.equal(daily(state, 0).processed, false);
  assert.deepEqual(state.playerEconomy.wallets.map(wallet => wallet.earned), coins);
  assert.equal(playerEconomySummary(state).satisfactionDelta, -3);
});

test('all reward presets grant their advertised login currency and keep earnings separate from purchases', () => {
  for (const policy of PLAYER_ECONOMY_POLICIES) {
    const state = fixture();
    state.bans = [];
    setPlayerEconomyPolicy(state, policy.id);
    const report = daily(state, 0);
    close(report.earnedCurrency, state.mau * (DEFAULT_PLAYER_ECONOMY.welcomeCurrency + policy.dailyCurrency));
    assert.equal(report.revenue, 0);
    assert.equal(report.purchasedCurrency, 0);
    assert.equal(report.orders.length, 0);
    assert.ok(state.playerEconomy.wallets.every(wallet => wallet.earned === DEFAULT_PLAYER_ECONOMY.welcomeCurrency + policy.dailyCurrency));
    const second = daily(state, 1);
    close(second.earnedCurrency, state.mau * policy.dailyCurrency);
    assert.equal(second.revenue, 0);
  }
});

test('currency is conserved across free rewards, actual shop purchases and funded pull orders', () => {
  const state = fixture();
  const studio = { cash: state.cash, wr: state.wr, drev: state.drev, bannerRevenue: state.bannerRevenue, rs: state.rs };
  const report = daily(state, 0);
  assert.ok(report.revenue > 0);
  assert.ok(report.samplePulls > 0 && report.samplePulls <= 64 * MAX_DAILY_PULLS);
  for (const order of report.orders) {
    const snapshot = report.banners.find(banner => banner.id === order.bannerId);
    assert.equal(order.earnedSpent + order.paidSpent, order.count * snapshot.rules.cost);
    assert.equal(order.earnedTicketsSpent + order.paidTicketsSpent, 0);
  }
  const summary = playerEconomySummary(state);
  close(summary.balance.earned, report.earnedCurrency - report.orders.reduce((sum, order) => sum + order.earnedSpent * order.weight, 0));
  close(summary.balance.paid, report.purchasedCurrency - report.orders.reduce((sum, order) => sum + order.paidSpent * order.weight, 0));
  close(report.revenue, report.orders.reduce((sum, order) => sum + order.purchaseRevenue, 0));
  close(report.revenue, report.byBanner.reduce((sum, banner) => sum + banner.revenue, 0));
  close(report.revenue, report.profiles.reduce((sum, profile) => sum + profile.revenue, 0));
  for (const [key, value] of Object.entries(studio)) assert.equal(state[key], value, 'root alone applies studio ' + key);
  assert.equal(validatePlayerEconomyState(state), true);
});

test('spending budgets accrue within a seven-day cap and light users can make occasional affordable purchases', () => {
  const state = fixture();
  for (let day = 0; day < 14; day++) daily(state, day);
  for (const wallet of state.playerEconomy.wallets) {
    const profile = SPENDING_PROFILES.find(profile => profile.id === wallet.profileId);
    assert.ok(wallet.budgetCents >= 0 && wallet.budgetCents <= profile.weeklyBudgetCap * 100);
    assert.ok(wallet.spentCents <= profile.dailyBudget * 100 * 14);
    assert.ok(wallet.earned >= 0 && wallet.paid >= 0);
  }
  assert.ok(state.playerEconomy.wallets.filter(wallet => wallet.profileId === 'light').some(wallet => wallet.spentCents > 0));
  assert.ok(state.playerEconomy.wallets.filter(wallet => wallet.profileId === 'free').every(wallet => wallet.spentCents === 0));
  assert.ok(state.playerEconomy.totals.revenue > 0);
});

test('earned-only access cannot buy pulls even with accumulated spender budgets or paid currency', () => {
  const state = fixture('Earned only');
  migratePlayerEconomy(state);
  for (const wallet of state.playerEconomy.wallets) {
    wallet.welcomeGranted = true;
    wallet.paid = 100000;
  }
  for (let day = 0; day < 8; day++) {
    const report = daily(state, day);
    assert.equal(report.revenue, 0);
    assert.equal(report.purchasedCurrency, 0);
    assert.ok(report.orders.every(order => order.paidSpent === 0));
  }
  assert.ok(state.playerEconomy.wallets.every(wallet => wallet.paid === 100000 && wallet.spentCents === 0));
});

test('ticket mode consumes whole tickets and Lean rewards award one actual ticket every two logins', () => {
  const state = fixture('Tickets only');
  setPlayerEconomyPolicy(state, 'lean');
  state.bans = [];
  const first = daily(state, 0);
  close(first.earnedTickets, state.mau * DEFAULT_PLAYER_ECONOMY.welcomeTickets);
  assert.ok(state.playerEconomy.wallets.every(wallet => wallet.ticketProgress === .5));
  const second = daily(state, 1);
  close(second.earnedTickets, state.mau);
  assert.ok(state.playerEconomy.wallets.every(wallet => wallet.ticketProgress === 0));
  state.bans = fixture().bans;
  let paid = 0;
  for (let day = 2; day < 8; day++) {
    const report = daily(state, day);
    paid += report.revenue;
    for (const order of report.orders) {
      assert.equal(order.earnedTicketsSpent + order.paidTicketsSpent, order.count);
      assert.equal(order.earnedSpent + order.paidSpent, 0);
    }
    assert.equal(report.earnedCurrency, 0);
    assert.equal(report.purchasedCurrency, 0);
  }
  assert.ok(paid > 0);
  assert.ok(state.playerEconomy.wallets.every(wallet => Number.isInteger(wallet.earnedTickets) && Number.isInteger(wallet.paidTickets)));
});

test('changing pull cost changes currency consumption and paid purchasing instead of multiplying revenue', () => {
  const cheap = fixture(), expensive = fixture();
  cheap.gacha.cost = 80;
  expensive.gacha.cost = 320;
  const low = daily(cheap, 0), high = daily(expensive, 0);
  assert.notEqual(low.revenue, high.revenue);
  assert.ok(low.orders.every(order => order.earnedSpent + order.paidSpent === order.count * 80));
  assert.ok(high.orders.every(order => order.earnedSpent + order.paidSpent === order.count * 320));
  for (const state of [cheap, expensive]) for (const wallet of state.playerEconomy.wallets) {
    const profile = SPENDING_PROFILES.find(profile => profile.id === wallet.profileId);
    assert.ok(wallet.spentCents <= profile.dailyBudget * 100);
  }
});

test('unpublished members and unpublished banner plans cannot attract purchases', () => {
  for (const scenario of ['pending member', 'unpublished plan', 'missing plan', 'no audience']) {
    const state = fixture();
    if (scenario === 'pending member') state.items[0].releasePending = true;
    if (scenario.includes('plan')) state.bans[0].releasePlanId = 1;
    if (scenario === 'unpublished plan') state.releasePlans = [{ id: 1, status: 'ready' }];
    if (scenario === 'no audience') state.mau = 0;
    const report = daily(state, 0);
    assert.equal(report.revenue, 0, scenario);
    assert.equal(report.orders.length, 0, scenario);
  }
});

test('seeded wallets, budgets and pending orders survive reload without repeating a simulated day', () => {
  const first = fixture(), second = fixture();
  for (let day = 0; day < 10; day++) {
    const a = daily(first, day, {}), b = daily(second, day, {});
    assert.deepEqual(a, b);
  }
  const restored = JSON.parse(JSON.stringify(first));
  const before = structuredClone(restored);
  assert.equal(daily(restored, 9, {}).processed, false);
  assert.deepEqual(restored, before);
  assert.deepEqual(daily(restored, 10, {}), daily(first, 10, {}));
  assert.equal(validatePlayerEconomyState(restored), true);
});

test('prelaunch calls and read-only summaries do not create money or sample data', () => {
  const state = fixture();
  state.ph = 2;
  const before = structuredClone(state);
  assert.equal(runPlayerEconomyDay(state).processed, false);
  const summary = playerEconomySummary(state);
  assert.equal(summary.today, null);
  assert.equal(summary.sampleSize, 64);
  assert.match(summary.method, /representative.*weighted/i);
  assert.deepEqual(state, before);
});

test('save validation rejects malformed wallets and excessive work while older saves without an economy remain valid', () => {
  const state = fixture();
  assert.equal(validatePlayerEconomyState(state), true);
  daily(state, 0);
  const good = structuredClone(state);
  for (const change of [
    saved => { saved.playerEconomy.wallets[0].earned = -1; },
    saved => { saved.playerEconomy.wallets[0].budgetCents = 999999; },
    saved => { saved.playerEconomy.wallets.push({ ...saved.playerEconomy.wallets[0] }); },
    saved => { saved.playerEconomy.lastReport.orders[0].count = 1000000; },
    saved => { saved.playerEconomy.lastReport.banners[0].rules.rate = 101; }
  ]) {
    const saved = structuredClone(good);
    change(saved);
    assert.equal(validatePlayerEconomyState(saved), false);
  }
});


test('seeded wallet spending sessions do not lockstep into strict alternating-day sales',()=>{
  const state=fixture();
  // A long-running banner and a mature player base reproduce the previous
  // pattern: everyone gets the same login currency and buys in sync.
  state.bans[0].w=16;
  const days=[];
  for(let day=0;day<70;day++) days.push(daily(state,day,{}).revenue);
  const stable=days.slice(20);
  const changes=stable.slice(1).map((value,index)=>Math.sign(value-stable[index]));
  const flips=changes.slice(1).filter((sign,index)=>sign!==0&&
    changes[index]!==0&&sign!==changes[index]).length;
  assert.ok(flips<changes.length*.85,
    'revenue should contain multi-day runs, not a mechanical up/down/up/down cadence');
  assert.ok(new Set(stable.map(value=>Math.round(value))).size>12,
    'player purchase totals should vary instead of repeating two fixed values');
  assert.equal(state.playerEconomy.totals.revenue,
    Math.round(days.reduce((sum,value)=>sum+value,0)*100)/100);
  assert.equal(validatePlayerEconomyState(state),true);
});

test('update-day excitement creates more funded pulls without inventing income',()=>{
  const normal=fixture(),featured=fixture();
  for(const state of [normal,featured]){
    state.d=120;
    state.bans[0].s=18;
    state.bans[0].w=12;
  }
  featured.releases=[{day:120,type:'patch',planId:11,
    updateKind:'major',versionBump:'minor',version:'1.2.0'}];
  const snapshot={cash:featured.cash,wr:featured.wr,drev:featured.drev};
  // Both studios are already above the ordinary interest cap of 2.
  const neutral=runPlayerEconomyDay(normal,{interest:3,random:()=>0});
  const uplift=runPlayerEconomyDay(featured,{interest:3,random:()=>0});
  assert.equal(neutral.processed,true);
  assert.equal(uplift.processed,true);
  assert.ok(uplift.samplePulls>neutral.samplePulls,
    'an actual released version increases funded pull attempts even with baseline interest held constant');
  assert.ok(uplift.revenue>=neutral.revenue,
    'more pull attempts must not reduce seeded purchase revenue');
  close(uplift.revenue,uplift.byBanner.reduce((sum,banner)=>sum+banner.revenue,0));
  assert.deepEqual({cash:featured.cash,wr:featured.wr,drev:featured.drev},snapshot,
    'the economy reports funded purchases without crediting studio cash directly');
  assert.equal(validatePlayerEconomyState(featured),true);
});
