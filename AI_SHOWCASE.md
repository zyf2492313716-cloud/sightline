# One real review inside IntelliJ IDEA

**Best AI-Powered Workflow Story submission for Sightline**  
Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026

This is not a highlight reel. It is the record of one real working-tree review done on 2026-12-31 inside IntelliJ IDEA 2026.3.2 with JetBrains Air in IDEs and Junie Lite. The change under review was already part of Sightline: a statistical baseline switch in `pipeline/opponent_findings.py`. Junie found three stale claims and one real bug in the monitor row, I made the policy call, and Junie implemented a two-line fix, regenerated the data, updated the docs, and ran the checks.

Watch the 2:21 walkthrough: https://youtu.be/wXvDvVN1RE4

## Session at a glance

- Project: Sightline, a VALORANT scouting desk for Cloud9, built for the same hackathon
- IDE: JetBrains IntelliJ IDEA 2026.3.2, build 263.9005.84, macOS Apple silicon
- Agent surface: JetBrains Air in IDEs, the Agent Sessions tool window built into IntelliJ IDEA 2026.3
- Agent: Junie Lite, free tier, no paid JetBrains AI subscription; session summary cost 0.0
- Session: `session-261231-163817-1jnl`, started 2026-12-31 16:38, about ten minutes of agent work
- Input: the uncommitted map-matched baseline diff in `pipeline/opponent_findings.py`, plus `README.md`, `web/data/findings.json`, `docs/validation.md`, `web/app.js`, and `pipeline/test_findings.py`
- Output: three stale documentation claims, one real comparator bug, a two-line gate, a regenerated findings JSON, aligned README and validation docs, a strengthened regression check, and a verified working tree

## 1. The setup

Sightline is a real submission, not a demo built for this prize. Earlier JetBrains use was IntelliJ IDEA Community Edition 2025.3 for offline inspections, documented in `docs/jetbrains-workflow.md`. That history is kept, including the inspection profile and the issues it caught in `web/app.js`.

On 2026-12-31 I installed IntelliJ IDEA 2026.3.2, signed in with a JetBrains account, and opened the Sightline repository. IntelliJ IDEA 2026.3 ships Air in IDEs as a built-in plugin, so the Agent Sessions window was available without a separate Air install. Junie was enabled there through the existing Junie CLI install and signed in with the same JetBrains account. The status bar showed Junie Lite, free tier. Every shell command Junie proposed required approval; I approved them one at a time with Allow once.

The repository already had an uncommitted diff from earlier work: `pipeline/opponent_findings.py` was switching the comparison baseline from all-map pooled to map-matched for each opponent-map sample. The code change was plausible enough to look finished. The question was whether the rest of the project still agreed with it.

The IDE state at review time is in `docs/screenshots/jetbrains-diff-review.png`: the code review view of `pipeline/opponent_findings.py` shows the map-matched diff and the eleven files in the working tree. That screenshot and the session screenshots are real captures of the IntelliJ IDEA window, not mockups.

## 2. Prompt one: read-only review

The first prompt, verbatim:

> Review the uncommitted diff in pipeline/opponent_findings.py. It changes the comparator from an all-map pooled baseline to a map-matched baseline for each opponent-map sample. Check whether eligibility counts, coverage reasons, evidence grading, featured/top selection and the low-sample monitor row remain internally consistent with the new baseline, and whether any claims in README.md or web/data/findings.json are now stale. Do not edit files yet. Report concrete findings with file:line and why they matter.

Junie read the diff, `README.md`, `web/data/findings.json`, `web/app.js`, and `pipeline/opponent_findings.py`. It ran read-only Python checks against the JSON, searched the old and new numbers, and came back with findings tied to files and lines. The curated result is in `docs/jetbrains/junie-session-log.md`; the complete raw transcript is in `docs/jetbrains/junie-session-transcript.md`.

What it found:

- Stale counts. `README.md` still said the comparator pools all other samples, with 20 eligible comparisons, 6 eligible samples, 32 ineligible samples, and 170 excluded comparisons. The regenerated `web/data/findings.json` reported a map-matched comparator, 17 eligible comparisons, 5 eligible samples, 33 samples with no eligible comparison, and 173 excluded comparisons. Three exclusions were caused specifically by the map-matched baseline falling below its minimum. It also noted that the excluded-reason buckets are condition counts, not mutually exclusive totals, so they must not be summed to get 173.
- Stale featured baseline. `README.md` quoted NRG's 90.0% Lotus plant rate against the pooled 66.3% across 457 rounds for a +23.7 point gap. The map-matched Lotus baseline is 76 of 104, 73.1%, so the gap is +16.9 points. The pooled number survives only as `allMapsBaseline`, an auxiliary column that is not used for the comparison.
- Out-of-date examples. The ranked examples and the monitor case in `README.md` no longer matched the data. The current top rows are MIBR Lotus attack wins 6/22, MIBR Lotus attack plants 12/22, and MIBR Pearl attack wins 15/24. The monitor row is no longer G2 on Abyss.
- A real bug in the monitor row. The low-sample monitor candidate was filtered on its own 8 to 14 plants or series window, but the map-matched baseline beside it was never checked against the same metric floor. At that point the monitor was MIBR on Abyss: 0 of 8 retakes displayed against 8 of 11, 72.7%, from a single series. The rule requires at least 15 plants and at least 2 series for a comparator. The row was correctly marked Grade D, monitor only, and ineligible, but the screen still printed "vs 72.7% baseline" with no warning that the reference itself was under-sampled. The UI copy in `web/app.js` even states that the comparator must clear the floor. The code skipped that check.

Junie confirmed the parts that were already consistent: eligibility gating on both observed and baseline samples, evidence grading using the map-matched baseline for the gap and the Wilson and leave-one-series-out checks, and the featured and top selection rules. No files were edited in this pass.

## 3. The human decision

There were two ways to fix the monitor finding.

Add a warning label to the under-sampled baseline and keep the comparison visible. This is the smaller diff, and it is what the first pass hinted at. I rejected it because the row would still put a single-series 72.7% reference on the scout's screen as if it were usable. A warning label does not stop a reader from acting on the number.

Instead, enforce the same floor on the comparator and omit the monitor row when no candidate qualifies. If a candidate's map-matched baseline has fewer rounds or series than the threshold, it does not become the monitor example. The row is optional by design: no qualifying candidate means `inconclusive` is null, and `web/app.js` already renders the row conditionally and safely. The all-map pooled baseline stays visible only as an explicitly labeled auxiliary column.

That decision, not the code edit, is the part I would point to as human judgment in this workflow. Junie supplied the evidence and the implementation; the gate-or-warn policy was mine.

## 4. Prompt two: implement, regenerate, verify

The second prompt, verbatim:

> Fix the issues you found. Update README counts, baseline description and examples to match the regenerated map-matched findings. Fix the low-sample monitor row so it is only selected when its map-matched baseline also clears the same metric-specific minimum rounds/plants and series floor; if no candidate qualifies, omit it and keep web/app.js safe when inconclusive is null. Regenerate web/data/findings.json from ../grid-data, run your own consistency checks, and report changed files and verification results. Keep the edits minimal.

The fix is two lines inside the monitor loop in `pipeline/opponent_findings.py`, lines 426 and 427:

```python
            base = summarize(others, spec)
            if base["rounds"] < MIN_PLANTS or base["series"] < MIN_SERIES:
                continue
```

If the map-matched baseline does not clear the plant floor and the series floor, the candidate is skipped. If every candidate is skipped, the monitor result is null and the UI omits the row. The existing eligibility gate for the observed sample is untouched.

Junie then ran the pipeline against the sibling GRID data directory, regenerated `web/data/findings.json`, updated the counts, baseline description, and examples in `README.md` and `docs/validation.md`, and strengthened `pipeline/test_findings.py` to check comparator floors and allow a null monitor row. `web/app.js` did not need a change. Its final report is in `docs/screenshots/jetbrains-junie-report.png` and in the wrapped video.

Files changed by the fix pass, from Junie's own report:

- Updated `pipeline/opponent_findings.py`, +2 lines
- Updated `README.md`, +3 and -3 lines
- Updated `pipeline/test_findings.py`, +15 and -7 lines
- Updated `docs/validation.md`, +2 and -2 lines
- Regenerated `web/data/findings.json` from `../grid-data`

Before and after the fix:

- Before: MIBR on Abyss, 0 of 8 retakes against 8 of 11, 72.7%, baseline from 1 series. Baseline failed the 15-plant and 2-series floor.
- After: Evil Geniuses on Fracture, 5 of 8 retakes against 2 of 16, 12.5%, baseline from 2 series. Still Grade D, monitor only, ineligible.
- Featured row after the fix: NRG on Lotus attack plants, 27 of 30, 90.0%, against 76 of 104, 73.1%, a gap of +16.9 points across 3 observed series and 10 baseline series. The all-map pooled figure, 303 of 457, 66.3%, is labeled as auxiliary.
- Coverage after the fix: 38 opponent-map samples, 190 comparisons, 17 eligible comparisons, 5 eligible samples, and 3 comparisons excluded because the map-matched baseline fell below the minimum sample.

## 5. Verification

Junie reported that the pipeline completed, the regression test passed, `node --check web/app.js` passed, independent JSON, document, and hash checks passed, and `git diff --check` passed. I did not stop at the agent's report; I re-ran the pipeline and the same checks myself from the repository root:

```bash
STL_DATA_DIR=../grid-data python3 pipeline/opponent_findings.py
python3 pipeline/test_findings.py
node --check web/app.js
git diff --check
```

The regression test printed:

```text
findings regression checks passed: 17 eligible, featured map-matched, monitor-only excluded
```

The regenerated `web/data/findings.json` is 50,036 bytes with SHA-256 `b24352dd2d17d635b0789634257fd920488060640ac4aa3b90a2ac2c3c9a470c`. Its `scanned` block reports 38 samples, 190 comparisons, and 17 eligible. Its excluded-reason counts are 32 for fewer than 15 opponent plants, 160 for fewer than 2 series, 138 for fewer than 20 rounds, and 3 for a map-matched baseline below the minimum sample. Those are condition counts, not a partition; one comparison can contribute more than one reason.

I also replaced the stale `docs/screenshots/opponent-brief.png` with a fresh capture of the live page after regeneration. The old image still showed the pooled 66.3% gap and the old sample counts; the new image shows 76 of 104, 73.1%, and the 17-of-190 eligible rows. Leaving the old screenshot in the README would have contradicted the corrected text, so it is part of the same fix.

The GRID raw feeds are intentionally not committed. To reproduce, place the extracted `grid-data` directory next to the repository and use `STL_DATA_DIR=../grid-data`. Without that variable the pipeline uses its documented default and the regression test in this repository still checks the committed aggregate JSON and documentation invariants.

## 6. What was faster by hand and what was not

I do not think Junie replaced the whole task, and the video says so.

Tasks that stayed with me, and would have been about two minutes of manual work: running the pipeline and reading the final `git diff`. One one-off hash check in Junie's session needed two shell quoting attempts before it ran correctly, which is a normal sign that command execution is not magic. The gate-or-warn policy was a human judgment; Junie did not choose it. Those points are the "still faster by hand" side of the story.

Where Junie clearly paid off: sweeping a 50 kilobyte JSON against `README.md`, `docs/validation.md`, `README` examples, and the UI copy found three stale claims that were easy to miss because each one was locally plausible. More importantly, it caught the monitor comparator hole: a row that was correct on its own sample, correct in its grade, and still wrong in what it compared against. That is the kind of inconsistency that survives a casual skim. It also drafted the regression check for the 17-eligible and 5-sample shape and for the comparator floor. Two prompts produced a working fix and a clean verification trail in one roughly ten-minute session, with no paid JetBrains AI plan.

## 7. Evidence index

All evidence is in the repository. Relative links work from this file.

- Walkthrough video, 2:21, unlisted YouTube: https://youtu.be/wXvDvVN1RE4. Synthetic narration over real screenshots and session logs; not a live screen recording.
- Raw Junie transcript: `docs/jetbrains/junie-session-transcript.md`. Complete session transcript, with local paths sanitized.
- Curated session log: `docs/jetbrains/junie-session-log.md`. Verbatim prompts, verbatim Junie results, tool and edit trace.
- IDE screenshots: `docs/screenshots/jetbrains-diff-review.png` for the code review and working tree; `docs/screenshots/jetbrains-junie-report.png` for the final report inside IntelliJ IDEA.
- Updated site screenshot: `docs/screenshots/opponent-brief.png`.
- Data: `web/data/findings.json`.
- Docs updated by the session: `README.md`, `docs/validation.md`.
- Regression check: `pipeline/test_findings.py`.
- Pipeline under review: `pipeline/opponent_findings.py`.
- Earlier JetBrains history: `docs/jetbrains-workflow.md` and `docs/jetbrains-inspection-profile.xml`.

## 8. Honest notes

This session used Junie Lite, the free tier, signed in with a JetBrains account. It was not a paid JetBrains AI plan and the session summary records cost 0.0. The raw session is preserved as the primary record; the video is a narrated slide walkthrough assembled from the same screenshots and log so a reviewer can hear the story in two minutes without reading a 320 kilobyte transcript first. The work was done on 2026-12-31, and the earlier IDEA Community 2025.3 inspection work is kept separately in `docs/jetbrains-workflow.md`. `web/app.js` already had safe conditional rendering for a null monitor row, so the agent correctly left it alone instead of padding the diff.

If a judge opens only one thing, open `docs/jetbrains/junie-session-log.md` and compare the two verbatim prompts with the pipeline diff. If a judge opens two things, watch https://youtu.be/wXvDvVN1RE4 next.
