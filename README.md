# 🎮 Gacha Tycoon Reborn

![Version](https://img.shields.io/badge/version-v0.10.2-7658ed)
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
| **Application version** | **v0.10.2** |
| **Game mode** | Single-player; one studio managing one game |
| **Progression** | Pre-production → Production → Post-production → Live Operations |
| **Time** | Real-time simulation; weekly work, payroll, and studio operations |
| **Saves** | Browser-local autosave, previous-autosave recovery, manual export/import |
| **Technology** | HTML, CSS, native JavaScript modules; no build step |

The game's **release versions** (such as 1.4.0 or 2.0.0) are separate from the application's version (v0.10.2).

## Features

- **Build your studio:** recruit and train specialists, upgrade facilities, research systems, and consult an in-game Game advisor.
- **Develop a gacha RPG:** configure gameplay, story, art, audio, technology, economy, and sequential production stages.
- **Create a roster:** commission 4★/5★ characters and weapons, variants, and signature weapons; manage quality testing. Pre-launch auto-create helps fill missing roles, elements and weapons.
- **Launch and operate:** plan standard and limited banners, pass QA, package updates, choose version numbers, and schedule releases.
- **Events:** plan General and Flagship events in Development for your initial launch, then use the same calendar and advisor in Live Operations for later versions.
- **Live content:** develop features from grouped catalogs, schedule live events on a calendar, and run promotional offers.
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
