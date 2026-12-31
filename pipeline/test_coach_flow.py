#!/usr/bin/env python3
"""Fresh-browser round-to-handoff check for the coach workflow and review queue.

Run from the repo root:
    python3 pipeline/test_coach_flow.py
    SIGHTLINE_BASE_URL=https://zyf2492313716-cloud.github.io/sightline/web/ python3 pipeline/test_coach_flow.py

Covers the actual clicks a reviewer takes:
  default brief -> open 30 rounds -> add all 30 -> utility map -> select
  Vyse Razorvine -> click cell 23,24 (4 rounds) -> add shown -> 30 unique
  rounds / 34 reasons -> copy share link -> fresh browser restore -> download
  Markdown -> reload; plus mobile 390x844 checks, methods rounding, self-scout
  wording, weapons mean-time note and the worked defensive-review queue.
"""
import functools
import http.server
import json
import os
import pathlib
import re
import sys
import threading

ROOT = pathlib.Path(__file__).resolve().parent.parent
FIXTURE = ROOT / "pipeline" / "fixtures" / "nrg-lotus-defense-queue.json"
TOKEN20 = (ROOT / "pipeline" / "fixtures" / "review-queue-20.txt").read_text().strip()


def open_browser(p):
    last_error = None
    for launch in (lambda: p.chromium.launch(channel="chrome", headless=True),
                   lambda: p.chromium.launch(headless=True)):
        try:
            return launch()
        except Exception as exc:
            last_error = exc
    raise AssertionError(f"could not launch Chrome or Chromium: {last_error}")


def run(base_url, shots_dir=None):
    from playwright.sync_api import sync_playwright
    shots = pathlib.Path(shots_dir) if shots_dir else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = open_browser(p)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        ctx.grant_permissions(["clipboard-read", "clipboard-write"])
        page = ctx.new_page()
        errors, bad_responses = [], []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("console", lambda msg: errors.append("console:" + msg.text) if msg.type == "error" else None)
        page.on("response", lambda r: bad_responses.append((r.status, r.url)) if r.status >= 400 else None)

        # 1. default brief loads
        page.goto(base_url, wait_until="networkidle")
        page.wait_for_function("() => document.querySelector('#priority .pr-title')?.textContent.includes('27 of 30')", timeout=20000)
        title = page.inner_text("#priority .pr-title")
        assert "NRG plant Lotus in 27 of 30 attack rounds" in title, title
        add_btn = page.inner_text("#priority-add")
        assert add_btn == "Add all 30 rounds to review", add_btn
        assert page.locator(".coach-item:visible").count() == 2, "both review prompts should be visible at 1440x900"
        assert "total" in page.inner_text("#player-scope").lower() or "65" in page.inner_text("#player-scope")
        assert "65 map rounds" in page.inner_text("#player-scope")
        if shots: page.screenshot(path=str(shots / "desktop-opponent-scout.png"), full_page=True)

        # 2. open 30 rounds modal and close it
        page.click("#priority-open")
        page.wait_for_selector("#rounds-modal:not([hidden])")
        assert "ALL 30" in page.inner_text("#modal-tabs").upper()
        assert page.locator("#rounds-list .rrow").count() == 30
        page.click("#modal-close")

        # 3. add all 30 from the priority card
        page.click("#priority-add")
        page.wait_for_function("() => document.querySelector('#nav-queue-count')?.textContent === '30'", timeout=10000)
        stored = page.evaluate("JSON.parse(localStorage.getItem('sightline-review-queue-v2') || '[]')")
        assert len(stored) == 30 and len({x["id"] for x in stored}) == 30

        # 4. utility map: NRG Lotus attack, Vyse Razorvine, click cell 23,24
        page.click('#mainnav button[data-view="utility"]')
        page.wait_for_selector("#view-utility:not([hidden])")
        page.select_option("#u-team", "NRG")
        page.select_option("#u-map", "lotus")
        page.click('#u-side button[data-side="attack"]')
        page.select_option("#u-agent", "vyse")
        page.wait_for_function("() => document.querySelector('#u-ability')?.value === 'razorvine' || [...document.querySelectorAll('#u-ability option')].some(o => o.value === 'razorvine')", timeout=10000)
        page.select_option("#u-ability", "razorvine")
        page.select_option("#u-bucket", "all")
        page.wait_for_function("() => document.querySelector('#u-map-title')?.textContent.includes('Razorvine')", timeout=10000)
        box = page.locator("#u-heat").bounding_box()
        assert box and box["width"] > 50, box
        cell = 23.5 / 36 * box["width"], 24.5 / 36 * box["height"]
        page.mouse.click(box["x"] + cell[0], box["y"] + cell[1])
        page.wait_for_function("() => { const c = document.querySelector('#u-cell-chip'); return c && !c.hidden && c.textContent.includes('23,24'); }", timeout=10000)
        chip = page.inner_text("#u-cell-chip")
        assert "4 casts" in chip, chip
        rounds_title = page.inner_text("#u-rounds-title")
        assert rounds_title.startswith("4 rounds match"), rounds_title
        visible_btn = page.inner_text("#u-queue-visible")
        assert visible_btn == "Add shown (4)", visible_btn
        if shots: page.screenshot(path=str(shots / "desktop-utility-cell.png"), full_page=True)

        # keyboard access: arrow key moves the selected cell, Enter clears it
        page.focus("#u-heat")
        page.keyboard.press("ArrowRight")
        page.wait_for_function("() => document.querySelector('#u-cell-chip')?.textContent.includes('24,24')", timeout=5000)
        page.keyboard.press("Enter")
        page.wait_for_function("() => document.querySelector('#u-cell-chip')?.hidden === true", timeout=5000)
        # click cell 23,24 again for the queue step
        page.mouse.click(box["x"] + cell[0], box["y"] + cell[1])
        page.wait_for_function("() => { const c = document.querySelector('#u-cell-chip'); return c && !c.hidden && c.textContent.includes('23,24'); }", timeout=10000)

        # 5. add shown 4 -> queue stays 30 unique, 34 reasons, 4 merged cards
        page.click("#u-queue-visible")
        page.wait_for_function("() => document.querySelector('#nav-queue-count')?.textContent === '30'", timeout=5000)
        stored = page.evaluate("JSON.parse(localStorage.getItem('sightline-review-queue-v2') || '[]')")
        assert len(stored) == 30 and len({x["id"] for x in stored}) == 30
        assert sum(len(x.get("reasons") or []) for x in stored) == 34, sum(len(x.get("reasons") or []) for x in stored)
        assert sum(1 for x in stored if len(x.get("reasons") or []) > 1) == 4
        assert sum(1 for x in stored if any("Razorvine" in r for r in (x.get("reasons") or []))) == 4

        # 6. review queue view: 30 unique, 1 group, 34 reasons, 4 merged cards
        page.click('#mainnav button[data-view="review"]')
        page.wait_for_selector("#view-review:not([hidden])")
        page.wait_for_function("() => document.querySelector('#q-summary')?.textContent.includes('30 unique rounds')", timeout=10000)
        summary = page.inner_text("#q-summary")
        assert summary == "30 unique rounds · 1 group · 3 series · 34 reasons kept", summary
        assert page.locator("#q-list .q-card").count() == 30
        assert page.locator("#q-list .q-merged").count() == 4
        if shots: page.screenshot(path=str(shots / "desktop-review-queue-30.png"), full_page=True)

        # 7. copy share link -> fresh browser context restores same queue
        page.click("#q-share")
        page.wait_for_function("() => document.querySelector('#toast')?.textContent.includes('copied') || document.querySelector('#toast')?.textContent.includes('Share')", timeout=5000)
        share_url = page.evaluate("navigator.clipboard.readText()")
        assert "#view=review&queue=" in share_url, share_url[:120]
        ctx2 = browser.new_context(viewport={"width": 1280, "height": 800})
        page2 = ctx2.new_page()
        err2 = []
        page2.on("pageerror", lambda err: err2.append(str(err)))
        page2.goto(share_url, wait_until="networkidle")
        page2.wait_for_function("() => document.querySelector('#q-summary')?.textContent.includes('30 unique rounds')", timeout=15000)
        assert page2.inner_text("#q-summary") == summary
        assert page2.locator("#q-list .q-card").count() == 30
        stored2 = page2.evaluate("JSON.parse(localStorage.getItem('sightline-review-queue-v2') || '[]')")
        assert {x["id"] for x in stored} == {x["id"] for x in stored2}
        assert sum(len(x.get("reasons") or []) for x in stored2) == 34
        assert not err2, err2
        ctx2.close()

        # 8. download Markdown, then reload and confirm persistence
        with page.expect_download() as dl_info:
            page.click("#q-download")
        dl = dl_info.value
        md_path = dl.path()
        md = pathlib.Path(md_path).read_text()
        assert md.startswith("# Sightline review queue\n")
        assert md.count("\n### ") == 30, md.count("\n### ")
        assert md.count("- Why it is here:") == 34, md.count("- Why it is here:")
        assert "30 rounds · 2025 VCT Americas GRID sample" in md
        page.reload(wait_until="networkidle")
        page.wait_for_function("() => document.querySelector('#q-summary')?.textContent.includes('30 unique rounds')", timeout=15000)
        assert page.inner_text("#q-summary") == summary

        # 9. methods view checks
        page.goto(base_url.rstrip("/") + "/#view=methods", wait_until="networkidle")
        page.wait_for_function("() => document.querySelector('#briefing')?.textContent.includes('Showing 4 of 17')", timeout=15000)
        body = page.text_content("#view-methods")
        assert "Showing 4 of 17 eligible comparison rows, including the featured row" in body
        assert "1 monitor-only row below is not counted" in body
        assert "Showing 4 of 17 eligible comparison rows · " not in body
        assert "54.5% vs 81.2%" in body and "54.5% vs 81.3%" not in body, "rounding mismatch on MIBR plant-rate row"
        assert "54.5% vs 81.2%" in page.inner_text("#briefing .briefing-others")
        assert "54.6% vs 81.2%" not in page.inner_text("#briefing .briefing-others")
        assert "Every rate has a visible denominator" not in body
        assert "Core comparisons show their sample sizes" in body
        if shots: page.screenshot(path=str(shots / "desktop-methods.png"), full_page=True)

        # 10. self-scout wording checks
        page.goto(base_url.rstrip("/") + "/#view=self", wait_until="networkidle")
        page.wait_for_function("() => document.querySelector('#finding')?.textContent.includes('10 lost even-player rounds')", timeout=15000)
        finding = page.text_content("#finding")
        assert "10 lost even-player rounds · 14 lost B plants overall" in finding
        assert "Start with the 10 lost even-player B-site post-plants" in finding
        assert "remaining 4 lost B-site post-plants" in finding

        # 11. weapons note and plural checks
        page.goto(base_url.rstrip("/") + "/#view=weapons&w_team=Evil%20Geniuses&w_map=icebox&w_side=defense&w_weapon=operator", wait_until="networkidle")
        page.wait_for_function("() => document.querySelectorAll('#w-rounds-list .rc-detail').length > 0", timeout=15000)
        wnote = page.inner_text("#w-players-note")
        assert "Mean t is the average time after barrier drop" in wnote, wnote
        details = page.locator("#w-rounds-list .rc-detail").all_inner_texts()
        assert any("damage event" in d for d in details), details[:2]
        assert not any(re.search(r"\b1 dmg events\b", d) for d in details), "singular damage event copy"
        assert page.locator("#w-players th", has_text="Mean t").count() == 1

        # 12. worked defensive-review queue opens in a fresh context
        q = json.loads(FIXTURE.read_text())
        expected = q["queue"]["items"]
        ids = [x["id"] for x in expected]
        compact = [[x["id"], x["kind"], x["date"], x["series"], x["game"], x["round"], x["side"],
                    1 if x["won"] else 0, x["team"], x["map"], x["title"], x["reasons"], x["filters"],
                    x["seriesId"], x["gameId"], x.get("priority", "")] for x in expected]
        import base64
        token = base64.urlsafe_b64encode(json.dumps(compact, ensure_ascii=False, separators=(",", ":")).encode()).decode().rstrip("=")
        ctx3 = browser.new_context(viewport={"width": 1280, "height": 900})
        page3 = ctx3.new_page()
        err3 = []
        page3.on("pageerror", lambda err: err3.append(str(err)))
        page3.goto(base_url, wait_until="networkidle")
        page3.wait_for_selector("#worked-case-open", timeout=15000)
        entry_text = page3.inner_text("#worked-case")
        assert "Worked example: 5 defensive rounds" in entry_text
        assert "Cloud9 reached 3v1 after the C plant in R11 and still lost. Compare with R4." in entry_text
        assert "not an automatic recommendation" in entry_text.lower()
        entry_href = page3.get_attribute("#worked-case-open", "href")
        assert entry_href == f"#view=review&queue={token}", entry_href[:80]
        page3.goto(base_url.rstrip("/") + "/" + entry_href, wait_until="networkidle")
        page3.wait_for_function("() => document.querySelector('#q-summary')?.textContent.includes('5 unique rounds')", timeout=15000)
        assert page3.inner_text("#q-summary") == "5 unique rounds · 1 group · 2 series · 5 reasons kept"
        assert page3.locator("#q-list .q-card").count() == 5
        badges = page3.locator("#q-list .q-badge").all_inner_texts()
        assert [b.upper() for b in badges] == ["DEFENSE REVIEW"] * 5, badges
        cards = page3.locator("#q-list .q-card")
        assert "comparison A" in cards.nth(0).inner_text(), "review order should start with comparison A"
        assert "comparison B" in cards.nth(1).inner_text()
        assert "Behind-state example" in cards.nth(2).inner_text()
        assert "No-plant contrast" in cards.nth(3).inner_text() and "No-plant contrast" in cards.nth(4).inner_text()
        qtext = page3.text_content("#q-list").lower()
        assert "cloud9 · lotus · defense" in qtext
        assert "5v4 at plant" in qtext and "3v2 at plant" in qtext and "4v5 at plant" in qtext
        assert "3v1 at 0:46" in qtext and "ethan killed oxy at 0:53" in qtext and "defused at 1:27" in qtext and "defused at 1:38" in qtext
        assert "2v3 at plant" not in qtext
        order = page3.evaluate("""async () => {
          const { compareQueueOrder } = await import("./app.js");
          const items = [
            {id: "a", kind: "defense", priority: 3, date: "2025-01-01"},
            {id: "b", kind: "defense", priority: 1, date: "2025-01-01"},
            {id: "c", kind: "scout", priority: null, date: "2025-02-01"},
            {id: "d", kind: "utility", priority: null, date: "2025-03-01"},
            {id: "e", kind: "defense", priority: null, date: "2025-04-01"},
            {id: "f", kind: "defense", priority: 2, date: "2025-01-01"}
          ];
          for (const x of items) for (const y of items) for (const z of items) {
            if (compareQueueOrder(x, y) < 0 && compareQueueOrder(y, z) < 0 && !(compareQueueOrder(x, z) < 0)) return ["cycle", x.id, y.id, z.id];
          }
          return [...items].sort(compareQueueOrder).map((x) => x.id);
        }""")
        assert order == ["b", "f", "a", "e", "d", "c"], order
        with page3.expect_download() as pb_info:
            page3.click("#q-practice")
        pb = pathlib.Path(pb_info.value.path()).read_text()
        assert pb.startswith("# Sightline practice block\n"), pb[:60]
        assert "5 rounds · 2025 VCT Americas GRID sample" in pb
        assert pb.count("\n### ") == 5, pb.count("\n### ")
        assert "## Start with these three" in pb and "VOD in/out:" in pb and "Observation:" in pb and "Repeat / change:" in pb and "Owner:" in pb and "Success check:" in pb
        assert "## Proposed 10-minute agenda" in pb and "0:00–2:00" in pb and "7:00–10:00" in pb
        assert "Overflow / cut first if time runs short: rounds 4–5 (2 remaining)." in pb
        assert "Round-clock anchors are not video timestamps" in pb
        assert pb.count("Question for the VOD:") == 5, pb.count("Question for the VOD:")
        assert "Question for the VOD: From 0:49 to 1:13, what does the VOD show between the 5v4 plant state and Cloud9's first post-plant kill?" in pb
        assert pb.count("Question for the VOD: What information or utility did Ethan have before the OXY kill at 0:53") == 1
        assert "From 0:49 to 1:13" in pb.split("### 1.")[1].split("### 2.")[0]
        assert "What information or utility did Ethan have" not in pb.split("### 1.")[1].split("### 2.")[0]
        assert "What information or utility did Ethan have" in pb.split("### 2.")[1].split("### 3.")[0]
        assert "3v1 at 0:46" in pb and "defused at 1:27" in pb and "No human coach has reviewed" in pb
        assert not err3, err3
        ctx3.close()

        # 13. mobile 390x844: no page overflow, all six nav buttons visible, KPI not clipped, table scrollable
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
        mp = mctx.new_page()
        merr = []
        mp.on("pageerror", lambda err: merr.append(str(err)))
        mp.goto(base_url, wait_until="networkidle")
        mp.wait_for_function("() => document.querySelector('#priority .pr-title')?.textContent.includes('27 of 30')", timeout=20000)
        width = mp.evaluate("({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
        assert width["sw"] <= width["iw"] + 1, width
        nav = mp.locator("#mainnav button")
        assert nav.count() == 6
        for i in range(6):
            bb = nav.nth(i).bounding_box()
            assert bb and bb["x"] >= 0 and bb["x"] + bb["width"] <= 390 + 1, (i, bb)
            assert nav.nth(i).is_visible()
        kpi_text = mp.inner_text("#kpis")
        assert "14 first kills in 30 attack rounds" in kpi_text, kpi_text
        clipped = mp.evaluate("""() => [...document.querySelectorAll('#kpis .kpi .b')].map(el => ({text: el.textContent, sw: el.scrollWidth, cw: el.clientWidth})).filter(x => x.sw > x.cw + 1)""")
        assert not clipped, clipped
        assert mp.inner_text(".timing-note").startswith("Bar labels are seconds after barrier drop")
        assert mp.locator("#timing-chart .cbar .x").first.inner_text() == "<45"
        assert mp.is_visible(".table-scroll-note")
        wrap = mp.locator("#player-table").locator("xpath=..")
        scrollable = wrap.evaluate("el => ({sw: el.scrollWidth, cw: el.clientWidth})")
        assert scrollable["sw"] > scrollable["cw"], scrollable
        assert "PLANT" in mp.inner_text("#player-table thead").upper()
        if shots: mp.screenshot(path=str(shots / "mobile-390.png"), full_page=True)
        # mobile review queue still usable on the prepared shared link
        mp.goto(base_url.rstrip("/") + f"/#view=review&queue={TOKEN20}", wait_until="networkidle")
        mp.wait_for_function("() => document.querySelector('#q-summary')?.textContent.includes('20 unique rounds')", timeout=15000)
        assert mp.locator("#q-list .q-card").count() == 20
        assert not merr, merr

        assert not errors, errors
        assert not bad_responses, bad_responses
        browser.close()
    return True


def main():
    base_env = os.environ.get("SIGHTLINE_BASE_URL")
    shots = None
    if "--shots" in sys.argv:
        shots = sys.argv[sys.argv.index("--shots") + 1]
    try:
        from playwright.sync_api import sync_playwright  # noqa: F401
    except ImportError as exc:
        raise SystemExit("Playwright is required: pip install playwright && playwright install chromium") from exc

    server = None
    if base_env:
        base_url = base_env if base_env.endswith("/") else base_env + "/"
    else:
        class QuietHandler(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *args):
                pass
        handler = functools.partial(QuietHandler, directory=str(ROOT))
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base_url = f"http://127.0.0.1:{server.server_port}/web/"
    try:
        run(base_url, shots)
    finally:
        if server:
            server.shutdown()
    print(f"coach flow checks passed against {base_url}: 30 rounds / 34 reasons / share round-trip / markdown / practice block / mobile 390 / worked case queue")


if __name__ == "__main__":
    main()
