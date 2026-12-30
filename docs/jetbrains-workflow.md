# JetBrains tool usage

Sightline was inspected with **JetBrains IntelliJ IDEA Community Edition 2025.3** (build IU-253.28294.334, macOS Apple silicon). No JetBrains license or paid tier is required.

## What was run

The project was opened in IntelliJ IDEA 2025.3 and the JavaScript, HTML and CSS files (`web/app.js`, `web/index.html`, `web/styles.css`) were analyzed with IntelliJ's offline inspection engine:

```bash
"/Applications/IntelliJ IDEA.app/Contents/MacOS/idea" inspect \
  "$PWD" /tmp/inspection_profile.xml /tmp/idea_out -format json
```

A small profile enabled JetBrains' built-in JavaScript inspections (`JSUnusedLocalSymbols`, `JSUnusedGlobalSymbols`, `JSUnusedAssignment`, `JSUnresolvedReference`). The first pass flagged two real issues in `web/app.js`: an unused `baseLine` constant and an unused `gridN` constant in `renderLayers()`, plus an ignored promise from the async `init()` call. All three were fixed by removing the dead constants and adding an explicit `.catch()` fallback for data-loading failures. A second pass reported zero unused-symbol and zero ignored-promise findings.

## Findings worth knowing

- `JSUnresolvedReference` reports browser globals and properties reached through the fetched JSON (`DATA` is loaded at runtime and has no TypeScript types). These are expected dynamic-data access warnings in a no-build vanilla JS app; the live page was loaded in Chrome at 1440 px to verify the same code paths.
- `CssInvalidHtmlTagReference` / `CssInvalidPseudoSelector` on `app.js` come from inside Canvas text strings (`fillText("WIDTH", ...)`), not CSS selectors.
- `RequiredAttributes` on `index.html` refers to an `<img>` whose `src` is assigned from `scout.json` at runtime so map selection stays data-driven.
- Spell checking flagged player handles and map callouts (e.g. `s0m`, `FNS`, `Brawk`).

## How it shaped the project

IntelliJ IDEA was used as the code editor and static-analysis gate for the web app; the pipeline runs from the project terminal. The inspection loop is also written into the repository as `docs/jetbrains-workflow.md` so judges can reproduce it with IntelliJ IDEA Community 2025.3.
