# Gacha Tycoon Reborn — Roadmap

Current version: **0.8.8**.

Merge completed increments into `main` and update this roadmap with each increment. Record which automated and browser checks were actually run in the associated pull request.

## Completed increments

| Version | Delivered scope |
|---|---|
| 0.8.0 | Real-time interface, daily clock with pause and speed controls, weekly role workloads and payroll, aspect investment, roster, launch scheduling, banners and reception; separate save namespace |
| 0.8.1 | Thirty sequential aspect stages, specialist capacity, staged live improvements and stage migration for earlier v0.8.x saves |
| 0.8.2 | Roster names, elements, roles, weapon types, styles, concepts, complexity and optional features with cost and workload effects |
| 0.8.3 | Animated aspect progress and live content pipelines for events, story chapters and quality patches |
| 0.8.4 | Lifecycle progress cards and the live workload tracker |
| 0.8.5 | Custom combat frameworks, editable game-inspired packages and element-free new weapons |
| 0.8.6 | Predefined or custom stage approaches, approval gates, advanced scope costs, gacha configuration and a required gacha production job |
| 0.8.7 | Separate HTML, CSS and native JavaScript modules under `src/`, preserving the real-time engine and save key |
| 0.8.8 | Remove the previous project's source, stylesheet and tests; replace stale documentation; declare native ES modules and provide `npm test`; target CI at the active application; restore the missing roster icon import/export |

## Remaining work

### Reliability and architecture

- [ ] Expand regression coverage across creation, production, launch, banners, live updates and save import.
- [ ] Verify full gameplay flows, mobile layout, keyboard access and reduced-motion behavior in browsers.
- [ ] Strengthen save validation and migration coverage for existing v0.8.x saves.
- [ ] Replace inline event handlers with module-owned listeners and reduce circular dependencies between UI, simulation and storage.

### Development and roster

- [ ] Give stage approaches distinct simulation effects beyond their saved labels and scope costs.
- [ ] Add quality gates, feedback and rework to individual development steps.
- [ ] Give roster items individual production stages and improve launch roster balancing.
- [ ] Deepen QA, marketing and launch readiness.

### Gacha and live operation

- [ ] Implement individual pull outcomes, rarity rates, pity, featured guarantees and carryover.
- [ ] Connect currency acquisition and pull costs to the economy.
- [ ] Align the banner editor with the gacha system's configured rate.
- [ ] Expand the banner calendar, update scheduling, community tools and analytics.

### Studio management and balance

- [ ] Add individual recruitment, staff skills, training, non-development roles and facilities to the current engine.
- [ ] Add multi-title studio management, competitors and market dynamics.
- [ ] Balance development pacing, payroll, revenue, retention and long-running saves.

## Current implementation boundaries

- The active application is `index.html` plus `src/`, using vanilla HTML, CSS and JavaScript. It simulates days automatically at the selected speed and processes shared work and payroll weekly.
- One game is managed at a time. Staff are role counts, and commissioned roster items share a work queue.
- Gacha settings are stored, but revenue remains an aggregate model. The 5-star rate and access choice affect banners; individual pulls, currency spending, pity and featured guarantees are not simulated yet.
- The `gachaTycoon080` save namespace is unchanged. Earlier v0.8.x stage data has migration helpers; saves from the previous monthly simulation are not migrated.
- The previous monthly game's code and roadmap remain available in Git history. Its office, employee and multi-project systems are not part of the current application.
- Existing module checks are a starting point. Test results and browser verification should be reported separately from feature completion.
