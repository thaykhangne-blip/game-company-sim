# Gacha Tycoon Reborn — SvelteKit + Svelte 5 + TypeScript Migration Plan

**Decision:** Keep the JavaScript game as the source of truth and progressively expose typed, testable interfaces. Hosting remains **GitHub Pages** through `adapter-static`. All work stays in a migration branch until verified.

## Status

- [x] Inventory repository tree and tests; identify model, UI, navigation, save and startup boundaries.
- [x] Document key runtime risks and acceptance gates in [MIGRATION_AUDIT.md](MIGRATION_AUDIT.md).
- [x] Create isolated migration branch `feat/sveltekit-migration` and draft PR.
- [ ] Verify the provisional SvelteKit bootstrap with real installation/build/Node/Chromium tests (dependency install is blocked in the current execution environment; CI results pending).
- [x] Add initial TypeScript configuration, typed browser bootstrap/contracts, GitHub Pages base path and gated Pages workflow (verification pending).
- [ ] Complete typed engine command/event adapter and verify the production Pages path and static build.
- [ ] Migrate every workspace UI with parity tests; preserve all previous features.
- [ ] Verify old saves, new saves, QA/release deadlines and production Pages output end-to-end.
- [ ] Publish separate preview, then merge/deploy only after required checks.

## Non-negotiable constraints

- Do not rewrite or mock game rules. Retain all production, QA, banners, gacha, wallets, marketing, market, HR, finance, Live Operations, events, research and progression logic.
- Preserve `gachaTycoon080`, IndexedDB `game-company-sim-saves` v1 and localStorage migration/recovery behavior unless separately backed up, tested and explicitly approved.
- Use `runtime.S` as the only canonical in-memory simulation state. No independent duplicate Svelte economy or release models.
- Preserve current layout, theme, nested scroll areas, navigation semantics, modal workflows and responsiveness during initial port.
- Keep all regression files. Do not claim passing tests without execution evidence. Document blockers, skipped checks and external hosting prerequisites.
- Make staging changes on the migration branch in reviewable commits; do not push directly to `main`.

## Phase 1 — Audit (current scope)

**Deliverables:** Whole-repository inventory, dependency boundaries, existing test catalog, risk register, save identifiers and ordered implementation plan. **Gate:** design approved internally by implementation checks; no unsupported claims of runtime verification. Refer to migration audit.

## Phase 2 — Framework foundation

1. Initialize SvelteKit 2 and Svelte 5 with `src/app.html`, `src/routes/+layout.svelte`, `src/routes/+page.svelte`, a stable legacy compatibility root, `svelte.config.js`, and `vite.config.js`.
2. Add TypeScript (`typescript`, `tsconfig.json`, `svelte-check`) with `allowJs` and gradual checking. Keep existing `*.js` imports operational.
3. Use `@sveltejs/adapter-static` and prerendered root. For GitHub Pages use `BASE_PATH=/game-company-sim`; check all asset links and reload paths. Add a static fallback only if necessary for routed deep links.
4. Keep original CSS unchanged and existing browser action binding in a client-only bootstrap; avoid SSR/browser global access.
5. Keep GitHub Actions on PR for install/build/typecheck/unit/browser tests before any deployment.
6. Verify SvelteKit SSR/prerender, startup, game creation, mobile layout, every top-level workspace and no console exceptions in both dev and production builds.

**Gate:** `npm run build`, `npm run check`, `npm test`, `npm run test:browser` and built-page smoke pass; no gameplay or save loss.

## Phase 3 — Typed engine and state adapter

1. Define TypeScript contracts for `GameState`, `Runtime`, `EngineCommand`, `EngineSnapshot`, `NavigationState`, `SaveSnapshot`; do not force `any` casts throughout engine.
2. Extract a thin engine facade: `start`, `pause`, `setSpeed`, `dispatch`, `subscribe`, `getState`, save/load/export/import. Forward calls to original functions.
3. Keep `tick` and `week` computation in model modules, never inside Svelte views; keep a **single** browser timer.
4. Replace direct simulation → rendering imports with typed notifications in small steps, while preserving ESM behavior and action order.
5. Add fixed-seed and real-clock parity checks: work rates, deadline extensions, QA gating, market outcomes, marketing decay, player economy, payroll, save checkpoints.

**Gate:** same outcomes as base branch for identical seeded actions; no double intervals, spurious save writes or stale UI reads.

## Phase 4 — UI component migration (incremental, one-owner-per-subtree)

Create reusable Svelte 5 components and keep CSS/semantic labels stable: `AppShell`, `GlobalNav`, `SubtabNav`, `StatusHUD`, `GameDialog`, `ProgressRing`, `ProgressBar`, `DataTable`, `Calendar`, `Notification`, `ConfirmDialog`.

Suggested order:
1. App shell/HUD/navigation and modals (most shared).
2. Dashboard/Overview, Development (production/QA), Economy/Gacha.
3. Organization (staff/recruitment/training), Finance and Market.
4. Roster/Banners/Events/Marketing/Social/Advisor interfaces.
5. Live Operations (Release Planner, Bug Fixing, Features, Roster, Improvements, Cosmetics, Events, End-game, Promotions, Marketing and Banners), including release QA and result dialogs.

For every workspace: inventory legacy actions, create typed adapter, migrate its DOM subtree, compare screenshots/mobile layouts, test click/keyboard flows, preserve active scroll and pending indicators. Delete only replaced UI code once equivalent behavior is verified; **never** delete model logic for convenience.

**Gate:** functional parity for all listed systems, including start/load/save/reset and release lifecycle.

## Phase 5 — Persistence, regression and browser verification

- Load saves created by the old app from localStorage and IndexedDB on the same origin; preserve current/previous/unreadable snapshots and existing recovery affordances.
- Exercise exports/imports, page reload, browser visibility/pagehide, reset, storage-denied/error cases, >5 MB week-136 saves and legacy schema migrations.
- Run all existing `node --test tests/*.test.mjs` suites, Chromium smoke suite, static-build smoke, keyboard and narrow-viewport flows.
- Compare seeded three-year economics, scheduled launches, release extensions, forced QA pauses, major/minor packages, gacha purchases and marketing hype.
- Track each test result with a workflow link/commit SHA; no unverified success statements.

**Gate:** zero unexplained regression failures and no unhandled browser errors.

## Phase 6 — GitHub Pages deploy/verification

1. Create `.github/workflows/deploy-pages.yml` using `actions/checkout`, `actions/setup-node`, `npm ci`, `npm run check`, `npm test`, `npm run build`, `actions/upload-pages-artifact`, `actions/deploy-pages`, appropriate `pages: write` / `id-token: write`, and `github-pages` environment.
2. Configure Actions-based Pages publishing for the repository; grant only workflow permissions needed. Use `BASE_PATH=/game-company-sim` (the repo subpath).
3. Preview without overwriting the active production Pages origin: isolated preview repository/site or verified temporary Pages-compatible host. Document origin-related save migration.
4. Verify rendered output at the Pages subpath (hashed assets, CSS, menus, game creation, saved session reload, IndexedDB, page refresh, no 404 or console errors).
5. Only then review/merge to main and enable the protected production deployment workflow.

**Gate:** fully playable static deployment, documented preview and reproducible CI run. Record preview URL and actual deployment evidence.

## Work order and merge policy

Each phase is a separate commit group. Phase 2's initial SvelteKit shell already exists as a **provisional** draft in PR #147, created before this expanded contract was supplied. It remains isolated and must be validated/revised (including TypeScript and Pages-specific setup) rather than treated as finished. Do not merge the PR or start destructive refactoring until phase gates are satisfied.

## Explicit limitations / unresolved external dependencies

- A repository browsing audit is **not** a runtime test run. Browser engine, build and deployment success remain unverified until CI or a reproducible local checkout runs.
- A static GitHub Pages deployment cannot provide server-side save synchronization. Existing browser-origin IndexedDB remains the source of truth.
- Publishing to the current Pages domain could overwrite a live game: never use it as an experimental preview.
- TypeScript is the target end-state, not yet present in the provisional foundation commit.
