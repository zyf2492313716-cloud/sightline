# Junie session log — curated

Session `session-261231-163817-1jnl` · JetBrains Air in IntelliJ IDEA 2026.3.2 · Junie Lite · 2026-12-31.

Full raw transcript: [junie-session-transcript.md](junie-session-transcript.md). Tool trace is at the bottom.

## Prompt 1 (verbatim)

> Review the uncommitted diff in pipeline/opponent_findings.py. It changes the comparator from an all-map pooled baseline to a map-matched baseline for each opponent-map sample. Check whether eligibility counts, coverage reasons, evidence grading, featured/top selection and the low-sample monitor row remain internally consistent with the new baseline, and whether any claims in README.md or web/data/findings.json are now stale. Do not edit files yet. Report concrete findings with file:line and why they matter.

## Junie result 1 (verbatim)

### Findings

- **README counts and baseline description are stale** — `README.md:25` says the comparator pools all other samples, with 20 eligible comparisons, 6 eligible samples, 32 ineligible samples, and 170 excluded comparisons. The regenerated `web/data/findings.json:1` reports a map-matched comparator, 17 eligible comparisons, 5 eligible samples, and thus 33 samples with no eligible comparison and 173 excluded comparisons. Three of those exclusions are explicitly due to the map-matched baseline failing its minimum; update the method summary in `README.md:43` too. The JSON’s reason buckets are condition counts, not mutually exclusive totals: one comparison can contribute multiple threshold reasons, so they should not be summed to get 173 (`pipeline/opponent_findings.py:252-264`).

- **The README’s featured gap uses the obsolete comparator** — `README.md:27` presents NRG’s 90.0% plant rate against 66.3% across 457 rounds as the comparison baseline. Those figures remain in `allMapsBaseline`, but only as auxiliary context; the actual Lotus-matched baseline is 76/104 = 73.1%, making the gap 16.9 points (`web/data/findings.json:1`; `pipeline/opponent_findings.py:214-235`). The observed 27/30 and its Wilson interval remain unchanged.

- **README’s ranked examples and monitor case are stale** — `README.md:29` names MIBR’s Pearl plant rate and Sentinels’ Lotus retake rate as the next two signals, and G2 on Abyss as the monitor row. The current top rows after NRG are MIBR Lotus attack wins (6/22), MIBR Lotus plants (12/22), and MIBR Pearl attack wins (15/24); the monitor row is MIBR Abyss, 0/8 retakes (`web/data/findings.json:1`). The B/C/C/C/D grade sequence still matches the featured, three top rows, and monitor row.

- **Monitor row’s baseline is map-matched but below the stated comparator floor** — `pipeline/opponent_findings.py:422-436` filters the monitor candidate by its own 8–14 plants/series, but does not check the matched baseline’s minimum rounds or series. The current MIBR-Abyss row compares 0/8 against 8/11 from one series, although the baseline rule requires 15 plants and 2 series (`web/data/findings.json:1`; `pipeline/opponent_findings.py:470`). It is correctly marked Grade D and ineligible, but the displayed “vs 72.7% baseline” lacks a warning that the reference itself is under-sampled; the UI also states that the comparator must clear the floor (`web/app.js:574,578`).

### Checks that remain consistent

- Eligible comparisons are gated on the observed sample and the map-matched baseline meeting the same metric-specific denominator and series floors (`pipeline/opponent_findings.py:204-235`); coverage records the resulting baseline shortfalls (`:252-264`). The JSON’s 17 eligible count matches that logic.
- Evidence grading uses the map-matched baseline for both the gap and the Wilson/leave-one-series-out checks (`pipeline/opponent_findings.py:137-173`). NRG remains featured because it is the highest-ranked eligible row with at least three series; the top list then deduplicates and takes three other eligible rows (`:327-328`, `:381-416`).

No files were edited; this was a read-only review.

---

## Prompt 2 (verbatim)

> Fix the issues you found. Update README counts, baseline description and examples to match the regenerated map-matched findings. Fix the low-sample monitor row so it is only selected when its map-matched baseline also clears the same metric-specific minimum rounds/plants and series floor; if no candidate qualifies, omit it and keep web/app.js safe when inconclusive is null. Regenerate web/data/findings.json from ../grid-data, run your own consistency checks, and report changed files and verification results. Keep the edits minimal.

## Junie result 2 (verbatim)

Fixed monitor-only selection so a candidate is retained only when its map-matched retake baseline meets the 15-plant and 2-series floors. Regenerated the findings JSON and aligned the public examples and regression checks.

### Changes
- Updated `pipeline/opponent_findings.py` to skip monitor candidates with under-sampled baselines; no qualifying candidate remains `null`.
- Regenerated `web/data/findings.json` from `../grid-data`: 17 eligible comparisons from 190, with Evil Geniuses on Fracture as the monitor row (5/8 vs 2/16 baseline).
- Updated `README.md` and `docs/validation.md` counts, baseline descriptions, and examples; strengthened `pipeline/test_findings.py` to check comparator floors and allow a null monitor row.

### Verification
- `STL_DATA_DIR=../grid-data python3 pipeline/opponent_findings.py` completed successfully.
- `python3 pipeline/test_findings.py`, `node --check web/app.js`, independent JSON/document/hash checks, and `git diff --check` passed.

### Notes
- `web/app.js` already conditionally renders the monitor row and remains safe when `inconclusive` is null; it was not changed for this fix.

---

## Tool and edit trace — task 1

- Ran git diff -- pipeline/opponent_findings.py README.md web/data/findings.json
- Searched Found ""(baseline|comparison|coverage|eligible|featured|top|monitor|grade|reason|selection|scanned|status|recommendation)"" in web/data/findings.json
- Searched finding|baseline|eligible|sample|coverage|opponent|featured|top|monitor|grade|map
- Searched ^(def |class )|map_others|pooled|eligible|coverage|evidence|featured|top|monitor|low.sample|reason|selection
- Read pipeline/opponent_findings.py [115-489]
- Read README.md
- Read web/data/findings.json
- Searched MIN_ROUNDS|MIN_PLANTS|MIN_SERIES|baselineLabel|
- Read pipeline/opponent_findings.py [1-489]
- Ran python3 -c 'import json; d=json.load(open("web/data/findings.json")); print("scanned",d["scanned"]); print("selection",d["selection"]); print("coverage", {k:d["coverage"].get(k) for k in ("opponentMapSamples","comparisons","eligibleComp
- Searched 190 team-map|20 pass|6 of the 38|170 comparisons|NRG plant Lotus|MIBR|Sentinels|G2 Esports|pooled baseline from all other|pooled baseline|across 457|66\.3|23\.7
- Searched excludedReasons|eligibleSamples|eligibleComparisons|inconclusive|baselineScope|allMapsBaseline|evidenceScale|selection
- Ran python3 -c 'import json; d=json.load(open("web/data/findings.json")); print("coverage totals:",d["coverage"]["eligibleComparisons"],"eligible samples:",d["coverage"]["eligibleSamples"],"reason counts:",d["coverage"]["excludedReasons"]);
- Read pipeline/opponent_findings.py [192-350]
- Read web/app.js [538-658]
- Read README.md

## Tool and edit trace — task 2

- Searched pooled baseline from all other samples|457 other opponent attack rounds|21/24 Pearl|10/18 Lotus retake|G2 Esports on Abyss|170 comparisons|20 pass the sample rules|only 6 of the 38|eligible comparisons|inconclusive
- Ran git status --short && git diff -- pipeline/opponent_findings.py README.md web/app.js web/data/findings.json
- Ran test -d ../grid-data && printf 'grid-data present\n' || printf 'grid-data missing\n'; python3 --version
- Searched low_note = None|for \(team, map_slug\), rows_ in sorted\(samples.items\(\)\):|base = summarize\(others, spec\)
- Searched BRIEFING\.inconclusive|\binc\.
- Read docs/validation.md [108-222]
- Read README.md
- Failed to run python3 -c 'import json; d=json.load(open("web/data/findings.json")); x=d["inconclusive"]; floor=d["thresholds"]; print("monitor baseline:", x["baseline"]["rounds"], "plants /", x["baseline"]["series"], "series; required:", fl
- Edited pipeline/opponent_findings.py +2
- Ran STL_DATA_DIR=../grid-data python3 pipeline/opponent_findings.py
- Ran python3 -c 'import json; d=json.load(open("web/data/findings.json")); print("coverage", json.dumps({k:d["coverage"][k] for k in ("opponentMapSamples","comparisons","eligibleComparisons","eligibleSamples","excludedReasons")}, sort_keys=T
- Read docs/validation.md [110-224]
- Read README.md
- Edited README.md +3 -3
- Searched pipeline/test_findings.py
- Read docs/validation.md [110-225]
- Ran git status --short && git diff --stat && git diff -- README.md docs/validation.md pipeline/opponent_findings.py
- Read docs/validation.md [154-225]
- Read pipeline/test_findings.py
- Read web/app.js [535-655]
- Edited pipeline/test_findings.py +11 -7
- Edited docs/validation.md +2 -2
- Edited pipeline/test_findings.py +5 -1
- Ran python3 pipeline/test_findings.py
- Failed to run python3 -c 'import hashlib,json,pathlib; p=pathlib.Path("web/data/findings.json"); d=json.loads(p.read_text()); t=d["thresholds"]; assert d["scanned"]=={"samples":38,"comparisons":190,"eligible":17}; assert d["coverage"]["elig
- Ran if command -v node >/dev/null 2>&1; then node --check web/app.js; else printf 'node unavailable\n'; exit 127; fi
- Ran python3 -c 'import hashlib,json,pathlib; p=pathlib.Path("web/data/findings.json"); d=json.loads(p.read_text()); t=d["thresholds"]; assert d["scanned"]=={"samples":38,"comparisons":190,"eligible":17}; assert d["coverage"]["eligibleCompar
- Searched base\[
- Searched pooled baseline from all other samples|66\.3% across 457 other opponent attack rounds|MIBR on Abyss|G2 Esports on Abyss|20 pass the sample rules|170 rejected|only 6 of the 38
- Ran git diff --check && git status --short && git diff --stat
