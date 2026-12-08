# Gacha Tycoon Reborn — Roadmap

**Project state:** Playable alpha · active development  
**Application version:** **v0.10.2**  
**Latest feature update:** [PR #103 — Development launch events](https://github.com/thaykhangne-blip/game-company-sim/pull/103)  
**Scope:** One studio operating one gacha game. In-game release versions are separate from the application's version.

This document tracks the **current state and future work**, not a user’s individual save progress. For gameplay and setup, see the [README](README.md). For completed version-by-version details, see the [CHANGELOG](CHANGELOG.md).

## Current implementation

| System | State | What is available now |
|---|---|---|
| Studio and HR | Shipped | Recruitment, skills, training, advisors, facilities and payroll |
| Development | Shipped | Six production aspects, Economy/Gacha, unified rarity-grouped roster commissions, automatic prelaunch Standard heroes/weapons, sequential work and QA |
| Launch | Shipped | Roster minimums, required Standard banner, launch QA, marketing, plus optional General/Flagship events scheduled for launch |
| Live Operations | Shipped | Release Planner, features, roster, improvements, cosmetics, events, promotions and banners |
| Release management | Shipped | Named hotfix/major updates, version jumps, release QA and automatic/manual publication |
| Live engagement | Shipped | 26 grouped feature choices, General/Flagship event calendar and time-limited promotions |
| Finance, Market and Social | Shipped | Revenue charts, player economy, fictional competitors, simulated reviews and social feed |
| Save protection | Shipped (maintenance) | Local save validation, previous-autosave backup, recovery/export controls; [#100](https://github.com/thaykhangne-blip/game-company-sim/pull/100) |
| Multiple titles per studio | **Not implemented** | Remains a target for a future v1.0 milestone |

**Development subtabs:** Overview · Gameplay · Story · Art · Audio · Technology · Community · Economy · Roster · **Events** · Banners · QA & Polish · Updates. The Development Events tab shares the live calendar and event formats but commissions activities for the original launch rather than the next update version.

**Current Live Operations subtabs:** Overview · Release Planner · Features · Roster · Improvements · Cosmetics · Events · Promotion · Banners. **Release QA is inside Release Planner**; its readiness circle and pending indicator link there.

## Next development priorities

These are **planned**, not implemented. Version numbers and delivery dates are not committed until a milestone is scoped.

| Priority | Status | Milestone | Goals / completion criteria |
|---|---|---|---|
| **P0** | Planned | **Save reliability and recovery audit** | Stress-test old-version migrations and invalid/partial saves; verify primary/backup protection, no silent resets, explicit restore behavior and complete browser import/export journeys |
| **P1** | Planned | **Advanced live analytics** | Version-over-version retention, satisfaction and revenue changes; earned/paid pull funnels, banner profitability, and clearer explanations of player-response trends |
| **P1** | Planned | **Long-horizon balance and QA** | Multi-year production, payroll, player churn, promotion pricing and release pacing; reliable simulation at varied speeds and with imperfect studio decisions |
| **P2** | Planned | **UI, accessibility and architecture** | Responsive calendar and table polish, keyboard navigation, additional browser/device coverage, reduced-motion checks and replacing remaining inline event handlers |
| **Future v1.0** | Planned | **Multi-title studio management** | Multiple simultaneous games sharing staff, budgets, facilities and studio-level competitive positioning |

The previously proposed **v0.9.15 analytics** and **v0.9.16 reliability** ideas remain unfinished; they are tracked above without obsolete version assignments.

## Recently completed

| Release / change | Status | Delivered |
|---|---|---|
| [v0.10.2 — PR #103](https://github.com/thaykhangne-blip/game-company-sim/pull/103) | Done | Development → Events uses the same Flagship/General presets, draggable calendar, advisor scheduling and QA-managed production as Live Operations. Launch events follow initial game launch dates, remain visible if unfinished after launch, and do not bypass live version/research requirements. |
| [v0.10.1 — PR #102](https://github.com/thaykhangne-blip/game-company-sim/pull/102) | Done | Shared roster studio in pre-launch and Live Operations; distinct 4★/5★ cards, one-click Standard auto-creation using least-covered role/element/weapon categories, and named missing-category lists. No production, QA, or save-schema shortcuts. |
| [v0.10.0 — PR #99](https://github.com/thaykhangne-blip/game-company-sim/pull/99) | Done | Features in six grouped tables; one Flagship event per version and General events; draggable/advisor-scheduled event calendar; Promotion subtab with real shop-offer effects |
| [PR #100](https://github.com/thaykhangne-blip/game-company-sim/pull/100) | Done | Unreadable save protection, previous-autosave snapshots, recovery notice and safe export/restore controls |
| [PR #98](https://github.com/thaykhangne-blip/game-company-sim/pull/98) | Done | Recover cosmetics stuck at 100% awaiting a final production QA test without bypassing quality rules |
| [PR #97](https://github.com/thaykhangne-blip/game-company-sim/pull/97) | Done | Choose a next feature version (e.g. 1.5.0) or next major-generation version (e.g. 2.0.0) |
| [PRs #93–96](https://github.com/thaykhangne-blip/game-company-sim/pulls?q=is%3Apr+is%3Amerged) | Done | One-time stage configuration, consolidated release QA, slower post-update satisfaction decay, and a six-column readiness layout |

The complete archive of v0.8.x–v0.10.0 increments, including earlier changes that may have since been superseded, is in **[CHANGELOG.md](CHANGELOG.md)**.

## Next-release checklist

### Save safety and stability

- [x] Keep the `gachaTycoon080` save key through v0.10.0.
- [x] Avoid overwriting unreadable browser saves; retain a previous-autosave snapshot for recovery.
- [x] Preserve manual backup export/import and require confirmation for destructive resets.
- [ ] Expand automatic tests for older saves, corrupted/partial objects, quotas, backup failure and multi-reload continuity.
- [ ] Verify migration and recovery manually in more browser environments and across longer games.

### Game systems

- [x] Implement stage approvals, role-based production, QA repairs and launch requirements.
- [x] Share roster creation controls across pre-launch and Live Operations; allow balanced one-click Standard prelaunch commissions that prioritize missing category coverage and preserve normal development fees and QA.
- [x] Support release-planned content, version selection, QA and scheduled automatic publication.
- [x] Introduce Flagship/General event scheduling and live shop promotions.
- [x] Make the event calendar available in Development during initial game production; keep one launch flagship, advisor scheduling, delayed-launch behavior and normal QA.
- [ ] Expand the depth of live audience analytics beyond existing sales, reviews and rival market-share charts.
- [ ] Rebalance complex development, gacha, promotional and staffing choices against long-term retention.

### UX and architecture

- [x] Keep main content scrolling independent of navigation; preserve sticky subtabs and responsive layouts.
- [x] Provide Chromium browser smoke checks and Node regression tests through GitHub Actions.
- [ ] Extend full keyboard/accessibility testing, supported mobile widths and complete release-to-release browser journeys.
- [ ] Reduce tightly coupled modules and legacy inline `onclick` compatibility code.

### Long-term studio growth

- [ ] Expand from one live game to multiple titles, with shared staff, facilities, budgets and simultaneous release schedules.

## Definition of done

A milestone is complete only after its behavior is implemented, previous saves and gameplay flows are considered, and relevant checks pass. Each pull request should document **what changed**, **what was tested** (Node tests versus Chromium), **save impact**, and **known limitations**. Merge accepted increments into `main`, then update the README, roadmap and changelog as appropriate.

## Current limits

The game is a **management simulation**, not a playable RPG. Player purchases are modeled through representative simulated wallets; competitors, market-share estimates, social posts and reviews are fictional. Saves live in the current browser/site origin without cloud sync. The prior monthly-simulation prototype's save files are not supported by the current migration system.
