# 🎮 Gacha Tycoon Reborn

![Version](https://img.shields.io/badge/version-v0.11.0-7658ed)
![Game status](https://img.shields.io/badge/game%20status-playable%20alpha-f59e0b)
![Platform](https://img.shields.io/badge/platform-web-2563eb)
![Stack](https://img.shields.io/badge/stack-HTML%20%7C%20CSS%20%7C%20JavaScript-5b7f6b)
[![JavaScript checks](https://github.com/thaykhangne-blip/game-company-sim/actions/workflows/js-syntax.yml/badge.svg?branch=main)](https://github.com/thaykhangne-blip/game-company-sim/actions/workflows/js-syntax.yml)

**A browser-based gacha game company simulator.** Create a studio, develop a game, commission characters and weapons, run banners, and manage your live-service business.

**Tags:** `management-sim` · `gacha` · `game-development` · `browser-game` · `vanilla-javascript`

## Game state

| | Current state |
|---|---|
| **Development** | Playable alpha · actively developed |
| **Application version** | **v0.11.0** |
| **Game mode** | Single-player; one studio managing one game |
| **Progression** | Pre-production → Production → Post-production → Live Operations |
| **Time** | Real-time simulation; weekly work, payroll, and studio operations |
| **Saves** | Browser-local autosave, previous-autosave recovery, manual export/import |
| **Technology** | HTML, CSS, native JavaScript modules; no build step |

The game's **release versions** (such as 1.4.0 or 2.0.0) are separate from the application's version (v0.11.0).

## Features

- **Build your studio:** recruit and train specialists, upgrade facilities, research systems, and consult an in-game Game advisor.
- **Develop a gacha RPG:** configure gameplay, story, art, audio, technology, economy, and sequential production stages.
- **Create a roster:** commission 4★/5★ characters and weapons, variants, and signature weapons; manage quality testing. Pre-launch auto-create fills missing categories; Live Operations charts released and upcoming roster counts in circles.
- **Launch and operate:** plan standard and limited banners, pass QA, package updates, choose version numbers, and schedule releases.
- **Events:** commission General and Flagship events in Development; calendar placement unlocks in Post-production after setting a launch date. In Live Operations, set an update release date before scheduling events or asking the advisor.
- **Live content:** commission repeatable Quality patches and Story chapters and new renewable feature projects (Map Expansion, boss encounters, dungeons, gear sets and more) from Features. Each recurring commission produces its own named production job and belongs to the current update. Schedule live events and run promotions.
- **Polish scope budget:** an update supports eight new features within its base Polish forecast; additional selected features cause a progressively larger integration/QA penalty, shown before saving the release package and on the Release Planner. All commissioned content also contributes to staffing workload: oversized schedules finish at the chosen release deadline but lose Polish instead of silently moving the date. The original release-week/Polish estimate stays visible for comparison.
- **Social timeline:** an X-style mixed feed displays the latest 30 official and player posts, including player comments and polls; category tags filter within the 30-post window. Studio posts require one click with game-aware generated captions (Hype, Teaser, Development diary, Character spotlight, Release announcement), award publicity and obey the three-day cooldown. Daily community activity updates while the Social screen is open.
- **Major-series planning gate:** every *new* 2.0 / 3.0+ release begins in a paused, pre-production Release Planner phase. Explicitly choose and approve targets for all seven mandatory checkpoints (features, Limited characters and weapons, cosmetics, flagship and small events, promotions) before commissioning. Targets are fixed commitments for that release; overambitious feature targets already reduce projected Polish. Existing in-progress major-version saves remain compatible.
- **Major-series completion handoff:** once commissioned work for a 2.0 / 3.0 series is finished but the promised content is still incomplete, the simulation pauses again and puts a red ! on the relevant Live tab and Release Planner readiness ring. Completing the missing work clears the pause; Release QA begins only when the committed requirements are met.
- **End-game Operations:** spend 55 RP after Events research to unlock seasonal boss, wave, theater, and ascent challenges. Each release can optionally commission a rotation with adjustable HP, scoring goals, affixes, squads, roster constraints and reward tiers. Predict player clear rates and feedback, with difficulty affecting long-term satisfaction. Skipped versions retain the current rotation.
- **In-game shop:** discount original Development packs after launch; create and edit new Live packs containing currency, upgrade items, bonus tickets, outfit vouchers, and released characters or weapons. Extras go to simulated players only when a pack is purchased.
- **Live-service sustainability:** profits no longer rise effortlessly from repeating a few releases. Growing audiences approach a reachable market ceiling, repeated shallow updates lose novelty, player acquisition and spending moderate as the game matures, and ongoing support/platform expenses increase with audience, shipped systems and years in service. Live Overview explains fatigue, saturation, revenue pressure and weekly service costs; Finance records the additional expenses separately. Meaningful updates and careful operating budgets remain rewarded.
- **Manage the business:** track funds, sales, player satisfaction, market competition, simulated social posts, reviews, and finance reports.

## Play locally

1. Clone or download this repository.
2. From the project folder, start a local web server:

   ```bash
   python3 -m http.server 8000
   ```

3. Open **http://localhost:8000** in a modern browser.

Serve the files over HTTP because the game uses JavaScript modules. There is **no build step** and no JavaScript package installation needed to play.

## Saves and recovery

Progress is stored in your **current browser and site origin**, not in GitHub or a cloud account. Use **Settings → Save data → Export backup** to keep an external copy before switching devices or clearing browser data.

The save-protection patch ([PR #100](https://github.com/thaykhangne-blip/game-company-sim/pull/100)) prevents unreadable saves from being silently overwritten, retains a previous autosave, and provides recovery options. It cannot recreate saves overwritten before the protection was introduced.

## Development and tests

The project uses vanilla HTML/CSS/JavaScript, Node.js's built-in test runner, and a Chromium browser smoke test.

```bash
npm test
npm run test:browser
```

Use **Node.js 22+** for the test commands; the browser test requires Chrome/Chromium. GitHub Actions runs syntax checks, regression tests, and browser smoke checks on pull requests to `main`.

## Roadmap

See **[ROADMAP.md](ROADMAP.md)** for the current state and upcoming work, and **[CHANGELOG.md](CHANGELOG.md)** for completed releases and maintenance.

**Current limitations:** The simulator manages one game per studio; its player wallets, competitors, reviews, and market data are fictional simulation models, not real-world services or individual player records.
