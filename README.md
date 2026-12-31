# Sightline — opponent-first VALORANT scout desk

Sightline turns GRID's open VALORANT event feed into a scouting workspace for Cloud9's VCT Americas 2025 season. It opens on the opponent, not on a research essay: pick a team, map and side, read one graded priority, inspect where that opponent casts utility, check their recorded Operator/Odin engagements, and send the rounds worth watching to a review queue that exports as Markdown.

Built for the **Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026**, Category 1 (VALORANT / Game Changers).

**Current 2:40 walkthrough (six-view rebuild):** https://zyf2492313716-cloud.github.io/sightline/watch.html — plays inline; the file is also a [release asset](https://github.com/zyf2492313716-cloud/sightline/releases/download/v7-demo/sightline-scouting-desk-v7.mp4). The older 90-second finding-first cut remains on YouTube at https://youtu.be/kZsPbIfhIMM and is labelled as pre-rebuild on Devpost.

![Sightline opponent scout — NRG on Lotus attack](docs/screenshots/opponent-scout.png)

## What a coach gets in the first minute

The default view is **NRG on Lotus, attack**, with the priority read already loaded:

> **NRG plant Lotus in 27 of 30 attack rounds.** 27/30 (90.0%) vs 76/104 (73.1%) map-matched across other opponents on Lotus, +16.9 points, three series, grade B. Open the 30 rounds or add them to the review queue.

Around that read the same screen carries the plant heatmap with sample size and hottest cluster, attack win rate, post-plant conversion, first-blood rate, plant tempo and a short "what the tape says" panel. The point is to answer "what do we prepare for" before a coach opens a VOD.

Six views share one URL state and one visual language:

| View | What it answers | Honest limit on the screen |
|---|---|---|
| **Opponent scout** | Plant/first-blood/death/utility heatmaps, tempo, conversion, player table, one graded priority per slice | Grades and sample counts are shown with every read; no grade A exists in this observational scan |
| **Utility map** | Where an opponent's agent casts each ability, by map, side, agent, ability, time bucket and map cell | Marks are the **caster's position at activation**, not the deployed object's landing point |
| **Weapon engagements** | Recorded Operator/Odin kills and damage by opponent, map, side, player, agent and round | The feed has no buy-phase inventory; rates are observed engagements over all eligible rounds, not purchases or holds |
| **Review queue** | Rounds collected from utility, weapon, self-scout and brief views; grouped by opponent/map/side; Markdown export | Deduplicated by round id while keeping every reason and filter that matched; limits travel with the export |
| **Self scout** | Cloud9's Lotus B post-plant finding and the 10 lost even-player B rounds as a review target | Exploratory; cluster bootstrap crosses zero after standardisation; not causal |
| **Methods** | Coordinate and denominator rules, evidence grades, findings scan coverage, holdout backtest links | States what the feed cannot support |

## Utility map

`pipeline/tactics.py` joins GRID's ability supplements to rounds by game and timestamp. It parses **33,144 casts** into **1,628 utility slices** across team, map, side, agent and ability for **965 rounds** and **10 maps** in the 19 Cloud9 series.

- Default preference is placeable utility (Trapwire, Alarm Bot, Nanoswarm, Turret, Shear, Razorvine, Trademark, Boom Bot, Cyber Cage), then recon, smokes, flashes, stall and other.
- Filters: opponent, map, side, agent, ability and time bucket (before barrier, 0–30s, 30–60s, 60s+). Clicking any bin on the map narrows the round list to that cell.
- Counts: total casts, rounds with at least one cast, **eligible rounds** (rounds where that agent was on the roster for that team/map/side), series, player breakdown, ability leaderboard and a round-level event list.
- Repeated casts in a round increase the cast count but count **once** toward round frequency. The round percentage denominator is eligible agent-rounds, not all team rounds.
- Coordinates are the caster's world position at activation, transformed with Riot's published per-map transform and binned to 36 × 36. The screen says **cast origins, not landing points** because the feed does not contain the deployed object's position.
- 158 supplement rows were skipped for missing timestamp, game, round, player or usable coordinate; they are not redistributed.

Method and limits: [docs/tactics.md](docs/tactics.md).

![Sightline utility map — cast origins](docs/screenshots/utility-map.png)

## Weapon engagements

The view is named **Weapon engagements**, not a purchase tracker. It reads recorded Operator and Odin kills from `player-killed-player` and damage from `player-damaged-player` across **44 team-map-side slices**. It reports:

- observed kills, kill rounds, damage events, damage rounds, observed engagement rounds, eligible rounds, series, opening kills and a player/agent table with average event time;
- event locations binned to 36 × 36, a per-round kill timeline and the contributing rounds with add-to-review buttons.

`rounds` is the union of kill rounds and damage rounds, so a kill and its damage in the same round count once. Every rate divides by **all eligible rounds on that team, map and side**, not by rounds where the weapon was held. The feed has no buy-phase inventory, so zero observed engagements never means "zero purchases". In the sample there are 118 recorded Operator kills and 36 recorded Odin kills; for example, NRG's Lotus attack Odin row shows 11 kills in 5 kill rounds and 7 observed engagement rounds out of 30 eligible attack rounds, all by brawk on Vyse.

![Sightline weapon engagements — observed Operator engagements](docs/screenshots/weapon-usage.png)

## Opponent brief and review queue

The findings engine (`pipeline/opponent_findings.py`) scans 190 team-map-metric comparisons across 38 opponent-map samples and applies the same sample floors to the observed sample and its map-matched comparator (other opponents on the same map and side/metric). 17 comparisons pass; 5 samples yield an eligible row; nothing reaches grade A because the scan has no held-out or pre-registered test and no multiplicity correction. The featured row is NRG Lotus attack plant rate (27/30 vs 76/104, +16.9 points, grade B). The next rows are MIBR Lotus attack win rate (6/22, −30.8 points, C), MIBR Lotus attack plant rate (12/22, −26.7, C), MIBR Pearl attack win rate (15/24, +20.8, C) and one monitor-only Evil Geniuses Fracture retake row (5/8, grade D, not counted as eligible).

Every utility slice, weapon slice and scout brief can add its rounds to the review queue. The queue deduplicates by round id, merges every reason and filter that matched, groups rounds by team/map/side, survives reload in `localStorage`, and exports Markdown with coverage, date range, series counts, filters and the limits above. **Copy share link** packs the queued rounds into the URL itself (`#view=review&queue=...`), so a second analyst can open the same queue in a fresh browser without an account or server. The self-scout view adds the 10 lost even-player Lotus B rounds from the exploratory finding; a real downloaded export is in [`docs/examples/sightline-review-queue.md`](docs/examples/sightline-review-queue.md).

![Sightline review queue grouped by opponent, map and side](docs/screenshots/review-queue-workflow.png)

## Self scout and methods

The self-scout finding is still available, below the opponent workflow instead of in front of it. Cloud9 converted 10 of 24 Lotus B post-plants (41.7%) versus 61 of 91 on A + C (67.0%). At the plant, B reached a man advantage less often (5/24 vs 44/91); direct standardisation narrows the raw 25.4-point gap to 12.7 points, and the series-cluster bootstrap interval for the standardised gap crosses zero. The even-player cell (4/14 vs 15/23) is presented as a review target with 10 lost rounds and a testable hypothesis, not a causal claim. Full numbers and checks live in [docs/validation.md](docs/validation.md) and `web/data/site_conversion.json`.

The Methods view explains the coordinate rules, denominator rules, evidence grades, scan coverage and holdout check. The chronological holdout only supports attack plant rate: MAE 10.6 vs 14.8 points, paired cluster bootstrap difference −4.2 points (95% CI −5.8 to −2.8); attack win rate and defense did not clear the baseline.

## Data and methodology

- **Source:** `cloud9esports/stl-hackathon-2026-grid-starter` (GRID open data from the hackathon). Cloud9's 19 series in `val/series.csv` were filtered to Cloud9 matches: 965 rounds across ten maps.
- **Raw data stays out of the repo.** `web/data/scout.json` holds aggregate counts and 36 × 36 bins; `web/data/tactics.json` holds aggregate utility/weapon slices and round-level event summaries (~8.2 MB, ~0.54 MB gzipped). Raw events and supplements are never committed.
- **Coordinates:** `u = world_y * xMultiplier + xScalarToAdd`, `v = world_x * yMultiplier + yScalarToAdd` from `valorant-api.com` map metadata, then binned to 36 × 36. All 677 plant positions were overlaid on the ten radar images in `docs/validation.md`; Fracture has a separate mirror check.
- **Timing:** seconds after `round-ended-freezetime` (barrier drop, after the buy phase). Negative times appear in a small number of supplement rows and are labelled "before barrier" rather than clipped.
- **Ability groups:** placeable, recon, smokes, flashes, stall, other. Ability ids come from GRID; labels are mapped in `pipeline/tactics.py`.
- **Weapons:** Operator and Odin only, from recorded kills and damage. No inventory or purchase inference.
- **Radars and data:** Riot public VALORANT map art via `valorant-api.com`; event data from GRID via the Cloud9 starter repository.

## Run it locally

```bash
# 1. scout desk aggregates (needs zstandard, Pillow)
python3 pipeline/build_scout.py

# 2. Lotus site finding, replay audit, bootstrap and sensitivity checks
STL_DATA_DIR=../grid-data python3 pipeline/site_conversion.py

# 3. chronological holdout backtest
STL_DATA_DIR=../grid-data python3 pipeline/backtest.py

# 4. opponent brief scan
STL_DATA_DIR=../grid-data python3 pipeline/opponent_findings.py

# 5. utility cast-origin and weapon-engagement slices
STL_DATA_DIR=../grid-data python3 pipeline/tactics.py

# 6. serve the static site
python3 -m http.server 8100 --directory web
# open http://127.0.0.1:8100
```

The pipeline expects the GRID data clone at `../grid-data` relative to the repo root (override with `STL_DATA_DIR`). The deployed site is static.

## Stack

- **Data pipeline:** Python 3 (zstandard, Pillow), no framework.
- **Frontend:** hand-written HTML, CSS and vanilla JavaScript with Canvas 2D; no build step, no client-side dependencies or trackers. Six views share URL-hash state; opening a utility slice, weapon slice or brief restores the filters.
- **JetBrains:** IntelliJ IDEA 2026.3.2 with JetBrains Air in IDEs and Junie Lite (free tier) was used for a real review session that found stale claims and a monitor-comparator bug in `pipeline/opponent_findings.py`, adding a two-line comparator floor gate. Evidence, prompts, transcript, screenshots and before/after data are in [`AI_SHOWCASE.md`](AI_SHOWCASE.md); earlier inspection notes are in `docs/jetbrains-workflow.md`.

## Repository layout

```
pipeline/build_scout.py       # GRID -> 36x36 scout aggregates -> web/data/scout.json
pipeline/site_conversion.py   # Lotus site split, Wilson intervals -> web/data/site_conversion.json
pipeline/opponent_findings.py # opponent-map scan, ranking -> web/data/findings.json
pipeline/backtest.py          # chronological holdout check -> web/data/backtest.json
pipeline/tactics.py           # utility cast origins, weapon engagements -> web/data/tactics.json
pipeline/test_findings.py     # regression checks for findings JSON, docs and comparator floors
web/index.html                # six-view scout workspace
web/styles.css                # dark tactical theme
web/app.js                    # state, routing, heatmaps, utility/weapon/review views
web/data/*.json               # aggregates only (no raw events)
web/img/maps/*.png            # VALORANT radar art
docs/tactics.md               # utility/weapon definitions and limits
docs/validation.md            # finding, radar check, backtest, terms and limits
docs/screenshots/             # README + Devpost screenshots
docs/jetbrains-workflow.md    # JetBrains tool usage
docs/jetbrains/               # Air + Junie session prompt log and raw transcript
AI_SHOWCASE.md                # Best AI-Powered Workflow Story evidence
```

## License

MIT — see `LICENSE`. VALORANT map art and GRID data remain subject to their owners' terms; no raw GRID events are redistributed here.
