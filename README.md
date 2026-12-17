# 🎮 Gacha Tycoon Reborn

![Version](https://img.shields.io/badge/version-v0.19.2-7658ed)
![Game status](https://img.shields.io/badge/game%20status-playable%20alpha-f59e0b)
![Platform](https://img.shields.io/badge/platform-web-2563eb)
![Stack](https://img.shields.io/badge/stack-HTML%20%7C%20CSS%20%7C%20JavaScript-5b7f6b)
[![JavaScript checks](https://github.com/thaykhangne-blip/game-company-sim/actions/workflows/js-syntax.yml/badge.svg?branch=main)](https://github.com/thaykhangne-blip/game-company-sim/actions/workflows/js-syntax.yml)

**A browser-based gacha game company simulator.** Create a studio, develop a game, commission characters and weapons, run banners, and manage your live-service business.

**Tags:** `management-sim` · `gacha` · `game-development` · `browser-game` · `vanilla-javascript`

## Game state

| | Current state |
|---|---|
| **Development** | Playable alpha · department automation in development |
| **Application version** | **v0.19.2** |
| **Game mode** | Single-player; one studio managing one game |
| **Progression** | Pre-production → Production → Post-production → Live Operations |
| **Time** | Real-time simulation; weekly work, payroll, and studio operations |
| **Saves** | Guest and account saves, automatic migration of older saves, .txt downloads and imports |
| **Technology** | HTML, CSS, native JavaScript modules; no build step |

The game's **release versions** (such as 1.4.0 or 2.0.0) are separate from the application's version (v0.19.2).

## Features

- **Launch-a-Game** uses the same subtabs as updates. Choose your world theme and RPG mechanics in **CEO Brief → Game concept**, select launch features in **Production → Features**, then return to **CEO Brief** for approval. Each category offers three choices. The number of features sets the base cost and workload. Technology options add to both. The CEO budget caps spending. The game charges the total once when production begins. **Release Planner** starts production and tracks readiness. Open **Features** for production stages, **Promotion** for Gacha and packs, and **Bug Fixing** for launch QA. Improvements, Cosmetics and End-game unlock after launch.

- **Two appearance modes (v0.19.2):** Settings → Appearance now offers **Light mode — Apple-inspired** with bright layered cards, clean system typography, accessible blue controls and subtle frosted menus, or **Dark mode — Current UI** preserving the existing navy Studio OS. This is a visual preference only; it applies immediately across CEO Office, Release Planner, Departments, Finance, Research, App Store, Timeline and Watch, persists in current browser saves, defaults safely to Dark for older saves and survives game reset. Motion accessibility settings continue to work in both appearances.
- **Studio OS interface refresh (v0.19.1):** A cohesive solid-surface dark management UI updates CEO Office, Release Planner, Departments, HR, Finance, Research and Banner Studio with coordinated typography, spacing, responsive layouts, accessible focus feedback, tables, cards, dialogs, inputs and navigation. Route changes, menus, disclosures and status charts use one restrained motion scale; routine simulation ticks do not replay view entrances. The saved **Reduce motion** setting and OS preference disable decorative animation globally. All game mechanics and save formats are unchanged.
- **CEO coordination and post-release reviews (v0.19.0):** New CEO Brief coordination panel forecasts shared Design/Art/Engineering/Community throughput, fatigue, deadline pressure and payroll runway using actual commissioned jobs or clearly labeled uncommissioned target estimates. Approved near-deadline work gains a larger share of the same weekly staff capacity, never additional capacity. Department-manager recommendations and CEO-controlled recovery/polish versus timely-delivery trade-offs feed the existing approval path without independently spending, pausing time or bypassing QA. CEO Office now shows frozen after-action release reviews with approved objectives versus delivered items, QA, polish, delays, satisfaction impact and management participation. Older saves display only documented outcomes, never invented prior CEO approvals.
- **Functional HR teams:** Larger specialist limits, alternating A/B duty and recovery weeks, paid internships, bounded outsourcing for eligible approved Live work and manager delegation permissions. HR staffing and studio payroll keep the existing save and Finance rules.

- **CEO, projects and Departments (v0.18.0):** CEO Office now includes company health, live game performance/charts/calendar after launch, **Create new update**, and executive approvals. Launch-a-Game and each live update keep their dedicated project tabs for production; active update tabs are titled by their actual version, e.g. **Update 2.4.0**, instead of Live Operations or a custom project name. The **Departments** menu includes R&D Lab (**Overview / Research**), HR (**Overview / Recruitment / Staff & Careers / Facilities / Wellbeing / Leave / Managers / Benefits / HR Cases**), Finance (**Overview / Finance Reports / Live Report / Analytics / Transactions / Annual reports**), plus new **Market Research** (rankings, releases, banners, trends) and **Social & Community** (Timeline, Watch, App Store, Metacritic). QA, Live Operations and Marketing continue to show read-only KPI overviews. The six simulated staffing departments and existing engine remain unchanged. Company Tools are removed from CEO Office; old links and saved routes now open the appropriate departmental subtab. HR → Managers uses a compact department table and opens appointments/permissions in a modal; Staff & Careers groups employees in department tables with career and training controls. HR managers retain one permission per row and use Manual / Assisted / Supervised / Autonomous modes; per-action and weekly spending thresholds are removed while real company affordability and CEO production gates remain.
- **Game technology** lives in **Production → Features → Graphics, sound & languages**. The starting game supports 720p, 30 FPS, stereo and English text. Plan up to 1080p and 60 FPS, ultrawide support, audio controls and separate translations and voice tracks before launch. Your choices affect the simulated game's production, reception and audience.
- **Research** opens after launch in **Departments → R&D Lab → Research**. Choose from 25 topics in four specializations. Unlock game technology in order for 15, 30 and 50 RP. Each tier makes more options available for future updates. Existing projects keep their original costs and workloads.


- **Build your studio:** recruit and train specialists, upgrade facilities, research systems, and consult an in-game Game advisor.
- **Develop a gacha RPG:** configure gameplay, story, art, audio, technology, economy, and sequential production stages.
- **Create a roster:** commission 4★/5★ characters and weapons, variants, and signature weapons; manage quality testing. Pre-launch auto-create fills missing categories; Live Operations charts released and upcoming roster counts in circles.
- **Launch results:** Game launch **1.0.0** now shows the same results screen as later updates, with opening players, satisfaction, game quality, starting roster, launch banners, marketing, research points, and first reviews.
- **Marketing and public hype:** Marketing is available in Development (Pre-production, Production, Post-production) and Live Operations. Campaigns build hype gradually during their production period, with a visible progress bar and days remaining. Choose activity types (community, trailers, creators/press, paid promotion, showcases) with costs and limited running windows. Official Social posts and marketing increase a shared 0–100 public hype score; it fades daily without promotion. Hype drives launch awareness, live player acquisition and modest paid demand but does not replace quality content. Active campaigns, results, and cooldowns persist in saves. The one-time launch marketing package is still chosen during Post-production.
- **Launch and operate:** plan standard and limited banners, pass QA, package updates, choose version numbers, and schedule releases. After launch, new Limited banners attract most funded gacha purchases while the permanent Standard pool steadily ages; without an available Limited/Weapon banner, Standard demand rebounds.
- **Banner reruns and player demand:** Live Operations lets you rerun previously featured Limited characters and weapons. Reruns too early or too late affect real player spending and satisfaction. Banner planning previews the impact; recent Social requests surface characters and weapons that players miss, with a direct **Consider rerun** option. The request indicator is informational and does not stop time.
- **Events:** commission General and Flagship events in Development; calendar placement unlocks in Post-production after setting a launch date. In Live Operations, set an update release date before scheduling events or asking the advisor.
- **Update features** use the same six categories as Launch-a-Game. In **Production → Features**, the In game list includes your named launch choices and permanent features from published releases. Add a basic feature you skipped or follow an upgrade path such as Boss encounters → Boss rematches → Boss rush. Advanced upgrades require both the previous release and the indicated research tier.
- **Planning an update** lets you select named features across categories and see the cost and work points before spending. Approving the CEO Brief starts those jobs and adds them to the release package. A Development manager can fill any remaining target with eligible choices that fit your game and budget. Without a manager, review production stages yourself. The Features ring shows draft selections and tracks progress by workload after approval.
- **Repeatable updates** include Quality patches under Game technology, Story chapters under Story and recurring projects such as new bosses and gear sets. Patches and chapters keep their separate research and production rules.
- **Live workflow guides:** Each Live Operations work tab displays a short three-step guide like Bug Fixing. Public hype also appears beside Satisfaction in the global status bar.
- **Release package handoff:** creating a Minor, Feature or Major update stops 1×/3× time until the appropriate work is included in **Edit package**. The Release Planner explains what is missing. Major 2.0/3.0+ versions must include **every planned requirement** before time runs; the planner lists missing amounts and shows `!`. Older saved updates use the same major-package rule. Once an update launches, a results screen shows Polish, player satisfaction, content, bugs fixed and research earned.
- **Polish scope budget:** a release begins with a frozen scheduling/staffing-based Polish baseline at creation. For 1.x feature-series versions (1.2.0, 1.3.0, etc.), selecting fewer than **three** packaged content items reduces Polish; **3–8** is the recommended range; packaging more than eight also lowers it. Counts and projected penalties recalculate in Edit package before saving. New feature counts above eight retain their progressive feature penalty, and oversized staffing schedules still lose Polish without moving a fixed release date. Hotfixes and 2.0/3.0 major-checklist versions use their own scope rules.
- **Studio Chat and CEO decisions:** a unified floating **Chat** button organizes Advisor (still its own channel), Employees, Press and Companies. Fictional requests and industry/office happenings appear every few in-game weeks, with different CEO responses affecting player satisfaction, temporary sales demand, company funds and sometimes an employee's skill. Unanswered decisions stop the simulation automatically and add **!** to Chat. Choose a response to see the dated outcome and manually resume time; conversations and event schedules survive saves.
- **Social timeline:** an X-style mixed feed displays the latest 30 official and player posts, including player comments and polls; category tags filter within the 30-post window. Studio posts require one click with game-aware generated captions (Hype, Teaser, Development diary, Character spotlight, Release announcement), award publicity and obey the three-day cooldown. Daily community activity updates while the Social screen is open.
- **Major-series planning gate:** every *new* 2.0 / 3.0+ release begins in a paused, pre-production Release Planner phase. Explicitly choose and approve targets for all seven mandatory checkpoints (features, Limited characters and weapons, cosmetics, flagship and small events, promotions) before commissioning. Targets are fixed commitments for that release; overambitious feature targets already reduce projected Polish. Existing in-progress major-version saves remain compatible.
- **Major-series completion:** After all planned content has been added to Edit package, production can run. Release QA still requires completed content; missing work is marked on Live subtabs and readiness rings.
- **End-game Operations:** spend 55 RP after Events research to unlock seasonal boss, wave, theater, and ascent challenges. Each release can optionally commission a rotation with adjustable HP, scoring goals, affixes, squads, roster constraints and reward tiers. Predict player clear rates and feedback, with difficulty affecting long-term satisfaction. Skipped versions retain the current rotation.
- **In-game shop:** discount original Development packs after launch; create and edit new Live packs containing currency, upgrade items, bonus tickets, outfit vouchers, and released characters or weapons. Extras go to simulated players only when a pack is purchased.
- **Bug fixing and deadlines:** Reported issues use the same Live Operations production speed as other work. Urgent bugs get higher engineering priority as release week approaches. Existing QA and automatic delay penalties still apply if a release is overloaded.
- **Simulation refinement:** Running too many marketing campaigns in 12 weeks reduces their impact. Heavy promotion of a poorly received game weakens paid demand and increases churn; successful high-quality launches keep marketing's benefits. Marketing-driven player discovery now faces the same audience saturation and competition limits as organic discovery. Repetitive free Social announcements also lose audience attention; varied updates and well-timed communication remain useful. **CEO Office → Studio check-in** now shows recent recorded profit, player movement, public hype, expense-only cash reserves and practical next steps. No free sales or changes to saved-game structures.
- **Live-service sustainability:** mature audience saturation, upkeep, and market competition prevent a few good releases from guaranteeing endless growth. **v0.11.4** measures release fatigue from the last 24 in-game weeks rather than all releases ever shipped; regular high-quality updates remain sustainable, while recurring shallow patches cannot indefinitely reset the six-week satisfaction grace. A substantial update (at least three distinct content items, or a legacy feature/story chapter release) earns the full grace; minor hotfixes still publish and briefly reduce staleness. Shop value, affordable packs, short-term promotion appeal and excessive discounting affect future player spending. Live Overview and Finance Analytics explain the drivers. A fictional **22% blended digital distribution/payment-processing fee** is booked once per week against actual gross game sales and paid gacha purchases; it is **not a real platform contract**, does not reduce reported gross sales, and never retroactively charges unknown historical income. Meaningful content and responsible costs are rewarded.
- **Advanced Live Analytics:** Finance → Analytics compares each published version’s modeled daily audience survival, average satisfaction, average daily revenue and audience growth. See weighted daily player engagement/purchases, earned-versus-paid pull equivalents, and banner paid sales versus their recorded setup fee. Model-driven explanations call out content fatigue, audience saturation and unresolved bugs. Tracking started with v0.11.3 for existing saves; older days and missing banner setup fees are never reconstructed. Daily survival is **not** a real-player returning-cohort measure, and banner contribution excludes content development, marketing, payroll and other indirect costs.
- **Manage the business:** track funds, sales, player satisfaction, market competition, simulated social posts, reviews, and finance reports.

## Game technology tiers

Live updates use the same feature catalog as launch. Unlock the Feature laboratory to commission new features. Research each technology tier once in the lab or from a live feature plan. Pick the specific upgrades to produce, then approve the CEO Brief. Each package counts once in the Features ring. Upgrading an existing resolution, frame rate or speaker mix costs only the difference from the shipped setting.

| Tier | RP | New options | Live feature upgrades |
|---|---:|---|---|
| I | 15 | 1440p, 90 FPS, HDR, AMD FSR, 5.1 surround, localized lip sync | Adaptive battle music, support notifications |
| II | 30 | 4K, 120 FPS, NVIDIA DLSS Super Resolution, NVIDIA Reflex, Intel XeSS, 7.1 surround, dialogue enhancement | Boss rush, alternate scenes, cinematic finishers, boss themes |
| III | 50 | 144 and 240 FPS, DLSS Frame Generation, ray-traced reflections, spatial headphone audio | Duo finishers, adaptive resolution |

DLSS Frame Generation needs DLSS Super Resolution in the game or in the same update. Translations and dubs can ship independently. Over the game's lifetime, technology can add up to 4 satisfaction points and localization can expand audience reach by up to 15%. Only published changes count.

## Play locally

1. Clone or download this repository.
2. From the project folder, start a local web server:

   ```bash
   python3 -m http.server 8000
   ```

3. Open **http://localhost:8000** in a modern browser.

Serve the files over HTTP because the game uses JavaScript modules. There is **no build step** and no JavaScript package installation needed to play.

## Saves and recovery

**Settings → Save data → Save now** saves your current game and downloads a timestamped `.txt` file. Autosaves never download files. Signed-in players save to their account. Guest saves stay in the current browser and site origin, so keep a file before clearing browser data or switching devices.

**Import** opens a file picker. Choose a `.txt` save from the game. Older JSON backups saved as UTF-8 text files work if they pass validation and migration. An incompatible file leaves your game unchanged. Confirm before replacing account progress. A successful import pauses the game.

Guest saves use IndexedDB with a previous autosave. The first launch copies older localStorage saves without modifying the originals. The save key remains `gachaTycoon080`. If the current save is unreadable, a valid previous autosave opens read-only until you confirm restoration.

Open **Recovery** under Save data to download available recovery files or restore the previous autosave. An import archives your previous browser save. If storage cannot safely preserve it, the previous game stays active. Use **Save now** before a reset to keep a copy of your progress.

## Development and tests

The project uses vanilla HTML/CSS/JavaScript, Node.js's built-in test runner, and a Chromium browser smoke test.

```bash
npm test
npm run test:browser
```

Use **Node.js 22+** for the test commands; the browser test requires Chrome/Chromium. GitHub Actions runs syntax checks, regression tests, and browser smoke checks on pull requests to `main`.

## In-game writing style

Keep instructions short and player-focused: **what to do**, **where to do it**, and **what changes**. Show important limits, costs and consequences, but skip internal simulation jargon and repeated rules. Use clear labels such as "Choose content" instead of "Approve checkpoints". Reserve detailed figures for optional reports.

## Core-simulation testing

The multi-year strategy suite now compares balanced updates, shallow updates, no updates, excess hiring, overpriced packs, steady marketing, expensive always-on campaigns and heavy advertising of a low-quality game. Tests check real wallet-funded receipts, cash outlays, player churn, marketing fatigue, Finance reporting and save compatibility. Simulated campaigns in the test harness are already completed releases; real production, QA, time-pause and deadline gates are tested separately.

The [simulation balance audit](SIMULATION_BALANCE.md) records three-year strategy results, the v0.13.0 changes and remaining limitations.

## Marketing inspiration

The fictional marketing activities draw on real game promotion: [Genshin Impact pre-registration rewards](https://genshin.hoyoverse.com/m/en/news/detail/5552), its [version gameplay trailer](https://genshin.hoyoverse.com/en/news/detail/5775) and [developer-hosted special programs](https://genshin.hoyoverse.com/en/news/detail/159031), and [Wuthering Waves creative community activities](https://wutheringwaves.kurogames.com/m/en/main/news). Campaign costs, hype scores and effects are designed for the simulator, not real advertising performance.

## Roadmap

See **[ROADMAP.md](ROADMAP.md)** for the current state and upcoming work, and **[CHANGELOG.md](CHANGELOG.md)** for completed releases and maintenance.

**Current limitations:** The simulator manages one game per studio; its player wallets, competitors, reviews, and market data are fictional simulation models, not real-world services or individual player records.
