# Validation and limits

This page records what Sightline checks, what it does not claim, and how to reproduce the numbers shown in the app. It covers the Lotus post-plant finding and the chronological holdout backtest.

## The Lotus finding

**Question:** when Cloud9 plants on Lotus, does the round conversion rate differ between sites?

**Sample:** 19 Cloud9 series from the 2025 VCT Americas stage in the GRID event feed, 965 rounds, 677 rounds with a plant. Of those, 218 plants happened on Lotus: 115 by Cloud9 and 103 by their opponents. Three rounds without a recorded winner were excluded from win-rate calculations.

**Definition:** a round enters the Cloud9 denominator when Cloud9 is attacking, planted the bomb, and the plant coordinate maps to that site. The numerator is the number of those rounds Cloud9 won. A plant is assigned to the nearest Lotus site centre, not by a human reading the minimap.

| Slice | Planted | Converted | Rate | Wilson 95% CI | Series |
|---|---:|---:|---:|---|---:|
| Cloud9 A site | 51 | 38 | 74.5% | 61.1–84.5% | 13 |
| Cloud9 B site | 24 | 10 | 41.7% | 24.5–61.2% | 13 |
| Cloud9 C site | 40 | 23 | 57.5% | 42.2–71.5% | 13 |
| Cloud9 A + C | 91 | 61 | 67.0% | 56.9–75.8% | 13 |
| Opponents A site | 33 | 19 | 57.6% | 40.8–72.8% | 12 |
| Opponents B site | 22 | 12 | 54.5% | 34.7–73.1% | 11 |
| Opponents C site | 48 | 32 | 66.7% | 52.5–78.3% | 13 |

Cloud9's B-site post-plant conversion is 25.4 percentage points lower than its A + C rate. Opponents converted 54.5% on B in Cloud9's Lotus series, so B is not simply an unwinnable site; the gap is specific to Cloud9's post-plant rounds and worth reviewing.

The finding is explorable in the app. The landing page shows the summary; the counts, the site cards and the "View all 24 B-site rounds" button open the contributing rounds, with filters for lost and won rounds and for opponent rounds. Each row carries the series, game, round, GRID round ID, and the round state at the plant: players alive for the planting team versus the defenders, plus who took the first kill before the plant. `#finding=lotus-b` opens the same B-site view directly.

### Round-state check

The raw gap mixes entry and post-plant play: a plant made with fewer players alive is harder to convert. To separate the two, `pipeline/site_conversion.py` replays each round's event stream in feed order and snapshots each team's living roster at the plant. `game-started-round` seeds the ten player IDs; `player-killed-player`, `player-selfkilled-player` and `player-teamkilled-player` remove the victim; `player-!killed-player` corrections, `player-selfrevived-player` and `player-revived-player` add the player back, and a reversed kill is removed from the first-blood log. Events after the plant are ignored for the snapshot. The legacy `5 - deaths` count is kept only as an audit column.

| State at plant | B site | A + C |
|---|---:|---:|
| Cloud9 man advantage | 4/5 (80.0%) | 40/44 (90.9%) |
| Even players alive | 4/14 (28.6%) | 15/23 (65.2%) |
| Cloud9 behind | 2/5 (40.0%) | 6/24 (25.0%) |
| Raw total | 10/24 (41.7%) | 61/91 (67.0%) |
| Standardised to pooled mix | 53.4% | 66.0% |

B plants reached the plant with a man advantage less often: 5 of 24 (20.8%) versus 44 of 91 (48.4%) on A + C. Direct standardisation to the pooled alive-at-plant distribution (weights 49/115 man advantage, 37/115 even, 29/115 behind) gives **B 53.4% versus A + C 66.0%, a gap of −12.7 points**. The raw gap was −25.4 points, so round state at the plant is consistent with roughly half of the difference; the rest persists, concentrated in the even-player cell (B 4/14 versus A + C 15/23).

This is a stratification, not a causal adjustment. The B cells are 5, 14 and 5 rounds; Wilson intervals are wide; economy, utility, positions, opponent quality and round-clock context are not controlled. The finding is therefore framed as a review target: "B converts 10 of 24, 25 points below A + C; about half survives alive-player standardisation" — not as proof that B is the cause of the losses.

### Tactical review queue

The web finding page carries the even-player cell through to a review artifact: 4 wins and 10 losses in the 14 even-player B plants, compared with 15 of 23 on A + C. It lists the 10 lost rounds (date, opponent, game and round, players alive, first blood, plant coordinates), one testable hypothesis about the first post-plant duel and utility, five review questions, and a Markdown download. The sheet explicitly labels the hypothesis as unproven and keeps observed facts, hypothesis and unanswered questions separate. The regression test asserts 24 B rounds, 14 even-player rounds, 4 wins, 10 losses, the A + C comparison and the presence of the review controls. This is a coaching review queue, not a causal analysis.

### Series sensitivity

Because rounds inside a series share a map, opponent, patch and stretch of form, `pipeline/site_conversion.py` adds two checks that resample or drop whole series rather than rounds:

- **Series-cluster bootstrap.** Resample the 13 Cloud9 Lotus series with replacement (2,000 draws, seed 20261231), keep every B and A + C round in each selected series, and recompute direct standardisation. The raw gap's 95% percentile interval is **−45.6 to −1.5 points** (2,000 valid draws); the standardised gap's is **−40.8 to +3.7 points** (1,974 valid draws). The standardised interval crosses zero: after clustering by series, the residual gap is not distinguishable from zero. The raw interval only just excludes zero.
- **Leave-one-series-out.** Drop each of the 13 series in turn and recompute both gaps. The raw gap stays negative across all 13 drops, ranging **−31.1 to −19.4 points**; the standardised gap also stays negative, ranging **−18.1 to −6.4 points**. The largest raw swing comes from dropping MIBR on 2025-04-07 (raw −19.4, standardised −9.9 points); NRG on 2025-01-18 and Evil Geniuses on 2025-07-27 both give the widest raw gap (−31.1 points).
- **Replay audit.** Event-sourced replay reproduces the legacy `5 - deaths` alive count on all 115 Cloud9 Lotus plant rounds (0 differences). Before the plant there are 0 revives, 0 reversed kills and 0 self/team kills in these 115 rounds, so the event-replay path is exercised but the legacy count is not corrected in this sample.

The bootstrap and sensitivity checks are descriptive, not significance tests. They make the uncertainty visible: the raw B-site gap is the sturdier signal, while the standardised residual is fragile and should be read as a prompt to review the even-player rounds, not as an established effect.

### Wilson interval

For `k` conversions out of `n` rounds, the interval uses `z = 1.959963984540054`:

\[
\frac{\hat p + \frac{z^2}{2n} \pm z\sqrt{\frac{\hat p(1-\hat p)}{n} + \frac{z^2}{4n^2}}}{1 + \frac{z^2}{n}}
\]

The interval treats rounds as independent. Rounds inside one series share a map, opponent, patch and stretch of form, so the interval is descriptive, not a formal cluster-robust confidence statement. It is also a **proportion interval for one observed rate**, not an interval for the difference between two rates. Two overlapping (or non-overlapping) Wilson intervals do not by themselves establish whether a gap is zero; the series-cluster bootstrap and leave-one-series-out checks above are the cluster-aware sensitivity for the site gap. Even those remain descriptive.

### Thresholds

`pipeline/site_conversion.py` only promotes a site to the headline when `planted >= 20` rounds and `series >= 4`. Lotus B passes both (24 rounds, 13 series); A and C pass as well. Slices below either threshold are not shown as a headline. These cutoffs are practical guards against a two-map, five-plant story, not a significance test.

## Radar validation across all 10 maps

The site split is only as good as the coordinate mapping. GRID reports a plant position in game-space coordinates. The pipeline maps it into a `[0, 1]` frame using Riot's map transforms from the valorant-api.com map list:

\[
u = y \cdot xMultiplier + xScalarToAdd, \qquad
v = x \cdot yMultiplier + yScalarToAdd
\]

If the transform or the radar image is wrong, the point cloud drifts off the bomb sites. The figure below overlays every one of the 677 normalised plant positions on Riot's radar images for all 10 maps in the sample: Abyss (37), Ascent (24), Bind (18), Corrode (38), Fracture (50), Haven (125), Icebox (57), Lotus (218), Pearl (94) and Split (16).

![Plant coordinates overlaid on Riot map radars for all ten maps](screenshots/radar-validation.png)

What the check shows:

- On every map the points fall inside the shaded bomb-site areas, drawn with the same orientation as the in-game radar. No map has a rotated, shifted or mirrored point cloud.
- Lotus has three distinct clusters. K-means centres were compared with Riot's minimap callouts: A is on the right, B in the centre, C on the left. The centres used are A `(0.875, 0.362)`, B `(0.474, 0.440)` and C `(0.096, 0.476)`.
- Fracture was checked explicitly because its attackers enter from two disconnected sides and the radar is easy to mirror. Its 50 plants split into two site clusters, one on each side, in the same layout as the radar; no plants land in the gap between the sites.
- Points outside `[-0.02, 1.02]` on either axis are dropped rather than clamped. No round with a null coordinate enters the site analysis.

One visual nuance: a handful of plant markers sit on the edge of a site outline rather than inside the green glow. That is expected because players can plant on the outer lip of a site; nearest-centre assignment still sends them to the correct site.

Utility map resolution: cast origins are binned into a fixed 36×36 radar grid (bin width 1/36 of the frame). The "7×7 cluster" is seven bins wide on that display grid, about 19% of the frame across, not a tactical boundary. Bin width was fixed for display and was not tuned for statistical significance; changing it changes which cast origins share a cell, so the 15-of-27 concentration is descriptive and resolution-dependent.

## Seed and data scope

- 19 Cloud9 series, 965 rounds, 10 maps, 2025 VCT Americas, GRID official event feed obtained through `cloud9esports/stl-hackathon-2026-grid-starter`.
- Maps in sample: Abyss, Ascent, Bind, Corrode, Fracture, Haven, Icebox, Lotus, Pearl, Split.
- `pipeline/site_conversion.py` reads the same `val/events_*_grid.jsonl.zst` feeds as the scout build. It does not use a separate hand-collected dataset.
- The three rounds without a recorded winner are skipped wherever a win rate is computed; they remain in the round count display.

## Chronological holdout backtest

The app's "Coach's next move" is a soft prior, not a prediction. To check whether the team-map gaps carry any signal, `pipeline/backtest.py` walks each team-map's series in chronological order. After at least 8 earlier attack rounds on a team-map, it predicts the next series. The team rate is shrunk toward the league rate on that map with `k = 20` attack rounds, and the league prior is `Beta(25, 25)`. No later rounds enter a prediction.

| Target | Predictions | Model MAE | Baseline MAE | Improvement | Better on |
|---|---:|---:|---:|---:|---:|
| Attack plant rate | 37 | 10.6 pts | 14.8 pts | +28.5% | 29/37 |
| Attack round win rate | 37 | 17.1 pts | 17.1 pts | +0.4% | 19/37 |
| Defense round win rate | 42 | 22.2 pts | 20.2 pts | **−9.9%** | 9/42 |

Attack plant rate was the one target where the team-map prior beat the league baseline. Attack round win rate was effectively a tie, and defense was worse than the baseline. The app therefore says so in the holdout panel and does not present defensive gaps as predictive. This is why the Lotus finding is framed as a post-plant review target with counts and intervals, not as a match forecast.

### Paired series-cluster bootstrap

Predictions from the same series are correlated, and the three targets share much of the same match sample. `pipeline/backtest.py` therefore compares model and baseline error prediction-by-prediction, resampling the 17 series clusters with replacement (10,000 draws, seed 20261231). The statistic is the model-minus-baseline MAE difference in percentage points; negative favours the model.

| Target | Predictions | Model MAE | Baseline MAE | MAE difference (model − baseline) | 95% CI | Model better in draws |
|---|---:|---:|---:|---:|---|---:|
| Attack plant rate | 37 | 10.6 | 14.8 | **−4.2 pts** | −5.8 to −2.8 | 100.0% |
| Attack round win rate | 37 | 17.1 | 17.1 | −0.1 pts | −1.4 to +1.7 | 53.8% |
| Defense round win rate | 42 | 22.2 | 20.2 | +2.0 pts | +0.9 to +3.1 | 0.0% |

Only the attack-plant-rate improvement survives the paired cluster check: its interval stays below zero and the model wins in every resample. The attack-win interval crosses zero, and the defense interval is above zero, meaning the model was reliably worse than the baseline on defense in this sample. The bootstrap is descriptive and does not fix the small number of series or the single-stage sample.

## Opponent brief findings engine

`pipeline/opponent_findings.py` turns the same GRID rounds into a repeatable scan of opponent-map tendencies. It enumerates 38 opponent-map samples and 190 team-map-metric comparisons across five descriptive metrics: attack round win rate, attack plant rate, post-plant conversion, defense round win rate and defense retake rate. A comparison is eligible only with at least 20 rounds (or 15 opponent plants for retake rate) and at least 2 series.

Each sample's rate is compared with a **map-matched baseline**: other opponents' qualifying rounds on the same map and side/metric, excluding the sample itself. The map-matched baseline must clear the same minimum-sample rules as the observed sample (at least 20 rounds, or 15 opponent plants for retake rate, and at least 2 series), so a one-series comparator cannot create an eligible row. The all-map pooled rate is retained only as an auxiliary column. Ranking is `|gap in points| × sqrt(min(denominator, 60))`. Of the 190 comparisons, **17 pass** the sample rules. The featured brief is the highest-ranked eligible comparison with at least three series:

- **NRG on Lotus attack — plant rate 27/30 (90.0%)** vs **76/104 (73.1%)** from other opponents on Lotus, **+16.9 points**, 3 series, Wilson 95% proportion interval 74.4–96.5%, leave-one-series-out +11.1 to +21.4 points. The all-map pooled baseline, kept only as an auxiliary column, is 303/457 (66.3%). Post-plant conversion is 17/27 (63.0%), so the note sends review to pre-plant map control and retake utility. It lists all 30 round IDs, filterable to the 27 plants and 3 no-plant rounds.
- Other eligible signals shown (next three by rank): MIBR on Lotus attack win rate 6/22 (27.3%) vs 65/112 (58.0%) on Lotus, −30.8 points (2 series; Wilson 13.2–48.2%; leave-one-series-out −45.5 to −22.3); MIBR on Lotus attack plant rate 12/22 (54.5%) vs 91/112 (81.2%), −26.7 points (2 series; Wilson 34.7–73.1%; leave-one-series-out −31.2 to −24.1); MIBR on Pearl attack win rate 15/24 (62.5%) vs 20/48 (41.7%) on Pearl, +20.8 points (2 series; Wilson 42.7–78.8%; leave-one-series-out +16.7 to +25.0).
- Inconclusive, **monitor only and not eligible**: Evil Geniuses on Fracture retake rate 5/8 (62.5%) vs 2/16 (12.5%) from other opponents on Fracture. The observed sample has only 1 series and 8 opponent plants; the map-matched comparator clears the same floor with 16 plants across 2 series. Grade D rows are excluded from `eligible` counts.

**Selection policy and multiplicity.** The scan enumerates 38 opponent-map samples × 5 metrics = 190 comparisons with fixed thresholds and fixed ranking. No p-values are computed and no multiple-comparison correction is applied. The featured row is the highest-ranked eligible comparison with at least three series; the next three eligible comparisons are displayed, and one monitor-only row is shown separately. Because 190 comparisons were screened and only 17 passed, the rows are **exploratory review targets, not confirmatory findings**; they should be tested on future matches or treated as VOD-review prompts. The full selection policy is stored in `web/data/findings.json.selection`.

The Wilson intervals beside individual rates are 95% proportion intervals for those rates. They are not confidence intervals for the gap against the map-matched baseline. The evidence grade uses the observed rate's interval as a transparent screening heuristic only; it is not a significance test for the difference and does not correct for multiple comparisons.

### Coverage and missingness

All 38 opponent-map samples remain in `findings.json.coverage`, including the 33 that produce no eligible comparison. The 190 comparisons split into 17 eligible and 173 rejected: 160 fail the two-series minimum, 138 fail the 20-round minimum, 32 fail the 15-opponent-plant minimum for retake rate, and 3 fail because the map-matched baseline is below the minimum sample (a comparison can fail more than one rule). Only 5 of the 38 samples yield at least one eligible comparison.

| Opponent | Maps | Series | Attack rounds | Defense rounds | Comparisons | Eligible |
|---|---:|---:|---:|---:|---:|---:|
| MIBR | 4 | 2 | 70 | 67 | 20 | 8 |
| NRG | 5 | 3 | 83 | 87 | 25 | 5 |
| G2 Esports | 6 | 3 | 67 | 75 | 30 | 2 |
| Sentinels | 6 | 3 | 76 | 76 | 30 | 2 |
| 100 Thieves | 2 | 1 | 23 | 25 | 10 | 0 |
| 2GAME eSports | 2 | 1 | 24 | 10 | 10 | 0 |
| Evil Geniuses | 4 | 2 | 44 | 49 | 20 | 0 |
| FURIA | 4 | 2 | 45 | 34 | 20 | 0 |
| Leviatán Esports | 5 | 2 | 55 | 52 | 25 | 0 |
| **Total** | **38 samples** | **19** | **487** | **475** | **190** | **17** |

The opponent-side table uses 962 of the 965 rounds in the 19-series slice: 3 rounds have no recorded winner or no usable side row and are dropped from the scan rather than guessed. Series counts are distinct series in which the opponent appears, so they do not sum down the column. The table is descriptive: a zero in the Eligible column means the sample is too thin for this scan's thresholds, not that the opponent has no tendency. The scan also omits economy, composition, round state, player identity and coaching context, and no map has enough opponent series for a held-out confirmation.

These are descriptive, exploratory review targets, not causal claims or match predictions. Economy, composition, opponent quality and round context are not controlled; thresholds and multiple comparisons were not adjusted with a formal significance test. Every brief carries a falsification condition and its contributing round IDs. The JSON is `web/data/findings.json`, written without raw events.

### Evidence grades in the brief

Each brief row carries an evidence grade so five displayed signals are not read as equally strong:

| Grade | Rule | Rows in this scan |
|---|---|---:|
| A | Pre-registered or held-out validation with independent coding | 0 (reserved; not awarded by this scan) |
| B | At least 3 series, at least 30 denominator rounds, leave-one-series-out gap keeps its sign, Wilson 95% proportion interval for the observed rate excludes the map-matched baseline rate (screening check, not an interval for the gap) | 1 |
| C | Passes sample thresholds but misses at least one B check | 3 |
| D | Below the sample threshold; monitor only and not eligible | 1 |

- **B — NRG Lotus attack plant rate:** 27/30 (90.0%) vs 76/104 (73.1%), +16.9 points; leave-one-series-out +11.1 to +21.4 points; Wilson 95% proportion interval 74.4–96.5% clears the 73.1% map-matched baseline rate.
- **C — MIBR Lotus attack win rate:** 6/22 (27.3%) vs 65/112 (58.0%), −30.8 points; 2 series; leave-one-series-out −45.5 to −22.3 points; the observed-rate interval clears the baseline rate, but the series count misses the B rule.
- **C — MIBR Lotus attack plant rate:** 12/22 (54.5%) vs 91/112 (81.2%), −26.7 points; 2 series; leave-one-series-out −31.2 to −24.1 points; the observed-rate interval clears the baseline rate, series count misses.
- **C — MIBR Pearl attack win rate:** 15/24 (62.5%) vs 20/48 (41.7%), +20.8 points; 2 series; leave-one-series-out +16.7 to +25.0 points; the observed-rate interval clears the baseline rate, series count misses.
- **D — Evil Geniuses Fracture defense retake rate:** 5/8 (62.5%) vs 2/16 (12.5%), 1 series and 8 opponent plants; shown only as monitor-only and excluded from eligible counts. Its map-matched baseline clears the 15-plant/2-series floor.

The five displayed rows are the featured brief, the next three ranked eligible comparisons and one monitor-only row. Only these five graded rows are published in `findings.json.top` and `.inconclusive`; the other 13 eligible comparisons are reproducible by running the pipeline, not stored in the shipped JSON. Grade B is the ceiling here because nothing in this observational scan is a held-out or pre-registered test.

## Attribution and data terms

- **Match data:** GRID official VALORANT event feed, accessed through the Cloud9 / JetBrains hackathon starter repository. Raw feed files stay in the local hackathon workspace and are not committed to the public site. The site publishes aggregates and per-round audit rows (series, date, game, round, plant coordinate, won/lost) derived from that feed for the hackathon submission.
- **Map radars and transforms:** Riot Games map data via valorant-api.com, used for the visual overlay and coordinate normalisation. Sightline is an independent hackathon project, not endorsed by or affiliated with Riot Games.
- **Numbers in the app:** commit `web/data/scout.json`, `web/data/backtest.json` and `web/data/site_conversion.json` (generated 2026-12-31) are the single source for the UI. If a number in prose disagrees with one of those files, the file wins and the prose should be corrected.

## Selection bias and limits

1. **Only Cloud9 matches.** Every rate describes Cloud9 and the opponents Cloud9 happened to face in these 19 series. It is not a league-average baseline and says nothing about teams absent from the sample.
2. **One stage, one patch window.** 2025 VCT Americas. Meta, map pool and team form move; the numbers are historical, not live.
3. **Exploratory, not causal.** We looked across maps and sites before settling on Lotus B. The 24 B-site plants are a small slice, and the Wilson interval spans roughly 24% to 61%. Players alive at the plant are replayed from the event stream and stratified above; that narrows the raw gap from −25.4 to −12.7 points, but the series-cluster bootstrap interval for the standardised gap crosses zero. Economy, utility, chase positions, round-clock context and opponent quality are not controlled.
4. **Correlated rounds.** Rounds within a series are not independent draws. Wilson intervals and counts are descriptive; the series-cluster bootstrap (13 series, 2,000 resamples) and leave-one-series-out checks show the raw gap is negative under every drop, while the standardised residual is fragile. A stronger claim would need a cluster-aware model with more series.
5. **Round-ending edge cases.** Three rounds have no winner recorded; plants with missing or out-of-frame coordinates are dropped rather than guessed.
6. **What is deliberately not claimed.** No causal explanation of why B fails, no prediction for future matches, no claim that the opponent rate is a control group, and no claim that the 25.4-point gap would repeat on a new patch.

## Reproduce

From the repository root, with the GRID data directory available:

```bash
export STL_DATA_DIR=../grid-data
python pipeline/site_conversion.py
python pipeline/opponent_findings.py
python pipeline/backtest.py
python pipeline/build_scout.py
```

`site_conversion.py` writes `web/data/site_conversion.json`. It asserts the Lotus plant total against the scout output (`115` Cloud9 plants) and checks the headline counts against the per-site sums before writing, so a silent double count fails the run instead of changing the page. The other two scripts read the same 19 `val/events_*_grid.jsonl.zst` feeds and `val/series.csv`; none of them downloads data or calls a network service.

**Verified environment and checksums (2026-12-31).** Python 3.14.7, zstandard 0.26.0 on macOS; the scripts use only the standard library plus zstandard and Pillow. `site_conversion.json`, `backtest.json` and `scout.json` matched the earlier Windows Python 3.13.16 run; `findings.json` was regenerated after the map-matched baseline change and reproduced byte-for-byte on two consecutive runs. Input `series.csv` SHA-256 is `3c078d91f3c53764bb39f65a83674aa7bc14f5a4bc1dfb6e2e63df75af95ee10`; the 19 feed files total 20,204,839 bytes. Output hashes:

| Output | SHA-256 |
|---|---|
| `web/data/site_conversion.json` | `c1c1f94174d19078009a7f244b5acdce7ecb9021dc619886069f8b1e6b95fefd` |
| `web/data/findings.json` | `b24352dd2d17d635b0789634257fd920488060640ac4aa3b90a2ac2c3c9a470c` |
| `web/data/backtest.json` | `ae355a8f967899426cffcef1cb9fed206132cae831fefc1c5277ad07424d8b6e` |
| `web/data/scout.json` (committed earlier; rebuilt by `build_scout.py`) | `e7db9e9d2a449779ad7237fcfb5c4b37c7266c5a3901e57ed99c349be086aef7` |

The bootstrap scripts use fixed seeds (`20261231`), so repeated runs on the same feed produce the same numbers. A judge with the same starter feed can rebuild the aggregates and audit rows locally and compare the four hashes; the raw feed itself is not redistributed in this repository.

## Files

- `web/data/site_conversion.json` — headline, per-site aggregates, thresholds, site centres, contributor round rows, and `roundState` (event-replayed alive-at-plant strata, standardised rates, series-cluster bootstrap, leave-one-series-out sensitivity, replay audit and first-kill counts).
- `web/data/findings.json` — ranked opponent briefs with evidence grades, map-matched and auxiliary all-map baselines, selection policy, thresholds, scan counts and contributing round rows.
- `docs/screenshots/opponent-brief.png` — the featured NRG Lotus opponent brief.
- `pipeline/opponent_findings.py` — opponent-map scan, map-matched baseline comparison, ranking and JSON writer.
- `pipeline/test_findings.py` — regression checks for the 17 eligible count, map-matched baseline scope and monitor-only exclusion (run after `opponent_findings.py`).
- `web/data/backtest.json` — holdout targets, MAE, baseline comparisons and example predictions.
- `docs/screenshots/radar-validation.png` — 10-map radar overlay.
- `pipeline/site_conversion.py` — site assignment, Wilson intervals, thresholds and JSON writer.
- `pipeline/backtest.py` — chronological holdout harness.

## Coach flow and worked defensive review (2026-12-31)

`pipeline/test_coach_flow.py` is a fresh-browser check of the click path a reviewer takes from the default opponent brief to a downloadable review queue. It is browser automation, not a coach usability study; no external coach or analyst has tested or timed this flow.

Run from the repo root against a local static server:

```bash
python3 pipeline/test_coach_flow.py
```

Or against the deployed Pages build:

```bash
SIGHTLINE_BASE_URL=https://zyf2492313716-cloud.github.io/sightline/web/ python3 pipeline/test_coach_flow.py
```

Both runs passed on 2027-01-01 after the R15 revision, in headless Google Chrome at 1440×900 and 390×844. The test uses a fresh browser context (empty localStorage) and asserts:

- default brief: NRG on Lotus 27 of 30 attack rounds; priority button reads `Add all 30 rounds to review`; both review prompts are visible at 1440×900; personnel totals are labelled across both sides with `65 map rounds`;
- open-30 modal lists 30 rows; adding all 30 writes 30 unique queue rows;
- utility map: NRG Lotus attack, Vyse Razorvine, click cell `23,24` through the canvas at its computed pixel position; chip reads 4 casts, rounds list reads `4 rounds match`, `Add shown (4)` adds the same 4 rounds; queue stays 30 unique rows with 34 reasons and 4 merged cards; arrow keys move the selected cell from `23,24` to `24,24` and Enter clears it;
- review queue: `30 unique rounds · 1 group · 3 series · 34 reasons kept`, 30 cards, 4 merged cards;
- copy share link: a second fresh browser context opens the clipboard URL and restores the same 30 ids and 34 reasons;
- download Markdown: 30 round headings, 34 `Why it is here` lines; reload keeps the same summary;
- Methods: `Showing 4 of 17 eligible comparison rows, including the featured row`, `1 monitor-only row below is not counted`, `54.5% vs 81.2%` on the MIBR Lotus plant-rate row in both the comparison row and its note (no 81.3 or 54.6 variant), and the old absolute `Every rate has a visible denominator` sentence is gone;
- self scout: `10 lost even-player rounds · 14 lost B plants overall`; practice copy starts with the 10 even-player rounds and ends with the remaining 4 lost B plants;
- default-scout worked example: the NRG on Lotus attack card shows `Worked example: 5 defensive rounds`, the R11 3v1 line and `not an automatic recommendation`; its `Open the 5-round queue` link equals the generated queue token and opens the five-round queue in a fresh context;
- weapons: `Mean t` header with the definition note below the table; singular `damage event` in round detail;
- worked defensive-review queue: 5 unique rounds · 1 group · 2 series · 5 reasons kept, all five badge `Defense review`, group `Cloud9 · Lotus · defense`; card order comparison A (5v4), comparison B (3v2), Behind-state example (4v5), two No-plant contrasts; reason text includes `3v1 at 0:46`, `Ethan killed OXY at 0:53`, `defused at 1:27` and `defused at 1:38`; `#q-practice` downloads a 5-round clip-ready practice block with `Start with these three`, a `Proposed 10-minute agenda` with rounds 4–5 marked overflow, one bounded VOD question per card anchored to recorded events (`From 0:49 to 1:13...` on R4, `What information or utility did Ethan have...` on R11), `VOD in/out` slots marked as coach-filled and not video timestamps, blank `Observation / Repeat change / Owner / Success check` fields and the limits, committed as [`docs/examples/sightline-practice-block.md`](examples/sightline-practice-block.md); `compareQueueOrder` passes an all-triples transitivity check on a mixed defense/scout/utility list and sorts priority tiers first;
- mobile 390×844: document scroll width does not exceed the viewport; all six nav buttons are inside the viewport across two wrapped rows; first-blood KPI reads `14 first kills in 30 attack rounds` with no clipped `.kpi .b` element; timing axis starts at `<45` with its width note; personnel table wrapper scrolls horizontally and exposes the Plant column; the prepared 20-round share link still shows 20 cards;
- no page errors, no console errors and no responses at or above HTTP 400 on the tested pages.


`pipeline/test_ux_regressions.py` runs the R15 audit in a real browser and passed on 2027-01-01. It verifies the 15 items below with zero page errors; the public test starts its own server and uses a fresh context.

- **Optional data failure isolation.** Aborting `data/tactics.json` still renders the default NRG brief (`27 of 30`), shows no false "Could not load data/scout.json" toast and raises no page errors.
- **Side and opponent state.** Choosing DEFENSE then Evil Geniuses keeps DEFENSE highlighted and `side=defense` in the hash; defense shows `No graded opponent brief for Evil Geniuses on Lotus defense yet` and never falls back to an attack brief.
- **Scout reads.** All four reads, including `HOT ZONE`, are visible at 1440×900 instead of the fourth being clipped by a max-height media query.
- **Rounds dialog.** Focus moves to the 44×44 close button, the top bar and main are inert, body scroll is locked, Tab stays inside the dialog, changing tabs keeps focus with `aria-pressed="true"`, Escape closes and returns focus to the opener; the backdrop is a non-focusable `div`.
- **Contrast and mobile.** `--dim` contrast is 5.68:1 on page background, 5.14:1 on card background and 5.04:1 on panel background (was 3.47:1). At 390×844 the document does not overflow horizontally, the measured nav, selects, side buttons, copy button and map action buttons are at least 44px tall, and the modal close button is 44×44.
- **Deep links and history.** `#finding=lotus-b` opens the B-site dialog, keeps `finding=lotus-b` in the hash after a wait and after reload, and still titles `Cloud9 on Lotus · B site`. In-app view switches push history: Back returns to Scout and Forward to Utility.
- **Same-page hash changes.** Assigning `#view=scout&team=NRG&map=lotus&side=defense&layer=opp_plant` updates the team select, map select, side highlight and layer button together.
- **Utility map keyboard.** The first ArrowRight on the focused map lands on populated bin `23,24` (`4 casts in 4 rounds`), not a zero-cast neighbour.
- **Queue edge cases.** With all 30 rounds already queued, adding the 4 matching utility rounds leaves the count at 30 and toasts `No new rounds added · all 4 matching rounds already in queue`. A 30-round share link is 13,005 characters: the note gets `warn`, states the length and the button reads `Copy long link (13,005 chars)`; the copied clipboard URL keeps `queue=`. A crafted token with one valid row and two invalid rows stores only the valid id and toasts `1 shared round added to review queue · 2 invalid rows skipped`. The Markdown `Limits carried with every round` section has three contiguous bullets and no stray blank line.
- **Entry links.** Review queue and Self scout link to `worked-review.html` and the defensive-review document; opening `worked-review.html` over local HTTP lands on the five-round queue.

`pipeline/nrg_lotus_case.py --check` rebuilds the worked example from the GRID feed and fails if the Markdown, queue JSON, `web/worked-case.js` entry data or the short `web/worked-review.html` redirect drifts. The five queued rounds follow stated pick rules, not a ranked model output. A separate post hoc coverage check (`python3 pipeline/queue_coverage.py --check`, results in [`docs/examples/nrg-lotus-queue-coverage.md`](examples/nrg-lotus-queue-coverage.md)) compares the queue with a random five-round draw: the queue watches 5 of 30 rounds (16.7%) and covers 5 of 7 rounds named by the stated categories (71.4%), including 4 of 6 rare-state rounds; a random draw averages 1.17 targets and matches five with exact probability 0.0147% (21 of 142,506). This is not preregistered and not a coaching-impact measure.

- R4 and R11: C-site plants in the same game with Cloud9 one player ahead at the plant, one win (5v4) and one loss (3v2). R11 is the only C-site round in the sample where Cloud9 led at the plant and lost (4 of 5 such rounds were wins); the comparison matches site, game and lead size, not total alive or economy.
- R15: the latest of the two rounds Cloud9 won while behind at the plant (4v5 at A), from the 2025-08-30 game.
- R6 and R9: two of the three no-plant rounds and the two in the 2025-01-18 game, one Cloud9 win and one loss. The third, 2025-03-21 G1 R18, was a loss and is not queued.

The script also rebuilds the five-round timeline table from GRID event timestamps relative to freeze end, rounded down to the whole second. It asserts that pre-plant kill counts agree with the event-replayed alive counts at the plant and that no queued round has a revive or reversal. R15 has one Cloud9 teamkill at 1:27, after all five NRG players were dead and before the defuse; it is shown separately and not counted as an enemy kill. The text states the R11 sequence explicitly (3v2 at plant, 3v1 at 0:46, then Ethan killed OXY, v1c and mitch at 0:53, 1:05 and 1:16) and calls Rounds 6 and 9 no-plant contrasts rather than experimental controls.

Final 2027-01-01 R15 revision hashes (rebuilt by `python3 pipeline/nrg_lotus_case.py` and `python3 pipeline/queue_coverage.py`):

| File | SHA-256 |
|---|---|
| `docs/examples/nrg-lotus-defensive-review.md` | `1ab9b756055dc3e3423a1fa90efc3d7f336f2318199faff84ed3f02f94b32f84` |
| `docs/examples/nrg-lotus-queue-coverage.md` | `b5467782f44b471125d485bb56d68a9693cb2573eca105834c257fe5ededbef9` |
| `docs/examples/sightline-practice-block.md` | `fdaa1bde0f94b4f5bab3230672e7f6a36bbab9587d247a72a6ac84e8f515c0ec` |
| `pipeline/fixtures/nrg-lotus-defense-queue.json` | `054ce1b7afc0d9e8cdf46f777bafe6eef22f93db762451ec00e498511ddbc0bc` |
| `pipeline/fixtures/nrg-lotus-queue-coverage.json` | `831e7f28e751399584e5be80a8f9ed234646dfeb8d3c071231bc650be9ed43ac` |
| `web/worked-case.js` | `dce635dca319f7720efb9169c519ff67ebce5cd845ad8d8e41fe9bc33ee87df3` |
| `web/worked-review.html` | `a2271fcafc6da85748c1aada62d7c30972a798fcdfd770f8212ba5050954eca9` |
| `web/app.js` | `e51f9bff897539ab515fd9ed6bdf24f0affeb4af3dcdbb97b2bcff45e0cbd285` |
| `web/index.html` | `6441c82ab7555513f01efcd65e6f290ae4496c2f78e03e0850d671b9499a9c77` |
| `web/styles.css` | `f0b54c0315748aa01e035b34c294570fda5a637f9a3ac2805c6fe210215e284e` |
| `pipeline/test_ux_regressions.py` | `59d645a5b44259ff437538d66c57b8f4f278b5efdedd4a33ae1b56079030fafb` |
| `pipeline/test_coach_flow.py` | `656576bd12088638d28dc6ab41212fc0a5f40913d962fc6493aa008ff35eefbb` |
| `pipeline/nrg_lotus_case.py` | `18ffb34704a9538d64763ff6b48df018fbbed7a58aa55ffd76a9c656ba5ebf7d` |
| `pipeline/queue_coverage.py` | `be60f280e2539c490e410a5ed7d144c52d6083e7988dde8f95ba7e850a8d1859` |

The defensive review states counts and feed-recorded event times only: 30 NRG Lotus attack rounds, 27 plants, Cloud9 11 wins with 10 after a plant and 1 without a plant, the observed player-count and site splits, and the five queued timelines. It makes no causal claim, does not estimate time saved and has not been validated by a coach.


## Model-run usability check (non-human)

On 2026-12-31, after no human coach was available, an external general model (StepFun `step-5`) role-played a Cloud9 analyst in a fresh headless Chrome profile against the live app. The harness sent the model only visible page text and a numbered list of visible controls, then executed the action the model returned (click, select, fill, press or finish). It did not expose source code, expected answers or hidden state. This was a model rollout and usability smoke test, not a human coach study, not a timed baseline and not validation from Cloud9 or any analyst.

### All harness runs

The fixed task script sent to the model was: find the NRG Lotus attack plant comparison; isolate the four Vyse Razorvine rounds in cell (23, 24); merge them into the queue; add all 14 lost B-site post-plants and six Evil Geniuses Icebox defensive Operator rounds; download the Markdown queue and copy its share link. The harness was run three times on the same live build family; reporting only the completed run would cherry-pick the record. The first two runs are failures that led to fixes.

| Run | Start (CST) | Turn count | Terminal state | Queue | What happened |
|---|---|---:|---|---|---|
| `step5_run1` | 2026-12-31 23:46 | 40 actions | max steps, no finish | 46 unique | Hit modal overlay click timeouts; could not find a control to add all 14 lost B-site rounds, so reported the task incomplete. Led to R11. |
| `step5_run2` | 2026-12-31 23:52 | 45 turns, 26 valid actions | parse errors, no final answer accepted | 50 unique, 17,837-byte Markdown | Completed the tasks then hit finish, but `max_tokens=1400` truncated the final JSON answer; later turns returned empty or invalid JSON. Led to harness `max_tokens=4500` and modal-backdrop filtering. |
| `step5_run3` | 2026-12-31 23:59 | 22 actions + finish | finish accepted | 50 unique, 17,837-byte Markdown | Valid run summarized below; no app or harness errors. |

The harness, prompts, raw step logs (`steps.json`, `transcript.md`) and downloaded Markdown for all runs are in `_deliverables/blind_test/` in the task workspace, outside this public repository. Action count excludes the finish turn in run 3; the earlier summary line of 23 actions includes it.

The valid run (`step5_run3`) completed all five tasks in 22 actions plus finish (23 turns):

- found the NRG Lotus attack plant comparison (27/30, 90.0% vs 76/104, 73.1%, grade B) and described it as a direction for review, not a proven exploit;
- isolated the four Vyse Razorvine rounds in cell (23, 24);
- added the four overlapping rounds and observed the queue merge them (30 unique rounds, 34 reasons kept);
- added all 14 lost B-site post-plants through the Self scout LOST modal and six Evil Geniuses Icebox defensive Operator rounds, ending with 50 unique rounds;
- downloaded a 17,837-byte Markdown review sheet and copied a 50-round share link.

The model also reported friction: the harness clicked the centre of the map canvas (an empty cell) rather than the populated cell; the distinction between the 10 even-player lost rounds and all 14 lost B rounds was not obvious; cast origins are not landing points; observed Operator engagements are not purchases; and the sample is small and dated. The first two findings led to R11 and R13 fixes. The model could see only the toast for the copied share link and did not independently reopen the link in a new browser; the share round-trip is covered separately by `pipeline/test_review_share.py` and `pipeline/test_coach_flow.py`.

A separate StepFun review of the R12 story and case raised the wording changes adopted in R13 (concrete round-state sentences instead of transitional lines such as "That changes the review question" and "the sharper split") and recommended keeping the model rollout in validation rather than the headline. Its strict grand-prize score was 33/50, down from the earlier Astra R8 score of 40/50, because it judged the missing human baseline as the dominant gap; that score is an external model opinion, not a judge result.


## R15 persona-prompted external model reviews (non-human)

On 2027-01-01, after the R15 browser fixes, two separate StepFun `step-5` calls were given explicit reviewer backgrounds and asked to review the R15 draft. They were told not to impersonate a named real person or claim to be a real judge or coach. Prompts and raw replies stay in the task workspace outside this public repository. These are external model opinions prompted with a persona, not human coaching, not a real judge score, not Cloud9 endorsement and not a timing baseline.

### Hackathon-judge lens

The prompt described a senior hackathon judge and former esports-analytics engineer who values working software, reproducible evidence, a clear decision and a 90-second demo, and does not reward polish, honesty alone or effort. The model scored the first R15 draft **38/50** (Technical 9, Design 8, Impact 6, Idea 7, Presentation 8), no first place, estimated 5-10%. It said the R15 fixes reduced the chance of a broken demo but did not close the impact gap: no human coach review or timing, 17 of 190 comparisons eligible across 5 of 38 samples with no grade A, and a holdout that improved only plant-rate error. Its ranked non-human actions were: push R15 and update validation hashes and labels; give the story one demo path and replace the open "what space / when" question with the existing seven-bin finding and its limit; add a one-page reproducibility manifest; make share-at-scale warn on length and default to Markdown above 8,000 characters.

Those actions were then applied: the story path and seven-bin sentence were rewritten from existing facts, `docs/reproducibility.md` was added, validation hashes and labels were updated, and the long-share button labels its character count and points to Markdown. The same judge persona rescored the revised draft **41/50** (Technical 10, Design 9, Impact 7, Idea 7, Presentation 8), still no first place and 5-10%. It marked the story, manifest and share actions addressed in the working tree and said the open items were committing and pushing the build, verifying the live Pages build, and recording the one-path demo; the human-coach gap remained unchanged. The score is a model opinion, not a judge result.

After R15 was pushed and verified live, the public story was updated, and a new 100-second R15 walkthrough was published as a release asset (`v9-demo`; synthetic narration, real deployed-page captures and the actual passing check rows), the same judge persona was shown the deployed package and the walkthrough sequence. It rescored the build **43/50** (Technical 10, Design 9, Impact 7, Idea 7, Presentation 10), still no first place (estimated 10-15%). It called the deployment-plus-demo fix addressed, named no remaining build fix, and said the next step was only to confirm the scheduled Public YouTube upload replaces the old Devpost embed and re-check the served file. It repeated that whether the finding, targets and practice block are tactically useful still needs a qualified coach. This 43/50 is another model opinion, not a judge result, and the walkthrough adds no human data. The same 100-second cut was later re-edited into a closer editorial layout with the same captures, check rows and claims; that 43/50 assessment was not rerun for the visual re-edit.

### VCT analyst lens

The prompt described a VCT Americas Tier-1 assistant coach and analyst with eight years in professional VALORANT, preparing a Lotus map review under time pressure. The model reviewed the product description and the actual five-round practice-block export, and said it could not click the live app. It rated usefulness **7/10** and trust **6/10**, calling the export an auditable review-lead generator rather than a finished practice plan. It pushed back on the 90.0% vs 73.1% comparison as a lead without matched economy, agents or utility; on the post hoc 5/7 coverage figure; on small descriptive player-count cells; and on the absence of VOD timecodes or clips. It judged the five round questions directly: R11's bounded 0:46-0:53 contrast was strongest, R4 was useful but assumed causation, and R15, R6 and R9 asked questions the event feed cannot answer without overreaching.

Its one-change recommendation was a clip-ready round card: a `VOD in/out` slot marked as coach-filled and not a video timestamp, a bounded question anchored to two recorded moments, and blank `Observation / Repeat change / Owner / Success check` fields, with the 10-minute plan labelled proposed rather than timed. That template was adopted in `practiceBlockMarkdown()` and regenerated in [`docs/examples/sightline-practice-block.md`](examples/sightline-practice-block.md): R4 now asks what the VOD shows from 0:49 to 1:13, R11 asks what information or utility Ethan had before the OXY kill at 0:53, R15 asks which post-plant kill most changed the 4v5 between 1:09 and 1:38, R6 asks where NRG's last player was by 1:18, and R9 asks for Cloud9's last known position and NRG's options by 1:00. The 10-minute block is labelled `Proposed 10-minute agenda`, and the session frame states it was not timed with a coach. The persona's remaining gap is human: VOD timecodes, causal judgement and actual timing still need a coach.
