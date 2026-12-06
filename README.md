# Gacha Tycoon Reborn

A browser management game about developing and running a gacha title. Plan the game, hire specialists, commission characters and weapons, design the gacha system, then manage launch and live updates.

**Current version: v0.8.12 — Configuration and rework.** Editing an established roster framework now requires confirmation and resets the roster. Unfinished production stages can be reconfigured with visible cost and rework estimates, while completed stages stay locked. The active application uses `index.html` and `src/`.

## Run locally

From the repository root, start a static web server:

```bash
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000) in a modern browser. Serve the files over HTTP because the application uses native JavaScript modules. There is no build step or package installation.

## Current gameplay

- **Daily simulation:** pause or select 1x, 3x or 10x speed. Development work and payroll are processed weekly. The clock pauses while a modal is open or the page is hidden.
- **Development lifecycle:** pre-production, production, post-production and live operation, with animated progress indicators and reduced-motion support.
- **Specialist production:** choose investment levels for gameplay, story, art, audio, technology and community. Each aspect has five sequential stages, with work shared among eligible jobs for each staff role.
- **Stage design:** choose among six approaches written for each step and four delivery priorities. Reconfigure the current unfinished stage with a preview of its new cost, remaining workload, rework and projected effects. Completed stages stay locked. Free-text custom stage approaches have been removed.
- **Detailed roster:** create 4-star or 5-star characters and weapons with names, styles, concepts, complexity and optional features. Characters require defined elements, combat roles and weapon types; weapons require functions and weapon types, with no element. Editable packages inspired by Genshin Impact, Honkai: Star Rail and Wuthering Waves provide starting categories.
- **Individual roster production:** approve eight stages for each character or six for each weapon. Each item has its own queue and production history, while the studio's specialists share their weekly capacity across eligible jobs. Finished items receive a quality report and become ready for banners.
- **Framework changes:** first-time setup defines the roster categories. Later edits require confirmation because they remove all planned, in-progress and completed roster members, their production jobs and their banners.
- **Gacha development:** configure currency, access, pull cost, rarity rates, hard pity, featured share and carryover. Complete the gacha production stages before moving to post-production.
- **Launch and live operation:** complete QA, choose marketing and schedule launch. Run banners, improve game aspects, commission seasonal events, story chapters and quality patches, and monitor revenue, audience size and reception.

The simulation currently manages one game. Roster items have separate production queues; staff are hired as role counts rather than individual employees.

Gacha configuration groups currency/access, rarity rates, and guarantees/featured rewards into separate frames. Roster creation groups identity/concept, combat profile, production scope and optional features. Related fields share aligned columns on wider screens and stack into individual rows on phones. Both dialogs use the mechanics modal's action footer and show their production cost and workload before approval. Framework setup uses the same layout for packages, character categories and weapon categories.

## Game development decisions

There are **47 game development steps**, each with six predefined approaches: 30 aspect stages, five gacha stages, one QA stage, and 11 stages across seasonal events, story chapters and quality patches. Their effects apply to the game as a whole. The 14 roster stage catalogs described below are separate and affect individual items. An approach describes what the team builds; its price, work multiplier and effects create tradeoffs between player experience, commercial appeal and production speed.

Choose a delivery priority alongside the approach:

| Priority | Extra cost | Work multiplier | Satisfaction | Banner sales |
|---|---:|---:|---:|---:|
| Balanced delivery | $0 | ×1.00 | No extra effect | No extra effect |
| Player care | $750 | ×1.10 | +0.35 points | −0.4% |
| Collector appeal | $1,000 | ×1.15 | −0.15 points | +0.8% |
| Fast delivery | $0 | ×0.80 | −0.35 points | −0.3% |

These modifiers combine with the selected approach. Costs are charged when the current stage is approved, and the new workload updates the job's total. Approval is required before staff can work on that stage.

**Effects activate when the complete aspect, gacha system, QA job or content update finishes.** Approving an unfinished design contributes to the plan preview, not to the live game. Shipped choices affect launch satisfaction and the satisfaction target during live operation. Commercial effects multiply the paid banner portion of revenue; they do not multiply base revenue or generate paid banner sales when there is no active banner or access is set to **Earned only**.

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

- **Paid sales:** visual appeal and identity produce a multiplier bounded to **−25% to +25%**. This multiplies only the paid banner revenue component, alongside the game's existing design multiplier. It does not change base revenue, pay out before completion, benefit an unfeatured item, or create paid sales without an active banner or under **Earned only** access.
- **Player reception:** combat quality and polish change the satisfaction target by **−6 to +6 points**, beginning after **seven live days from that banner's activation** and only while the banner remains active. Satisfaction then moves toward the target through the existing daily simulation. Reception can still matter for earned-only access.

Only the featured item's completed quality is used. Stockpiling finished roster items does not stack these modifiers, and roster choices do not enter the game's global design bonus ledger. The limits above are separate from the global development limits. These are fictional balance values for the simulation.

## Saves

The game saves to browser `localStorage` under `gachaTycoon080`. The **Save data** dialog supports copying a backup, importing a save and resetting the game. Saves belong to the browser and site origin, so use the same host and port when returning to a local game.

The v0.8.x save key is preserved. Older free-text stage choices retain their labels and carry no new design bonus. Already-started stages keep their progress; later stages use the new approval system. Reloading does not charge approved choices again.

For earlier shared roster queues, migration assigns cumulative work to the corresponding items in their original order, including work already attributed to completed items. Started stages retain their earned progress and are approved without a retroactive charge; later stages use the new configuration flow. Completed legacy items keep their original power and banner readiness with neutral new quality modifiers. Repeated loading preserves the migrated state, approved choices and costs.

Legacy saves can retain a character role that is no longer present in their saved framework. That compatibility support does not change the current edit flow: editing the framework through the game resets the roster after confirmation. Saved revisions retain their accumulated work and history without another charge on reload.

Saves from the earlier monthly simulation are not migrated. If browser storage is unavailable, the game falls back to memory for the current page session; export a backup before closing it.

## Architecture

| File | Responsibility |
|---|---|
| `index.html` | Page shell, stylesheet reference and module entry point |
| `src/style.css` | Layout, styling, progress animations and reduced-motion rules |
| `src/design.css` | Shared configuration frames, responsive fields, preset cards, dialog summaries and action footers |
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
| `src/roster-framework.js` | Confirmed roster reset and cleanup of roster jobs, banners and active banner state |
| `src/roster-catalog.js` | Eight character and six weapon stage catalogs, quality dimensions and roster priorities |
| `src/roster-production.js` | Individual jobs, quotes, approvals, completion, quality effects and shared-queue migration |
| `src/roster-production-ui.js` | Roster stage configuration, item progress cards and quality reports |
| `src/gacha.js` | Gacha configuration, development summary and banner scheduling |
| `src/simulation.js` | Clock, weekly work, finances, reception and live updates |
| `src/storage.js` | Save/load, v0.8.x migration helpers and save dialog |
| `src/ui.js` | Screen rendering, modals, lifecycle indicators and progress display |
| `tests/reborn-modules.test.mjs` | Automated checks for the current game modules |
| `tests/development-design.test.mjs` | Design approvals, delivery timing, sales/satisfaction effects and save regressions |
| `tests/design-ui.test.mjs` | Configuration previews, validation, stage buttons and impact display checks |
| `tests/roster-production.test.mjs` | Roster queues, specialist capacity, approvals, quality timing, migration, UI actions and launch/live regressions |
| `tests/character-role.test.mjs` | Character-role selection, revisions, persistence, escaping and weapon isolation |
| `tests/configuration-revisions.test.mjs` | Completed-stage locks, revision charges, progress preservation, rework and save regressions |
| `tests/framework-reset.test.mjs` | Framework confirmation, reset cleanup, cancellation, save guards and launch readiness |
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

## Current limits and roadmap

Gacha settings are saved, but the economy uses aggregate banner revenue rather than individual pulls. The configured 5-star rate, access model, shipped game development decisions and completed featured-item quality affect that revenue; pull cost, 4-star rate, pity, featured share and carryover do not yet drive a complete pull simulation. Stage choices about guarantee explanations or reward presentation do not replace those configured rates. The banner editor displays the approved gacha-system rate, and new banners use that rate.

See [ROADMAP.md](ROADMAP.md) for completed increments and remaining work, including deeper production choices, gacha simulation, staffing and multi-title management.
