# Gacha Tycoon Reborn

A browser management game about developing and running a gacha title. Plan the game, hire specialists, commission characters and weapons, design the gacha system, then manage launch and live updates.

**Current version: v0.8.8 — Repository cleanup.** The active application uses `index.html` and `src/`. The previous monthly simulation and its tests have been removed from the current tree; their history remains in Git.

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
- **Stage design:** approve predefined or custom approaches. Advanced scope increases development cost and workload.
- **Detailed roster:** create 4-star or 5-star characters and weapons with names, styles, concepts, complexity and optional features. Characters require defined elements, combat roles and weapon types; weapons require functions and weapon types, with no element. Editable packages inspired by Genshin Impact, Honkai: Star Rail and Wuthering Waves provide starting categories.
- **Gacha development:** configure currency, access, pull cost, rarity rates, hard pity, featured share and carryover. Complete the gacha production stages before moving to post-production.
- **Launch and live operation:** complete QA, choose marketing and schedule launch. Run banners, improve game aspects, commission seasonal events, story chapters and quality patches, and monitor revenue, audience size and reception.

The simulation currently manages one game. Roster items share a production queue, and staff are hired as role counts rather than individual employees.

## Saves

The game saves to browser `localStorage` under `gachaTycoon080`. The **Save data** dialog supports copying a backup, importing a save and resetting the game. Saves belong to the browser and site origin, so use the same host and port when returning to a local game.

The v0.8.x save key is preserved by this cleanup. Saves from the earlier monthly simulation are not migrated. If browser storage is unavailable, the game falls back to memory for the current page session; export a backup before closing it.

## Architecture

| File | Responsibility |
|---|---|
| `index.html` | Page shell, stylesheet reference and module entry point |
| `src/style.css` | Layout, styling, progress animations and reduced-motion rules |
| `src/main.js` | Startup, save loading and compatibility bindings for UI actions |
| `src/config.js` | Balance constants, stage definitions, presets and feature data |
| `src/state.js` | Shared runtime state, initial game state and seeded random helpers |
| `src/utils.js` | DOM lookup, formatting, escaping and small helpers |
| `src/development.js` | Staffing, investment, stage approval, production and launch rules |
| `src/roster.js` | Combat framework, roster design, commissioning and details |
| `src/gacha.js` | Gacha configuration, development summary and banner scheduling |
| `src/simulation.js` | Clock, weekly work, finances, reception and live updates |
| `src/storage.js` | Save/load, v0.8.x migration helpers and save dialog |
| `src/ui.js` | Screen rendering, modals, lifecycle indicators and progress display |
| `tests/reborn-modules.test.mjs` | Automated checks for the current game modules |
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

Gacha settings are saved, but the economy uses aggregate banner revenue rather than individual pulls. The configured 5-star rate and access model affect that revenue; pull cost, 4-star rate, pity, featured share and carryover do not yet drive a complete pull simulation. The banner rate control also needs to be aligned with the configured system rate.

See [ROADMAP.md](ROADMAP.md) for completed increments and remaining work, including deeper production choices, gacha simulation, staffing and multi-title management.
