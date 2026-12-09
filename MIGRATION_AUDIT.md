# SvelteKit Migration — Repository Audit

**Audit date:** 2026-12-09  
**Base:** `main` at `d67ec54c9877ee698b80b8a0be5a925982c77d80` (v0.12.1).  
**Target:** SvelteKit 2, Svelte 5, TypeScript introduced incrementally, `@sveltejs/adapter-static`, GitHub Pages.  
**Status:** Static inventory and entrypoint/dependency-boundary audit complete; runtime verification and per-module behavioral checks remain pending. No claim of test passes in the migration branch.

## Inventory

The base branch contains 257 tracked files (excluding directories), **120** `src/*.js` modules (approximately 1.45 MB), **11** stylesheets (approximately 205 KB), **115** `tests/*.test.mjs` test files (approximately 1.1 MB), plus the Chromium smoke suite `tests/browser-smoke.mjs`. Existing CI is `.github/workflows/js-syntax.yml`; it uses Node 22, syntax checks, regression tests and a Chromium smoke run. There is no Pages deployment workflow on `main`.

The current application is a single page served from `index.html`, with direct stylesheet links and `src/main.js` as the browser entry. The existing `package.json` defines a Node test runner, not a bundler. All gameplay workspaces are rendered through JavaScript modules, while the domain logic already lives across many distinct modules.

### Dependency and ownership map

| Layer | Primary files | Responsibilities | Migration strategy |
| --- | --- | --- | --- |
| Browser entry / actions | `src/main.js` | Registers `window.*` callbacks used by inline handlers; starts save loading, navigation and initial render | Client-only compatibility adapter first; replace inline actions with component handlers later |
| Runtime state | `src/state.js`, `src/config.js` | `runtime.S`, RNG, game lifecycle, configuration | Keep a **single authoritative state instance**; add typed public contracts and a subscription/notification bridge without copying simulation state |
| Clock / orchestrator | `src/simulation.js` | `tick()`, `week()`, production progression, daily economy/social/market updates, QA scheduling, autosave, time speed and mandatory pauses | Preserve ordering and cadence; ultimately extract timer orchestration from DOM effects without changing `tick` semantics |
| Domain models | `src/development.js`, `src/design.js`, `src/quality.js`, `src/roster-production.js`, `src/roster.js`, `src/gacha-pulls.js`, `src/player-economy.js`, `src/finance-model.js`, `src/market-model.js`, `src/studio-staff.js`, `src/marketing-activities.js`, `src/release-planning.js`, `src/releases.js`, `src/live-pressure.js`, `src/social-model.js`, `src/banners.js`, `src/live-event-calendar.js` | Business mechanics, game economics, inventory, production queues, deadlines, QA, outcomes | Carry over unchanged first; introduce tests/types around interfaces; do not duplicate logic in Svelte |
| Persistence | `src/storage.js`, `src/indexeddb-save-store.js`, `src/save-codec.js`, `src/settings.js` | Loading, validation/migrations, IndexedDB transactional snapshots, legacy localStorage recovery, export/import/reset | Preserve save ID, DB schema and migrations. Avoid migrating saves in component lifecycle independently |
| Navigation | `src/navigation.js` | Top-level and subtab destinations, legacy aliases, stored `ui` navigation state, pending decisions | Move view layer first, retain model's route IDs and normalization behavior |
| Rendering | `src/ui.js`, `src/live-ui.js`, `src/*-ui.js`, `src/*-view.js` | Imperative `innerHTML`, dialogs, workspaces, status HUD, inline action calls | Svelte component extraction in slices; keep interoperability until all referenced actions move |
| Styles | `src/style.css`, `src/workspace.css`, `src/design.css`, 8 other CSS files | Dark theme, gold headings, responsive layout, sticky/inner scrolling, motion | Import globally unchanged first; gradually scope only after visual parity |
| Tests | `tests/*.test.mjs`, `tests/browser-smoke.mjs` | Economic invariants, workflows, saves, navigation, Chromium interactions | Retain all Node tests; adapt browser server only; add TS checks and Pages path tests |

### Critical dependencies and coupling

1. **Simulation↔UI cycle:** `src/simulation.js` imports `R`, `hud`, and `modal` from `src/ui.js`; `src/ui.js` imports `news` from simulation. This cycle currently works as ESM but must not be replicated via Svelte component imports. Introduce a view-event bridge after baseline tests exist.
2. **Saved runtime state:** `runtime.S` in `src/state.js` is mutable, used throughout model files, and serialized as JSON. Svelte reactive state should reflect a single engine-owned object rather than cloning state into independent stores. Notify after ticks, game actions and save loads.
3. **Clock and pause contract:** `setSpeed` uses `setInterval(tick, C.tick[speed])`; `tick` checks hidden document, modal, game-over and `pendingDecision`, advances daily market/social/marketing and weekly work, then processes release and QA outcomes. Keep advancement order and existing pause gates identical.
4. **Global handler dependency:** `src/main.js` exposes many commands on `window`; generated buttons use inline `onclick`. Removing any handler or changing its arguments can silently break a whole subsystem. Maintain an action inventory when converting views.
5. **DOM lifecycle:** `R()` in `src/ui.js` updates `#main` and navigation via `innerHTML` while preserving scroll positions, details, focus and animation progress. Svelte must initially own only stable host elements; it must not concurrently own legacy-rendered children.
6. **Startup timing:** `src/main.js` uses top-level `await startupLoad()`, then `init()` only if no stored game exists. Import it **only in the browser after Svelte mount**. SSR must not evaluate browser-side modules.
7. **Storage safety:** `src/storage.js` retains the `gachaTycoon080` key for old localStorage saves. IndexedDB `game-company-sim-saves`, version 1, store `snapshots` with `current`, `previous`, `unreadable`. Preserve transactional backup/recovery guarantees and original localStorage bytes on successful migration.
8. **Local origin and GitHub Pages:** Browser storage belongs to the URL origin, not the Git repository or path. A deployment on `https://<account>.github.io/game-company-sim/` can retain existing Pages-origin IndexedDB if the host stays unchanged; switching hosts or local ports will **not** automatically import a prior save. Export/import is mandatory when moving origins.
9. **Build/path assumptions:** Current Chromium smoke tests load `/src/*.js` using browser imports, which Vite dev can serve. A built Pages deployment emits hashed modules instead; add a production-preview smoke and a subpath check rather than assuming dev-only success proves deployment.
10. **Large-save protection:** Existing week-136 tests cover saves exceeding 5 MB. All format-changing work must be gated on repeated load/autosave/reload/backup recovery and browser-quota fault tests.

## Risks and mitigations

| Risk | Severity | Mitigation / exit condition |
| --- | --- | --- |
| Corruption or loss of existing IndexedDB snapshots | Critical | No database/version/key changes; real-browser export/import and fault-injection tests before release |
| Broken inline handlers during UI rewrite | High | Keep globals until migrated; inspect every affected view's click flows in Chromium |
| Changed simulation clock, deterministic economy or QA gating | Critical | Preserve core model and tick order; run all Node regression/scenario tests and a three-year parity run |
| Svelte SSR crashes from `document`/`window` imports | High | Client-only bootstrap initially; isolate browser services; use static prerender and build tests |
| Svelte/legacy DOM ownership conflict | High | Stable DOM hosts, one owner per subtree, migrate one screen at a time |
| GitHub Pages subpath asset 404s | High | SvelteKit `paths.base` for `/game-company-sim`, built-site smoke under the same prefix |
| Accidental production deployment during migration | High | Draft PR, no push to `main`; preview separate from live Pages environment |
| TypeScript conversion affecting runtime semantics | Medium | `allowJs` first, `checkJs`/declarations, then convert files with the same tests |
| Regression test harness tied to raw `index.html` | High | Switch browser smoke to dev server, add static-preview smoke, retain all behavior assertions |
| Lack of clean app/engine boundary | High | Define engine adapter interface and typed view models; do not move business rules into components |

## Audit conclusion

The existing modular design supports an incremental **strangler migration**: mount the original game under the SvelteKit shell, validate exact behavioral parity, introduce a TypeScript engine contract, then replace the UI area by area. The foundation present on `feat/sveltekit-migration` is **provisional and unverified**, not a completed Svelte/TypeScript port. Its initial JavaScript compatibility shell should not be merged until the build, current functionality, save safety and Pages-hosting gates pass.

See [MIGRATION_PLAN.md](MIGRATION_PLAN.md) for implementation stages and acceptance gates.
