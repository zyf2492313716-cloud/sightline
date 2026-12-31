#!/usr/bin/env python3
"""Round-trip regression check for a shared review-queue link.

Run from the repo root:
    python3 pipeline/test_review_share.py

The fixture is the compact queue token from the prepared 20-round link in the
README. The test opens it in a fresh browser profile against a local static
server, checks the hydrated queue, reloads, and checks it again. It needs
Playwright and a local Chrome or Chromium build.
"""
import functools
import http.server
import pathlib
import threading

ROOT = pathlib.Path(__file__).resolve().parent.parent
TOKEN = (ROOT / "pipeline" / "fixtures" / "review-queue-20.txt").read_text().strip()
EXPECTED_SUMMARY = "20 unique rounds · 3 groups · 10 series · 24 reasons kept"


def main():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise SystemExit("Playwright is required: pip install playwright && playwright install chromium") from exc

    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    handler = functools.partial(QuietHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/web/#view=review&queue={TOKEN}"

    try:
        with sync_playwright() as p:
            last_error = None
            browser = None
            for launch in (lambda: p.chromium.launch(channel="chrome", headless=True),
                           lambda: p.chromium.launch(headless=True)):
                try:
                    browser = launch()
                    break
                except Exception as exc:  # try the bundled browser next
                    last_error = exc
            assert browser, f"could not launch Chrome or Chromium: {last_error}"

            context = browser.new_context()
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda err: errors.append(str(err)))

            def check_queue(label):
                page.wait_for_function(
                    "() => document.querySelector('#q-summary')?.textContent.includes('20 unique rounds')",
                    timeout=15000,
                )
                summary = page.inner_text("#q-summary")
                assert summary == EXPECTED_SUMMARY, (label, summary)
                stored = page.evaluate("JSON.parse(localStorage.getItem('sightline-review-queue-v2') || '[]')")
                assert len(stored) == 20, (label, len(stored))
                assert len({row["id"] for row in stored}) == 20, label
                assert len({row.get("seriesId") for row in stored}) == 10, label
                assert len({row.get("gameId") for row in stored}) == 10, label
                assert all(row.get("seriesId") and row.get("gameId") for row in stored), label
                assert sum(1 for row in stored if len(row.get("reasons") or []) > 1) == 4, label
                assert page.locator(".q-card").count() == 20, label

            page.goto(url, wait_until="networkidle")
            check_queue("fresh profile")
            page.reload(wait_until="networkidle")
            check_queue("after reload")
            assert not errors, errors
            browser.close()
    finally:
        server.shutdown()

    print("share-link regression checks passed: 20 unique rounds, 3 groups, 10 series, 24 reasons after load and reload")


if __name__ == "__main__":
    main()
