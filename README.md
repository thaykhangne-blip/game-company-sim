# Gacha Tycoon Reborn

A browser management game about developing and running a gacha title. Plan the game, hire specialists, commission characters and weapons, design the gacha system, then manage launch and live updates.

**Current version: v0.8.10 — Configuration layouts.** Gacha, roster creation and combat-framework setup use numbered frames, aligned fields and summaries that match the development mechanics dialog. The active application uses `index.html` and `src/`.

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
- **Stage design:** choose among six approaches written for each step and four delivery priorities. The configuration preview shows added cost, workload and satisfaction/banner sales effects before approval. Free-text custom stage approaches have been removed.
- **Detailed roster:** create 4-star or 5-star characters and weapons with names, styles, concepts, complexity and optional features. Characters require defined elements, combat roles and weapon types; weapons require functions and weapon types, with no element. Editable packages inspired by Genshin Impact, Honkai: Star Rail and Wuthering Waves provide starting categories.
- **Gacha development:** configure currency, access, pull cost, rarity rates, hard pity, featured share and carryover. Complete the gacha production stages before moving to post-production.
- **Launch and live operation:** complete QA, choose marketing and schedule launch. Run banners, improve game aspects, commission seasonal events, story chapters and quality patches, and monitor revenue, audience size and reception.

The simulation currently manages one game. Roster items share a production queue, and staff are hired as role counts rather than individual employees.

Gacha configuration groups currency/access, rarity rates, and guarantees/featured rewards into separate frames. Roster creation groups identity/concept, combat profile, production scope and optional features. Related fields share aligned columns on wider screens and stack into individual rows on phones. Both dialogs use the mechanics modal's action footer and show their production cost and workload before approval. Framework setup uses the same layout for packages, character categories and weapon categories.

## Development decisions

There are **47 configurable steps**, each with six predefined approaches: 30 aspect stages, five gacha stages, one QA stage, and 11 stages across seasonal events, story chapters and quality patches. An approach describes what the team builds; its price, work multiplier and effects create tradeoffs between player experience, commercial appeal and production speed.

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

## Saves

The game saves to browser `localStorage` under `gachaTycoon080`. The **Save data** dialog supports copying a backup, importing a save and resetting the game. Saves belong to the browser and site origin, so use the same host and port when returning to a local game.

The v0.8.x save key is preserved. Older free-text stage choices retain their labels and carry no new design bonus. Already-started stages keep their progress; later stages use the new approval system. Reloading does not charge approved choices again. Saves from the earlier monthly simulation are not migrated. If browser storage is unavailable, the game falls back to memory for the current page session; export a backup before closing it.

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
| `src/state.js` | Shared runtime state, initial game state and seeded random helpers |
| `src/utils.js` | DOM lookup, formatting, escaping and small helpers |
| `src/development.js` | Staffing, investment, staged production and launch rules |
| `src/roster.js` | Combat framework, roster design, commissioning and details |
| `src/gacha.js` | Gacha configuration, development summary and banner scheduling |
| `src/simulation.js` | Clock, weekly work, finances, reception and live updates |
| `src/storage.js` | Save/load, v0.8.x migration helpers and save dialog |
| `src/ui.js` | Screen rendering, modals, lifecycle indicators and progress display |
| `tests/reborn-modules.test.mjs` | Automated checks for the current game modules |
| `tests/development-design.test.mjs` | Design approvals, delivery timing, sales/satisfaction effects and save regressions |
| `tests/design-ui.test.mjs` | Configuration previews, validation, stage buttons and impact display checks |
| `package.json` | Native ES-module configuration and the `npm test` command; no dependencies |
| `.github/workflows/js-syntax.yml` | CI syntax checks and regression test execution |

The application uses vanilla HTML, CSS and JavaScript, with no third-party JavaScript runtime dependency. Modules share a `runtime` object. Inline event handlers still use a compatibility bridge in `src/main.js`; separating those handlers and reducing circular module dependencies remain follow-up work.

## Checks

With Node.js 22 or later, run the current regression tests from the repository root:

```bash
npm test
```

No `npm install` is needed. The package declares native ES modules and runs Node's built-in test runner.

CI checks JavaScript syntax in the active source and tests, and runs the current tests on pushes and pull requests to `main`. Automated checks do not replace browser verification of interactive flows, responsive layout and animations.

## Current limits and roadmap

Gacha settings are saved, but the economy uses aggregate banner revenue rather than individual pulls. The configured 5-star rate, access model and shipped development decisions affect that revenue; pull cost, 4-star rate, pity, featured share and carryover do not yet drive a complete pull simulation. Stage choices about guarantee explanations or reward presentation do not replace those configured rates. The banner editor displays the approved gacha-system rate, and new banners use that rate.

See [ROADMAP.md](ROADMAP.md) for completed increments and remaining work, including deeper production choices, gacha simulation, staffing and multi-title management.
