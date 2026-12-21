# Simulation balance audit — v0.20.0 stabilization

This is an **in-game simulation audit**, not real-world financial data. Numbers come from deterministic three-year Node tests using the real game spending, churn, Finance, payroll, and representative-wallet systems.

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
