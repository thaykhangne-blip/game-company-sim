# Simulation balance audit — v0.12.0

This is an **in-game simulation audit**, not real-world financial data. Numbers come from deterministic three-year Node tests using the real game spending, churn, Finance, payroll, and representative-wallet systems.

## Three-year strategy outcomes

The test covers **1,008 in-game days**, beginning with a studio that has already launched one game.

| Strategy | End cash | Active players | Outcome |
|---|---:|---:|---|
| Varied substantial releases | $7.91M | 58,262 | Solvent |
| Fast shallow patch cycle | $0.95M | 1,623 | Survives, loses its audience |
| Extra staff, same content | $6.45M | 58,262 | Lower profit due to payroll |
| No new releases | $1.24M | 1,171 | Audience decays |
| Overpriced game shop | Below $0 | 55,171 at failure | Bankrupt on day 672 |

These scenarios show that release depth, staffing, shop value, and upkeep materially change the result.

## Marketing strategy comparison

The following uses the same starting market and simulates already-completed releases to isolate business outcomes.

| Strategy | End cash | Active players | Campaign spending | Outcome |
|---|---:|---:|---:|---|
| Varied releases, spaced marketing | $9.49M | 69,547 | $245K | Solvent |
| Varied releases, continuous ads | $12.46M | 90,190 | $1.02M | Solvent, with advertising fatigue |
| Low-quality game, continuous ads, no updates | Below $0 | 1,626 at failure | $508.5K | Bankrupt on day 532 |

**Interpretation:** More marketing can still help a studio producing good content. The patch does not arbitrarily force heavy advertising to fail. However, repeated campaigns earn less hype, constant free studio posts lose attention, and marketing-generated player discovery faces the same audience saturation and competition effects as other acquisition. Publicity cannot rescue a neglected, poorly received game indefinitely.

## v0.12.0 improvements

- **Balanced discovery:** Marketing-driven acquisitions now respect audience saturation and competitors.
- **Campaign fatigue:** Too many campaigns over a rolling twelve-week window reduce later effectiveness.
- **Social fatigue:** Repeating free studio posts every few days yields less hype and lower reach; Social displays a warning.
- **Hype expectations:** Heavy promotion paired with weak satisfaction hurts churn and paid demand within bounded limits.
- **Studio check-in:** Live Overview displays recent *recorded* profit, player movement, hype, cash reserve, and practical next actions without inventing historical results.

There are no new required save fields, free revenue, or changes to production, QA, deadline, and release pause rules.

## Known limits and next checks

1. **Long-horizon scenarios pre-complete release content.** The actual production, QA, deadline, and publication gates are tested separately.
2. **Retention is modeled.** Version Analytics does not track true day-7/day-30 returning-player cohorts.
3. **One game per studio** remains the current scope; multi-title operations are not yet available.
4. **Additional browser engines, accessibility, and complete playthroughs** still need testing.
5. **Marketing ROI remains a tuning target.** When the underlying game is strong, aggressive marketing still outperforms restrained outreach. This should be compared across more market seeds and smaller budgets.

To reproduce, run **npm test** (especially the long-horizon, simulation-refinement, and Social publicity tests) and **npm run test:browser** for the Chromium checks.
