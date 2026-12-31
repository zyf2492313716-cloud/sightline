# Reproducibility manifest

One page for a judge or analyst who wants to check the numbers without trusting the prose. All paths are relative to the repository root.

## What this proves, and what it does not

This repository rebuilds every displayed count from the GRID event feeds through the scripts below. The pipeline is deterministic for fixed feeds and seeds; the four data JSON files and the worked-case fixtures are committed so the site can be read without the raw feed.

**It does not prove** that any opponent tendency is causal or predictive, that the featured comparison is an exploit, that a queue saves coaching time, or that a real coach or Cloud9 has reviewed it. Economy, agents, utility and round state are not matched across teams. The scan screened 190 comparisons without a multiple-comparison correction; 17 passed the sample rules and none earned grade A. Raw GRID events are not redistributed; the derived aggregates, round audit rows and SHA-256 hashes below are.

## Inputs

- 19 Cloud9 series from the 2025 VCT Americas stage in the GRID feed (starter: `cloud9esports/stl-hackathon-2026-grid-starter`).
- 965 rounds, 10 maps, 677 rounds with a recorded plant; 33,144 ability casts; 118 Operator kills and 36 Odin kills.
- `series.csv` SHA-256 `3c078d91f3c53764bb39f65a83674aa7bc14f5a4bc1dfb6e2e63df75af95ee10`; the 19 feed files total 20,204,839 bytes. Raw feeds stay outside this repository.

## Build and check

```bash
# Set the local GRID data directory (not committed)
export STL_DATA_DIR=../grid-data

# Data artifacts
python3 pipeline/build_scout.py
python3 pipeline/site_conversion.py
python3 pipeline/opponent_findings.py
python3 pipeline/backtest.py
python3 pipeline/tactics.py
python3 pipeline/nrg_lotus_case.py --check
python3 pipeline/queue_coverage.py --check

# Regression tests
python3 pipeline/test_findings.py
python3 pipeline/test_tactics.py
python3 pipeline/test_review_share.py
python3 pipeline/test_coach_flow.py
python3 pipeline/test_ux_regressions.py
```

The browser tests need Playwright with Chrome or bundled Chromium. `test_ux_regressions.py` and `test_coach_flow.py` start their own static server and a fresh browser context; the coach-flow test also accepts `SIGHTLINE_BASE_URL` for the deployed Pages build.

## Output hashes (R15 working tree, 2027-01-01)

| Artifact | SHA-256 |
|---|---|
| `web/data/scout.json` | `e7db9e9d2a449779ad7237fcfb5c4b37c7266c5a3901e57ed99c349be086aef7` |
| `web/data/findings.json` | `b24352dd2d17d635b0789634257fd920488060640ac4aa3b90a2ac2c3c9a470c` |
| `web/data/backtest.json` | `ae355a8f967899426cffcef1cb9fed206132cae831fefc1c5277ad07424d8b6e` |
| `web/data/site_conversion.json` | `c1c1f94174d19078009a7f244b5acdce7ecb9021dc619886069f8b1e6b95fefd` |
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

The bootstrap scripts use seed `20261231`; repeated runs on the same feed reproduce the four data JSON hashes. `pipeline/nrg_lotus_case.py` rebuilds the worked example and asserts the five-round queue, Markdown and `web/worked-case.js` agree.

## Eligibility funnel (opponent scan)

190 comparisons = 38 opponent-map samples x 5 metrics. 17 eligible, 173 rejected (a row can fail more than one rule):

| Check | Rows failing |
|---|---:|
| Fewer than 2 series | 160 |
| Fewer than 20 rounds | 138 |
| Fewer than 15 opponent plants (retake rate only) | 32 |
| Map-matched comparator below the sample floor | 3 |

5 of 38 samples produce at least one eligible comparison. Displayed grade mix: one B (NRG Lotus attack plant rate), three C (MIBR rows), one D monitor-only (Evil Geniuses Fracture retake rate, excluded from eligible counts); grade A is reserved and none earned. The scan is exploratory and has no multiplicity correction.

## Holdout check

Series-level chronological split; at least 8 earlier attack rounds on a team-map before predicting the next series; team rate shrunk toward the map league rate with `k = 20`; league prior `Beta(25, 25)`. Only attack plant rate beat the baseline: MAE 10.6 vs 14.8 points, paired series-cluster bootstrap difference -4.2 points (95% CI -5.8 to -2.8). Attack round win rate tied; defense was worse than the baseline. Full tables are in [`docs/validation.md`](validation.md).

## Source-of-truth rule

If prose and a data file disagree, the committed JSON wins. The numbers in the story and README were checked against `web/data/scout.json`, `web/data/findings.json`, `web/data/backtest.json` and `web/data/site_conversion.json` on 2027-01-01.
