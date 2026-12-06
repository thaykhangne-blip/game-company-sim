# Gacha Tycoon Reborn — Roadmap

Current version: **0.8.12 — Configuration and rework**.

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
| 0.8.9 | Six predefined approaches and four delivery priorities across 47 development steps; cost/work/effect previews; approval gates for gacha, QA and live updates; shipped choices affect satisfaction and paid banner sales; capped effects, replacement rules, save migration and design regression coverage; banner editor uses the approved gacha-system rate |
| 0.8.10 | Align gacha, roster creation and framework dialogs with the mechanics modal: numbered frames, stacked labels, responsive field rows, optional-feature cards and consistent production summaries |
| 0.8.11 | Individual eight-stage character and six-stage weapon pipelines; 84 predefined approaches and four roster priorities; character combat-role selection at commission and concept approval, retained through production and quality reports; specialist capacity sharing, approval quotes, animated progress, release readiness and retained quality reports; bounded featured-item sales and delayed reception effects; shared-queue migration preserving old progress, costs and completed items; roster and launch/live regression coverage |
| 0.8.12 | Confirmation before editing an established framework, with immediate roster/job/banner reset and no refunds; replacement roster requirement before launch; shared locks for completed sub-stages and full jobs; revision of current unfinished configurations with preserved progress, explicit charges and added rework after work starts; cost/work/time previews and saved revision history; character-role revisions until concept completion; framework-reset and configuration-revision regressions |

## Remaining work

### Reliability and architecture

- [ ] Expand regression coverage across creation, production, launch, banners, live updates and save import.
- [ ] Verify full gameplay flows, mobile layout, keyboard access and reduced-motion behavior in browsers.
- [ ] Strengthen save validation and migration coverage for existing v0.8.x saves.
- [ ] Replace inline event handlers with module-owned listeners and reduce circular dependencies between UI, simulation and storage.

### Development and roster

- [x] Allow deliberate reconfiguration of unfinished stages with progress preservation, added rework and completed-stage locks.
- [ ] Add quality gates, testing feedback and rework triggered by quality failures to individual development steps.
- [x] Give characters and weapons individual production stages, approvals and release quality reports.
- [ ] Improve launch roster balancing across roles, elements, weapon types and release timing.
- [ ] Deepen QA, marketing and launch readiness.
- [ ] Balance the expanded design catalog across affordable, player-focused and sales-focused strategies.

### Gacha and live operation

- [ ] Implement individual pull outcomes, rarity rates, pity, featured guarantees and carryover.
- [ ] Connect currency acquisition and pull costs to the economy.
- [ ] Expand the banner calendar, update scheduling, community tools and analytics.

### Studio management and balance

- [ ] Add individual recruitment, staff skills, training, non-development roles and facilities to the current engine.
- [ ] Add multi-title studio management, competitors and market dynamics.
- [ ] Balance development pacing, payroll, revenue, retention and long-running saves.

## Current implementation boundaries

- The active application is `index.html` plus `src/`, using vanilla HTML, CSS and JavaScript. It simulates days automatically at the selected speed and processes shared work and payroll weekly.
- One game is managed at a time. Staff are role counts. Each commissioned character or weapon has its own `r:<item id>` job, and all eligible jobs share the studio's weekly specialist capacity. Each sequential roster stage needs approval and at least one weekly work cycle.
- The 47 game development catalogs and 14 roster catalogs each offer six predefined approaches. Initial approval and each actual revision charge the displayed selected approach and priority costs; unchanged submissions do not charge again and previous spending is not refunded. Every roster stage includes a free baseline within its existing commission budget. Character pipelines have eight stages, weapon pipelines six. Cards and dialogs show progress, readiness, committed cost, quality forecasts and completed production history.
- Only the current unfinished stage is editable. Completed sub-stages, completed QA and completed parent jobs stay locked. Revising an unstarted approved stage adds no rework time penalty. Revising a started stage preserves progress, retains at least its previous required workload and adds `4 × max(1, current role staff)` work points, representing one current team's production week. Shared capacity and future staffing changes affect actual completion time; the estimate is not a fixed calendar delay. Character roles remain editable until their concept stage finishes.
- First-time framework setup is direct; every subsequent edit requires a warning and confirmation. Confirmation immediately removes all planned, in-progress and completed roster members, their jobs and banners, without refunds. Canceling the warning is non-destructive; canceling the later editor does not restore the roster. Cash, staff, game systems and lifecycle phase remain intact. Post-production launch requires at least one finished replacement roster member after a reset.
- Global development effects activate when the whole job is delivered. Aspect improvements and later updates of the same type replace earlier design effects. Aggregate global limits remain ±20 satisfaction points and ±50% paid banner sales.
- Individual quality begins at 60/100 for visual appeal, identity, combat quality and polish, bounded to 0–100. Completed featured-item visual appeal and identity modify paid banner sales by up to ±25%; combat quality and polish modify the satisfaction target by up to ±6 points after seven live banner days and while that banner remains active. These modifiers are separate from global development effects and do not stack across unfeatured roster items. Rarity and commissioned feature effects on power/hype remain unchanged.
- Gacha settings are stored, but revenue remains an aggregate model. The 5-star rate, access choice, delivered designs and finished featured-item quality affect banners; individual pulls, currency spending, pity and featured guarantees are not simulated yet. Sales multipliers affect only the paid banner component, with no paid banner sales for earned-only access or no active banner. Unfinished roster quality has no live effect.
- The `gachaTycoon080` save namespace is unchanged. Earlier shared roster progress is mapped to individual items in order, started stages are preserved without retroactive charges, and completed legacy items retain their power and banner readiness with neutral new quality effects. Repeated migration preserves these results; saved revisions retain added work and history without another charge. Legacy saves may retain orphaned combat-role labels, but current framework editing resets the roster after confirmation. Earlier custom development labels remain neutral. Saves from the previous monthly simulation are not migrated.
- The previous monthly game's code and roadmap remain available in Git history. Its office, employee and multi-project systems are not part of the current application.
- Domain tests and UI action checks with DOM stubs cover approvals, capacity sharing, release timing, migration, configuration revisions, completed-stage locks, framework-reset confirmation and cleanup, and launch/live scenarios. They are not browser tests. Test results and browser verification should be reported separately from feature completion.
