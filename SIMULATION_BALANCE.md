# Simulation balance audit — v0.20.0

## Two live games with manager-prepared banners

Run `node --test tests/portfolio-production-endurance.test.mjs` to reproduce the manager lineup scenarios. Each established title starts with 50,000 active players, eight launch characters and a standard banner. Both teams plan a feature, flagship event, 5★ character, signature weapon and marketing. Managers can add a 4★ character. After QA, the CEO schedules the paired limited banners from the manager queue. The studio starts with $2.5 million and has $2,441,000 after hiring.

Only the requested lead time changes. Each cycle waits for both titles to publish. Both runs took 14, 12, 16 and 12 weeks across the four cycles. The third cycle included the additional 4★ workload. Each studio shipped eight updates in 378 days, processed 54 reports and reloaded 13 times.

| Studio measure | 8-week target | 12-week target |
| --- | ---: | ---: |
| Gross game and gacha sales | $3,250,130.58 | $3,965,443.24 |
| Payroll | $1,754,856 | $1,754,856 |
| Live marketing | $518,000 | $635,000 |
| Closing cash | $713,828.30 | $1,048,263.49 |
| Change in cash since hiring | −$1,727,171.70 | −$1,392,736.51 |
| Active players by title, rounded | 1,248 / 1,211 | 4,404 / 4,104 |
| Satisfaction by title | 21.93 / 20.91 | 48.78 / 47.09 |

The longer target retained $334,435.18 more cash, calculated before rounding. Gross sales covered payroll in both runs. Production, fees, marketing and other costs still drove the bank balance down. The simulation checks daily cash changes against the ledger. Payroll and marketing above are selected expenses. Neither run establishes sustainable revenue.

The earlier v0.20 fixture with manually assembled banners shipped eight updates in 350 days and ended with $891,202.70 and $1,249,287.20 respectively. The manager runs change feature choices, roster composition and elapsed time together, so the difference cannot be attributed to a single mechanic.

## Management and recovery

- In a separate 1,008-day stress run, two titles with a large reserve and sparse banners shipped 12 updates on 24-week cycles. The studio processed 144 reports and 36 monthly reloads, spent $202,500 on live marketing and recorded $371,795 in gross sales. Cash declined from $11,941,000 after hiring to $4,408,516. This tests continuity under losses.
- A second-title launch took 154, 147 and 147 days under founder, mixed and delegated production respectively. Two maintenance updates per mode took 112 days with 14, 12 and 4 manual decision steps respectively. Each run resolved two seeded burnout cases and passed QA.
- The long runs reload serialized saves. Separate two-title tests exercise incremental cloud saves, previous-slot recovery, corruption and competing revisions using a disposable MongoDB service in CI.

## Three-year strategy outcomes

The test covers **1,008 in-game days**, beginning with a studio that has already launched one game. The v0.20 fixture uses current publication metadata (including modeled polish, release depth and opening audience effects); it does not change the simulation economy. Both deterministic strategy tests passed locally.

| Strategy | End cash | Active players | Outcome |
|---|---:|---:|---|
| Varied substantial releases | $7.08M | 60,710 | Solvent |
| Fast shallow patch cycle | Below $0 | 418 at failure | Bankrupt on day 854 |
| Extra staff, same content | $5.62M | 60,710 | Lower profit due to payroll |
| No new releases | $97K | 436 | Audience decays |
| Overpriced game shop | Below $0 | 63,387 at failure | Bankrupt on day 616 |

These scenarios show that release depth, staffing, shop value, and upkeep materially change the result.

## Marketing strategy comparison

The following uses the same starting market and simulates already-completed releases to isolate business outcomes.

| Strategy | End cash | Active players | Campaign spending | Outcome |
|---|---:|---:|---:|---|
| Varied releases, spaced marketing | $8.05M | 69,154 | $245K | Solvent |
| Varied releases, continuous ads | $10.34M | 89,448 | $1.02M | Solvent, with advertising fatigue |
| Low-quality game, continuous ads, no updates | Below $0 | 727 at failure | $316K | Bankrupt on day 371 |

**Interpretation:** More marketing can still help a studio producing good content. The patch does not arbitrarily force heavy advertising to fail. However, repeated campaigns earn less hype, constant free studio posts lose attention, and marketing-generated player discovery faces the same audience saturation and competition effects as other acquisition. Publicity cannot rescue a neglected, poorly received game indefinitely.

## Previously shipped v0.12.0 improvements

- **Balanced discovery:** Marketing-driven acquisitions now respect audience saturation and competitors.
- **Campaign fatigue:** Too many campaigns over a rolling twelve-week window reduce later effectiveness.
- **Social fatigue:** Repeating free studio posts every few days yields less hype and lower reach; Social displays a warning.
- **Hype expectations:** Heavy promotion paired with weak satisfaction hurts churn and paid demand within bounded limits.
- **Studio check-in:** Live Overview displays recent *recorded* profit, player movement, hype, cash reserve, and practical next actions without inventing historical results.

There are no new required save fields, free revenue, or changes to production, QA, deadline, and release pause rules.

## Known limits and next checks

1. **Long-horizon scenarios pre-complete release content.** The actual production, QA, deadline, and publication gates are tested separately.
2. **Retention is modeled.** Version Analytics does not track true day-7/day-30 returning-player cohorts.
3. **Single-title strategy fixtures** isolate economic outcomes. The game supports two titles; concurrent production and live cloud endurance require separate tests.
4. **Additional browser engines, accessibility, and complete playthroughs** still need testing.
5. **Marketing ROI remains a tuning target.** When the underlying game is strong, aggressive marketing still outperforms restrained outreach. This should be compared across more market seeds and smaller budgets.

To reproduce, run **npm test** (especially the long-horizon, simulation-refinement, and Social publicity tests) and **npm run test:browser** for the Chromium checks.
