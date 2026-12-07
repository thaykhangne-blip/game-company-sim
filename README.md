# Gacha Tycoon Reborn

A browser management game about developing and running a gacha title. Plan the game, hire specialists, commission characters and weapons, design the gacha system, then manage launch and live updates.

**Current version: v0.10.0 — Live Operations: grouped Features, Event Calendar and Promotion.** The documentation synchronization milestone (v0.9.14) incorporates work already merged across PRs #66–79. The v0.9.17 implementation adds scheduled fictional rival banners, player-acquisition and churn pressure from overlapping competing releases, estimated active-player market share, daily saved market-share history and actionable competitive response guidance. The game uses an SF-like native system font with an Inter fallback.

**Release-first Live Operations:** Create a named **Small hotfix** or **Major update** in Live Operations → Overview *before* commissioning new work. Develop Features, Roster members, Improvements, Cosmetics and Events; then package completed work into Release Planner and pass Release QA. Answer **Yes or No** to including banners after QA passes. If Yes, create or link a qualifying banner in the dedicated Banners tab. Set the release week and optional livestream, then either queue automatic publication (default) or publish manually. Release Planner contains six clickable **count-based** readiness rings (Features, Roster, Improvements, Cosmetics, Events, Release QA).

**Scheduled Live auto-releases:** After Release QA passes, open **Live Operations → Release Planner → Choose release week**. The default **Publish automatically** checkbox queues a release for the selected in-game week; no second Publish click is needed. The simulation checks the same content, QA, banner-decision and optional livestream-funding gates as manual publication. If a requirement is missing on the target week, the queue holds, shows the reason and publishes when the issue is corrected. You can opt out to keep manual publishing. Existing saves with no auto-publish choice remain manual; publication, banner timing, research points, version history and livestream charges are idempotent.

**Automatic Live hand-off pauses:** When every packaged content project completes, the game clock pauses and marks **Live Operations → Release QA** with a red **!** until the player starts Release QA. Once QA passes, the game pauses again until the player chooses **Yes/No banners**, finishes linking any chosen banner lineup, and sets a release week in **Release Planner**. The relevant Banners or Release Planner subtab displays its **!** and an actionable hint. The player then resumes 1x/3x to advance toward a future automatic release; completed decisions never cause repeated pauses. Empty drafts, ongoing QA, cancelled releases and already configured automatic releases do not trigger these pauses.

**Live subtab action indicators:** A red **!** appears on the Live Operations subtab and top-level Live tab when work needs a decision. Features, Roster, Improvements, Cosmetics and Events inherit their respective production-stage design approvals; **Release Planner** marks completed packages that can start Release QA; **Banners** marks a chosen but incomplete linked lineup; **Release Planner** marks missing package content, missing post-QA banner decisions, unscheduled releases and overdue blocked auto-publications. Hover or focus a tab to see why it is marked. Markers clear after resolving the task, and do not appear simply because work is underway or because there is no active plan.

**Current game systems:** Character creation supports original heroes and variants of previously released heroes, plus **Standard, Limited and Special** tags. Events have **Flagship** (at most one per version) and **General** activities, with an eight-week drag-and-drop calendar and optional Game advisor scheduling; Cosmetics include character outfits, weapon appearances and profile customization. Social has context-aware fictional discussions and studio replies. Finance → Live Report shows revenue over days/months/years and earnings attributed to each banner. HR → Staff uses a scrollable table with expandable training details. The real-time clock runs at 1× (1.5 seconds/day) or 3× (0.5 seconds/day), and reduced motion remains supported.

**Market:** Rankings, Releases / updates, **Rival banners** and Consumer trends are separate views. Fictional competitor launches and limited-time banners are deterministic. Similar games compete more strongly for players; your own timely releases and active banners partly defend your audience. Market shows estimated active-player share, acquisition/churn effects and suggested responses; these are **in-game estimates**, not real-world market data. Rival simulation does not use the gameplay RNG or directly print or remove cash.

**Upcoming, not yet delivered:** v0.9.15 deeper version-based analytics, v0.9.16 balance/reliability expansion, and multi-title studio management at v1.0. Historical changes through v0.9.13 remain recorded in [ROADMAP.md](ROADMAP.md).

## Run locally

From the repository root, start a static web server:

```bash
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000) in a modern browser. Serve the files over HTTP because the application uses native JavaScript modules. There is no build step or package installation.

## Verification

Run `npm test` for deterministic domain and UI-state regression coverage. Run `npm run test:browser` on a machine with Chrome/Chromium and Node 22+ to test the actual site through the browser protocol, including the title screen, keyboard access, phone-sized layout and reduced-motion preference. GitHub Actions runs both checks for pull requests and captures the mobile smoke screenshot in its workflow artifacts. These are automated smoke checks, not a substitute for exhaustive manual browser review.

## Current gameplay

- **Pre-production studio and game identity:** The Create Game dialog now separately asks for a company name (up to 40 characters), CEO name (up to 60 characters) and game title, then logo and brand color. Company and CEO names appear in the HUD and Development's Studio resources section; the game title remains independent. All three names are required when creating a new studio. Existing saves without studio identity remain valid and continue displaying their game title. The interface uses a bright-gold accent for h3 section headings across workspaces and dialogs. In Development → Story, choose Fantasy, Space, Urban or Dark Fantasy as the theme; in Development → Gameplay, choose Action RPG, Turn-Based RPG or Adventure RPG as the core mechanic. Overview links to these dedicated setup screens and shows both readiness checks. Both must be chosen before production and are locked afterward. Older saves keep their chosen setting through migration.
- **Launch roster requirement:** The original launch requires at least **3 completed five-star characters and 5 completed four-star characters**; weapons and unfinished characters do not count. Development → Overview's **Roster production-readiness circle** shows the exact **5★ x/3 · 4★ x/5** breakdown, progresses only for qualifying character production, and displays a red **!** until both rarity minimums are completed. Extra weapons or 5★ characters cannot replace missing 4★ heroes, and a small completed roster no longer shows 100% readiness. The production handoff checklist mirrors these targets. The launch gate remains unchanged; the game cannot launch until both are satisfied. After launch the Development archive does not enforce these original launch quotas.
- **Consistent Roster warnings:** When the 3 completed 5★ / 5 completed 4★ minimum is unmet during initial production or post-production, the **Development → Roster subtab** and **Development parent tab** show the same red **!** as the Roster readiness circle. Hover or focus the subtab for the missing-rarity counts. These alerts clear when the minimum is reached (unless a separate stage design remains unapproved), without incorrectly adding a 'design approval' to the pending-design count. Before production and after launch, no launch-quota warning is shown.
- **Development costs grow each year:** New production investment, character/weapon commissions and their production-stage choices, live update commissions and quality improvements cost 50% more in the first year compared with earlier versions, then increase 15% per simulated year (336 days), capped after 20 escalation years. Quotes and affordability checks use the same year-adjusted price; once an item is commissioned or a stage approved, its historic recorded cost never inflates. Staff, servers, marketing, gacha banner setup, gameplay rewards and research points are not subject to this development cost multiplier.
- **Starting funds:** new games and resets begin with **$10,000,000**. Creating a game from an older empty save also uses the new starting budget. Loading an existing named game preserves its cash balance.
- **Daily simulation:** pause or select 1x or 3x speed. Pending stage approvals and required management decisions automatically pause the clock. Development work and payroll are processed weekly. The clock pauses while a modal is open. Settings controls whether switching away from the page also pauses the simulation.
- **Development lifecycle:** pre-production, production, post-production and live operation, with animated progress indicators and reduced-motion support.
- **Specialist production:** choose investment levels for gameplay, story, art, audio, technology and community. Each aspect has five sequential stages, with work shared among eligible jobs for each staff role.
- **Pending design and dashboard:** active unapproved stages show a red ! on the corresponding Development sub-tab, parent tab and readiness circle. The clickable circular Overview displays each area’s completion percentage and current status. Full configuration and stage-by-stage task details are in the relevant sub-tabs; production handoff and the Move to post-production gate remain below the circles.
- **Plain-language Configure Design:** All 180 approach choices across Gameplay, Story, Art, Audio, Technology and Community now explain what actual game players experience, with short approachable labels and full one-sentence descriptions. Technology focuses on game logins, account safety, character menus, server queues, mobile performance, launch-day crowds, pull safety and crashes rather than infrastructure jargon. Each of 30 stages also starts with a simple player-focused question. Three quick picks remain visible, with the other three expandable. The quote shows a straightforward cost/time estimate; exact satisfaction, banner sales, workload and forecasts remain under optional details. IDs, costs, workloads, effects, approved choices and save data are unchanged.
- **Stage design:** choose among six approaches written for each step and four delivery priorities. Reconfigure the current unfinished stage with a preview of its new cost, remaining workload, rework and projected effects. Completed stages stay locked. Free-text custom stage approaches have been removed.
- **Advisor messaging:** Clicking **Ask advisor** now opens a Teams-inspired floating chat instead of an inline suggestion. A persistent button at the lower-right reopens the whole conversation from any workspace. Player questions and the advisor's skill-sensitive strategy replies are stored with simulated **Year and Week** timestamps, including after save/load; archived advice remains read-only. A limited local question box and quick prompts cover market, budget, gacha, roster, research and release priorities—no online AI service is used. Applying a live editor suggestion still requires the current advisor and editor and never automatically purchases or approves it. The chat is available to review old messages even when no advisor is hired, but new recommendations require an employee in that role.
- **Market-aware investment advisors:** The six Development investment recommendations now compare the simulated consumer content preference, theme/mechanics alignment, overlapping fictional competitors, available cash, commitments to other aspects, a twelve-week payroll/launch reserve and in-game-year development inflation. Advice provides the supporting evidence and the same real production price shown by the UI. Advisor skill affects assessment error, not an arbitrary Low/Medium/High cap; a strong market can justify High. Legacy games and saved advice remain compatible.
- **Microtransaction Add/Remove repair:** Both pack buttons are now bound to the browser. Adding and removing packs changes only the affected editor card, preserving unsaved fields and dialog scroll position; new packs receive focus. Layout adapts to narrow screens, updates the enabled-offer preview, and still applies all changes only when **Save packs** is chosen.
- **Game advisors:** Hire **one Game advisor at a time** from HR → Recruitment before requesting advice from configuration screens, including banner lineups. Advisor skills range 1–5; more experienced advisors weigh simulated player trends, satisfaction, quality, time and budget with less error. Optional **Ask advisor** buttons give a reasoned recommendation in game-concept, development/roster stages, gacha, investment, marketing and live-update workflows. Advice is generated locally and never spends money or confirms an approval; available Apply actions fill draft values for separate player confirmation. Training a consultant temporarily reduces their effective judgement.
- **Roster reconfiguration:** The **Reconfigure stage** action in Development → Roster and the individual pipeline now reopens the same polished **Create Character/Weapon** modal, prefilled with the existing identity, combat profile, scope, optional features and saved stage choices. Completed and upcoming stages remain locked; only the current unfinished stage can be revised, including a character's combat role while concept creation is active. Previously commissioned details are read-only and new commissions are never created from this action. Unchanged choices cannot be billed twice; started revisions preserve progress, add the existing rework penalty, and display the current-year cost before approval. Older jobs that still need initial stage configuration retain their existing stage-only approval flow.
- **One-step roster commissions:** New 4★ and 5★ heroes **and weapons** have all of their development decisions inside the original commission form (eight hero stages or six weapon stages). Choose a **Balanced**, **Better gameplay**, **More collectible**, or **Finish sooner** quick preset for every stage in a single action, or customize each step’s six approaches and four delivery priorities. The combined cost is quoted and paid once. All stage approvals are saved with the new job, so there are no repeated Configure Stage actions. Staff capacity, sequential work, QA, optional reconfiguration of the active unfinished stage, and old saved roster jobs retain their existing rules.
- **Bundle a signature weapon with a hero:** In hero commissioning, optionally check **Also create a matching signature weapon**. Specify the weapon’s name (or use the automatic hero-based name), weapon function, style, detail and optional extras, then optionally select six weapon development stages or use a one-click preset. The weapon is always the **same rarity** and compatible weapon type as its hero. One confirmation creates **two separately tracked commissions** and two preapproved jobs, both linked and billed as separate Finance entries. Invalid choices or insufficient funds reject the whole bundle without a partial charge. The signature pairing is thematic only and does not grant automatic combat or sales bonuses; old saves keep their original behavior.
- **Player-friendly roster creation:** Hero and weapon creation asks simple questions about identity, battle role, detail and extra touches. A character may be **Original** or a **Variant** of an already released hero; Standard, Limited and Special are chosen with an accessible tag picker and appear beside banner selection names. Cost is shown prominently, with technical work points and collection appeal available under expanded details. Combat framework uses plain examples, while all 84 roster development choices (8 hero stages + 6 weapon stages) and four delivery priorities now have game-focused labels, short descriptions, three quick picks and expandable alternatives. Original costs, work, quality, IDs and existing saves are unchanged.
- **Optional signature weapons:** When creating a weapon independently, check **Signature weapon** to choose an existing hero. Selecting a hero automatically matches the weapon type. The pairing is saved and shown on the weapon's roster card and details; invalid/mismatched pairings are rejected, and removing a hero safely clears associated signature labels. This is a thematic link only: it does not automatically grant an extra combat or sales bonus.
- **Detailed roster:** create 4-star or 5-star characters and weapons with names, styles, concepts, complexity and optional features. Characters require defined elements, combat roles and weapon types; weapons require functions and weapon types, with no element. Editable packages inspired by Genshin Impact, Honkai: Star Rail and Wuthering Waves provide starting categories.
- **Quick roster generation:** reroll individual draft fields or use the Surprise me button to generate a complete editable character or weapon. Generated names avoid existing roster names, and the cost/work preview updates immediately as complexity and optional features change.
- **Individual roster production:** approve eight stages for each character or six for each weapon. Each item has its own queue and production history, while the studio's specialists share their weekly capacity across eligible jobs. Finished items receive a quality report and become ready for banners.
- **Framework changes:** first-time setup defines the roster categories. Later edits require confirmation because they remove all planned, in-progress and completed roster members, their production jobs and their banners.
- **Gacha development in Economy:** configure currency and access, single-pull cost, 4★/5★ rates, hard pity, featured share, an optional featured guarantee and pity carryover, then approve and complete the five Gacha production stages in the same Economy tab. Approved core settings and finished stages stay locked. Old Gacha tab selections open Economy.
- **Launch and live operation:** Complete launch QA, choose a marketing campaign and schedule launch. After release, go to **Live Operations → Overview** to create a named Small hotfix or Major update before commissioning work. Choose content in Features, Roster, Improvements, Cosmetics and Events; add it in Release Planner. The six count-based readiness rings navigate to those areas and QA. After **Release QA passes**, choose **Yes/No** for banners. A Yes unlocks banner planning and linking; a No skips it. Set a release week and optional developer livestream, then explicitly publish. Version numbers are generated from the chosen update type, while the player chooses the title and notes. A livestream costs $8,000 once at publication. Released versions appear in Social → App Store, and Development becomes read-only after launch.
- **Finance:** Finance includes an income/expense overview, **Live Report** with actual recorded day/month/year revenue trends and per-banner lifetime/active earnings, the categorized transaction ledger and annual net profit/loss reports. Real player base revenue and gacha purchase revenue, payroll, server/facility costs, marketing, roster and design investments, refunds and optional savings interest all feed the ledger. You may transfer operating cash into a savings reserve earning 2% annual interest, credited weekly (48 four-week accounting weeks per 336-day year), or withdraw it. Savings interest does not increase operating cash until withdrawn and does not count toward market studio revenue rankings. Old saves start new accounting when imported without inventing historical expenses.
- **Market:** Market has Ranking (annual sales, estimated audience market share and recent share trend), Releases / updates (Day/Month/Year rival release calendar), **Rival banners** (fictional featured character/weapon schedules with active campaigns) and Consumer trends (setting, RPG style and content demand plus competitive pressure). Rival launches and banners now *affect* acquisition, churn, satisfaction and paid-pull demand. Matching themes/mechanics increase competition; your recent updates and active banners mitigate the impact. Market-share estimates are derived from simulated rival audiences and stored in a bounded daily history; no real-world market data is used and no studio revenue is invented by this view.
- **Game calendar:** To support finance years and the competitor calendar, one simulated year is 12 months of 28 days each. Your studio financial ranking restarts each year; the saved annual totals remain available.
- **Banner lineup:** plan a **required Standard launch banner** in post-production (at least one valid finished-character/weapon pool starting in the launch week); Limited, Weapon and Beginner banners are optional. The Banners readiness circle and subtab show a red ! until the Standard is ready, and launch cannot proceed with only a Limited banner. Plan additional launch banners in post-production and reopen planning whenever live content is in development. Different banner types can run together, with separate revenue and combined income. The calendar shows only running and future banners in six horizontal week columns, with standard/limited/weapon/beginner type lanes and duration-spanning blocks. Click a block to expand its details. Finished timed banners move into a separate, expandable Past banner history; scheduling and paid release rules remain unchanged.
- **Cash feedback:** sales, payroll and other balance changes show temporary signed green or red amounts next to total funds. Notifications also expire while paused and respect reduced motion.
- **Streamlined HR research:** The Research page now groups upgrades into Ready to research, Coming up and Completed with a prominent RP balance. Each compact row shows a short benefit, the research price and its immediate lock reason; optional unlock paths can be expanded for complex prerequisites. Research costs, unlocks, save data and gates remain unchanged.
- **Department capacity circles:** HR → Staff shows seven circular headcount indicators plus a compact, scrollable **employee table** with role, skill, salary, contribution, status, actions and expandable training history. Counts and progress reflect office upgrades, while weekly role work output and operations/marketing business impact remain visible.
- **Research and releases:** earn research points after the initial launch and every completed live release. Spend them in HR → Research to unlock new roster members, events, chapters and features. Each release records a game version, notes and a player-response snapshot.
- **Studio social marketing:** Publish a 10–280 character official teaser, development diary, character spotlight or release announcement on Social → Timeline. Posts create fictional likes and threaded player responses, increase a capped 0–100 publicity score, and have a three-in-game-day cooldown. Publicity decays gradually and increases initial launch reach and live player discovery; it is separate from banner hype and does not print money or bypass QA/production gates.
- **Automatic release ratings:** Every initial launch and published update now creates three distinct saved simulated player reviews tied to the exact version. The App Store listing shows overall star ratings and ratings for the current version, refreshing its totals, histogram and review cards on publication; normal weekly feedback continues separately. Legacy saves retain their historical reviews without replaying them.
- **Context-sensitive comment database:** Official Game teasers, development diaries, character spotlights and release announcements now have separate curated positive, neutral, critical and general reply banks. Community comments use expanded topic-specific pools with occasional sentiment variations. Deterministic generation avoids duplicates in threads and recent feeds, preserves persona selection, works offline and saves each official post type for future replies. Earlier saved posts still load without a type.
- **X-inspired social timeline:** Social → Timeline shows a fictional social feed with avatars, player handles, sentiment, contextual conversations from a local persona/template database, threaded replies, simulated engagement, working like/repost controls and For you/Latest ordering. Posts and replies are generated during simulation, not rendering, and survive export/import. Existing studio updates and pre-v0.8.27 posts remain viewable.
- **App Store-inspired page:** Social → App Store shows an illustrative game listing with the game's icon, world theme, RPG type, version, storefront preview panels, latest update notes, **full expandable Version History**, rating distribution, sortable review cards, category and information. Screenshots are illustrative CSS-generated feature previews, not actual in-game captures. Store ratings and reviews remain simulated, not real App Store data.
- **Critics and player feedback:** Social has **Timeline, App Store and Metacritic** subtabs; the separate Version History subtab has been retired and old links/saves route to App Store. The Metacritic-style page displays a reproducible per-version /100 aggregate based on seven explicitly fictional critic outlets, their review summaries and the existing simulated player's /10 rating. Scores reflect each saved launch/update satisfaction snapshot, so later game changes do not rewrite past critic reviews. No live Metacritic feeds or real critic reviews are used. Reviews and release notes are escaped when rendered.

The simulation currently manages one game. Roster items have separate production queues, and named employees share their role capacity across eligible work. The Overview shows compact staff counts and cost summaries, with links to HR → Staff and Facilities for employee development and management, and HR → Recruitment for candidate selection and hiring.

Gacha configuration groups currency/access, pull cost and rarity rates, and guarantees/featured rewards into separate frames. Roster creation groups identity/concept, combat profile, production scope and optional features. Related fields share aligned columns on wider screens and stack into individual rows on phones. Both dialogs use the mechanics modal's action footer and show their production cost and workload before approval. Framework setup uses the same layout for packages, character categories and weapon categories.

## Workspace navigation

| Tab | Contents |
|---|---|
| Development | Before launch: Overview, Gameplay, Story, Art, Audio, Technology, Community, Economy, Roster and Banners. After launch: a **read-only archive** with a link to Live Operations. |
| Live Operations | Separate main workspace after launch: **Overview, Release Planner, Features, Roster, Improvements, Cosmetics, Events, Promotion and Banners; Release QA is inside Release Planner**. Six readiness circles in Release Planner show active project counts. |
| Finance | Overview, **Live Report** (Day/Month/Year revenue trends, sales by banner), Transactions, Annual reports and savings |
| Market | Studio revenue rankings and estimated audience share, competitor release/update calendar, **Rival banners** schedules, consumer trends and pressure/responses |
| Social | Timeline posting, App Store ratings and full Version History, Metacritic-style critic page with per-version scores |
| HR | Research, Recruitment, Staff and Facilities sub-tabs: prerequisite paths and benefits, dedicated candidate recruitment, employee training and dismissal, office/training/QA upgrades |
| Settings | Autosave, pause while hidden, reduced motion, manual saves, backup export/import and confirmed reset |

Before launch each aspect sub-tab contains that aspect's investment choices, stages and progress. After launch the original Development screens are read-only; ongoing improvement work moves to Live Operations. Overview now focuses on circular Production readiness shortcuts, followed by compact phase-specific controls: budget/staff planning, production handoff, launch marketing/date scheduling or live operations. **QA & Polish** is a separate Development subtab with its final QA stage (unlocked in post-production), current QA approval/rework status, and an expandable collection of production testing and quality reports (available once production starts). The required QA readiness circle during post-production goes directly to this subtab, and unfinished QA design warnings appear on QA & Polish rather than Overview. **Subtab navigation stays visible while scrolling** inside the main content area on Development, Live Operations, Finance, Market, Social and HR. At phone widths the sticky bar scrolls horizontally to reveal additional tabs; the page itself never scrolls, and Settings has no subtabs to pin. The old social sidebar has been removed. Top-level and sub-tab selections persist in saves, and earlier Roster/Banners/Data/Feed destinations map to their new locations. Before creating a game, Settings is accessible via **Load a Backup** on the title screen, without showing the workspace tabs.

## Staff development and studio growth

### Recruiting and production capacity

Open **HR → Recruitment** after creating a game. **Find candidates** generates one skill-1, skill-2 and skill-3 candidate for each of the seven roles. The list is stable for that game week. Refreshing is explicit and free; returning to the screen, loading a save and advancing a week do not silently replace candidates.

| Role | Contribution |
|---|---|
| Designer | Gameplay, stories and roster concepts |
| Artist | Visuals, animation, audio and roster presentation |
| Engineer | Systems, implementation and production/release testing |
| Community manager | Community support and communications pipelines |
| Operations engineer | Server-cost saving of 2% per active skill point, capped at 25% |
| Marketing specialist | Player-acquisition bonus of 1.5% per active skill point, capped at 30% |
| Game advisor | Optional strategy recommendations; higher skill means better judgement and less noise, up to skill 5. Advisors can train like other staff but do not speed production directly. |

Skills range from **1 to 5**. A production employee provides `4 × (1 + 0.15 × (skill − 1))` work points per weekly cycle: 4 points at skill 1 and 6.4 at skill 5. Each role's capacity is divided across its eligible jobs; adding jobs cannot duplicate staff output. Research discounts the workload when a project is commissioned, while staff skills determine how much of that saved workload is completed each cycle.

Recruitment costs `$2,000 + $1,200 × (skill − 1)` once. Weekly salary is `$800 + $200 × (skill − 1)`. Recruitment is available through **HR → Recruitment**, linked from Overview. Both paths enforce the current office's standard-role and total headcount limits. The Game advisor role is capped at **one**, even after office upgrades; to replace an advisor, dismiss the current employee before hiring another. Existing saves with multiple advisors are left intact rather than discarding staff automatically, but cannot hire additional advisors. Dismissal names the affected employee and requires an in-game confirmation; it ends their contribution and future salary without refunding recruitment or training fees.

Operations discounts only live server costs. Marketing increases acquisition before churn; it does not multiply already-purchased currency revenue. Their business contributions are also halved while the employee trains.

### Employee training

Training costs **$2,000 × current skill** and lasts **two weekly work cycles**. The Staff table's expanded training-details row shows the exact completion week. A late-week start reaches the first work boundary sooner, so this is not always fourteen elapsed calendar days.

During training, the employee contributes half their normal production or business effect and continues to earn their existing salary. The elapsed week's payroll and reduced work happen before the course completes. Completion raises skill by one and salary by $200 for subsequent cycles, up to skill 5. It happens once, including after reload. The studio starts with one simultaneous training slot; Training room upgrades add more.

Canceling a course restores full contribution without a skill gain or refund. Dismissing a training employee also cancels the course. Both actions use a confirmation that checks the current employee record. Training history remains visible, and its expanded section stays open through timed workspace refreshes.

### Facilities

Open **HR → Facilities**. Every facility starts at level 0 and stops at level 3. Upgrades apply immediately and are permanent. The upgrade price is the table's base price multiplied by the new level; weekly upkeep is the per-level amount multiplied by the current level.

| Facility | Base upgrade price | Weekly upkeep per level | Benefit per level |
|---|---:|---:|---|
| Studio office | $25,000 | $750 | +8 total staff places and +2 places per role |
| Training room | $18,000 | $400 | +1 simultaneous employee-training slot |
| QA lab | $22,000 | $600 | −3 percentage points of new test failure risk |

The baseline office holds 20 employees, up to five per standard role and one Game advisor. Level 3 holds 44, up to eleven per standard role; the advisor limit remains one. Upgrading does not hire anyone or start a course automatically. The HR Staff table shows salaries, skills, training, contributions and staff controls; role capacity and facility panels display office/training limits; Overview shows a compact headcount and total weekly cost; live server costs remain separate.

QA lab levels 0/1/2/3 give standard tests risks of **15% / 12% / 9% / 6%**. All testing retains a **1% minimum risk**. The benefit applies to both stage tests and release QA; it does not rewrite an existing result, skip production, or change the research-adjusted QA workload. Configuration previews and the expandable quality reports under Development → QA & Polish show the current risk and base rate.

### Existing studios and weekly processing

Old role counts become named skill-1 employees, preserving their exact $800 salary and 4-point capacity without recruitment charges. No facilities or training are purchased by migration. Viewing Staff can preview legacy employees without changing the save; normal actions, loading and weekly processing establish their persistent records.

Weekly payroll includes salaries, facility upkeep and discounted server costs. A saved processed-week marker prevents the same week's payroll, work and training from running twice. Imports validate employee/candidate identities, salaries, training state and counters; an active course cannot remain unfinished after its recorded processed completion week. A course due before the current week has been processed remains valid.

## Banner planning

Open **Development → Banners** during post-production. Choose a launch week in Overview first, then add a **Standard banner beginning that week** with a completed roster pool. At least one Standard banner is mandatory; Limited, Weapon and Beginner banners remain optional. Missing or invalid Standard plans block launch and mark the Banners readiness circle, Banners subtab and Development tab with a red !. Changing the launch week, or launching late because readiness is incomplete, shifts the prelaunch banner calendar by the same amount so timed banners retain their intended run length.

| Banner type | Pool | Run length |
|---|---|---|
| Standard | One or more completed characters and/or weapons | Permanent from its start week |
| Limited | One completed character | 1–12 weeks |
| Weapon | One completed weapon | 1–12 weeks |
| Beginner | One or more completed characters and/or weapons | 1–12 weeks |

The editor groups banner identity, roster pool and schedule into the same numbered frames used by the other configuration dialogs. Only finished roster members can be selected. Each banner uses the rate approved in the gacha system. Different types may overlap, but two banners of the same type cannot run at the same time.

Each new banner costs **$3,000**. Editing an eligible banner is free. Removing an unstarted banner refunds its $3,000 setup cost once. A live or ended timed banner is locked; a live standard banner can change its name and pool during a planning window, while retaining its original start date, rate and accumulated runtime state.

After launch, create an update in **Live Operations → Overview** before commissioning new content. Plan a new limited/weapon/standard/beginner banner for that update only **after Release QA passes** and you choose **Yes** to including banners. Existing banners continue running when planning is locked. Existing banners keep running and scheduled banners still start when planning is closed. The Updates screen links directly to Banners. Release drafts can reserve unstarted banners. Reserved banners wait for publication and move with the actual release week, retaining their relative start offsets and durations.

Every active banner receives revenue attributed to actual currency or ticket purchases in the player-wallet simulation. Base game revenue is added once per day. Completed design choices and averaged pool quality shape purchase intent before spending, within wallet allowances; they do not multiply money after a purchase. Adding equivalent pool members does not stack quality bonuses. Standard banners retain a minimum hype of 20 for audience growth. Reception averages across active banners, with each pool's quality response starting after seven live days. Earned-only access produces no paid banner purchases.

## Microtransaction packs, pull pricing and player spending

Open **Development → Economy** to **configure the entire Gacha pull system and its stage pipeline**, including pull cost and rates, and to **manage microtransaction packs**. Login rewards and spending profiles are automatic, read-only assumptions; historical saves preserve their previous reward policy. Expand the optional reports section to inspect wallets. The simulation keeps **64 representative wallets**, 16 for each profile. Each wallet's results are weighted by that profile's share of the current audience. Sample pull counts are actual simulated actions; population balances, pull counts and revenue are estimates from those samples. These are fictional management-game presets.

| Profile | Audience share | Daily purchase allowance | Maximum saved allowance |
|---|---:|---:|---:|
| Free players | 80% | $0 | $0 |
| Light spenders | 15% | $0.50 | $3.50 |
| Regular spenders | 4% | $2 | $14 |
| Collectors | 1% | $10 | $70 |

Unused purchase allowance carries forward up to seven days of that profile's daily budget. Login activity varies with profile, satisfaction and commercial appeal. Each representative wallet makes at most 20 funded pulls per simulated day, keeping runtime bounded as the audience grows.

| Reward policy | Currency per login | Tickets per login | Satisfaction target |
|---|---:|---:|---:|
| Lean | 40 | One every two logins | −3 points |
| Balanced | 80 | 1 | No change |
| Generous | 120 | 2 | +3 points |

The active access model determines whether logins award currency or tickets. A wallet receives 800 welcome currency or five welcome tickets on its first simulated login. Earned and purchased balances remain separate. Currency access spends earned units first, then paid balances. If the next pull needs more, the wallet can buy an enabled pack only when its allowance covers the pack price and its quantity funds that pull. **Earned only** prohibits purchases. **Tickets only** consumes one ticket per pull; a pack grants whole tickets equal to its configured currency quantity divided by pull cost (rounded down). Remaining paid currency or tickets carry forward.

The shop supports **1–16 packs**. Add new packs, edit their names (1–40 characters), prices ($0.99–$99.99) and unit quantities (1–100,000), or disable/remove offers; at least one must remain enabled. Names are unique, and removed packs do not retroactively change previous transactions. The four original defaults remain Starter ($0.99 / 160 units), Value ($4.99 / 880), Deluxe ($14.99 / 2,800), and Collector ($49.99 / 9,600). Light spenders prefer a cheaper usable pack; regular spenders may choose the next tier, and collectors prefer the largest affordable tier. Future purchases use the new offers; previous wallets and reports never get repriced. Purchase revenue enters studio funds once, while non-gacha base revenue remains separate. The read-only report drawer includes per-pack and per-banner spending, profile balances and up to 90 saved daily reports. Older saves gain default shop offers or migrate their four fixed packs to the expandable list without changing cash. Past revenue reports keep removed or renamed pack names.

## Gacha outcomes and guarantees

Every funded pull now produces a saved result without charging the wallet or studio again. The banner's saved 5-star rate, the configured 4-star rate and the remaining 3-star probability determine rarity. A positive hard-pity setting guarantees a 5-star result on that numbered pull since the previous 5-star; zero disables hard pity. The 5-star result resets that pity counter.

Limited-character and weapon banners use the configured featured share when an eligible reward of the rolled rarity exists. **Guarantee featured after a miss** is an explicit option: losing a 5-star featured chance makes the next 5-star featured. It defaults to off in older saves. Carryover shares pity and the guarantee between successive banners of the same type; character and weapon tracks remain separate. With carryover off, each banner has its own track. Standard and beginner banners draw from their eligible configured pools.

Only completed, published roster members can become rewards. If a rolled rarity has no eligible authored reward, the result is explicitly labeled **universal materials** at that rarity; the engine does not invent a character or silently change the rarity odds. Ownership is tracked per representative wallet, and another copy is recorded as a duplicate.

Economy includes actual sample counts, weighted population estimates, per-banner totals, pity summaries and recent reward receipts. Rarity rows partition the pulls; featured, pity, guarantee and duplicate flags can overlap. It retains 90 daily aggregates and the latest 40 receipts. Expanded report sections retain their open/closed state during workspace refreshes.

A fictional seven-day response rule uses the recorded rates of new rewards, new 5-star/featured rewards, pity, guarantees, duplicates and high-rarity material fallbacks. Its satisfaction-target adjustment is capped at **±4 points**, scaled by evidence up to 100 sample pulls; its future purchase-interest multiplier is limited to **0.90–1.10**. Today's results first affect the following day's simulation. This never changes pull odds, multiplies money after a purchase, or adds an accumulating satisfaction reward. The screen explains the formula. Saved RNG, ownership, pity and once-per-day guards preserve deterministic continuation and prevent repeated rolls after import.

## Cash feedback

The HUD shows a signed amount beside total funds after cash changes: **green for income and refunds**, **red for spending**. Daily sales and weekly payroll/server expenses are reported separately, even when both occur in the same simulation tick. Other purchases and refunds use the actual balance change observed by the HUD.

Each notification floats and fades over **1.8 seconds**. Up to five recent amounts remain visible, frequent HUD refreshes preserve their age, and a timer clears them even when the game is paused. Reduced-motion settings show static colored amounts for the same duration. Notifications are temporary UI state: loading a save, resetting or creating a game establishes a new balance without showing the imported or starting funds as income.

## Live Operations v0.10.0

- **Features:** Six grouped, scrollable tables provide 26 predefined feature choices, showing production costs, prerequisites and commissioning status. Advanced choices retain their research locks and standard QA/release workflow.
- **Events:** Choose **Flagship** events (only one may be commissioned or packaged per version) or repeatable **General** event formats. Drag an event to an in-game week or use the accessible *Place* control; a hired Game advisor can schedule all commissioned events. Planned dates persist, shift forward if publication is delayed, and activate acquisition bonuses only while the released event is running.
- **Promotion:** Plan a discount pack, bonus currency package, special value bundle or player appreciation campaign. Pick an enabled store pack, strength and launch week, or hire an advisor to recommend a campaign. Campaigns activate after version publication, discount the **actual** currency price or increase purchased units, and stop automatically at the end of their run. Studio planning budgets are charged once; unlaunched campaigns can be removed/refunded, including upon cancelling the release plan. No imaginary revenue is created.
- **Quality and compatibility:** Finished cosmetic jobs that missed their last QA check now recover on subsequent ticks and can load from existing saves, but still require a passed quality check. Historical base packs remain unchanged; only active published offers adjust future purchases. Existing QA, release versioning, schedules and saved game releases remain valid.

## Research and live releases

The initial launch awards **40 research points (RP)**. New live content requires a permanent research unlock for that game:

| Research | Cost | Prerequisite | Unlocks |
|---|---:|---|---|
| Roster expansion | 20 RP | None | New live characters and weapons |
| Live event development | 20 RP | None | Flagship and General events |
| World expansion | 30 RP | None | Story chapters |
| Feature laboratory | 35 RP | Live event development | New game features |
| Production tooling | 35 RP | None | New live production needs 5% less work |
| Roster production tools | 45 RP | Roster expansion + Production tooling | Another 8% less new roster work; 12.6% combined |
| Event production methods | 45 RP | Live event development | New event base commissions cost 10% less |
| Release QA automation | 55 RP | Production tooling | New release QA needs 10% less engineer work |
| Character relationship systems | 50 RP | Roster production tools + Feature laboratory | Bond stories |
| Branching narrative systems | 60 RP | World expansion + Feature laboratory | Branching quests |
| Cooperative live content | 65 RP | Event production methods + Feature laboratory | Cooperative raids |
| Repeatable encounter systems | 75 RP | Production tooling + Feature laboratory | Endless expeditions |

Research spends points once and immediately unlocks the capability. HR → Research now groups upgrades into Ready to research, Coming up and Completed. Each topic shows the cost, concise benefit and immediate availability; expand View unlock path for the cost and order of any missing prerequisites. Purchases remain individual, so the displayed path never spends points automatically. Prelaunch roster production stays available without research. After launch, quality patches and aspect improvements are always available, allowing the studio to earn more points even when other content is locked. Jobs already in progress in an older save can finish without buying a newly required unlock.

| Completed release | Research reward |
|---|---:|
| Initial game launch | 40 RP |
| Quality patch | 10 RP |
| Event | 18 RP |
| Story chapter | 25 RP |
| Feature update | 30 RP |
| New live character | 12 RP |
| New live weapon | 8 RP |
| Aspect improvement | 10 RP |

Commissioning, approving or revising a stage does not award points. New live content awards points once when its release plan is published, after production and release QA. Rendering, loading and later work ticks never repeat those rewards. Characters and weapons completed before launch belong to the initial release and do not award separate live-content rewards.

**Live Operations → Features** includes patches and chapters and **26 grouped feature choices** spanning Quality of Life, Combat, World/Story, Social, Progression and Advanced Systems. **Team loadouts, Challenge tower, Photo mode and Guild missions** require Feature laboratory. **Bond stories, Branching quests, Cooperative raids and Endless expeditions** each require their advanced research topic as well. Features use four stages for design, prototyping, implementation and verification, with names matching the feature and six approaches/four priorities per stage. The base feature budget is $32,000 and 40 work points. Each named feature can be commissioned once; events, chapters and patches can be repeated. Feature releases currently affect the management simulation through release bonuses and the chosen satisfaction/banner-sales effects; they do not add separately playable combat or photo-mode systems.

Completed updates retain their production history and locked stage choices. Social's version history records the released name, notes, week, audience, satisfaction and RP reward, preserving that snapshot even if the roster is reset later. The simulated game begins at **1.0.0**: patches and aspect improvements increment the patch number; other content increments the minor number. These are the simulated game's versions, separate from the application's **v0.8.21** version.

Reviews are generated from the current simulation state after a release and at most once per game version per live week. The review page shows up to 200 saved reviews, their average, rating distribution and version labels. Opening or refreshing Social does not generate feedback or change rewards.

### Production benefits and progression

Research benefits are calculated in the displayed commission quote and saved when the project starts. Production tooling reduces new live patch, event, chapter, feature, improvement and roster workload to 95% of its base. Roster tools multiply that by 92%, giving 87.4% of base roster work. Event production methods reduce an event's $18,000 base commission to $16,200. These benefits do not discount later stage approach fees or replay on approval, revision or load.

Release QA automation separately reduces newly started QA to 90% of its base engineer work; it does not also receive the generic production reduction. Running or passed QA keeps its saved workload, including legacy QA that predates the snapshot fields. Research never resizes an already commissioned project or creates progress retroactively.

Launch provides 40 RP. For example, buying Production tooling leaves 5 RP; six published 10-RP patches can fund Roster expansion and Roster production tools over successive releases. Patches and improvements remain available with zero RP, so a studio with enough cash can always develop content toward its next research purchase. The original release rewards are unchanged.

## Live release planning

1. In **Live Operations → Overview**, choose **Create new update**, enter its name and choose **Small hotfix** (patch version) or **Major update** (minor version). Only one update can be planned at a time. Continue an existing plan instead of starting another.
2. Commission content through the **Features, Roster, Improvements, Cosmetics and Events** subtabs. Event formats are chosen from ready-made presets; characters can be original or released-character variants. Only published roster members qualify as cosmetic bases. Each project runs its own production pipeline, and published live content requires completed production.
3. In **Release Planner**, package one or more of those projects into the active update. Six circular readiness shortcuts show **counts** of active Features, Roster, Improvements, Cosmetics, Events and QA work. QA uses engineer workload `8 + 2 × content count`, with a 10% reduction if the QA automation research was already unlocked.
4. **Pass Release QA** for the packaged content. Then choose **Yes** or **No** for launch banners. Yes unlocks the Banners tab for an eligible finished roster and adds the linking checklist; No proceeds without new banners. Already-active banners keep running independently.
5. Set the release week, optional paid developer livestream and notes, then explicitly **Publish** when QA, content and scheduling requirements are satisfied. The game version and per-content research rewards activate once; Social → App Store records the release and its reviews.

Completed characters and weapons awaiting publication are not yet offered to players or credited with banner revenue. Cosmetics and event content are also published with their release package. Canceling a plan preserves completed development and releases no content. Old active work in legacy saves can still finish under its original compatibility rules.


## Game development decisions

There are **51 game development steps**, each with six predefined approaches: 30 aspect stages, five gacha stages, one QA stage, and 15 stages across events, story chapters, quality patches and features. Their effects apply to the game as a whole. The 14 roster stage catalogs described below are separate and affect individual items. An approach describes what the team builds; its price, work multiplier and effects create tradeoffs between player experience, commercial appeal and production speed.

Choose a delivery priority alongside the approach:

| Priority | Extra cost | Work multiplier | Satisfaction | Banner sales |
|---|---:|---:|---:|---:|
| Balanced delivery | $0 | ×1.00 | No extra effect | No extra effect |
| Player care | $750 | ×1.10 | +0.35 points | −0.4% |
| Collector appeal | $1,000 | ×1.15 | −0.15 points | +0.8% |
| Fast delivery | $0 | ×0.80 | −0.35 points | −0.3% |

These modifiers combine with the selected approach. Costs are charged when the current stage is approved, and the new workload updates the job's total. Approval is required before staff can work on that stage.

**Effects activate when the complete aspect, gacha system or QA job finishes, or when managed live content is published.** Approving an unfinished design contributes to the plan preview, not to the live game. Shipped choices affect launch satisfaction and the satisfaction target during live operation. Commercial effects shape bounded player purchase intent before wallet spending; they do not multiply cash already spent, change base revenue or generate paid banner sales when there is no active banner or access is set to **Earned only**.

An improved aspect replaces that aspect's earlier design effects. A new update replaces the previous design effects for its update type, so repeatedly commissioning the same content does not accumulate unlimited bonuses. Combined effects are capped at **−20 to +20 satisfaction points** and **−50% to +50% paid banner sales**. These are fictional simulation balance values, not predictions about real audiences or revenue.

If updates of the same type overlap, their final effects depend on which update finishes last. The impact card flags that uncertainty and previews the newer update's approved choices. The configuration preview also includes the choice currently being considered.

## Reconfiguring unfinished stages

Only the **current unfinished stage** can be configured or revised. A completed sub-stage is locked even while later sub-stages are still being built. For example, completing World and lore closes its configuration while Narrative outline continues. Completed QA and completed parent jobs also remain locked. A separately commissioned live improvement has its own new stages.

| Stage state | Configuration behavior |
|---|---|
| Current stage, not yet approved | Choose its initial approach and priority before work begins |
| Current stage, approved but not started | Revise the selection and its workload without a rework time penalty |
| Current stage, work already started | Preserve earned progress and add rework to the revised workload |
| Completed stage or completed job | Configuration is locked |
| Future stage | Wait until it becomes the current stage |

Each actual revision charges the selected approach and priority again. Previously spent configuration costs are not refunded, and changing to a cheaper approach does not refund the difference. Submitting the already-approved selection does not charge money or add work. These rules apply to game aspects, gacha development, QA, live updates and individual roster pipelines.

For a started stage, the revised requirement keeps the larger of its existing workload and the new approach's workload, then adds **one current team's production week** of rework. In work points, the added amount is `4 × max(1, staff in that stage's role)`. Earned progress is retained. With two artists assigned to that role, for example, a revision adds eight work points; a larger new scope can add more work on top of that. Repeated changes add further rework.

The displayed remaining-week estimate assumes the stage has that role's full current capacity. Competing jobs can lengthen it, and later hiring or staffing changes can shorten or lengthen it. Rework is additional production work, not a fixed calendar hold. If the role has no staff, the revision still adds one person's week of work and production waits for a suitable hire. Revision counts, added work and configuration history are included in saved production records.

## Framework edits and roster resets

The first framework setup opens directly. Every later edit—including an edit to a previously saved empty framework—opens a warning before the category editor. Choosing **Reset roster and edit** immediately removes all planned, in-progress and completed characters and weapons, their roster production jobs, and all banners featuring those members. The active banner ends and its current hype and banner-revenue display are cleared. Commission, production and banner spending is not refunded.

Canceling the warning leaves the game untouched. After confirmation, the editor starts with the previous category values, but canceling that editor does not restore the removed roster. The studio's cash balance, staff, current lifecycle phase, game systems and unrelated production work remain in place.

If the roster is reset during post-production, launch waits until at least one replacement character or weapon is finished, alongside the normal QA, marketing and launch-date requirements. A live game remains live while its replacement roster is produced.

## Quick roster generation

In **Development → Roster**, choose a character or weapon rarity to open its creation dialog. A **Random** button sits beside each name, style, concept/backstory, combat-role or weapon-function, element, weapon-type and complexity field. Optional features can be randomized together or individually. **Randomize all** fills the complete draft in one action, making it quicker to populate a larger roster for banners.

Character roles and elements come from the saved framework. Weapons select a function and type without adding an element. Both use the defined weapon types and available visual styles. Full-draft generation creates concept text from the selected identity and profile. Generated names are unique against existing roster members, including case-only matches, and remain within the normal name limit.

Each field can still be edited manually, and individual rerolls preserve the other draft fields. Complexity and optional-feature changes immediately refresh the cost, work and appeal preview. Randomizing a draft spends no cash and creates no production job; **Commission** submits the final draft through the existing validation and payment rules. The selected rarity is retained, and each commissioned item follows its normal production pipeline.

## Quality testing and repairs

Newly started aspects, gacha development, roster members, improvements, updates, launch QA and release QA use quality gates. Testing is included in the approved work and runs when the current stage reaches its boundary, before it can deliver content or advance. Existing pipelines imported from before this version keep their original completion rules.

| Delivery priority | Testing policy | Base defect risk | Repair work on failure |
|---|---|---:|---:|
| Fast delivery | Smoke tests | 30% | 35% of base stage work |
| Balanced / Collector | Standard tests | 15% | 25% of base stage work |
| Player care / Quality focus | Thorough tests | 5% | 15% of base stage work |

QA lab upgrades reduce these base risks by three percentage points per level, with a 1% minimum. Repair work is bounded to **0.25–6 work points** for one approval. It preserves all earned progress and adds no second approval fee; payroll continues while specialists complete the repair. Completing it passes the saved test, so the same approval cannot fail repeatedly. Revising an unfinished stage retains prior work and findings, adds the existing revision workload, and receives one test for the revised approval. A completed stage remains locked.

Development Overview shows active repairs and up to 200 retained test reports. Stage cards, configuration previews and completed production history show testing policy, findings, added work and verification. Saved results survive reload without rerolling. Imports with inconsistent completed managed stages or malformed retained tests are rejected. Release QA uses its research-adjusted committed base plus any repair work, and publication requires a passed test.

### Roster composition

Development → Roster now places **Create roster** immediately below **Combat framework**. Below the creation area, **Roster composition** and **Roster** appear in aligned columns on desktop and stack on smaller screens. Compact coverage bars, character/weapon totals, launch targets and ready/planned counts keep the main view scannable; expand **Coverage details & effects** for individual categories, missing coverage and economic modifiers. The roster’s existing commission controls, progress cards and stage rules are unchanged.

Development → Roster reports coverage of character roles, elements and weapon types, plus weapon functions and types. It averages coverage across the categories defined in the saved framework. Completed, published members count; unfinished or held content does not. More copies of an already represented category do not stack coverage.

At 50% average coverage the effect is neutral. The fictional roster-breadth adjustment is capped at **±3 satisfaction points** and **±5% future purchase interest**. These enter the satisfaction target and pre-purchase demand alongside the existing design, roster-quality and gacha-outcome effects; they do not multiply purchased revenue afterward.

### Launch campaigns

Post-production offers **Organic launch**, **Community preview**, **Creator showcase** and **Launch spotlight**. The paid packages cost $15,000, $40,000 and $90,000 with base reaches of 3,000, 8,000 and 18,000 players. Each explains its audience, creative and channel, plus which completed game aspects influence its fit.

Fit is `0.75 + 0.30 × relevant quality / 5 + 0.15 × roster coverage + 0.10 for a matching theme`, capped at 0.75–1.25. The quoted campaign reach is rounded base reach times fit. Missing framework coverage uses a neutral 50%. Organic launch adds no paid reach and preserves the normal base launch audience.

Committing pays once and freezes the reach quote. Later roster or quality changes do not rewrite it. The committed campaign cannot be changed or refunded. Older saves with only the previous marketing tier keep that tier's original launch reach without another charge.

## Individual roster production

Commissioning reserves the existing base budget, complexity and optional feature costs. It creates an individual `r:<item id>` job whose workload is divided across the appropriate pipeline. Every stage has six predefined approaches and four roster delivery priorities: **84 approaches across 14 stage catalogs**. The baseline approach and balanced priority add no charge beyond the commission budget. Enhanced approaches show their extra cost before approval.

| Stage | Character pipeline | Specialist | Weapon pipeline | Specialist |
|---|---|---|---|---|
| 1 | Character concept | Designers | Weapon concept | Designers |
| 2 | Visual design | Artists | Weapon visual design | Artists |
| 3 | Model creation | Artists | Weapon asset creation | Artists |
| 4 | Combat kit design | Designers | Weapon function implementation | Engineers |
| 5 | Animation and effects | Artists | Weapon balancing | Designers |
| 6 | Voice and audio recording | Artists | Weapon quality assurance | Engineers |
| 7 | Combat balancing | Designers | — | — |
| 8 | Character quality assurance | Engineers | — | — |

Voice and audio work follows the commissioned scope: voice acting produces voiced performance, while a scope without voice acting still needs its sound cues. Weapons continue to use a function and type without an element.

Choose a **character combat role** when commissioning a character, using the roles defined in your combat framework or its selected package. You can revise that role while the first character-concept stage remains unfinished, using the same revision costs and rework rules as other configuration changes. Completing the concept stage locks the role for the remaining pipeline. Later stage dialogs, roster cards, quality reports and production history display the selected role separately from the staff specialist. Weapons keep their separate function. Role selection defines the character's combat profile; the selected production approaches and priorities determine the quality modifiers.

Configure the current stage to let its specialist work. Initial approval and each actual revision charge their displayed cost and adjust that stage's workload and the item's total; unchanged submissions do not charge again. Other items, game aspects, gacha work and updates compete for the same weekly specialist capacity; creating a separate queue does not create extra staff capacity. Work stops at each stage boundary, so every stage takes at least one weekly work cycle and needs a separate approval. A new character therefore needs at least eight work cycles, and a weapon at least six; staffing, competing work and revisions can lengthen that time.

The roster cards show each item's current stage, assigned role, waiting or production status, and animated progress. The pipeline dialog retains completed choices, total committed budget and delivered work. Final QA completes the item automatically, preserves its production history and makes it eligible for banners. New roster work can continue through post-production and live operation.

### Quality and featured banner response

Each item starts with **60/100** in visual appeal, identity, combat quality and polish. Approved approach and priority changes add to those scores, bounded to 0–100. Unfinished items show a forecast based on approved choices; a configuration preview also includes the option currently being considered. Later unconfigured stages use baseline quality in that forecast.

| Roster priority | Extra cost | Work multiplier | Quality changes |
|---|---:|---:|---|
| Balanced delivery | $0 | ×1.00 | None |
| Quality focus | $500 | ×1.15 | Combat +1, polish +2 |
| Collector focus | $500 | ×1.15 | Visual appeal +2, identity +1, combat −1 |
| Fast delivery | $0 | ×0.80 | Combat −1, polish −2 |

Approach and priority costs add, quality changes add, and their work multipliers multiply. Existing rarity, game quality, complexity and optional features still determine the item's power and initial hype. The new quality scores are evaluated separately, so they do not also add to power.

Finished quality has two effects while that item is featured in an active banner:

- **Paid sales:** visual appeal and identity produce a multiplier bounded to **−25% to +25%**. This changes purchase appeal alongside the game's design modifier, within player wallet budgets. It does not change base revenue, pay out before completion, benefit an unfeatured item, or create paid sales without an active banner or under **Earned only** access.
- **Player reception:** combat quality and polish change the satisfaction target by **−6 to +6 points**, beginning after **seven live days from that banner's activation** and only while the banner remains active. Satisfaction then moves toward the target through the existing daily simulation. Reception can still matter for earned-only access.

Only the featured item's completed quality is used. Stockpiling finished roster items does not stack these modifiers, and roster choices do not enter the game's global design bonus ledger. The limits above are separate from the global development limits. These are fictional balance values for the simulation.

## Saves

The game saves to browser `localStorage` under `gachaTycoon080`. **Settings** contains autosave preferences, Save now, backup export/import and a confirmed reset. Manual saves, preference changes and successful imports save explicitly even with autosave disabled. Export selects a text backup for copying. Pasted backup text stays available through timed screen refreshes and failed imports. Valid imports pause the simulation; invalid imports preserve the current game. Reset removes progress, research and feedback while keeping preferences. Saves belong to the browser and site origin, so use the same host and port when returning to a local game.

The v0.8.x save key is preserved. Older free-text stage choices retain their labels and carry no new design bonus. Already-started stages keep their progress; later stages use the new approval system. Reloading does not charge approved choices again.

For earlier shared roster queues, migration assigns cumulative work to the corresponding items in their original order, including work already attributed to completed items. Started stages retain their earned progress and are approved without a retroactive charge; later stages use the new configuration flow. Completed legacy items keep their original power and banner readiness with neutral new quality modifiers. Repeated loading preserves the migrated state, approved choices and costs.

Legacy saves can retain a character role that is no longer present in their saved framework. That compatibility support does not change the current edit flow: editing the framework through the game resets the roster after confirmation. Saved revisions retain their accumulated work and history without another charge on reload.

Earlier live saves receive a one-time **40 RP starter allowance**. Their initial launch and completed updates are imported into version history without retrospective update rewards or invented historical reviews. Active production is preserved. Repeated loads do not repeat the allowance or release rewards. Missing new settings and navigation fields receive compatible defaults.

Earlier single-item banners become limited-character or weapon banners according to their featured member. Migration preserves banner IDs, dates, rates, activation timing and cash without another setup charge. Permanent standard banners save their pool and a null duration. Invalid banner kinds and malformed pools reject the import without changing the current game.

Saves from the earlier monthly simulation are not migrated. If browser storage is unavailable, the game falls back to memory for the current page session; export a backup before closing it.

## Architecture

| File | Responsibility |
|---|---|
| `index.html` | Page shell, stylesheet reference and module entry point |
| `src/style.css` | Layout, SF-like system/Inter typography, progress animations and reduced-motion rules |
| `src/design.css` | Shared configuration frames, responsive fields, preset cards, dialog summaries and action footers |
| `src/workspace.css` | Responsive workspace tabs, settings, social, research, update and banner panels |
| `src/cash-feedback.css` | Signed income/expense badges, fade animation and reduced-motion presentation |
| `src/main.js` | Startup, save loading and compatibility bindings for UI actions |
| `src/config.js` | Balance constants, stage definitions, presets and feature data |
| `src/design-catalog.js` | Stage-specific predefined approaches, descriptions and delivery priorities |
| `src/design.js` | Design quotes, approval rules, shipped effects, replacement rules and migration |
| `src/design-ui.js` | Preset selection, cost/work previews and design impact summaries |
| `src/stage-edit.js` | Shared completed-stage locks, revision workload estimates and rework history |
| `src/state.js` | Shared runtime state, initial game state and seeded random helpers |
| `src/utils.js` | DOM lookup, formatting, escaping and small helpers |
| `src/development.js` | Staffing, investment, staged production and launch rules |
| `src/roster.js` | Combat framework, roster design, commissioning and details |
| `src/roster-random.js` | Framework-aware field and full-draft generation, unique names and character/weapon concept text |
| `src/roster-framework.js` | Confirmed roster reset and cleanup of roster jobs, banners and active banner state |
| `src/roster-catalog.js` | Eight character and six weapon stage catalogs, quality dimensions and roster priorities |
| `src/roster-production.js` | Individual jobs, quotes, approvals, completion, quality effects and shared-queue migration |
| `src/roster-production-ui.js` | Roster stage configuration, item progress cards and quality reports |
| `src/gacha.js` | Gacha configuration, development summary and compatibility banner actions |
| `src/banners.js` | Banner types, planning gates, pools, overlap rules, edits/refunds and migration |
| `src/banner-ui.js` | Banner calendar, type cards and framed pool/schedule editor |
| `src/player-economy.js` | Representative wallets, rewards, spending allowances, funded pulls, purchase reports and migration |
| `src/gacha-pulls.js` | Funded pull resolution, rarity, pity, featured guarantees, ownership, duplicates, saved RNG and bounded player response |
| `src/gacha-results-ui.js` | Sample versus estimated outcome reports, recent receipts, pity summaries and response explanations |
| `src/economy-ui.js` | Reward policies, profile/balance cards, sample versus estimated reports and spending history |
| `src/economy.css` | Responsive economy cards and horizontally scrollable report tables |
| `src/cash-feedback.js` | Cash-change observation, explicit transaction reports, notification lifetime and HUD rendering |
| `src/quality.js` | Priority-based tests, bounded repair work, completion guards, saved reports and published roster coverage |
| `src/quality-ui.js` | Test previews, stage/history feedback, repair overview and roster composition |
| `src/marketing.js` | Predefined campaigns, fit/reach quotes, single-charge commitments and legacy marketing compatibility |
| `src/marketing-ui.js` | Framed campaign choices, reach explanations and commit actions |
| `src/simulation.js` | Clock, weekly work, finances, reception and live updates |
| `src/storage.js` | Validated save/load, autosave policy, v0.8.x migrations and compatibility route to Settings |
| `src/navigation.js` | Persisted top-level/sub-tab routes, legacy aliases and navigation callbacks |
| `src/market-model.js` | Deterministic fictional studio revenue, consumer trends and competitor release calendar |
| `src/market-competition.js` | Rival banner campaigns, market share estimates, pressure/response model and daily share history |
| `src/market-ui.js` | Ranking, market share trend, rival release/banner calendars, demand and competition guidance |
| `src/live-pressure.js` | Content staleness, game bugs, character controversies and integrated rival audience pressure |
| `src/finance-live-report.js` | Day/month/year revenue trend charts, per-banner paid-pull attribution and lifetime sales |
| `src/motion.css` and `src/motion.js` | Shared motion system, screen transitions and chart interpolation with reduced-motion support |
| `src/settings.js` | Preferences, backup draft, explicit save/import/export actions and confirmed reset |
| `src/research-progression.js` | Advanced branches/features, prerequisite budgets, bounded production benefits and validated commission snapshots |
| `src/research.js` | Research catalog, prerequisites, point spending and live-production gates |
| `src/release-planning.js` | Release drafts, content reservations, readiness, engineer QA, linked banners, publication and migration |
| `src/release-planning-ui.js` | Draft/content selection, QA and scheduling dialogs, release status and guarded publication actions |
| `src/content-delivery.js` | Publication of prepared content effects and release descriptors |
| `src/releases.js` | Release versions, one-time RP rewards, saved simulated reviews and migration |
| `src/social-ui.js` | Media feed, review page and version-history rendering |
| `src/training-ui.js` | Research/Staff/Facilities workspace, research status, purchase controls and unlock feedback |
| `src/studio-staff.js` | Named employees, recruitment, training, capacities, salaries, operating effects, facilities and save validation |
| `src/staff-ui.js` | Scrollable employee table, role capacity circles, candidate recruitment, training details, dismissals and facility actions |
| `src/updates-ui.js` | Live update commissioning, predefined features and active/completed pipelines |
| `src/ui.js` | Development sub-tabs, screen rendering, modals, lifecycle indicators and progress display |
| `tests/reborn-modules.test.mjs` | Automated checks for the current game modules |
| `tests/development-design.test.mjs` | Design approvals, delivery timing, sales/satisfaction effects and save regressions |
| `tests/design-ui.test.mjs` | Configuration previews, validation, stage buttons and impact display checks |
| `tests/roster-production.test.mjs` | Roster queues, specialist capacity, approvals, quality timing, migration, UI actions and launch/live regressions |
| `tests/roster-random-model.test.mjs` | Deterministic draft generation, framework constraints, unique-name fallback and weapon isolation |
| `tests/roster-random-ui.test.mjs` | Per-field and complete-draft controls, quotes, stale-form guards, commissioning, starting funds and save persistence |
| `tests/character-role.test.mjs` | Character-role selection, revisions, persistence, escaping and weapon isolation |
| `tests/configuration-revisions.test.mjs` | Completed-stage locks, revision charges, progress preservation, rework and save regressions |
| `tests/framework-reset.test.mjs` | Framework confirmation, reset cleanup, cancellation, save guards and launch readiness |
| `tests/research-releases.test.mjs` | Research gates, prerequisite spending, release/review idempotence and legacy migration |
| `tests/research-progression.test.mjs` | Branch graph, nonduplicated path budgets and bounded research modifiers |
| `tests/research-progression-live.test.mjs` | Real research-gated commissions, discount previews, immutable running work/QA, repeated publication funding and saved snapshots |
| `tests/release-planning.test.mjs` | Release planning domain rules, reservations, QA, publication and migration |
| `tests/release-planning-ui.test.mjs` | Draft editor, validation, QA controls, scheduling and publication actions |
| `tests/release-workflow.test.mjs` | Real production-to-publication, pending roster sales, bundled rewards, save persistence and framework resets |
| `tests/live-releases.test.mjs` | Launch-to-research-to-update flows, live roster rewards, feature locks and old active work |
| `tests/settings-social-training.test.mjs` | Preferences, validated imports, reset confirmation, read-only social rendering and research actions |
| `tests/workspace-navigation.test.mjs` | Scoped sub-tabs, legacy routes, saved destinations, motion preferences and backup editor continuity |
| `tests/banners.test.mjs` | Banner planning gates, type/pool validation, overlaps, active locks, costs/refunds and legacy migration |
| `tests/banner-ui.test.mjs` | Banner navigation, configuration frames, pool changes, stale editor guards and UI actions |
| `tests/banners-live.test.mjs` | Launch and update planning windows, concurrent sales, pool quality, date shifts, save compatibility and signed cash events |
| `tests/player-economy.test.mjs` | Rewards, wallet budgets, real purchases, funding guards, deterministic saves and validators |
| `tests/economy-ui.test.mjs` | Policy controls, reporting units, profile budgets, history and read-only rendering |
| `tests/player-economy-live.test.mjs` | One-time cash integration, policy reception, unpublished roster guards, import rejection and Economy navigation |
| `tests/gacha-pulls.test.mjs` | Funding integrity, exact pity, featured guarantees, type-specific carryover, duplicate/material outcomes, feedback bounds and deterministic saves |
| `tests/gacha-results-ui.test.mjs` | Outcome labels, escaping, empty states, response explanations and read-only reporting |
| `tests/gacha-live.test.mjs` | Real funded-day integration, one-time cash, delayed reception, saved continuation, guarantee configuration and persistent disclosures |
| `tests/quality.test.mjs` | Testing policies, repair bounds, saved findings, revisions, composition and report rendering |
| `tests/quality-live.test.mjs` | Actual stage/QA failure and repair, delivery guards, malformed history, campaign launch and three-release operation |
| `tests/quality-research.test.mjs` | Decimal research-adjusted QA scopes plus repairs across import and bundled publication |
| `tests/marketing.test.mjs` | Fit bounds, frozen quotes, one-time payments, legacy reach and campaign actions |
| `tests/balance-live.test.mjs` | Four real-clock releases, exact cash ledgers, weekly salaries, funded purchases, retention and deterministic save continuation |
| `tests/studio-staff.test.mjs` | Recruitment, skills, capacity, training, office limits, facilities, operating effects and validated migration |
| `tests/staff-ui.test.mjs` | Read-only staff/facility screens, affordable actions, escaping and stale confirmation guards |
| `tests/staff-integration.test.mjs` | Actual weekly payroll/work/training order, business effects, processed-week guards and import chronology |
| `tests/staff-workspace.test.mjs` | Persisted HR sub-tabs (including Recruitment), real action bindings, upgraded hiring limits, Overview capacities and research shortcuts |
| `tests/staff-quality.test.mjs` | Actual QA lab risks, minimum-risk floor, research/repair composition and truthful UI previews |
| `tests/cash-feedback.test.mjs` | Notification reconciliation, fixed lifetimes, paused cleanup, reset baselines, reduced motion and actual HUD replacement |
| `package.json` | Native ES-module configuration and the `npm test` command; no dependencies |
| `.github/workflows/js-syntax.yml` | CI syntax checks and regression test execution |

The application uses vanilla HTML, CSS and JavaScript, with no third-party JavaScript runtime dependency. Modules share a `runtime` object. Inline event handlers still use a compatibility bridge in `src/main.js`; separating those handlers and reducing circular module dependencies remain follow-up work.

## Checks

With Node.js 22 or later, run the current regression tests from the repository root:

```bash
npm test
```

No `npm install` is needed. The package declares native ES modules and runs Node's built-in test runner.

CI checks JavaScript syntax in the active source and tests, and runs the current tests on pushes and pull requests to `main`. The suite exercises domain behavior and UI actions with small DOM stubs, including approval charges, save migration, quality effects and a production-to-launch scenario. These are not browser tests and do not replace browser verification of interactive flows, responsive layout and animations.

### Longer balance checks

Two automated gameplay scenarios exercise several gated releases while payroll, player purchases and retention continue. The larger scenario starts with a **$250,000 post-production reserve**, hires two staff in each production role, launches a permanent banner and publishes patch/event/patch/event bundles, followed by 28 retention days. It checks exact daily and cumulative cash reconciliation, bounded purchase allowances, once-only research and publication, and uninterrupted versus reloaded continuation.

In the v0.8.20 and v0.8.21 runs, the four versions published on days 56, 98, 147 and 196. After 224 simulated days, minimum cash was $223,000, final cash $979,896, population 18,516 and satisfaction 72.10. Payroll plus servers totaled $278,002; currency/ticket purchases totaled $640,310. These are deterministic scenario observations, not a promise that every staffing or monetization strategy is profitable. Repair-work limits and conservative budgets leave room for deliberate faster or more expensive choices.

## Current limits and roadmap

Gacha spending uses 64 representative wallets with weighted purchases; it does not simulate each player's individual economy. Daily/annual Finance revenues use recorded cash transactions, while Rival audiences are **fictional estimates** scaled from deterministic simulated competitor sales. Rival events, banner activity, player market share and defensive studio releases now feed bounded acquisition, churn and purchase-intent effects; they never directly grant or subtract studio money. At most 120 days of market-share snapshots are retained. Earlier saves start a new share history rather than receiving invented historic figures.

The simulation still manages **one game per studio**. Advanced version-based audience analytics (proposed v0.9.15), economy/reliability tuning (proposed v0.9.16) and multi-title studio management (proposed v1.0) remain future work. Native system fonts are used on Apple devices, with Inter and system fallbacks elsewhere; no proprietary font files are bundled.

See [ROADMAP.md](ROADMAP.md) for completed increments, verification scope and upcoming milestones.
