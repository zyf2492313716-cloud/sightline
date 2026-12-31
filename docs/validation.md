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

The interval treats rounds as independent. Rounds inside one series share a map, opponent, patch and stretch of form, so the interval is descriptive, not a formal cluster-robust confidence statement. The series-cluster bootstrap and leave-one-series-out checks above are the cluster-aware sensitivity; even they remain descriptive.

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

## Opponent brief findings engine

`pipeline/opponent_findings.py` turns the same GRID rounds into a repeatable scan of opponent-map tendencies. It enumerates 38 opponent-map samples and 190 team-map-metric comparisons across five descriptive metrics: attack round win rate, attack plant rate, post-plant conversion, defense round win rate and defense retake rate. A comparison is eligible only with at least 20 rounds (or 15 opponent plants for retake rate) and at least 2 series.

Each sample's rate is compared with the pooled rate from all other opponent-map samples for the same metric; ranking is `|gap in points| × sqrt(min(denominator, 60))`. Of the 190 comparisons, 20 pass the sample rules. The featured brief is the highest-ranked eligible comparison with at least three series:

- **NRG on Lotus attack — plant rate 27/30 (90.0%)** vs 303/457 (66.3%) across other opponent attack rounds, +23.7 points, 3 series, Wilson 95% CI 74.4–96.5%. Post-plant conversion is 17/27 (63.0%), so the note sends review to pre-plant map control and retake utility. It lists all 30 round IDs, filterable to the 27 plants and 3 no-plant rounds.
- Other eligible signals shown: MIBR on Lotus attack win rate 6/22 (27.3%) vs 50.8% baseline (2 series); MIBR on Pearl plant rate 21/24 (87.5%) vs 66.7% baseline (2 series); Sentinels on Lotus retake rate 10/18 (55.6%) vs 31.9% baseline (2 series).
- Inconclusive, monitor-only: G2 Esports on Abyss retake rate 8/11 (72.7%) vs 31.9% baseline, but only 1 series and below the 15-plant threshold.

These are descriptive, exploratory review targets, not causal claims or match predictions. Economy, composition, opponent quality and round context are not controlled; thresholds and multiple comparisons were not adjusted with a formal significance test. Every brief carries a falsification condition and its contributing round IDs. The JSON is `web/data/findings.json`, written without raw events.

### Evidence grades in the brief

Each brief row carries an evidence grade so five signals are not read as equally strong:

| Grade | Rule | Rows in this scan |
|---|---|---:|
| A | Pre-registered or held-out validation with independent coding | 0 (reserved; not awarded by this scan) |
| B | At least 3 series, at least 30 denominator rounds, leave-one-series-out gap keeps its sign, Wilson 95% CI excludes the pooled baseline | 1 |
| C | Passes sample thresholds but misses at least one B check | 3 |
| D | Below the sample threshold; monitor only | 1 |

- **B — NRG Lotus attack plant rate:** 27/30 (90.0%) vs 303/457 (66.3%), +23.7 points; leave-one-series-out +17.9 to +28.1 points; Wilson 95% CI 74.4–96.5% clears the 66.3% baseline.
- **C — MIBR Lotus attack win rate:** 6/22 (27.3%) vs 50.7%, −23.5 points; 2 series; leave-one-series-out −38.2 to −15.0 points; Wilson CI clears the baseline, but the series count misses the B rule.
- **C — MIBR Pearl attack plant rate:** 21/24 (87.5%) vs 66.7%, +20.8 points; 2 series; leave-one-series-out +8.3 to +33.3 points; Wilson CI clears, series count misses.
- **C — Sentinels Lotus defense retake rate:** 10/18 (55.6%) vs 31.9%, +23.6 points; 2 series; leave-one-series-out +1.4 to +45.9 points; Wilson CI clears, series count misses.
- **D — G2 Esports Abyss retake rate:** 8/11 (72.7%) vs 31.9%, 1 series and 11 opponent plants; shown only as monitor-only.

The five rows are the featured brief, the next three ranked eligible comparisons and the top monitor-only row. Only these five graded rows are published in `findings.json`; the other 16 eligible comparisons are reproducible by running the pipeline, not stored in the shipped JSON. Grade B is the ceiling here because nothing in this observational scan is a held-out or pre-registered test.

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
STL_DATA_DIR=../grid-data python pipeline/site_conversion.py
STL_DATA_DIR=../grid-data python pipeline/opponent_findings.py
STL_DATA_DIR=../grid-data python pipeline/backtest.py
STL_DATA_DIR=../grid-data python pipeline/build_scout.py
```

`site_conversion.py` writes `web/data/site_conversion.json`. It asserts the Lotus plant total against the scout output (`115` Cloud9 plants) and checks the headline counts against the per-site sums before writing, so a silent double count fails the run instead of changing the page.

## Files

- `web/data/site_conversion.json` — headline, per-site aggregates, thresholds, site centres, contributor round rows, and `roundState` (event-replayed alive-at-plant strata, standardised rates, series-cluster bootstrap, leave-one-series-out sensitivity, replay audit and first-kill counts).
- `web/data/findings.json` — ranked opponent briefs with evidence grades, pooled baselines, thresholds, scan counts and contributing round rows.
- `docs/screenshots/opponent-brief.png` — the featured NRG Lotus opponent brief.
- `pipeline/opponent_findings.py` — opponent-map scan, baseline comparison, ranking and JSON writer.
- `web/data/backtest.json` — holdout targets, MAE, baseline comparisons and example predictions.
- `docs/screenshots/radar-validation.png` — 10-map radar overlay.
- `pipeline/site_conversion.py` — site assignment, Wilson intervals, thresholds and JSON writer.
- `pipeline/backtest.py` — chronological holdout harness.
