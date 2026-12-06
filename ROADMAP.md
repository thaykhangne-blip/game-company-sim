# Gacha Tycoon Reborn — Roadmap

Current version: **0.8.20 — Quality and balance**.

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
| 0.8.13 | Development sub-tabs for individual aspects, Gacha, Roster and Updates; separate Settings, Social and Training tabs; persisted navigation and legacy routes; working preferences and save/import/export/reset controls; app-store-style saved reviews and version history; launch/update RP rewards, research costs and prerequisites, live-content gates, four predefined feature pipelines with 24 new approaches; completed update histories, legacy live starter allowance and no repeated rewards; navigation, settings, research and full live-release regressions |
| 0.8.14 | $10 million starting funds for new games and resets, preserving existing game balances; per-field Random controls and Randomize all for character/weapon drafts; framework-constrained elements, roles, functions and weapon types; unique names, generated concepts, randomized scope/features and immediate cost/work previews; editable drafts with normal commission and production rules |
| 0.8.15 | Development → Banners with standard, limited, weapon and beginner types; launch planning in post-production and repeat planning windows during unfinished live content work; framed identity/pool/schedule editor, finished-member eligibility, permanent pools, timed runs, overlap rules, active locks, free edits and unstarted refunds; concurrent banner revenue with averaged pool quality and one base-income payment; launch-date shifts, legacy banner migration and saved routes; signed green/red cash feedback with pause-safe expiry and reduced motion |
| 0.8.16 | Release drafts selecting live updates, roster members and improvements; held completed content with no premature designs, quality, bonuses or RP; engineer release QA, explicit target-week publication, one version/review and summed rewards per bundle; linked banner holds/date alignment, cancellation and draft repair; legacy active-work compatibility and saved planning state |
| 0.8.17 | Development → Economy; 64 persistent representative wallets with earned/paid currency and tickets, daily rewards, four spending profiles and seven-day allowance caps; three reward policies with satisfaction effects; funded pull orders, actual purchase-based banner revenue, once-per-day processing and saved RNG; per-banner/profile reports and bounded history with sample/estimated labels; migration and import validation |
| 0.8.18 | Funded rarity rolls, hard pity, featured chances and optional guarantees, same-type carryover and per-wallet ownership/duplicates; explicit universal-material fallback; saved RNG and one-time resolution; Economy outcome/receipt/pity reports with persistent disclosures; bounded seven-day outcome feedback affecting next-day reception and purchase intent |
| 0.8.19 | Twelve research topics in four branches, prerequisite path costs and advanced gates; four new feature pipelines; saved commission cost/workload benefits, immutable running-project and QA scope, adjusted production previews; repeated-release RP progression and research snapshot validation |
| 0.8.20 | Saved production and release-QA tests, priority-based defect risk, bounded repairs with preserved progress and once-per-approval findings; direct delivery/import guards and archived feedback; published roster composition with bounded reception/demand; fitted predefined launch campaigns; real-clock multi-release cash, payroll, retention and save-continuation checks |

## Current checkpoint

**v0.8.20 makes testing, roster breadth and launch planning affect the development loop.** All 310 automated tests and syntax checks for 76 JavaScript files pass. New pipelines can require bounded repair work, while completed work and saved findings remain stable. QA automation composes with repair work. Roster coverage influences reception and future demand, and campaign fit determines saved launch reach.

Four requested increments are merged in PRs [#31](https://github.com/thaykhangne-blip/game-company-sim/pull/31), [#32](https://github.com/thaykhangne-blip/game-company-sim/pull/32), [#33](https://github.com/thaykhangne-blip/game-company-sim/pull/33) and [#34](https://github.com/thaykhangne-blip/game-company-sim/pull/34). The remaining requested stage is staff development and studio growth. Browser verification remains blocked because the local Chromium launcher and Playwright cache have no browser binary.

Two multi-release simulations verify affordable operation. The four-release, real-clock scenario begins with a $250,000 post-production reserve and runs 224 days, retaining at least $223,000 and ending with $979,896 after $278,002 in payroll/server costs. It also verifies exact purchase ledgers, 96 RP earned once, and deterministic save continuation. Wider strategy balancing remains ongoing.

## Proposed next stages

These are planning priorities, not implemented features or fixed release commitments. Complete browser verification alongside the next increment before treating its interface as validated.

| Order | Stage | Scope | Completion target |
|---|---|---|---|
| 6 | Staff development and studio growth | Introduce individual skills, recruitment and employee training, then expand facilities and operating roles. | Staff choices affect production capacity, quality and cost. Multi-title management and competitors follow after the single-game loop is balanced. |

## Delivery checklist

### Reliability and architecture

- [x] Establish regression coverage across production, launch, banners, research, live updates, settings and save import; 112 tests pass in v0.8.13.
- [x] Validate required save fields and job/update structures before importing; preserve the current game on invalid input and migrate supported legacy saves.
- [ ] Extend regression coverage for each new subsystem, including long-running saves, duplicate IDs, record references, stage/workload consistency and future migration versions.
- [ ] Verify full gameplay flows, mobile layout, keyboard access and reduced-motion behavior in browsers.
- [ ] Replace inline event handlers with module-owned listeners and reduce circular dependencies between UI, simulation and storage.

### Development and roster

- [x] Organize Development into aspect, Gacha, Roster, Banners and Updates sub-tabs, with separate Social, Training and Settings workspaces.
- [x] Allow deliberate reconfiguration of unfinished stages with progress preservation, added rework and completed-stage locks.
- [x] Add quality gates, testing feedback and bounded rework triggered by quality failures to individual development steps.
- [x] Give characters and weapons individual production stages, approvals and release quality reports.
- [x] Add per-field and full-draft random generation for character/weapon creation, using the saved framework and showing updated costs before commission.
- [x] Show completed roster coverage across roles, elements, weapon types and functions, with bounded reception/demand effects and publication timing.
- [x] Deepen QA, predefined campaign fit and launch readiness.
- [ ] Balance the expanded design catalog across affordable, player-focused and sales-focused strategies.

### Gacha and live operation

- [x] Introduce research-funded live development with new roster members, patches, events, chapters and features.
- [x] Separate social media, reviews and version history, and keep release rewards and feedback persistent.
- [x] Plan standard, limited, weapon and beginner banners for launch and revise the lineup during live development, with concurrent sales, finished pools, schedule locks and save migration.
- [x] Add release drafts, content readiness, release QA and publication on or after a chosen week for live updates.
- [x] Expand research branches and verify unlock affordability across repeated completed-release rewards.
- [x] Implement individual pull outcomes, rarity rates, pity, featured guarantees and carryover.
- [x] Connect earned/purchased currency, tickets, login rewards, configured pull costs and spending allowances to actual banner purchases.
- [x] Coordinate update and roster publication with reserved banners that wait for the release and retain their run length.
- [ ] Expand community tools and analytics.

### Studio management and balance

- [x] Raise starting studio funds to $10 million for new games and resets while preserving loaded game balances.
- [x] Show signed green/red cash changes beside total funds, with fixed animation lifetimes, separate sales/payroll events and reduced-motion support.
- [ ] Add individual recruitment, staff skills, employee training, non-development roles and facilities to the current engine. The current Training tab hosts game research.
- [ ] Add multi-title studio management, competitors and market dynamics.
- [x] Verify affordable development pacing, payroll, revenue, retention and save continuation across three- and four-release scenarios.
- [ ] Extend balance coverage across more staffing, monetization and release strategies.

## Current implementation boundaries

- The active application is `index.html` plus `src/`, using vanilla HTML, CSS and JavaScript. It simulates days automatically at the selected speed and processes shared work and payroll weekly.
- Starting funds are $10 million for a fresh/reset studio and for a newly created game from an older empty save. Existing named games retain their saved cash. Roster randomization edits only the creation draft until Commission is chosen; it preserves rarity, respects the saved framework, keeps weapons element-free and does not skip research or production gates.
- One game is managed at a time. Staff are role counts. Each commissioned character or weapon has its own `r:<item id>` job, and all eligible jobs share the studio's weekly specialist capacity. Each sequential roster stage needs approval and at least one weekly work cycle.
- Development separates Overview, each aspect, Gacha, Roster, Banners, Economy and Updates into sub-tabs. Social, Training and Settings are top-level tabs. Social contains the saved media feed, simulated reviews and release history; its renderers never create feedback or rewards. Settings is accessible before game creation and controls autosave, hidden-page pausing, reduced motion, backups and confirmed reset. Old top-level Banners routes open Development → Banners.
- The 51 game development catalogs and 14 roster catalogs each offer six predefined approaches. Initial approval and each actual revision charge the displayed selected approach and priority costs; unchanged submissions do not charge again and previous spending is not refunded. Every roster stage includes a free baseline within its existing commission budget. Character pipelines have eight stages, weapon pipelines six. Cards and dialogs show progress, readiness, committed cost, quality forecasts and completed production history.
- Only the current unfinished stage is editable. Completed sub-stages, completed QA and completed parent jobs stay locked. Revising an unstarted approved stage adds no rework time penalty. Revising a started stage preserves progress, retains at least its previous required workload and adds `4 × max(1, current role staff)` work points, representing one current team's production week. Shared capacity and future staffing changes affect actual completion time; the estimate is not a fixed calendar delay. Character roles remain editable until their concept stage finishes.
- First-time framework setup is direct; every subsequent edit requires a warning and confirmation. Confirmation immediately removes all planned, in-progress and completed roster members, their jobs and banners, without refunds. Canceling the warning is non-destructive; canceling the later editor does not restore the roster. Cash, staff, game systems and lifecycle phase remain intact. Post-production launch requires at least one finished replacement roster member after a reset.
- Global development effects activate when the whole job is delivered. Aspect improvements and later updates of the same type replace earlier design effects. Aggregate global limits remain ±20 satisfaction points and ±50% paid banner sales.
- Initial launch grants 40 RP. Research permanently unlocks live roster expansion (20 RP), events (20 RP), chapters (30 RP), and features (35 RP, after events). Patches and aspect improvements remain available without research. Published live content grants RP once (summed within a release bundle): patch 10, event 18, chapter 25, feature 30, character 12, weapon 8, improvement 10. Eight advanced research topics expand the catalog to twelve across four branches, including four advanced features and saved production/QA benefits. Production tooling costs 35 RP, roster tools 45, event methods 45 and QA automation 55. Training displays nonduplicated prerequisite path budgets; purchases remain individual. These are simulation balance values. Individual employee training follows in the staff increment.
- Team loadouts, Challenge tower, Photo mode, Guild missions, Bond stories, Branching quests, Cooperative raids and Endless expeditions each have a four-stage feature pipeline and can be developed once per game. They affect the management simulation through release bonuses and stage choices; separate playable implementations of these systems are outside the current game. Completed update choices remain in locked production history.
- New live commissions snapshot research benefits: generic production work ×0.95, roster work another ×0.92, event base cost ×0.90, and release QA work separately ×0.90. Existing jobs and running/passed QA keep their committed workload; stage fees and revisions do not reapply discounts.
- Each release records notes, version, week, players, satisfaction and RP. Initial game version 1.0.0 is separate from the application version; patches/improvements increment patch, other content increments minor. Reviews are simulated from saved game state, generated after releases and once per version/week, and capped at 200 displayed records. Framework resets preserve historical release names, reviews and research.
- New pipelines use smoke/standard/thorough tests at 30%/15%/5% base defect risk. A finding adds 0.25–6 work points once per approval; completing the repair passes. Revisions retain prior repairs and test history. Legacy active jobs are not opted into tests retroactively. New release QA requires a saved passed result, and malformed completed managed stages cannot be imported.
- Published roster category coverage adds at most ±3 satisfaction and ±5% future purchase interest; duplicates in the same category do not stack. Predefined launch campaigns save one paid reach quote based on relevant quality, genre and coverage, bounded to 0.75–1.25 of their original reach. Older marketing tiers retain their original values.
- Individual quality begins at 60/100 for visual appeal, identity, combat quality and polish, bounded to 0–100. Completed featured-item visual appeal and identity modify paid banner sales by up to ±25%; combat quality and polish modify the satisfaction target by up to ±6 points after seven live banner days and while that banner remains active. Effects and power are averaged across a banner's pool; reception averages across active banners. These modifiers remain separate from global development effects, and adding pool members does not stack their quality bonuses.
- Banner planning requires a launch date in post-production, then reopens while live work, completed unpublished content or an active release plan remains. Standard pools are permanent; limited characters, featured weapons and beginner pools run 1–12 weeks. Different types can overlap; the same type cannot. New plans cost $3,000, eligible edits are free, and removing an unstarted plan refunds once. Live/ended finite banners are locked; active standard edits preserve timing, rate and runtime state. Only finished members are eligible. Banners are optional for launch and retain their relative dates when launch is rescheduled or delayed. New finished live content waits for a release plan and QA. Reserved banners activate only after explicit publication; legacy active jobs retain automatic shipping.
- Paid banner revenue comes from weighted currency/ticket purchases by 64 representative wallets. Designs and averaged roster quality shape purchase intent before spending, within bounded budgets; base revenue is counted once. The cash HUD shows signed amounts for 1.8 seconds, with sales/payroll kept separate, at most five events, reduced-motion feedback and paused cleanup. Notifications are not saved and do not replay starting or imported balances.
- The player economy grants welcome/login rewards, keeps earned/paid balances separate, respects configured pull costs and records actual funded orders. Earned-only access never buys currency; ticket access consumes one ticket. Four fictional spending profiles accrue daily purchase allowance up to a seven-day cap. Funded pulls resolve rarity, pity, optional featured guarantees and same-type carryover without further charges. Per-wallet ownership distinguishes acquisitions and duplicates; missing authored rarity pools award labeled universal materials. Seven-day measured outcome feedback changes the following day's satisfaction target by at most ±4 and purchase interest by at most ±10%. History keeps 90 daily aggregates; same-day processing and reload cannot repay studio cash.
- The `gachaTycoon080` save namespace is unchanged. Earlier shared roster progress is mapped to individual items in order, started stages are preserved without retroactive charges, and completed legacy items retain their power and banner readiness with neutral new quality effects. Repeated migration preserves these results; saved revisions retain added work and history without another charge. Legacy saves may retain orphaned combat-role labels, but current framework editing resets the roster after confirmation. Earlier custom development labels remain neutral. Saves from the previous monthly simulation are not migrated.
- Older live saves receive 40 RP once; completed historical updates are imported without replaying rewards or inventing historical reviews. Existing active work can finish without new research. New optional settings/research/navigation fields migrate safely. Invalid backup imports preserve the current game; successful imports pause and persist it. Manual saves still work with autosave disabled, and unavailable persistent storage is reported accurately.
- Earlier single-item banners migrate to limited-character or weapon plans without extra charges, preserving IDs, rates, schedules and activation timing. Standard banners persist their pool and null duration. Invalid banner kinds and malformed pools reject imports atomically.
- The previous monthly game's code and roadmap remain available in Git history. Its office, employee and multi-project systems are not part of the current application.
- Domain tests and UI action checks with DOM stubs cover approvals, capacity sharing, release timing, migration, configuration revisions, completed-stage locks, framework-reset confirmation and cleanup, and launch/live scenarios. They are not browser tests. Test results and browser verification should be reported separately from feature completion.
