# Sightline — Cloud9 VALORANT Scout Desk

Sightline turns GRID's open VALORANT event feed into one-page, copy-ready opponent scouting cards for Cloud9's VCT Americas 2025 season. Pick an opponent, a map and a side of the map, and the board shows where their plants, first bloods, deaths and utility actually land, how their rounds convert, which players take the opening duels, and what a coach should say in the timeout.

Built for the **Cloud9 x JetBrains "Sky's The Limit" Hackathon** (Macro Recon track).

Demo video (1:28, coach panel walkthrough): https://youtu.be/ux4hB1KVq5w

![Sightline — NRG on Fracture, attack plants](docs/screenshots/attack-plants.png)

## What it does

- **10 opponents, 10 maps, 965 rounds** parsed from 19 Cloud9 VCT Americas 2025 series in the GRID starter repo.
- **Map-space heatmaps** on official VALORANT radar art: 36 × 36 bins for plants, opening kills, deaths and ability casts, split by attack and defense. The pipeline writes each radar PNG's alpha bounding box so bins sit inside the playable silhouette.
- **Conversion metrics** per opponent / map / side: attack win rate and plant rate, plant tempo (seconds from round start), post-plant conversion, defense retake rate, first-blood rate and win-after-first-blood, with the Cloud9 baseline on the same map for comparison.
- **Scout reads** generated from the numbers (plant tempo, post-plant, first blood, hottest cluster), not from an LLM.
- **Coach's next move**: compares the opponent's splits with Cloud9 on the same map and turns any five-point gap into a specific practice action, tied to the heatmap layer a coach should open.
- **Copy-ready brief**: a plain-text timeout card with the three numbers that matter, the practice priorities and the heat zone callout.
- **Shareable state**: team, map, side and layer live in the URL hash, so a coach can paste a link to a specific card.

![Sightline — NRG on Fracture, defense deaths](docs/screenshots/defense-deaths.png)

![Sightline — Coach's next move practice panel](docs/screenshots/coach-next-move.png)

## Data and methodology

- Source: `cloud9esports/stl-hackathon-2026-grid-starter` (GRID open data from the hackathon). Cloud9's 19 series in `val/series.csv` were filtered to Cloud9 matches, 965 rounds across ten maps.
- Raw `events_*.jsonl.zst` and ability supplements are **never committed** to this repo; `pipeline/build_scout.py` reads them from a local `grid-data` clone and writes only aggregates (`web/data/scout.json`, ~360 KB).
- Coordinates: event positions are normalized with the `game-started-round` map bounds (`state.map.bounds.min/max`), then binned into a 36 × 36 grid. Map names with no data are dropped; `MIBR (1)` is a GRID team-name variant of MIBR.
- Timing: plant and first-blood times are seconds since round start (including the buy phase); they are useful for comparing tempo, not for absolute timestamps.
- Utility: cast positions come from `player-used-ability` events in the main feed, with supplementary ability events merged where available.
- Radars: Riot's public VALORANT map art via `valorant-api.com`. The PNG alpha bounding box is computed at build time and written into `scout.json` under `maps[map].bbox`.

## Run it locally

```bash
# 1. rebuild the aggregate data from a local grid-data clone (needs zstandard, Pillow)
python3 pipeline/build_scout.py

# 2. serve the static site
python3 -m http.server 8100 --directory web
# open http://127.0.0.1:8100
```

The pipeline expects the GRID data clone at `../grid-data` relative to the repo root (override with `STL_DATA_DIR` if needed). The deployed site is static and needs no server runtime.

## Stack

- **Data pipeline:** Python 3 (zstandard, Pillow), no framework.
- **Frontend:** hand-written HTML, CSS and vanilla JavaScript with Canvas 2D heatmaps; no build step, no client-side dependencies or trackers.
- **JetBrains:** the project was developed and inspected with JetBrains IntelliJ IDEA Community Edition 2025.3; the profile and reproducible command are in `docs/jetbrains-workflow.md` and `docs/jetbrains-inspection-profile.xml`.

## Repository layout

```
pipeline/build_scout.py     # GRID -> 36x36 aggregates -> web/data/scout.json
pipeline/val_maps_cache.json# map metadata cache
web/index.html              # the scout desk
web/styles.css              # dark tactical theme
web/app.js                  # view state, heatmap, scout reads, brief
web/data/scout.json         # aggregated counts only (no raw events)
web/img/maps/*.png          # VALORANT radar art
docs/screenshots/           # README + Devpost screenshots
docs/jetbrains-workflow.md  # JetBrains tool usage
```

## License

MIT — see `LICENSE`. VALORANT map art and GRID data remain subject to their owners' terms; no raw GRID events are redistributed here.
