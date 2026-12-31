# JetBrains tool usage

## 2026-12-31: IntelliJ IDEA 2026.3.2 with JetBrains Air and Junie Lite

The opponent-findings review was done in **IntelliJ IDEA 2026.3.2** (build 263.9005.84, macOS Apple silicon) using the built-in **JetBrains Air in IDEs** Agent Sessions window and **Junie Lite** on the free JetBrains Account tier. Two prompts asked Junie to review the uncommitted map-matched baseline diff in `pipeline/opponent_findings.py` read-only, then fix the stale counts, baseline gap, examples and the low-sample monitor comparator. The fix is the two-line comparator floor gate at `pipeline/opponent_findings.py:426-427`; the regenerated `web/data/findings.json` reports 17 eligible comparisons from 190 and the monitor row moved from MIBR on Abyss to Evil Geniuses on Fracture.

The complete evidence is in [`AI_SHOWCASE.md`](../AI_SHOWCASE.md), with verbatim prompts and Junie results in [`docs/jetbrains/junie-session-log.md`](jetbrains/junie-session-log.md), the full raw session transcript in [`docs/jetbrains/junie-session-transcript.md`](jetbrains/junie-session-transcript.md), the 2:21 walkthrough at https://youtu.be/wXvDvVN1RE4, and IDE screenshots in `docs/screenshots/jetbrains-diff-review.png` and `docs/screenshots/jetbrains-junie-report.png`. Verification after the session:

```bash
STL_DATA_DIR=../grid-data python3 pipeline/opponent_findings.py
python3 pipeline/test_findings.py
node --check web/app.js
git diff --check
```

The 2025.3 offline inspection history below is kept as the earlier JetBrains usage record and is still reproducible on its own.

## 2025.3: IntelliJ IDEA Community Edition offline inspections

Sightline was inspected with **JetBrains IntelliJ IDEA Community Edition 2025.3** (build IU-253.28294.334, macOS Apple silicon). No JetBrains license or paid tier is required.

## What was run

The project was opened in IntelliJ IDEA 2025.3 and the JavaScript, HTML and CSS files (`web/app.js`, `web/index.html`, `web/styles.css`) were analyzed with IntelliJ's offline inspection engine:

```bash
"/Applications/IntelliJ IDEA.app/Contents/MacOS/idea" inspect \
  "$PWD" docs/jetbrains-inspection-profile.xml /tmp/idea_out -format json
```

The saved profile enables JetBrains' built-in JavaScript inspections (`JSUnusedLocalSymbols`, `JSUnusedGlobalSymbols`, `JSUnusedAssignment`, `JSUnresolvedReference`). The first pass flagged two real issues in `web/app.js`: an unused `baseLine` constant and an unused `gridN` constant in `renderLayers()`, plus an ignored promise from the async `init()` call. All three were fixed by removing the dead constants and adding an explicit `.catch()` fallback for data-loading failures.

After adding the Coach's next move panel and the brief integration (2026-12-31), the inspection was re-run on a fresh copy of the repository. It reports no unused locals or ignored promises in `web/app.js`; the remaining findings are the known dynamic-data and pseudo-selector warnings listed below. `node --check web/app.js` also passes.

## Findings worth knowing

- `JSUnresolvedReference` reports browser globals and properties reached through the fetched JSON (`DATA` is loaded at runtime and has no TypeScript types). These are expected dynamic-data access warnings in a no-build vanilla JS app; the live page was loaded in Chrome at 1440 px to verify the same code paths.
- `CssInvalidHtmlTagReference` / `CssInvalidPseudoSelector` on `app.js` come from inside Canvas text strings (`fillText("WIDTH", ...)`), not CSS selectors.
- `RequiredAttributes` on `index.html` refers to an `<img>` whose `src` is assigned from `scout.json` at runtime so map selection stays data-driven.
- Spell checking flagged player handles and map callouts (e.g. `s0m`, `FNS`, `Brawk`).

## How it shaped the project

IntelliJ IDEA was used as the code editor and static-analysis gate for the web app; the pipeline runs from the project terminal. The inspection loop is also written into the repository as `docs/jetbrains-workflow.md` so judges can reproduce it with IntelliJ IDEA Community 2025.3.
