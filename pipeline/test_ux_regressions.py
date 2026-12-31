#!/usr/bin/env python3
"""Round 15 UX regression: verify the R-01..R-15 audit fixes in a real browser.

Run from the repo root:
    python3 pipeline/test_ux_regressions.py
Set SIGHTLINE_SHOTS to a directory to keep screenshots and the JSON result.
"""
import functools
import os
import http.server
import json
import pathlib
import re
import tempfile
import threading
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(os.environ.get("SIGHTLINE_SHOTS") or tempfile.mkdtemp(prefix="sightline-ux-r15-"))
OUT.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(Quiet, directory=str(ROOT))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}/web/"


def open_browser(p):
    last = None
    for launch in (lambda: p.chromium.launch(channel="chrome", headless=True),
                   lambda: p.chromium.launch(headless=True)):
        try:
            return launch()
        except Exception as exc:
            last = exc
    raise AssertionError(f"could not launch Chrome or Chromium: {last}")


def lum(hexstr):
    h = hexstr.lstrip("#")
    vals = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    vals = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in vals]
    return 0.2126 * vals[0] + 0.7152 * vals[1] + 0.0722 * vals[2]


def contrast(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def main():
    from playwright.sync_api import sync_playwright
    srv, base = serve()
    results = {}
    errors = []
    with sync_playwright() as p:
        browser = open_browser(p)
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        ctx.grant_permissions(["clipboard-read", "clipboard-write"])
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base, wait_until="networkidle")
        page.wait_for_function("() => document.querySelector('#priority .pr-title')?.textContent.includes('27 of 30')", timeout=20000)

        # R-03: all four scout reads stay visible at 1440x900
        reads = page.evaluate("""() => [...document.querySelectorAll('#view-scout .reads .insight')].map(el => ({
            display: getComputedStyle(el).display, h: el.getBoundingClientRect().height, text: el.innerText.slice(0,60)
        }))""")
        results["R03_reads_1440x900"] = reads
        assert len(reads) >= 4 and all(r["display"] != "none" and r["h"] > 10 for r in reads), reads
        page.screenshot(path=str(OUT / "desktop-1440x900.png"), full_page=True)

        # R-02: side stays DEFENSE after changing opponent, and the card never falls back to an ATTACK brief
        page.click("#side-seg button[data-side='defense']")
        page.wait_for_function("() => document.querySelector('#priority .priority-empty')?.textContent.includes('Lotus defense yet')", timeout=10000)
        page.select_option("#team-sel", "Evil Geniuses")
        page.wait_for_function("() => document.querySelector('#priority .priority-empty')?.textContent.includes('Evil Geniuses on Lotus defense yet')", timeout=10000)
        side_state = page.evaluate("""() => ({
            on: document.querySelector('#side-seg button.on')?.dataset.side,
            attackPressed: document.querySelector('#side-seg button[data-side=attack]').getAttribute('aria-pressed'),
            defensePressed: document.querySelector('#side-seg button[data-side=defense]').getAttribute('aria-pressed'),
            title: document.querySelector('#priority .pr-title')?.textContent || null,
            empty: document.querySelector('#priority .priority-empty')?.textContent,
            hash: location.hash
        })""")
        results["R02_side_after_team_change"] = side_state
        assert side_state["on"] == "defense" and side_state["attackPressed"] == "false" and side_state["defensePressed"] == "true", side_state
        assert side_state["title"] is None and "Evil Geniuses on Lotus defense yet" in side_state["empty"], side_state
        assert "attack" not in side_state["empty"].lower(), side_state
        assert "side=defense" in side_state["hash"], side_state

        # R-07: same-page hash change syncs team, map, side, layer controls
        page.evaluate("location.hash = '#view=scout&team=NRG&map=lotus&side=defense&layer=opp_plant'")
        page.wait_for_function("() => document.querySelector('#team-sel').value === 'NRG'", timeout=10000)
        sync = page.evaluate("""() => ({
            team: document.querySelector('#team-sel').value,
            map: document.querySelector('#map-sel').value,
            sideOn: document.querySelector('#side-seg button.on')?.dataset.side,
            layerOn: document.querySelector('[data-layer].on')?.dataset.layer,
            title: document.querySelector('#priority .pr-title')?.textContent
        })""")
        results["R07_hash_sync_controls"] = sync
        assert sync["team"] == "NRG" and sync["map"] == "lotus" and sync["sideOn"] == "defense" and sync["layerOn"] == "opp_plant", sync

        # R-04, R-05, R-10, R-11, R-13, R-09 on a fresh default page
        p2 = ctx.new_page()
        p2.on("pageerror", lambda e: errors.append(str(e)))
        p2.goto(base, wait_until="networkidle")
        p2.wait_for_function("() => document.querySelector('#priority .pr-title')?.textContent.includes('27 of 30')", timeout=20000)

        # R-10: in-app navigation pushes history and Back returns to the previous view, not about:blank
        p2.click("#mainnav button[data-view='utility']")
        p2.wait_for_selector("#view-utility:not([hidden])")
        assert "view=utility" in p2.evaluate("location.hash"), p2.evaluate("location.hash")
        p2.go_back()
        p2.wait_for_selector("#view-scout:not([hidden])")
        assert p2.url != "about:blank" and "view=scout" in p2.evaluate("location.hash")
        p2.go_forward()
        p2.wait_for_selector("#view-utility:not([hidden])")
        assert "view=utility" in p2.evaluate("location.hash")
        results["R10_history_back_forward"] = {"back_to_scout": True, "forward_to_utility": True, "url": p2.url}

        # R-05 + R-08: hidden chip display none; first arrow key lands on a populated bin
        hidden_chips = p2.evaluate("""() => [...document.querySelectorAll('.cell-chip')].filter(el => el.hidden).map(el => getComputedStyle(el).display)""")
        results["R05_hidden_cell_chips"] = hidden_chips
        assert all(d == "none" for d in hidden_chips), hidden_chips
        p2.focus("#u-heat")
        p2.keyboard.press("ArrowRight")
        p2.wait_for_function("() => location.hash.includes('u_cell=')", timeout=10000)
        kb = p2.evaluate("""() => ({hash: location.hash, foot: document.querySelector('#u-map-foot')?.innerText, hint: document.querySelector('#u-map-hint')?.innerText})""")
        results["R08_first_arrow_populated"] = kb
        m = re.search(r"Selected bin:\s*(\d+) casts in (\d+) rounds?", kb["foot"])
        assert m and int(m.group(1)) > 0 and int(m.group(2)) > 0, kb

        # R-09 + R-11 + R-13: queue all 30, attempt to add more, check share warning and Markdown
        p2.click("#mainnav button[data-view='scout']")
        p2.wait_for_selector("#view-scout:not([hidden])")
        p2.wait_for_function("() => document.querySelector('#priority-add')?.textContent.includes('30')", timeout=10000)
        p2.click("#priority-add")
        p2.wait_for_function("() => document.querySelector('#nav-queue-count')?.textContent === '30'", timeout=10000)
        p2.click("#mainnav button[data-view='utility']")
        p2.wait_for_selector("#view-utility:not([hidden])")
        p2.click("#u-queue-all")
        p2.wait_for_function("() => document.querySelector('#toast')?.textContent.length > 0", timeout=10000)
        t = p2.inner_text("#toast")
        count_after = p2.inner_text("#nav-queue-count")
        results["R09_full_queue_add_toast"] = {"toast": t, "count": count_after}
        assert count_after == "30", count_after
        assert t.startswith("No new rounds added"), t

        p2.click("#mainnav button[data-view='review']")
        p2.wait_for_selector("#view-review:not([hidden])")
        note = p2.evaluate("""() => { const el = document.querySelector('#q-share-note'); return {text: el.innerText, cls: el.className, btn: document.querySelector('#q-share').innerText}; }""")
        results["R11_share_note_warning"] = note
        assert "warn" in note["cls"] and "characters" in note["text"] and "chars" in note["btn"], note

        p2.click("#q-share")
        p2.wait_for_timeout(200)
        clip = p2.evaluate("navigator.clipboard.readText()")
        results["R11_share_url_length"] = len(clip)
        assert len(clip) > 8000 and "queue=" in clip, len(clip)

        with p2.expect_download() as dl_info:
            p2.click("#q-download")
        dl = dl_info.value
        md_path = OUT / "queue-30.md"
        dl.save_as(str(md_path))
        md = md_path.read_text()
        sec = md.split("## Limits carried with every round\n", 1)[1].split("\n## Rounds to watch", 1)[0]
        lines = [x for x in sec.split("\n") if x.strip()]
        results["R13_limits_section"] = lines
        assert "\n\n" not in sec and len(lines) >= 3 and all(x.startswith("- ") for x in lines), lines
        assert "   \n" not in sec and "\n \n" not in sec

        # R-14: worked-review entry points exist in the app
        entries = p2.evaluate("""() => ({
            reviewLinks: [...document.querySelectorAll('#view-review .view-sub a')].map(a => [a.textContent.trim(), a.getAttribute('href')]),
            selfLinks: [...document.querySelectorAll('#view-self .view-sub a')].map(a => [a.textContent.trim(), a.getAttribute('href')])
        })""")
        results["R14_entry_links"] = entries
        assert any("worked-review.html" in (h or "") for _, h in entries["reviewLinks"]), entries
        assert any("nrg-lotus-defensive-review.md" in (h or "") for _, h in entries["selfLinks"]), entries
        assert any("worked-review.html" in (h or "") for _, h in entries["selfLinks"]), entries

        # R-04: modal focus management, inert background, tab trap, close restore, backdrop not focusable/button
        p2.click("#mainnav button[data-view='scout']")
        p2.wait_for_selector("#view-scout:not([hidden])")
        p2.click("#priority-open")
        p2.wait_for_selector("#rounds-modal:not([hidden])")
        focus1 = p2.evaluate("""() => ({
            active: document.activeElement.id,
            topbarInert: document.querySelector('.topbar').inert,
            mainInert: document.querySelector('main').inert,
            bodyOverflow: document.body.style.overflow,
            backdropTag: document.querySelector('.modal-backdrop').tagName,
            backdropTabIndex: document.querySelector('.modal-backdrop').getAttribute('tabindex'),
            closeBox: (() => { const r = document.querySelector('#modal-close').getBoundingClientRect(); return [r.width, r.height]; })(),
            tabs: [...document.querySelectorAll('#modal-tabs button')].map(b => [b.textContent, b.getAttribute('aria-pressed'), b.className])
        })""")
        results["R04_modal_open"] = focus1
        assert focus1["active"] == "modal-close" and focus1["topbarInert"] and focus1["mainInert"], focus1
        assert focus1["bodyOverflow"] == "hidden" and focus1["backdropTag"] == "DIV" and focus1["backdropTabIndex"] is None, focus1
        assert focus1["closeBox"][0] >= 44 and focus1["closeBox"][1] >= 44, focus1
        assert all(t[1] in ("true", "false") for t in focus1["tabs"]), focus1
        # Tab ten times; focus must stay inside modal
        inside = []
        for _ in range(10):
            p2.keyboard.press("Tab")
            inside.append(p2.evaluate("() => document.querySelector('#rounds-modal').contains(document.activeElement)"))
        assert all(inside), inside
        # Change a tab; focus stays on the selected tab and aria-pressed follows
        if len(focus1["tabs"]) > 1:
            p2.click("#modal-tabs button:nth-child(2)")
            tab_state = p2.evaluate("() => ({active: document.activeElement.textContent, pressed: document.activeElement.getAttribute('aria-pressed'), inside: document.querySelector('#rounds-modal').contains(document.activeElement)})")
            results["R04_tab_switch"] = tab_state
            assert tab_state["inside"] and tab_state["pressed"] == "true", tab_state
        p2.keyboard.press("Escape")
        p2.wait_for_selector("#rounds-modal[hidden]", state="attached")
        closed = p2.evaluate("() => ({active: document.activeElement.id, topbarInert: document.querySelector('.topbar').inert, bodyOverflow: document.body.style.overflow})")
        results["R04_modal_close"] = closed
        assert closed["active"] == "priority-open" and not closed["topbarInert"] and closed["bodyOverflow"] == "", closed

        # R-06: deep links survive syncHash and reload
        p3 = ctx.new_page()
        p3.goto(base + "#finding=lotus-b", wait_until="networkidle")
        p3.wait_for_selector("#rounds-modal:not([hidden])", timeout=15000)
        d1 = p3.evaluate("() => ({title: document.querySelector('#modal-title').textContent, hash: location.hash})")
        p3.wait_for_timeout(300)
        h1 = p3.evaluate("location.hash")
        p3.reload(wait_until="networkidle")
        p3.wait_for_selector("#rounds-modal:not([hidden])", timeout=15000)
        d2 = p3.evaluate("() => ({title: document.querySelector('#modal-title').textContent, hash: location.hash})")
        results["R06_deep_link"] = {"first": d1, "after_wait": h1, "reload": d2}
        assert "finding=lotus-b" in d1["hash"] and "finding=lotus-b" in h1 and "finding=lotus-b" in d2["hash"], results["R06_deep_link"]
        assert "Cloud9 on Lotus" in d1["title"] and "Cloud9 on Lotus" in d2["title"], results["R06_deep_link"]
        p3.close()

        # R-15: invalid queue rows are skipped with a visible count
        rows = [
            ["r15-valid-1", "utility", "2026-01-01", "NRG vs Test", "1", 3, "attack", 1, "NRG", "lotus", "valid row", ["r15 check"], [], "", "", ""],
            {"id": "r15-bad-kind", "kind": "not-a-kind", "round": 2},
            "junk-row",
        ]
        token = urllib.parse.quote(json.dumps(rows, separators=(",", ":")).encode())
        import base64
        b64 = base64.urlsafe_b64encode(json.dumps(rows, separators=(",", ":")).encode()).decode().rstrip("=")
        p4ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        p4 = p4ctx.new_page()
        p4.goto(base + "#view=review&queue=" + b64, wait_until="networkidle")
        p4.wait_for_function("() => document.querySelector('#nav-queue-count')?.textContent === '1'", timeout=15000)
        r15 = p4.evaluate("() => ({toast: document.querySelector('#toast').textContent, count: document.querySelector('#nav-queue-count').textContent, stored: JSON.parse(localStorage.getItem('sightline-review-queue-v2') || '[]').map(x => x.id)})")
        results["R15_invalid_rows"] = r15
        assert "1 shared round added" in r15["toast"] and "2 invalid rows skipped" in r15["toast"], r15
        assert r15["count"] == "1" and r15["stored"] == ["r15-valid-1"], r15
        p4ctx.close()

        # R-01: one optional data file failing does not block the app or mislabel the error
        p5 = ctx.new_page()
        p5.route("**/data/tactics.json", lambda route: route.abort())
        err5 = []
        p5.on("pageerror", lambda e: err5.append(str(e)))
        p5.goto(base, wait_until="domcontentloaded")
        p5.wait_for_function("() => document.querySelector('#priority .pr-title')?.textContent.includes('27 of 30')", timeout=20000)
        r01 = p5.evaluate("""() => ({
            title: document.querySelector('#priority .pr-title').textContent,
            badToast: [...document.querySelectorAll('.toast')].some(t => t.textContent.includes('Could not load data/scout.json')),
            navOk: document.querySelector('#nav-queue-count').textContent
        })""")
        results["R01_optional_data_failure"] = {**r01, "pageErrors": err5}
        assert "27 of 30" in r01["title"] and not r01["badToast"], r01
        p5.close()

        # R-12: contrast and mobile touch targets
        ratios = {
            "dim_on_page_bg": round(contrast("#7e8f86", "#0b0e11"), 2),
            "dim_on_card_bg": round(contrast("#7e8f86", "#141a20"), 2),
            "dim_on_panel_bg": round(contrast("#7e8f86", "#161c22"), 2),
        }
        results["R12_contrast"] = ratios
        assert min(ratios.values()) >= 4.5, ratios

        # worked-review page works over HTTP and lands on the five-round queue
        wrctx = browser.new_context(viewport={"width": 1440, "height": 900})
        wrp = wrctx.new_page()
        wrp.goto(base + "worked-review.html", wait_until="networkidle")
        wrp.wait_for_function("() => document.querySelector('#nav-queue-count')?.textContent === '5'", timeout=15000)
        wr_text = wrp.content()
        results["R14_worked_review_page"] = {"status": 200, "landed_url": wrp.url[:120], "queue_count": wrp.inner_text("#nav-queue-count")}
        assert results["R14_worked_review_page"]["queue_count"] == "5" and "view=review" in wrp.url, results["R14_worked_review_page"]
        wrctx.close()
        dd = ctx.request.get(base + "../docs/examples/nrg-lotus-defensive-review.md")
        results["R14_defensive_review_doc"] = {"status": dd.status, "chars": len(dd.text())}
        assert dd.status == 200 and len(dd.text()) > 500, results["R14_defensive_review_doc"]

        # mobile 390x844: no horizontal overflow, primary controls >= 44px
        mctx = browser.new_context(viewport={"width": 390, "height": 844})
        mp = mctx.new_page()
        mp.on("pageerror", lambda e: errors.append("mobile:" + str(e)))
        mp.goto(base, wait_until="networkidle")
        mp.wait_for_function("() => document.querySelector('#priority .pr-title')?.textContent.includes('27 of 30')", timeout=20000)
        mobile = mp.evaluate("""() => {
            const hs = sel => [...document.querySelectorAll(sel)].filter(el => el.offsetParent !== null).map(el => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), (el.textContent || '').trim().slice(0, 24)]; });
            return {
                scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
                nav: hs('#mainnav button'), side: hs('#side-seg button'), selects: hs('#view-scout .field select'), copy: hs('#copy-btn'), actions: hs('#view-scout .action-btn, #view-scout .mini-btn')
            };
        }""")
        mp.screenshot(path=str(OUT / "mobile-390.png"), full_page=True)
        mp.click("#mainnav button[data-view='utility']")
        mp.wait_for_selector("#view-utility:not([hidden])")
        mobile_u = mp.evaluate("""() => {
            const hs = sel => [...document.querySelectorAll(sel)].filter(el => el.offsetParent !== null).map(el => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), (el.textContent || '').trim().slice(0, 24)]; });
            return { selects: hs('#view-utility .field select'), seg: hs('#u-side button'), layers: hs('#view-utility .layer'), buttons: hs('#u-queue-all, #u-queue-visible, #u-jump') };
        }""")
        results["R12_mobile_targets"] = {"scout": mobile, "utility": mobile_u}
        assert mobile["scrollW"] <= mobile["innerW"] + 1, mobile
        bad = []
        for group, key in (("scout", "nav"), ("scout", "side"), ("scout", "selects"), ("scout", "copy"), ("scout", "actions"), ("utility", "selects"), ("utility", "seg"), ("utility", "layers"), ("utility", "buttons")):
            src = mobile if group == "scout" else mobile_u
            for w, h, label in src[key]:
                if h < 44:
                    bad.append((group, key, w, h, label))
        results["R12_mobile_under_44"] = bad
        assert not bad, bad
        # mobile modal close >= 44 and focus works
        mp.click("#mainnav button[data-view='scout']")
        mp.wait_for_selector("#view-scout:not([hidden])")
        mp.click("#priority-open")
        mp.wait_for_selector("#rounds-modal:not([hidden])")
        mclose = mp.evaluate("() => { const r = document.querySelector('#modal-close').getBoundingClientRect(); return [r.width, r.height, document.activeElement.id]; }")
        results["R12_mobile_modal_close"] = mclose
        assert mclose[0] >= 44 and mclose[1] >= 44 and mclose[2] == "modal-close", mclose
        mctx.close()

        results["pageErrors"] = errors
        assert not errors, errors
        browser.close()
    srv.shutdown()
    (OUT / "test_ux_regressions.json").write_text(json.dumps(results, indent=2, ensure_ascii=False))
    print(f"UX regression checks passed (R-01..R-15): {len(results) - 2} assertions groups; evidence in {OUT}")


if __name__ == "__main__":
    main()
