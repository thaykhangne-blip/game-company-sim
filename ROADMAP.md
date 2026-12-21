# Gacha Tycoon Reborn — Roadmap

**Project state:** Playable alpha · active development  
**Application version (stabilization branch):** **v0.20.0**  
**Next planned initiative:** v0.20 multi-title stabilization. Restore full CI, resolve historical regressions, verify real concurrent gameplay and cloud recovery, and finish manager balancing.  
**Latest shipped foundation:** Two concurrent titles, shared studio resources, project-specific managers, shared executive inbox and advisor, cloud accounts, and a guided first game.  
**Scope:** One studio operating up to two gacha games. In-game release versions are separate from the application's version.

This document tracks the **current state and future work**, not a user’s individual save progress. For gameplay and setup, see the [README](README.md). For completed version-by-version details, see the [CHANGELOG](CHANGELOG.md).

## Current implementation

| System | State | What is available now |
|---|---|---|
| Studio and HR | Shipped | Recruitment, skills, training, advisors, facilities and payroll |
| Department navigation and CEO foundations | Updated (v0.16.1) | CEO Office company overview with Create Update; dedicated launch/live project tabs for production and CEO briefs; six metrics-only departmental dashboards; legacy deep-link compatibility. |
| CEO directives and executive authorization | **Shipped initial workflow (v0.16.0)** | Founder and Live CEO directives, consolidated report, one-time launch confirmation, approvals and package amendment reapproval. Post-release executive report follow-up remains. |
| Extended HR and automated management | **Expanded (v0.15.0)** | Wellbeing, work modes, leave, salary allowances, promotions, mentorship, benefits and resignation cases shipped; workplace disputes and managers/CEO approval/policy-bound automation remain planned |
| R&D Lab & Research | Shipped (v0.13.0) | One dropdown for Launch-a-Game, Live Operations and Research; four research disciplines, 21 unlockable technologies, multi-tier prerequisite costs and production/QA efficiency previews | 
| Launch-a-Game | Shipped | Original game development: six production aspects, Economy/Gacha, unified rarity-grouped roster commissions, automatic prelaunch Standard heroes/weapons, sequential work and QA |
| Launch | Shipped (v0.11.8) | Roster minimums, Standard banner, QA, marketing, and a launch-specific results screen shared with later updates; General/Flagship event scheduling opens in Post-production. |
| Live Operations | Shipped | Release Planner, recurring features, roster, improvements, cosmetics, Events, End-game, Promotions, Marketing with ongoing campaigns, Limited/Weapon reruns and community rerun requests |
| Release management | Shipped (v0.11.7) | Major 2.0/3.0+ update content must all appear in Edit package before time runs; named updates, QA, automatic/manual publication and post-release results. Deadline-aware bug-fixing uses shared production capacity. |
| Live engagement | Shipped (v0.12.0 balance) | 26 one-time features, recurring Quality patch and Story chapter, timed events and shop promotions; recent release depth determines sustained loyalty, shallow hotfixes cannot renew substantial-content grace indefinitely, and frequent discount campaigns diminish their own effect |
| Finance, Market and Social | Shipped (v0.12.0 feedback) | Version analytics, player spending and earned/paid pulls, banner setup contribution, market competitors, reviews and social feed; recorded game sales incur a separately reported 22% fictional blended distribution/payment fee every seven days, never an untracked retroactive charge |
| Studio Chat and CEO events | Shipped (v0.11.5) | Floating unified Chat for Advisor, Employees, Press and Companies; periodic fictional office/industry requests with choices and saved consequences, distinct from the scheduled in-game Events system. Pending CEO decisions place a ! on Chat and pause game time. |
| Save protection | Shipped (v0.13.0) | Corrupted/partial-save guards, blocked-storage detection, safe previous-autosave rotation, archived explicit replacements, rollback on failed restore/import/reset and browser recovery tests; [#100](https://github.com/thaykhangne-blip/game-company-sim/pull/100) |
| Multiple titles per studio | **Foundation shipped** | Two games share a studio clock, bank, RP, facilities and save; separate teams, schedules, managers and metrics. Further endurance coverage pending. |
| Cloud accounts | Shipped | Guest browser storage or authenticated cloud saves, incremental field synchronization and previous-save recovery. |
| First-game tutorial | Shipped | Guided first launch and update for new accounts; optional fresh start afterward. |
| Shared executive chat and sales reports | Shipped | Cross-game CEO notifications, one advisor with game selection, studio reports and per-game revenue attribution. |

**Launch-a-Game project subtabs:** CEO Brief · Release Planner · Production (Features, Gameplay, Story, Art, Audio, Technology, Community, QA & Polish) · Content (Roster, Economy) · Engagement (Events, Banners, Marketing). The launch and update projects share the navigation structure. The planner tracks initial production, final QA, launch campaign, launch week and the required Standard banner; commissioned events require calendar dates. The launch still uses its original production and economy systems.

**Current primary navigation:** CEO Office (including the live game overview/charts/calendar after launch) · Active project tab (Launch-a-Game before launch; **Update X.Y.Z** after creation) · Departments (six staffed KPI dashboards plus R&D Research, HR Operations, Finance Reports, Market Research and Social & Community subtabs) · Settings. Department Overview pages remain read-only, while their contextual tools reuse the original engines. Production/QA/publication approvals remain in the project, not department KPIs; Company Tools shortcuts have been removed from CEO Office. Existing tool links and saved destinations migrate to their department subtabs, including old Careers links into Staff & Careers. HR staff are grouped in department tables with embedded career actions. Manager rows open their appointment/permission editor in a dialog; managers use only mode/permission settings, with no per-action or weekly spending thresholds.

**Current update project subtabs:** CEO Brief · Release Planner · Bug Fixing · Features · Roster · Improvements · Cosmetics · Events · **End-game** · Promotion · Marketing · Banners. **The former Live Operations Overview is in CEO Office**, and older Overview links are redirected there. **Release QA is inside Release Planner**; its readiness circle and pending indicator link there.

## Next development priorities

**Next active program:** **v0.20 — Multi-title Studio Management & Stabilization.** Shared resource scheduling and studio-wide reporting are implemented. Full regression results and real multi-year manager/production reliability remain release gates.

### Planned milestones (in delivery order)

| Priority | Target | Status | Milestone | Exit criteria |
|---|---|---|---|---|
| **P0** | **v0.14** | **Shipped foundation** | Shared workflow, department foundations and navigation | Existing manual game mechanics preserved; versioned organization/plan/history records, safe migration, department assignments, departmental menu structure, legacy-route compatibility and baseline tests. |
| **P1** | **v0.15** | **Expanded release — remaining polish** | Employee wellbeing and full HR | Happiness, fatigue, loyalty, effective capacity, work modes, leave, pay/careers and HR cases affect real game outcomes; no unavoidable burnout spiral. |
| **P1** | **v0.16** | **Initial workflow shipped — final executive reviews pending** | CEO directives and executive production approval | Founder and manager-ready plans use one proposal/report/approval workflow; CEO Office gains real directives, reports, decisions and approval screens; approval gates new production commitments, with legacy active projects grandfathered. |
| **P1** | **v0.17** | Implemented | Managers and mixed-mode planning | Appoint/promote managers; unmanaged departments remain CEO-run; manager proposals reflect current directives and documented past choices, with CEO corrections. |
| **P1** | **v0.18** | Implemented | Policy-controlled department automation | Shared validated action path, per-department permissioned modes (without user-configured spending limits), audit log, safe approvals/escalations and repeat-action protection. |
| **P1** | **v0.19** | In progress (v0.19.0 foundation) | Cross-department coordination and balance | Shared resource scheduling, conflict resolution, release reviews and multi-year manual/partial/autonomous strategy regressions. |
| **P2** | Parallel follow-up | Planned | UI, accessibility and architecture | Responsive tables/calendars, keyboard and reduced-motion coverage, additional browsers, less inline event handling; retain a UI-independent engine for a future SvelteKit + Svelte 5 + TypeScript migration. |
| **P0** | **v0.20** | Stabilization in progress | Multi-title studio management | Full regression green, concurrent production and cloud recovery endurance, consistent accounting and viable manual/mixed/delegated gameplay. |

### One production workflow, regardless of manager staffing

**Manager proposals (when hired) → optional CEO adjustments → consolidated CEO Brief → CEO approval → production → existing QA/post-production/release → results and Management Legacy.** Without managers, the original founder-directed plan remains available.

| Phase | No manager hired | Some managers hired | All relevant managers hired |
|---|---|---|---|
| Proposal | CEO chooses the initial strategy, quality, workload, budget and content targets. | Managers submit fixed, historically informed scope proposals for their departments; CEO overrides are optional. Unmanaged departments remain CEO-run. | Available managers propose their owned scope first; CEO reviews the combined proposal with optional overrides. |
| Detailed planning | CEO chooses content, roster, staffing, marketing, etc. in existing screens. | Managers propose their owned sections; CEO fills gaps. | Managers propose all delegated sections. |
| Executive report | System summarizes the founder's plan. | CEO Brief starts with manager-submitted changes, then shows selected targets, costs, risks and final approval. | Same combined report with explicit manager ownership and accepted/kept proposal outcomes. |
| Authorization | CEO confirms the actual production commitment. | CEO approves, edits or requests revisions. | CEO approves, edits or requests revisions. |
| Execution | Current game simulation and manual decisions. | Managers handle approved routine actions; CEO handles unowned work and exceptions. | Managers execute within policy; CEO handles strategy and out-of-policy exceptions. |
| After release | Record directives, deliberate decisions and outcomes. | Same, plus manager recommendations and CEO feedback. | Same, plus management performance and deviations. |

The *same structured plan* must serve launch 1.0 and Live updates, with launch-specific requirements and live release/package rules remaining authoritative. Do not build separate manual/automated engines. The player can always inspect or override an automated choice. A manager is never required to play the full game.

**Production approval boundaries:** Draft proposals and forecasts are side-effect-free: they cannot spend money, hire staff, commission jobs, schedule banners or advance time-dependent work. On approval, revalidate the actual current state and commit authorized actions once or fail without partial effects. Approving a *scope* does not pre-approve final Release QA, calendar placements or publication. Keep existing major-version checkpoint quotas, nonempty package gates, post-QA banners/events, mandatory extensions, fixed release dates and 1x/3x/pause behavior. New approval gating activates only when its complete workflow is ready in v0.16; do not half-enable it in v0.14. Existing in-progress plans/saves are grandfathered, never trapped behind retroactive approvals.

### Department-first navigation and menu migration (part of the main overhaul)

**Mandatory UX requirement:** Revise the game's actual menus and workspace hierarchy into **departments**, not just employee records. Introduce the *department-based navigation shell in v0.14* and progressively fill new screens in later releases. This is an explicit implementation deliverable, **not** a separate P2 cosmetic cleanup. **The visible menu hierarchy stays the same before and after hiring managers**; only the owner, proposed decisions, delegation controls and action buttons change. Players with zero managers must have access to every manual workflow.

**Proposed primary navigation:** **CEO Office | Departments ▾ | Settings**. Expand Departments into six persistent workspaces; avoid an overflowing row of unrelated top-level tabs. Use responsive desktop dropdown/sidebar and accessible mobile collapsible navigation, with icons and descriptive text (not icon-only controls). Preserve direct shortcuts for pending actions and frequently used workspaces.

| Primary menu / department | Child menus and existing functionality to relocate | Source workspaces today |
|---|---|---|
| **CEO Office** *(company-wide, not a department)* | Company Overview; Strategic Directives; Executive Inbox/Chat; Executive Planning Reports & Approvals; Leadership; Market Intelligence (competitor rankings, releases, banner market, trends, News); post-release company reviews; Advisor access. Only show new planning/leadership controls when implemented. | Existing studio/Live overviews, Market, News, advisor and CEO Chat, plus future v0.16 views. |
| **Game Development & R&D** | **Launch-a-Game** (Gameplay, Story, Art, Audio, Technology, Economy/Gacha, roster framework, initial content design); **Update Production** (Features, Roster, Improvements, Cosmetics, End-game, Bug Fixing); **Research**; development workload and project progress. Keep original launch archives readable after launch. | Current R&D Lab / Development, Research and production categories currently inside Live Operations. This is one organizational department, not an extra seventh management department. |
| **Quality Assurance** | Launch QA & Polish; Release QA; testing and polish previews; production defects/QA readiness, with direct links from Release Planner and readiness rings. QA verification stays distinct from the Game Development Bug Fixing work queue. | Current Development QA, Live Release Planner QA panels and QA readiness links. One underlying QA state, not duplicated QA implementations. |
| **Live Operations** | Live Overview; Release Planner / approved scope; Release Calendar; Events; Banners and reruns; Promotions and shop offers; live operating/maintenance reports. During original prelaunch, surface launch **Events/Banners** via phase-aware Launch Preparation entry or links rather than hiding them behind a post-launch-only tab. | Current Live Operations, selected Development Events/Banners, and operational screens. |
| **Marketing & Community** | Marketing (both prelaunch and Live); Social → Timeline; Social → Watch; community engagement/polls; App Store reviews and Metacritic reception; public hype and marketing results. Keep Timeline and Watch as clearly named child menus. | Current Development/Live Marketing plus Social and reception screens. |
| **Human Resources** | HR Overview; Recruitment; Staff & Training; Leave; Policies/Benefits; HR Cases; Managers & Departments; Facilities. Manager options appear as actual management becomes available; preserve the existing Recruitment/Staff/Facilities functions. | Current HR / Organization screens and new HR planning. |
| **Finance** | Overview; Live Report; Analytics; Ledger; Annual; later Department Budgets and management spending review. | Current Finance workspace. |
| **Settings** *(global utility)* | Save/recovery, game settings, accessibility and other global controls; never place recovery behind a manager-only screen. | Current Settings. |

**Menu ownership rules:**

- **One canonical screen per function.** Do not clone Roster, Research, QA, Marketing, Social, Banners or Finance logic to fill different menus. Release Planner and CEO Reports use cross-department summaries and **deep links** to their owning department's screen; readiness rings still navigate to an actionable task.
- **Phase-aware, not manager-aware.** Launch, pre-production, production, QA, post-production and live content retain their established eligibility rules. Accessible entry points must not disappear when managers are hired or when the first title launches; unavailable operations show brief, accurate locks instead of dead ends.
- **Stable routing and saved UI.** Introduce canonical department/child route IDs, plus aliases for old `dev`, `live`, `research`, `training`, `social`, `finance`, `market`, their subtabs, the retired `home` destination, and existing action links. Migrate/normalize `state.ui` safely; old save locations and notifications must land on the correct current view. Keep `selectDevelopmentTab`, `selectLiveTab`, `selectTrainingTab`, `selectMarketTab` etc. functional as transitional wrappers; remove only after callers/tests migrate.
- **Global attention and context.** Pending `!` badges, the auto-pause reasons, contextual CEO approvals and report links must resolve to the new owner without losing the current project/version or selected item. Avoid repeating the same notification in multiple destinations; preserve sticky submenu behavior, scroll restoration, and previous page accessibility.
- **CEO/managers use the same pages.** Before a manager exists, menus expose manual planning, production and HR actions. With a manager, the same page adds proposals, decision provenance, delegated-policy controls and CEO override; it does **not** move to a new manager-only page or remove manual controls.
- **Navigation regression coverage.** Test all legacy saved menu IDs, quicklinks, 1.0/prelaunch and Live workflows, alerts, release-package and QA gates, button routing, keyboard navigation, narrow screens, and old-save export/import. No lost or inaccessible screen is acceptable.

**Phased delivery:** **v0.14:** department navigation shell, canonical destinations, complete mapping of *current* screens, functional legacy aliases and smoke tests (no manager-dependent UI); **v0.15:** HR Overview/Leave/Policies/Cases; **v0.16:** real CEO Office directives, report, approval and executive inbox views; **v0.17:** manager staffing and proposals inside the same department pages; **v0.18:** delegation/automation settings and decision history integrated into each department; **v0.19:** navigation, responsiveness, shortcuts, accessibility, duplicate-content and end-to-end regression sweep.

### Implementation backlog — PR-sized, testable steps

#### v0.14 — Unified foundations (start here)

- [ ] **01 · Baseline integration audit.** Map all staff capacity consumers (launch stages, live jobs, QA, marketing, operations), planning/commission paths, **every current menu/subtab and action/deep link**, payroll, pending-action gates and save validation. Add tests asserting existing behavior *before* refactoring. Suggested touchpoints: \`src/studio-staff.js\`, \`src/simulation.js\`, \`src/development.js\`, \`src/release-planning.js\`, \`src/pending-decision.js\` and \`tests/staff-integration.test.mjs\`.
- [ ] **02 · Versioned state and migration.** Add optional, validated department/assignment, draft proposal, approval-history and Management Legacy records; initialize older saves neutrally without fabricating CEO decisions. Preserve \`gachaTycoon080\`, IndexedDB backup/recovery, existing staff IDs and annual raises. No new production penalties or release gates yet. Add corrupt/partial/old-save round-trip tests.
- [ ] **03 · Department assignment and shared planning contracts.** Establish Game Development, QA, Live Operations, Marketing & Community, HR and Finance as *organizational units*, not new professional roles. Map existing specialists into sensible initial departments; allow empty/missing managers. Define pure plan input/output, report snapshots, decision authorship and permission metadata. Provide a minimal assignment/status view and reusable department route metadata; keep current production capacity unchanged.

- [ ] **03A · Department-based menu migration.** Replace the primary navigation presentation with **CEO Office / Departments / Settings**, route all existing workspaces to the ownership map above, add phase-aware prelaunch/live links, protect old `state.ui` and inline action destinations, and run keyboard/mobile/legacy-deep-link smoke tests. This is a required v0.14 deliverable; use a separate PR if it would make PR 03 risky.

**v0.14 implemented:** See merged [PR #196](https://github.com/thaykhangne-blip/game-company-sim/pull/196). The dedicated navigation/Chromium checks passed; the repository-wide test suite has existing failures predating this PR. **Acceptance scope:** Old and current saves load, export/import and recover; staff counts/role caps, the single Game Advisor rule, payroll, stage work, QA, release publication and pending decisions are unchanged; plan/history records round-trip; every pre-existing screen is reachable in the department-based menus from both prelaunch and Live, and legacy saved navigation still resolves. No automation is active.

#### v0.15 — Full HR and actual workforce availability

- [x] **04 · Wellbeing engine.** Individual happiness, fatigue, loyalty, workload and explainable weekly deltas; balanced/overtime/crunch/recovery work modes with bounded recovery and fatigue. Low-work periods allow recovery.
- [x] **05 · Effective capacity.** Feed skill × actual availability × wellbeing × workload into production, QA, marketing, community and operations via one shared allocation path. Work already performed that week is not recalculated after an HR status update; no double-counting between roles/departments.
- [x] **06 · Leave, benefits and compensation.** Annual, sick, personal, family and recovery leave, schedule/coverage forecasts, paid/unpaid costs, training conflicts, routine pay reviews, bonuses and career tracks. Preserve existing 1–5 skill training, training slots, automatic salary progression and finance categories.
- [ ] **07 · Employee lifecycle and HR cases.** Onboarding, promotion, burnout, disputes, retention requests, resignation risk and departures with multiple meaningful interventions through the existing CEO Chat and HR area; deterministic generation and bounded histories.

**v0.15 implementation status:** HR wellbeing shipped in [PR #197](https://github.com/thaykhangne-blip/game-company-sim/pull/197), with career paths, mentoring, retention, resignation notices, family leave and paid benefits expanded in [PR #198](https://github.com/thaykhangne-blip/game-company-sim/pull/198). Remaining: staff disputes and conflict mediation, incident/CEO Chat links, and deeper multi-year economic balancing. **v0.15 done when:** A no-manager studio can be played for years without unavoidable mass burnout; leave affects actual capacity and pay; interventions address causes; a healthy baseline is close to previous throughput; QA and finance remain consistent.

#### v0.16 — CEO directives, reports and approval (before automation)

- [x] **08 · CEO directive editor.** Launch/Live vision, content priorities, quality, target week, budget, HR constraints and company strategy; do not remove the existing hands-on creative selection screens.
- [x] **09 · One consolidated planning report and approval gate.** Combine manual section decisions into a production quote (scope, cash, staffing, fatigue risk, QA/time forecast). Provide **Confirm Plan & Begin Production** for the founder path, and **Approve / Edit / Request Revisions** for manager-ready proposals. This replaces an equivalent existing commitment rather than requiring the CEO to approve their own choices twice.
- [ ] **10 · Plan revision and review lifecycle.** Side-effect-free proposal changes, atomic revalidation/commit, approved-scope snapshot, post-approval amendments for material changes, release-readiness summary after QA and a post-release executive review. Record deliberate choices separately from forced extension outcomes.

**v0.16 initial implementation:** [PR #199](https://github.com/thaykhangne-blip/game-company-sim/pull/199) adds the manual CEO directives/preview/approval path, an immutable approved report, explicit scope-amendment reapproval, save migration and pending-action navigation. The current staged Live workflow commissions content *after approving its executive brief*; changing the committed package requires another approval. Remaining step 10 work: an executive post-QA readiness summary and post-release comparative review with deeper department budgets. No managers are hired or automated in v0.16. **Acceptance:** Initial launch and subsequent Live updates work end-to-end without managers, new production cannot begin from an unapproved *new* plan, and saved active jobs continue without new retroactive requirements. Existing QA, package, banner/event and delayed auto-publication rules still win.

#### v0.17 — Department heads and management inheritance

- [x] **11 · Manager careers.** Hire or promote one manager per department; separate leadership, management and domain expertise from employee skill; apply salaries, fatigue, leave, succession and real labor-cost/capacity consequences. Managers are ordinary staff members, not additional Game Advisors.
- [x] **12 · Mixed-mode plans and historical recommendations.** Produce department proposals from available game content and workforce data. Combine them with CEO-run sections in the existing Executive Planning Report. Rank options using explicit current directives, relevant *recorded* CEO approvals/edits/rejections, and real prior release results; label low-confidence advice and offer CEO feedback. Never treat forced choices or unknown legacy history as preferences.

**v0.17 done when:** Zero, one or multiple managers can prepare the same valid release plan without duplicate work, fabricated scope, loss of creative control or extra mandatory dialogs.

#### v0.18 — Actual authorized automation

- [x] **13 · Shared execution and authority rules.** All manager actions invoke the same validation/finance/state mutation functions as player actions; define per-department autonomy, budgets, approvals, audit IDs, deterministic ordering, replay protection, exception queue and CEO override.
- [x] **14 · Gradual delegation.** Start with leave/coverage, fatigue recovery and training; then staffing proposals, work allocation, approved QA, preapproved marketing and routine Live tasks. Offer Manual → Assisted → Supervised → Autonomous *per department*. CEO-only content vision, major scope/strategy and release authorization remain manual by default.

**v0.18 done when:** Managers execute only explicitly permitted actions; disabled automation is fully manual; expenses/actions are never duplicated on reload; approvals requiring the CEO still pause with the existing \`!\` system, while routine authorized decisions do not.

#### v0.19 — Coordination, CEO gameplay and proof

- [x] **15 · Cross-department negotiation and executive oversight (v0.19.0 foundation).** The CEO Brief now shows a deterministic, single-capacity role/workload forecast, departmental conflicts, named manager suggestions, and deliberate CEO recovery/polish versus delivery choices through the existing authorization API. Publication-day executive reviews compare approved targets, delivered content, QA, polish, satisfaction and mandatory delays. Further manager-led conflict mediation and explicit department budget allocation remain open follow-ups.
- [ ] **16 · Balance, usability and reliability sweep (in progress).** v0.19.0 adds shared-workload/forecast, rendered HTML, published-review and save-compatibility regressions. Remaining: full multi-year founder-only/mixed/autonomous comparisons, staffing crunch/leave/low-cash balance, approval/reload/extension/QA stress cases and wider browser QA.

**v0.19 done when:** Automation saves routine management time without erasing the CEO's role; production and financial outcomes remain plausible and deterministic, and the game is fully playable without managers.

### First actionable work batch (v0.14)

**Completed foundations:** [PR #196](https://github.com/thaykhangne-blip/game-company-sim/pull/196) department navigation, [PR #197](https://github.com/thaykhangne-blip/game-company-sim/pull/197) employee wellbeing, [PR #198](https://github.com/thaykhangne-blip/game-company-sim/pull/198) careers/retention, and [PR #199](https://github.com/thaykhangne-blip/game-company-sim/pull/199) CEO approval. The next major increment is v0.19 cross-department coordination, cross-year balancing and executive reviews; keep remaining HR and executive-review follow-ups explicitly tracked.**

1. **PR 01 — Audit + baseline tests:** Trace current staff/release flows and capture baseline output, payroll, launch/live QA, deadline and save behavior. Deliver a dependency map and green tests. No gameplay balance changes.
2. **PR 02 — Schema + safe migration:** Introduce validated records and migration tests, with zero behavioral changes. Preserve IndexedDB backups and active old-version work.
3. **PR 03 — Departments + plan contracts:** Assign roles, display minimal department ownership, prepare a side-effect-free report contract and Management Legacy recorder for *new explicit choices*. Do not enable the approval gate or manager automation yet.
4. **PR 04 — Department menu migration:** Implement CEO Office / Departments / Settings navigation and map all existing functional screens into their owning departments. Keep the existing screen actions and legacy route aliases working; test launch, Live, old saves, pending `!`, and responsive/keyboard navigation. CEO Office can begin as a read-only overview/links until its v0.16 strategy and approval functionality ships.

Review each PR with **\`npm test\`** and relevant **\`npm run test:browser\`** journeys; document what changed, save impact and known risks. Move to v0.15 only after v0.14 gates pass.

### Cross-cutting invariants and design rules

- **Single simulation engine:** Extend the existing vanilla JS modules without rewriting production, finance, QA or the current visual theme; keep the rules UI-independent to support the intended SvelteKit + Svelte 5 + TypeScript migration.
- **Department-first navigation:** Menus are organized by the six departments for every studio size, with CEO Office/Settings outside them. Hiring managers changes decision ownership and available delegation controls, not where functions live. Cross-department screens link to one canonical workflow; old links and save navigation remain valid.
- **Employee role ≠ department ≠ assignment:** A specialist can temporarily support another department but can never supply full capacity to two tasks simultaneously. Managers use real employee slots, salary and availability; one Game Advisor maximum stays intact.
- **Management Legacy starts in manual mode:** Record directive → selected option → author → context → approval/revision → eventual outcome, capped by size. Current CEO instructions override history; managers use history as *guidance*, not irreversible rules. No invented history for older saves.
- **Explain and constrain all delegation:** Require explicit permissions, budgets, real candidates/content, explainable proposals, bounded mistakes and a CEO override. Forced QA/release-delay acknowledgments are never misread as CEO strategy preferences.
- **Pause and release safeguards:** The global pending-action and \`!\` indicators remain reliable, with 1x/3x speeds only. Manual or automated planning never bypasses required QA, nonempty release packages, mandatory checkpoint targets, banner/event scheduling or release timing.
- **Save safety:** Migrate and validate before accepting a new save; never overwrite corrupted primary or backup data; keep historical jobs, dates, employee IDs, finance entries and decision histories consistent. Distinguish playable old saves from newly created proposals.
- **CEO gameplay remains meaningful:** The CEO always chooses strategy, creative direction, executive budgets and major commitments; automation handles only approved operational execution.

### Existing completed priorities (for traceability)

| Priority | Status | Milestone | Goals / completion criteria |
|---|---|---|---|
| **P0** | **Shipped (v0.11.2)** | **Save reliability and recovery audit** | Old-version/partial-save, storage fault and multi-reload regression tests; blocked reads never look like absent saves; failed archive/import/restore/reset cannot silently replace the original; Chromium Settings import/export, backup restoration and reset round-trips. Additional browser engines remain a separate verification task. |
| **P1** | **Shipped (v0.11.3)** | **Advanced live analytics** | Per-version modeled daily survival (not a true return cohort), satisfaction and revenue/day deltas; wallet-weighted engagement/purchases and earned/paid pull equivalents; banner gross paid sales minus tracked setup fees (not full profit); fatigue, saturation and bug drivers. Tracking starts at update for older saves without inventing earlier data. |
| **P1** | **Shipped (v0.11.4)** | **Long-horizon balance and QA** | Multi-year scenarios compare varied vs shallow content, no updates, excess staffing, and unaffordable monetization with real wallet/cohort revenue and accounting. Recent 24-week release quality drives fatigue (no permanent penalty for longevity); tiny hotfixes no longer endlessly freeze satisfaction. Shop affordability, bounded promotion incentives and temporary discount fatigue affect purchasing. Weekly 22% fictional platform fees use actual last-seven-day gross game receipts without double counting or retroactive backfill. Full production QA/deadline rules retain separate workflow regressions. |
| **P1** | **Shipped (v0.11.5)** | **Banner sales and CEO decision inbox** | Weight genuinely funded player purchases toward active Limited/Weapon banners, decay permanent Standard demand after launch, restore Standard relative demand when no featured banners are active; trigger bounded office, press and company decisions with cash, satisfaction, skill and temporary sales outcomes, saved histories and a mandatory Chat pause. |
| **P2** | **Shipped (v0.11.7)** | **Player-facing guidance cleanup** | Short, action-first instructions across Release Planner, Development, Live Operations, banners, roster, staff, marketing, shop, Economy, Finance and Market. Retain explicit gameplay requirements and decision impacts; no engine changes. Copy-sensitive regression tests refreshed. |
| **P1** | **Shipped (v0.11.7)** | **Banner reruns and Live release flow** | Rerun Limited/Weapon banners with timing-based sales/satisfaction outcomes, saved Social demand signals and a Banner notice. Enforce all x.0 planned content in Edit package before starting time; show missing items. Display results on manual/automatic release. Align bug fixing with studio production speed and add deadline-aware priorities. Live sticky subtabs reverted to their original backdrop in PR #141. |
| **P2** | **Shipped (v0.11.8)** | **Launch 1.0.0 results screen** | Use the shared release results box for the original game launch; show actual launch data and first reviews without changing launch requirements or release rewards. |
| **P1** | **Shipped (v0.11.9)** | **Marketing & public hype overhaul** | Development and Live Marketing subtabs offer realistic fictional activities inspired by game pre-registration drives, trailers, creator previews, developer livestreams, press, fan events, conventions and paid campaigns. Social posts and campaigns share a capped public hype pool; it decays over time, influences launch reach and live acquisition/spending, and is guarded by costs, run durations, cooldowns and save validation. |
| **P1** | **Shipped (v0.12.0)** | **Core simulation refinement** | Three-year comparisons now exercise repeated marketing, steady outreach and low-quality overpromotion alongside existing operating styles. A rolling marketing fatigue curve limits repetitive publicity, and overhyping an unpopular game weakens paid demand and retention. Publicity-driven acquisition now obeys market saturation and competitor pressure rather than generating unlimited arrivals. Frequent free studio posts earn less hype and reach over a rolling four-week window. Studio check-in surfaces recorded money/player outcomes and actionable decisions without fabricating historical data or new save fields. |
| **P0** | **Shipped (v0.13.0)** | **IndexedDB save reliability & release handoffs** | Migrate old localStorage saves into transactional IndexedDB without wiping their original bytes, keep validated backups/recovery, and test week-136 multi-megabyte persistence. Campaigns earn hype through progress, the HUD shows Hype beside Satisfaction, Live subtabs show 3-step guidance and all update types pause for missing package decisions. |

See [SIMULATION_BALANCE.md](SIMULATION_BALANCE.md) for existing three-year strategy comparisons. Later multi-year HR/management scenarios must use real state, expense ledgers and deterministic decisions rather than invented post-hoc figures.

The previously proposed **v0.9.15 analytics** initiative shipped by v0.11.3; **v0.9.16 reliability** by v0.11.2. True returning-player cohorts and broader Firefox/Safari coverage are still separate follow-up work.

## Recently completed

| Release / change | Status | Delivered |
|---|---|---|
| **v0.13.0 — IndexedDB, workflows and campaign production** | Done | Replace browser-local primary saves with IndexedDB, migrate existing localStorage progress safely, and verify multi-megabyte saves through week 136 and beyond. Marketing now earns hype gradually; minor/feature/major release packages pause time when empty, and Live subtabs share three-step instructions. |
| **v0.12.0 — Simulation refinement** | Done | Rebalance repeated marketing and hype expectations; display an actionable read-only studio health summary in Live Operations, and add three-year decision-strategy stress tests with Finance/analytics validation. Remain a single-game playable alpha. |
| **v0.11.9 — Marketing and hype** | Done | Marketing activities available from pre-production through Live Operations, reusable and time-limited. Shared Social and Marketing public hype slowly fades without activity, drives real launch and live results within limits, and is persisted alongside campaign spending and history. |
| **v0.11.8 — Launch results** | Done | Replace the original launch-day text popup with the release results screen used by later updates, featuring game quality, initial players, satisfaction, roster, banners, campaign, QA, research and reviews; launch gating and saves are unchanged. |
| **v0.11.7 — In-game text cleanup** | Done | Simplify prompts, tips and status messages across major update planning, release packages, QA, schedules and management screens. Prefer short actionable guidance over engine terminology, remove repetitive tooltips and warnings, preserve existing rules and update wording regression tests. |
| **v0.11.5 — Limited-banner sales & CEO Studio Chat** | Done | Shift post-launch funded demand away from the permanently available Standard pool toward active new Limited/Weapon banners without fabricating sales; Standard recovers when featured banners are absent. Add unified floating Chat (Advisor, Employees, Press, Companies), recurring fictional CEO decision messages, persistent response histories, temporary demand shifts, employee skill/salary outcomes, cash/satisfaction changes and mandatory pause indicator. Existing saves migrate safely. |
| **v0.11.4 — Long-horizon economy balance & QA** | Done | Fix permanent lifetime update fatigue with a recent 24-week window, keeping lifetime support complexity. Require substantial release scope for six-week satisfaction protection; shallow hotfixes still publish and temporarily ease staleness but cannot indefinitely freeze sentiment. Model everyday shop value, temporary sale lift and repeated-discount fatigue; charge a transparent, once-weekly 22% fictional storefront/payment fee against seven days of real booked game sales. Surface pressure in Live Overview/Finance Analytics. Compare five controlled three-year strategies using real wallet spending, staffing, maintenance, market and saved ledgers; assert cohort revenue, no double booking and browser layout. No save-key or schema migration; existing data stays intact. |
| **v0.11.3 — Advanced Live Analytics** | Done | Introduce Finance → Analytics for cumulative release-period revenue with per-day comparisons, average satisfaction, audience movement, modeled daily survival and 64-wallet engagement/purchase funnel. Separate earned versus purchased currency/ticket pull equivalents; report each banner’s attributed paid sales, recorded setup cost and partial contribution, marking unknown legacy fees. Explain content fatigue, saturation and reported bug pressure; keep bounded version observations and safe old-save migration with no fabricated past. No change to cash, probabilities, production pace or player satisfaction formulas. |
| **v0.11.2 — Save reliability & recovery audit** | Done | Fail closed when localStorage reads are denied or previously valid primary bytes become corrupt; prevent poisoned backup rotation; archive originals before deliberate restore/import; verify migrations before accepting them. Roll back unsuccessful import, backup restore, or reset without leaving an unsaved replacement running. Expose previous/archived save export controls and test old-version, partial/corrupt JSON, storage permission/quota faults, seven reloads, and real browser import/recovery/reset flows. Save key and game mechanics unchanged. |
| **v0.11.1 — Package handoff & Polish scope curve** | Done | Prevent Live time progression after creating an update until commissioned content is attached to Edit package, or selected bugfix/End-game scope is assigned; flag Edit package with ! and retain checkpoint-planning-first behavior for new 2.x/3.x releases. Keep the original timing-based Polish forecast at creation, with incremental penalties when 1.x feature-series packages contain fewer than three or more than eight content items. Show live scope/score warnings inside the editor and planner; retain high-feature and deadline overload handling, and ensure hotfix/major versions remain compatible. |
| **v0.11.0 — Sustainable Live Operations** | Done | Counter runaway growth after a few updates with quality-scaled reachable audience, market saturation, slower returning acquisition, steady churn, reduced spending on repetitive shallow releases and service costs that grow with active players, deployed content and operating years. Preserve viability for varied high-quality updates. Track support expenses in Finance and explain drivers in Live Overview. Validate with multi-year regression scenarios and save/ledger continuity. |
| **v0.10.9 — Social feed and one-click studio campaigns** | Done | Restore the X-style timeline as a mixed feed of official hype, teasers and release announcements alongside contextual player posts, threaded comments and community polls. Cap display at the latest 30 posts with type tags for official types, players and polls. Publish prewritten, state-aware studio hype, teasers, development diaries, character spotlights and release notices with one click; preserve three-day cooldown, publicity bonuses, real-time daily feed updates, sentiment-sensitive player content and safe old saves. |
| **v0.10.8 — Plan mandatory checkpoints before production** | Done | Newly created 2.0/3.0+ releases require explicit planning and approval of seven category-specific quotas before commissioning, package assignment, promotions or QA; the clock pauses during that handoff. Approved quotas become fixed release targets, and large planned feature lineups reduce projected Polish in advance. Show interactive quota selectors and production status in Release Planner; existing saves and non-major-series updates are grandfathered. |
| **v0.10.7 — Major-series completion handoff** | Done | Pause the Live clock after commissioned production finishes if the 2.0/3.0 checklist is incomplete; flag missing requirements on the matching tabs (Roster, Features, Cosmetics, Events, Promotions) and release-readiness rings. Keep the next QA gate closed until satisfied. The original fixed-date/Polish behavior has since been superseded by mandatory two-week release extensions for unfinished production or QA; overloaded scopes still lower projected Polish. |
| **v0.10.6 — Scope-driven release Polish** | Done | Each new content release has an eight-feature base Polish budget. Every new feature above the threshold reduces projected and published Polish and related satisfaction and sales, while retaining the original creation estimate for comparison. Live package editor previews scope warnings immediately, and Release Planner displays the final projected penalty. Fixed Map Expansion and the other newly added recurring feature buttons to pass their preset IDs, with new commission/regression tests. |
| **v0.10.5 — End-game Operations** | Done | Unlock through research (55 RP, requires Events); commission an optional per-version challenge rotation (boss gauntlet, wave onslaught, tactical theater, endless ascent). Configure HP, objectives, squads, stage count, affixes, team blessings, roster restrictions and rewards; show estimated clear rates, difficulty complaints, satisfaction and recommended tuning. Integrate development workload, revision rework, release QA, scheduled publication and save migration. Skipped updates preserve the currently live challenge lineup. |

## Earlier completed

| Release / change | Status | Delivered |
|---|---|---|
| [v0.10.4 — PR #105](https://github.com/thaykhangne-blip/game-company-sim/pull/105) | Done | Promotion becomes a shop-style storefront. Original Development packs are locked after launch but support timed discounts. New Live packs can be created/edited with premium currency, materials, skill books, caches, outfit vouchers, bonus tickets, and released roster members. Extras are granted only on simulated purchases; past receipts and saves remain intact. |
| [v0.10.3 — PR #104](https://github.com/thaykhangne-blip/game-company-sim/pull/104) | Done | Quality patch and Story chapter become recurring rows in the grouped Features catalog; remove their old commission drawer. Live Roster uses cumulative rarity, role, element and weapon-category count circles, separating released from queued work. Event drag/drop, manual placement and advisor schedules require Post-production + launch date, or a set Live update date. |
| [v0.10.2 — PR #103](https://github.com/thaykhangne-blip/game-company-sim/pull/103) | Done | Development → Events uses the same Flagship/General presets, draggable calendar, advisor scheduling and QA-managed production as Live Operations. Launch events follow initial game launch dates, remain visible if unfinished after launch, and do not bypass live version/research requirements. |
| [v0.10.1 — PR #102](https://github.com/thaykhangne-blip/game-company-sim/pull/102) | Done | Shared roster studio in pre-launch and Live Operations; distinct 4★/5★ cards, one-click Standard auto-creation using least-covered role/element/weapon categories, and named missing-category lists. No production, QA, or save-schema shortcuts. |
| [v0.10.0 — PR #99](https://github.com/thaykhangne-blip/game-company-sim/pull/99) | Done | Features in six grouped tables; one Flagship event per version and General events; draggable/advisor-scheduled event calendar; Promotion subtab with real shop-offer effects |
| [PR #100](https://github.com/thaykhangne-blip/game-company-sim/pull/100) | Done | Unreadable save protection, previous-autosave snapshots, recovery notice and safe export/restore controls |
| [PR #98](https://github.com/thaykhangne-blip/game-company-sim/pull/98) | Done | Recover cosmetics stuck at 100% awaiting a final production QA test without bypassing quality rules |
| [PR #97](https://github.com/thaykhangne-blip/game-company-sim/pull/97) | Done | Choose a next feature version (e.g. 1.5.0) or next major-generation version (e.g. 2.0.0) |
| [PRs #93–96](https://github.com/thaykhangne-blip/game-company-sim/pulls?q=is%3Apr+is%3Amerged) | Done | One-time stage configuration, consolidated release QA, slower post-update satisfaction decay, and a six-column readiness layout |

The complete archive of v0.8.x–v0.10.0 increments, including earlier changes that may have since been superseded, is in **[CHANGELOG.md](CHANGELOG.md)**.

## Next-release checklist

**Immediate next work:** the four v0.14 foundation PRs in [First actionable work batch](#first-actionable-work-batch-v014), including the mandatory department menu migration; do not start automation or change release gating until the foundational plan/approval workflow is ready.

### Save safety and stability

- [x] Keep the `gachaTycoon080` save key through v0.10.0.
- [x] Avoid overwriting unreadable browser saves; retain a previous-autosave snapshot for recovery.
- [x] Preserve manual backup export/import and require confirmation for destructive resets.
- [x] Expand automatic tests for older saves, corrupted/partial objects, quotas, backup failure and multi-reload continuity.
- [ ] Extend the verified Chromium migration/recovery journeys to Firefox/Safari and longer user sessions (browser coverage follow-up).

### Game systems

- [x] Implement stage approvals, role-based production, QA repairs and launch requirements.
- [x] Share roster creation controls across pre-launch and Live Operations; allow balanced one-click Standard prelaunch commissions that prioritize missing category coverage and preserve normal development fees and QA.
- [x] Support release-planned content, version selection, QA and scheduled automatic publication.
- [x] Introduce Flagship/General event scheduling and live shop promotions.
- [x] Make the event calendar available in Development during initial game production; keep one launch flagship, advisor scheduling, delayed-launch behavior and normal QA.
- [x] Lock event calendar editing until the initial game reaches Post-production with a launch date, or the live update has a release date; apply the same gate to drag, manual and advisor actions.
- [x] Consolidate recurring Quality patch / Story chapter commissions into Features without changing existing one-time feature logic.
- [x] Let Live Operations create and edit real shop bundles; keep original Development packs immutable after launch except for version-based discount campaigns. Grant optional contents only on paid player purchases.
- [x] Display all released Live roster elements, roles, rarity and weapon categories in circular counters, with queued work called out separately.
- [x] Expand live audience analytics with measured per-version simulation snapshots, daily survival proxies, satisfaction/revenue trends, spending funnels, banner contribution and explanatory drivers (v0.11.3).
- [x] Complete follow-on gacha shop pricing, promotion cadence, staffing and shallow-vs-varied release tests across three simulated years; v0.11.4 includes new financial costs and preserves real release QA constraints (initial lifecycle balance shipped in v0.11.0).

### UX and architecture

- [x] Keep main content scrolling independent of navigation; preserve sticky subtabs and responsive layouts.
- [x] Provide Chromium browser smoke checks and Node regression tests through GitHub Actions, including the v0.11.2 recovery journeys.
- [ ] Extend full keyboard/accessibility testing, supported mobile widths and complete release-to-release browser journeys.
- [ ] Reduce tightly coupled modules and legacy inline `onclick` compatibility code.
- [x] Implement the department-first primary menu and saved destination migration (v0.14 foundation).

### Long-term studio growth

- [x] Ship the two-title foundation, shared staff, facilities, budgets and concurrent schedules.
- [x] Add a deterministic three-calendar-year ledger and incremental-save regression with 36 monthly round trips.
- [x] Refresh single-title three-year strategy benchmarks for current release metadata; verify varied content, payroll and marketing outcomes.
- [x] Protect optional manager scope recommendations against low project cash and specialist fatigue or unavailability.
- [x] Test overlapping maintenance production on two already-live games: six releases, actual QA, shared clock and cash reconciliation, weekly hybrid cloud-format reloads and previous-slot validation.
- [x] Fix loss of shared cash notifications during background simulation or workspace switches.
- [x] Verify the new endurance scenario against the CI MongoDB service, including stale revision conflicts (Cloud account API checks #54, passed on the phase-3 branch head).
- [x] Exercise manager-led concurrent feature/major releases across two already-live games: production, mandatory content, QA, banners, events, paid promotion, weekly save restores and daily shared-ledger reconciliation over 210 simulated days.
- [x] Pause both titles when completed modern production lacks mandatory release scope; require qualifying paid pack offers for major-release manager recommendations. Keep existing booked community rewards and legacy release policies intact.
- [x] Complete second-game launch alongside the first live title in founder-only, mixed and delegated production/QA modes, including seven real staff transfers, shared cash, live sales, launch campaign, Standard banner and weekly incremental reloads.
- [x] Fix a completed retained launch QA record suppressing the required campaign/date/banner handoff.
- [x] Compare same-scope founder/mixed/delegated launch production: 154/147/147 days, 15/1/0 manual design handoffs and 22/21/21 weekly reloads. CEO launch authorization, marketing and scheduling remain manual.
- [ ] Resolve remaining full-suite regressions. Refresh legacy optional-banner fixtures without removing modern scope gates. Phase-4 head: 1,379 local tests, 1,281 passed, 97 failed, 1 MongoDB skip; seven focused CI workflows passed, full Node/browser workflow failed.
- [ ] Resolve remaining full-suite failures; verify real Chromium smoke, MongoDB integration, and simultaneous releases, staff transfers, CEO decisions and recovery across three years of actual gameplay.
- [ ] Extend the management comparison to repeated live updates, covering HR/finance/marketing policies, mediation and negotiation.

## Definition of done

A milestone is complete only after its behavior is implemented, previous saves and gameplay flows are considered, and relevant checks pass. Each pull request should document **what changed**, **what was tested** (Node tests versus Chromium), **save impact**, and **known limitations**. Merge accepted increments into `main`, then update the README, roadmap and changelog as appropriate.

## Current limits

The game is a **management simulation**, not a playable RPG. Player purchases are modeled through representative simulated wallets; competitors, market-share estimates, social posts and reviews are fictional. Guest saves live in the current browser/site origin; account saves use cloud synchronization. Missing historical sales attribution remains unknown rather than being reconstructed from estimates. The prior monthly-simulation prototype's save files are not supported by the current migration system.
