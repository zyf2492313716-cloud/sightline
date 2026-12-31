# Sightline — Cloud9 VALORANT Scout Desk

Sightline turns GRID's open VALORANT event feed into one-page, copy-ready opponent scouting cards for Cloud9's VCT Americas 2025 season. Pick an opponent, a map and a side of the map, and the board shows where their plants, first bloods, deaths and utility actually land, how their rounds convert, which players take the opening duels, and what a coach should say in the timeout.

Built for the **Cloud9 x JetBrains "Sky's The Limit" Hackathon** (Macro Recon track).

Demo video (90 seconds, the Lotus B-site finding): https://youtu.be/kZsPbIfhIMM

![Sightline — NRG on Fracture, attack plants](docs/screenshots/attack-plants.png)

## The finding

The landing page opens on a concrete, auditable post-plant gap rather than a generic dashboard:

> **Lotus B-site post-plants convert 10 of 24: a 25-point gap.** Cloud9 converted **10 of 24 B-site plants (41.7%**, Wilson 95% CI 24.5–61.2%) across 13 series. On A and C combined it converted **61 of 91 (67.0%)** — **25.4 points lower on B**. Opponents converted 12 of 22 B-site plants (54.5%) in Cloud9's Lotus series.

Those Wilson 95% intervals are proportion intervals for a single observed rate, not intervals for the gap between two rates. The gap is checked separately with a series-cluster bootstrap.

![Sightline landing page with the Lotus B-site finding](docs/screenshots/finding.png)

The finding card, every count and every site card open the contributing rounds, with series, game, round, GRID round ID and the players alive at the plant. Alive counts are replayed from the round's event stream and snapshotted at the plant; the replay matches the legacy 5-minus-kills count on all 115 Cloud9 Lotus plants. The round-state check matters: B plants reached a man advantage less often (5 of 24 versus 44 of 91), and converted 4 of 5 when they did versus 40 of 44 on A + C; standardising to the pooled alive-at-plant mix narrows the gap from −25.4 to **−12.7 points** (B 53.4% versus A + C 66.0%). A series-cluster bootstrap (13 series, 2,000 resamples) gives the raw gap a 95% interval of **−45.6 to −1.5 points** and the standardised gap **−40.8 to +3.7 points**; leave-one-series-out keeps both gaps negative (−31.1 to −19.4 raw, −18.1 to −6.4 standardised). The residual is therefore fragile: it points to the even-player cell (B 4/14 versus A + C 15/23) as a review target, not an established effect. Economy, utility, positions and opponent quality are not controlled. Full method, radar validation across all 10 maps, the holdout backtest (including the defense target that got worse) and limits are in [docs/validation.md](docs/validation.md).

### Review queue from the even-player cell

The finding page turns the fragile even-player cell into a concrete review queue. Cloud9 won 4 of 14 even-player B plants (28.6%) versus 15 of 23 on A + C (65.2%), a 36.6-point gap. The queue lists the 10 lost even-player B rounds with date, opponent, map game and round, the players alive at the plant, first-blood side and plant coordinates. It states one testable hypothesis (the first post-plant duel is lost without an immediate trade or post-plant utility fails to break the default retake pair), five questions a coach can answer from the VOD, and the sample limits. A button downloads or copies the sheet as Markdown (`sightline-lotus-b-review-sheet.md`). The hypothesis is a prompt for review, not a causal claim. `pipeline/test_findings.py` asserts the 14 even-player B rounds, 4 wins and 10 losses, the A + C comparison and the review-sheet controls.

![Sightline even-player Lotus B review queue with downloadable review sheet](docs/screenshots/review-queue.png)

## The opponent brief

Below the Lotus finding, a small findings engine scans every opponent-map sample and ranks eligible tendencies against a **map-matched baseline** — other opponents on the same map and side/metric, which must also clear the sample rules (`pipeline/opponent_findings.py`, `web/data/findings.json`). The all-map pooled rate is kept only as an auxiliary column. It evaluates 190 team-map-metric comparisons across 38 opponent-map samples; 17 pass the sample rules (at least 20 rounds, or 15 opponent plants for retake rate, and at least 2 series for both the observed sample and its map-matched comparator). Only 5 of the 38 samples yield any eligible comparison; the other 33, and 173 comparisons that miss a threshold, stay listed in `findings.json` under `coverage` and in [docs/validation.md](docs/validation.md).

> **NRG plant Lotus in 27 of 30 attack rounds.** That is 90.0% versus 73.1% across 104 other opponent attack rounds on Lotus (+16.9 points), across 3 series, Wilson 95% CI 74.4–96.5%. Their post-plant conversion is ordinary (17/27, 63.0%), so the review target is pre-plant map control and retake utility, not panic about their post-plant.

The featured brief compares NRG's 27/30 (90.0%) Lotus attack plant rate with **76/104 (73.1%)** from other opponents on Lotus (+16.9 points; the all-map pooled rate, 303/457 = 66.3%, is shown only as an auxiliary column). The next three eligible rows are MIBR's 6/22 Lotus attack win rate (27.3% vs 58.0% map-matched, −30.8 points), MIBR's 12/22 Lotus attack plant rate (54.5% vs 81.2%, −26.7 points) and MIBR's 15/24 Pearl attack win rate (62.5% vs 41.7%, +20.8 points). One explicitly inconclusive row (Evil Geniuses on Fracture, 5/8 retakes in one series) is marked monitor-only and is **not** counted as eligible; its map-matched baseline is 2/16 across 2 series, meeting the same 15-plant/2-series comparator floor. Each of the five displayed rows carries an evidence grade (B, C, C, C, D) with the checks behind it: series count, denominator rounds, leave-one-series-out sign stability and whether the Wilson interval for the observed rate clears the map-matched baseline rate. That Wilson 95% interval is a proportion interval for the observed rate, not an interval for the difference against the baseline; the grade is a transparent screening rule, not a significance test. Only the featured NRG row reaches grade B; nothing in this observational scan reaches grade A. Because 190 comparisons were scanned without a multiplicity correction, every row is an exploratory review target, not a confirmatory finding. Every eligible row opens its contributing rounds with series, game, round and GRID round ID, filterable to the numerator or denominator slice. The featured brief also has a shareable link (`#briefing=nrg-lotus`).

![Sightline opponent brief with ranked opponent-specific findings](docs/screenshots/opponent-brief.png)

![Plant coordinates overlaid on Riot map radars across all 10 maps](docs/screenshots/radar-validation.png)

## What it does

- **9 opponents, 10 maps, 965 rounds** parsed from 19 Cloud9 VCT Americas 2025 series in the GRID starter repo (962 opponent-side rounds are usable by the findings scan; 3 lack a recorded winner or usable side row).
- **Map-space heatmaps** on official VALORANT radar art: 36 × 36 bins for plants, opening kills, deaths and ability casts, split by attack and defense. Positions use Riot's published per-map transform (the axes are swapped: radar horizontal comes from world y, radar vertical from world x), so plants land on the A and B sites and opening duels land on the map's contact lanes.
- **Conversion metrics** per opponent / map / side: attack win rate and plant rate, plant tempo measured from barrier drop after the buy phase, post-plant conversion, defense retake rate, first-blood rate and win-after-first-blood, with the Cloud9 baseline on the same map for comparison.
- **Scout reads** generated from the numbers (plant tempo, post-plant, first blood, hottest cluster), not from an LLM.
- **Coach's next move**: compares the opponent's splits with Cloud9 on the same map and turns any five-point gap into a specific practice action, tied to the heatmap layer a coach should open. Each gap shows the actual counts and a Wilson 95% interval; small samples and overlapping intervals are labelled as prompts, not findings.
- **Site-level post-plant finding**: plant coordinates are assigned to Lotus A/B/C centres; counts, Wilson 95% intervals, event-replayed alive-at-plant strata, direct standardisation, series-cluster bootstrap and leave-one-series-out checks are published in `web/data/site_conversion.json` and rendered on the landing page.
- **Opponent findings engine**: scans opponent-map samples across five metrics, applies the same metric-specific denominator and series floors to both the observed sample and its map-matched comparator (other opponents on the same map), ranks by gap × sample factor and publishes the round IDs. The all-map pooled rate is an auxiliary column only. The featured row needs at least three series; low-sample rows are labelled low-confidence or inconclusive and never counted as eligible, and a monitor row is shown only when its comparator clears that same floor. Each shown row is graded B/C/D with explicit checks, and the scan never awards grade A because it has no held-out or pre-registered test. 190 comparisons were scanned without a multiplicity correction.
- **Holdout backtest**: a chronological future-series test checks whether a team's earlier plant rate predicts its next series better than the league baseline. Attack plant rate beat the baseline (MAE 10.6 vs 14.8 points, better on 29/37 predictions; paired series-cluster bootstrap MAE difference −4.2 points, 95% CI −5.8 to −2.8, 10,000 resamples over 17 series clusters); attack win rate (+0.4%, MAE difference −0.1 points, 95% CI −1.4 to +1.7) and defense (−9.9%, MAE 22.2 vs 20.2, difference +2.0 points, 95% CI +0.9 to +3.1) did not clear a paired improvement. The app therefore treats plant-rate gaps as a soft prior, not a prediction. The method and examples are in the coach panel, `docs/validation.md` and `web/data/backtest.json`.
- **Copy-ready brief**: a plain-text timeout card with the three numbers that matter, the practice priorities and the heat zone callout.
- **Shareable state**: team, map, side and layer live in the URL hash, so a coach can paste a link to a specific card. `#finding=lotus-b` opens the B-site contributing rounds directly.

![Sightline — NRG on Fracture, defense deaths](docs/screenshots/defense-deaths.png)

![Sightline — Coach's next move practice panel](docs/screenshots/coach-next-move.png)

## Data and methodology

- Source: `cloud9esports/stl-hackathon-2026-grid-starter` (GRID open data from the hackathon). Cloud9's 19 series in `val/series.csv` were filtered to Cloud9 matches, 965 rounds across ten maps.
- Raw `events_*.jsonl.zst` and ability supplements are **never committed** to this repo; `pipeline/build_scout.py` reads them from a local `grid-data` clone and writes only aggregates (`web/data/scout.json`, ~360 KB).
- Coordinates: event positions are converted with the `xMultiplier`, `yMultiplier`, `xScalarToAdd` and `yScalarToAdd` fields published per map by `valorant-api.com`, using the swapped-axis form `u = y * xMultiplier + xScalarToAdd`, `v = x * yMultiplier + yScalarToAdd`, then binned into a 36 × 36 grid. The earlier build mapped the `game-started-round` bounds min/max straight into the PNG bounding box; that put Fracture plants at the top spawn instead of the two sites, and was replaced after visual verification on 2026-12-31. Map names with no data are dropped; `MIBR (1)` is a GRID team-name variant of MIBR.
- Timing: plant and first-blood times are seconds after `round-ended-freezetime` (barrier drop, after the buy phase), not from round start. This matters because a 105-second freeze-time timestamp is roughly a 75-second in-round plant.
- Holdout backtest: `pipeline/backtest.py` walks the 19 series in date order. After a team-map has at least 8 earlier attack rounds, it predicts the next series' attack plant rate by shrinking the team's prior toward the earlier league rate on that map (k=20 attack rounds; Beta(25,25) league prior), then compares against always predicting the league rate. Results: 37 attack predictions; attack plant rate MAE 10.6 vs 14.8 points (better on 29/37); attack round win rate 17.1 vs 17.1 (better on 19/37); defense round win rate 22.2 vs 20.2 for the baseline (better on 9/42). A paired cluster bootstrap resampling the 17 series clusters (10,000 draws, seed 20261231) gives model-minus-baseline MAE differences of −4.2 points (95% CI −5.8 to −2.8; model better in 100% of draws) for attack plant rate, −0.1 points (−1.4 to +1.7; 53.8%) for attack round win rate, and +2.0 points (+0.9 to +3.1; 0.0%) for defense round win rate. Only plant rate is presented as a soft prior.
- Utility: cast positions come from `player-used-ability` events in the main feed, with supplementary ability events merged where available.
- Radars and data: Riot's public VALORANT map art via `valorant-api.com` (map metadata also supplies the coordinate transform); event data from GRID via the `cloud9esports/stl-hackathon-2026-grid-starter` repository. Raw GRID events are not redistributed.

## Run it locally

```bash
# 1. rebuild the aggregate data from a local grid-data clone (needs zstandard, Pillow)
python3 pipeline/build_scout.py

# 2. rebuild the Lotus site finding, event-replay audit, bootstrap and sensitivity checks
STL_DATA_DIR=../grid-data python3 pipeline/site_conversion.py

# 3. rebuild the chronological holdout backtest
STL_DATA_DIR=../grid-data python3 pipeline/backtest.py

# 4. rebuild the opponent findings engine
STL_DATA_DIR=../grid-data python3 pipeline/opponent_findings.py

# 5. serve the static site
python3 -m http.server 8100 --directory web
# open http://127.0.0.1:8100
```

The pipeline expects the GRID data clone at `../grid-data` relative to the repo root (override with `STL_DATA_DIR` if needed). The deployed site is static and needs no server runtime.

## Stack

- **Data pipeline:** Python 3 (zstandard, Pillow), no framework.
- **Frontend:** hand-written HTML, CSS and vanilla JavaScript with Canvas 2D heatmaps; no build step, no client-side dependencies or trackers.
- **JetBrains:** the web app was first inspected with JetBrains IntelliJ IDEA Community Edition 2025.3 (`docs/jetbrains-workflow.md`, `docs/jetbrains-inspection-profile.xml`). On 2026-12-31 the opponent-findings review was done in IntelliJ IDEA 2026.3.2 with JetBrains Air in IDEs and Junie Lite; the prompts, transcript, screenshots and verified two-line monitor fix are documented in [`AI_SHOWCASE.md`](AI_SHOWCASE.md) and the walkthrough is at https://youtu.be/wXvDvVN1RE4.

## Repository layout

```
pipeline/build_scout.py     # GRID -> 36x36 aggregates -> web/data/scout.json
pipeline/site_conversion.py  # Lotus site split, Wilson intervals -> web/data/site_conversion.json
pipeline/opponent_findings.py # opponent-map scan, ranking -> web/data/findings.json
pipeline/test_findings.py   # regression checks for findings JSON, docs and comparator floors
pipeline/backtest.py        # chronological holdout check -> web/data/backtest.json
pipeline/val_maps_cache.json# map metadata cache
web/index.html              # the scout desk
web/styles.css              # dark tactical theme
web/app.js                  # view state, heatmap, scout reads, brief
web/data/scout.json         # aggregated counts only (no raw events)
web/data/findings.json      # ranked opponent briefs with contributing round rows
web/data/backtest.json      # holdout results and public examples
web/img/maps/*.png          # VALORANT radar art
docs/screenshots/           # README + Devpost screenshots
docs/validation.md          # finding, radar check, backtest, terms and limits
docs/jetbrains-workflow.md  # JetBrains tool usage (2025.3 inspections + current workflow)
docs/jetbrains/             # Air + Junie session prompt log and raw transcript
AI_SHOWCASE.md              # Best AI-Powered Workflow Story evidence
```

## License

MIT — see `LICENSE`. VALORANT map art and GRID data remain subject to their owners' terms; no raw GRID events are redistributed here.
