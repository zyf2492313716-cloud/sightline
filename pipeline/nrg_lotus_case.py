#!/usr/bin/env python3
"""Rebuild the worked defensive-review example: NRG's Lotus attack vs Cloud9.

Writes docs/examples/nrg-lotus-defensive-review.md and a queue fixture that
the browser can open through the same #view=review&queue= share format used
by the app. Run with --check to verify the committed files match raw data.

Source: GRID VALORANT event feed (cloud9esports/stl-hackathon-2026-grid-starter),
2025 VCT Americas, the three Cloud9 vs NRG series played on Lotus.
"""
import base64
import csv
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import site_conversion as sc  # noqa: E402

OUT_MD = ROOT / "docs" / "examples" / "nrg-lotus-defensive-review.md"
OUT_JSON = HERE / "fixtures" / "nrg-lotus-defense-queue.json"
LIVE_BASE = "https://zyf2492313716-cloud.github.io/sightline/web/"

# Chosen for contrast, not by an automated ranking:
# R6 / R9 are the two no-plant rounds in the same game (one won, one lost).
# R4 / R11 are C-site plants in the same game with Cloud9 +1 alive at plant (one won, one lost).
# R23 is the latest C-site plant where Cloud9 was behind at plant and lost.
PICKED = [
    ("2748746-67293f23-r4", "pair_a"),
    ("2748746-67293f23-r11", "pair_b"),
    ("2843069-876e4568-r23", "recent"),
    ("2748746-67293f23-r6", "control_win"),
    ("2748746-67293f23-r9", "control_loss"),
]


def pct(n, d):
    return f"{(100.0 * n / d):.1f}%" if d else "—"


def load_case_rounds():
    maps = sc.load_maps()
    rows = list(csv.DictReader(open(sc.DATA_DIR / "val" / "series.csv", newline="")))
    series_rows = [
        r for r in rows
        if "Cloud9" in r["teams"] and "NRG" in r["teams"] and "Cloud9 GC" not in r["teams"]
    ]
    rounds = sc.read_rounds(maps, series_rows)
    sc.add_round_indexes(rounds)
    out = []
    for r in rounds:
        names = {v: k for k, v in (r.get("teams") or {}).items()}
        if r.get("map") != "lotus":
            continue
        if "Cloud9" not in names or "NRG" not in names:
            continue
        nrg, c9 = names["NRG"], names["Cloud9"]
        if not str((r.get("sides") or {}).get(nrg, "")).lower().startswith("attack"):
            continue
        p = r.get("plant")
        planted = bool(p and p.get("n"))
        site = sc.site_of("lotus", p["n"]) if planted else None
        alive = (p.get("alive") or {}) if planted else {}
        alive_nrg, alive_c9 = alive.get(nrg), alive.get(c9)
        diff = (alive_c9 - alive_nrg) if alive_nrg is not None and alive_c9 is not None else None
        winner = (r.get("teams") or {}).get(r.get("winner_id"))
        out.append({
            "id": f"{r['sid']}-{r['game_id'][:8]}-r{r['round_no']}",
            "sid": r["sid"],
            "gameId": r["game_id"],
            "date": r.get("date") or "",
            "series": r.get("series") or "",
            "event": r.get("event") or "",
            "game": r["game_no"],
            "round": r["round_no"],
            "planted": planted,
            "site": site,
            "aliveNRG": alive_nrg,
            "aliveC9": alive_c9,
            "diff": diff,
            "c9Won": winner == "Cloud9",
            "nrgWon": winner == "NRG",
        })
    out.sort(key=lambda x: (x["date"], x["sid"], x["game"], x["round"]))
    return out


def summarize(rows):
    planted = [r for r in rows if r["planted"]]
    no_plant = [r for r in rows if not r["planted"]]
    ahead = [r for r in planted if r["diff"] > 0]
    even = [r for r in planted if r["diff"] == 0]
    behind = [r for r in planted if r["diff"] < 0]
    sites = {s: [r for r in planted if r["site"] == s] for s in "ABC"}
    series = {}
    for r in rows:
        series.setdefault(r["sid"], []).append(r)
    return {"planted": planted, "no_plant": no_plant, "ahead": ahead, "even": even, "behind": behind, "sites": sites, "series": series}


def validate(rows):
    s = summarize(rows)
    assert len(rows) == 30, len(rows)
    assert len(s["planted"]) == 27 and len(s["no_plant"]) == 3
    assert sum(r["nrgWon"] for r in rows) == 19 and sum(r["c9Won"] for r in rows) == 11
    assert sum(r["c9Won"] for r in s["planted"]) == 10, "C9 post-plant wins"
    assert sum(r["c9Won"] for r in s["no_plant"]) == 1, "C9 no-plant wins"
    assert [(len(s[k]), sum(r["c9Won"] for r in s[k])) for k in ("ahead", "even", "behind")] == [(7, 6), (6, 2), (14, 2)]
    assert [(len(s["sites"][k]), sum(r["c9Won"] for r in s["sites"][k])) for k in "ABC"] == [(5, 2), (7, 4), (15, 4)]
    assert sorted(len(v) for v in s["series"].values()) == [7, 11, 12]
    by_id = {r["id"]: r for r in rows}
    ids = [x[0] for x in PICKED]
    assert len(set(ids)) == 5 and all(i in by_id for i in ids)
    assert by_id["2748746-67293f23-r6"]["planted"] is False and by_id["2748746-67293f23-r6"]["c9Won"] is True
    assert by_id["2748746-67293f23-r9"]["planted"] is False and by_id["2748746-67293f23-r9"]["c9Won"] is False
    assert (by_id["2748746-67293f23-r4"]["site"], by_id["2748746-67293f23-r4"]["diff"], by_id["2748746-67293f23-r4"]["c9Won"]) == ("C", 1, True)
    assert (by_id["2748746-67293f23-r11"]["site"], by_id["2748746-67293f23-r11"]["diff"], by_id["2748746-67293f23-r11"]["c9Won"]) == ("C", 1, False)
    r23 = by_id["2843069-876e4568-r23"]
    assert (r23["site"], r23["diff"], r23["c9Won"]) == ("C", -1, False)
    latest_behind_loss = sorted(
        [r for r in s["behind"] if r["site"] == "C" and r["nrgWon"]], key=lambda r: (r["date"], r["id"])
    )[-1]
    assert latest_behind_loss["id"] == "2843069-876e4568-r23"
    return s


def build_queue(rows):
    by_id = {r["id"]: r for r in rows}
    items = []
    for order, (rid, label) in enumerate(PICKED, 1):
        r = by_id[rid]
        won = r["c9Won"]
        if label == "pair_a":
            title = "Start here · matched pair A · post-plant C9 win · 5v4 at plant · Site C"
            reason = "C9 ahead at plant on C (5 alive vs NRG 4) and converted · watch with matched pair B in Round 11"
            filt = "NRG Lotus attack · post-plant · C9 ahead at plant · Site C"
        elif label == "pair_b":
            title = "Start here · matched pair B · post-plant C9 loss · 3v2 at plant · Site C"
            reason = "C9 ahead at plant on C (3 alive vs NRG 2) and lost · same lead and site as matched pair A in Round 4"
            filt = "NRG Lotus attack · post-plant · C9 ahead at plant · Site C"
        elif label == "recent":
            title = "Recent check · post-plant C9 loss · 2v3 at plant · Site C"
            reason = "Latest NRG Lotus attack in the sample · C9 behind at the C plant (2 alive vs NRG 3) and lost"
            filt = "NRG Lotus attack · post-plant · C9 behind at plant · Site C"
        elif label == "control_win":
            title = "No-plant control · Cloud9 won"
            reason = "No-plant C9 win · NRG never planted · compare with the no-plant loss in Round 9"
            filt = "NRG Lotus attack vs Cloud9 defense · no plant · 2025-01-18"
        else:
            title = "No-plant control · Cloud9 lost"
            reason = "No-plant C9 loss · compare with the no-plant win in Round 6"
            filt = "NRG Lotus attack vs Cloud9 defense · no plant · 2025-01-18"
        items.append({
            "id": r["id"], "kind": "defense", "date": r["date"], "series": r["series"],
            "game": r["game"], "round": r["round"], "side": "defense", "won": won,
            "team": "Cloud9", "map": "lotus", "title": title,
            "reasons": [reason], "filters": [filt], "seriesId": r["sid"], "gameId": r["gameId"],
            "priority": order,
        })
    return items


def encode_queue(items):
    compact = [[x["id"], x["kind"], x["date"], x["series"], x["game"], x["round"], x["side"],
                1 if x["won"] is True else 0 if x["won"] is False else 2, x["team"], x["map"],
                x["title"], x["reasons"], x["filters"], x["seriesId"], x["gameId"], x["priority"]] for x in items]
    raw = json.dumps(compact, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def render_md(rows, items, token):
    s = summarize(rows)
    by_id = {r["id"]: r for r in rows}
    url = f"{LIVE_BASE}#view=review&queue={token}"
    def line(rs):
        return f"| {len(rs)} | {sum(r['c9Won'] for r in rs)} | {sum(r['nrgWon'] for r in rs)} | {pct(sum(r['c9Won'] for r in rs), len(rs))} |"
    series_rows = []
    for sid, rs in sorted(s["series"].items(), key=lambda kv: kv[1][0]["date"]):
        r0 = rs[0]
        series_rows.append(f"| {r0['date']} | {r0['event']} | {len(rs)} | {sum(1 for r in rs if r['planted'])} | {sum(r['c9Won'] for r in rs)} |")
    picked_rows = []
    for rid, label in PICKED:
        r = by_id[rid]
        alive = "—" if not r["planted"] else f"NRG {r['aliveNRG']} · C9 {r['aliveC9']}"
        site = r["site"] or "—"
        result = "Cloud9 won" if r["c9Won"] else "NRG won"
        why = {
            "pair_a": "Start here. Matched pair A: C9 +1 alive at a C plant; converted.",
            "pair_b": "Start here. Matched pair B: same +1 lead and site as pair A; lost.",
            "recent": "Recent check: latest round in the sample, C9 behind at C.",
            "control_win": "No-plant control: the only no-plant defensive win. Compare with Round 9.",
            "control_loss": "No-plant control: no plant, still lost. What broke before the plant?",
        }[label]
        picked_rows.append(
            f"| {r['date']} · {r['event']} · G{r['game']} R{r['round']} | {site} | {alive} | {result} | {why} |"
        )
    md = f"""# NRG on Lotus: where Cloud9's defensive rounds were actually decided

Across the three 2025 VCT Americas series where Cloud9 defended Lotus against NRG, Cloud9 won 11 of 30 defensive rounds. Ten of those 11 wins came after NRG had planted. One came from stopping the plant.

That changes the review question. "Stop the plant" describes one win. The larger pile is post-plant defence: 10 wins and 17 losses after the spike went down.

[Open the 5-round review queue]({url})

## Observed

These are the 30 NRG-attack rounds on Lotus in the sample. Every count below comes from the GRID event feed through `pipeline/site_conversion.py`; `pipeline/nrg_lotus_case.py` rebuilds and asserts them.

| Outcome | Rounds | Cloud9 wins | NRG wins | Cloud9 win rate |
|---|---:|---:|---:|---:|
{line(s['planted']).replace('| 27', '| NRG planted | 27', 1)}
{line(s['no_plant']).replace('| 3', '| No plant | 3', 1)}
{line(rows).replace('| 30', '| All rounds | 30', 1)}

Cloud9's 11 defensive wins split into 10 post-plant recoveries and 1 plant denial. NRG still won 17 of its 27 planted rounds.

### Cloud9's player count at the plant

Player counts are snapshotted at the plant from the event stream, not from the end-of-round scoreboard.

| Cloud9 at plant | Rounds | Cloud9 wins | NRG wins | Cloud9 win rate |
|---|---:|---:|---:|---:|
{line(s['ahead']).replace('| 7', '| Ahead (C9 has more alive) | 7', 1)}
{line(s['even']).replace('| 6', '| Even | 6', 1)}
{line(s['behind']).replace('| 14', '| Behind (NRG has more alive) | 14', 1)}

All seven "ahead" rounds are one-player margins: six are 5v4 and one is 3v2. The behind group is 14 rounds and Cloud9 converted 2 of them.

### Plant site

Sites are assigned by the planted spike's normalised coordinate against Riot's Lotus minimap (A right, B centre, C left), the same assignment used by the self-scout finding.

| Site | Rounds | Cloud9 wins | NRG wins | Cloud9 win rate |
|---|---:|---:|---:|---:|
{line(s['sites']['A']).replace('| 5', '| A | 5', 1)}
{line(s['sites']['B']).replace('| 7', '| B | 7', 1)}
{line(s['sites']['C']).replace('| 15', '| C | 15', 1)}

C is both the most frequent plant site (15 of 27) and the lowest Cloud9 conversion (4 of 15).

### By series

| Date | Event | Rounds | NRG plants | Cloud9 wins |
|---|---|---:|---:|---:|
{chr(10).join(series_rows)}

## Five rounds to review

If the meeting only has 10 minutes, watch Round 4 and Round 11 first: same game, same C site, Cloud9 one player ahead at the plant, one converted and one lost. Then watch Round 23 as the recent check. Keep Round 6 and Round 9 as the no-plant control if there is time.

Five rounds are queued in that review order, chosen for contrast rather than by an automated ranking. Round 4 and Round 11 are C-site plants in the same game where Cloud9 had a one-player lead at the plant, split one win and one loss. Round 23 is the latest C-site round where Cloud9 was behind at the plant and lost. Round 6 and Round 9 are the two no-plant rounds in the same game, split one win and one loss.

| Round | Site | Alive at plant | Result | Why it is here |
|---|---|---|---|---|
{chr(10).join(picked_rows)}

Open the queue: {url}

The same five rounds are in `pipeline/fixtures/nrg-lotus-defense-queue.json` (compact share payload). The queue opens in that review order: cards 1 and 2 are marked Start here, card 3 is the recent check, cards 4 and 5 are no-plant controls. Each title carries the state at plant and the contrast so a card can be read without reopening this page.

## Questions for the review session

1. **No plant (Rounds 6 and 9):** one hold and one loss before the spike went down. What differed in the first contact and the site anchor?
2. **Matched C-site leads (Rounds 4 and 11):** both C plants, both Cloud9 +1 alive at the plant. What did Cloud9 do with the first post-plant duel, the trade spacing and the utility left after plant in each? What changed between the 5v4 win and the 3v2 loss?
3. **Recent check (Round 23):** how did Cloud9 arrive at a 2v3 at the C plant, and what did the retake look like once NRG had the spike down?

These are VOD prompts. They are not claims that one action caused the result.

## Not established

- **No causal claim.** This is a descriptive split of 30 rounds across 3 series. Economy, agent composition, utility and player positions are not controlled.
- **Small cells.** Seven, six and fourteen rounds are small samples; the rates are counts, not stable estimates. One round moves the "ahead" rate by double digits.
- **Site assignment is geometric.** A plant is assigned to the nearest site centre on the Lotus minimap; it is not a coach's site call.
- **Alive counts are event-replayed.** They come from kills, self/team kills, revives, reversals and abnormals before the plant; they do not describe spacing or utility.
- **Not a validated coach workflow.** No external coach has reviewed or timed this queue; the case shows the review target the event record surfaces, not measured time saved or confirmed impact.

## Reproduce

```bash
python3 pipeline/nrg_lotus_case.py --check
```

The script filters the 3 Cloud9 vs NRG series on Lotus, keeps the 30 NRG-attack rounds, asserts the counts above, rebuilds the share payload and checks both committed files byte for byte. The app opens the link with `#view=review&queue=...`; no account or server is involved.
"""
    return md


def main():
    check = "--check" in sys.argv
    rows = load_case_rounds()
    validate(rows)
    items = build_queue(rows)
    token = encode_queue(items)
    md = render_md(rows, items, token)
    payload = {
        "generatedBy": "pipeline/nrg_lotus_case.py",
        "source": "GRID event feed via pipeline/site_conversion.py",
        "sample": {"series": 3, "rounds": len(rows), "nrgAttackRounds": len(rows)},
        "counts": {
            "planted": len([r for r in rows if r["planted"]]),
            "noPlant": len([r for r in rows if not r["planted"]]),
            "cloud9Wins": sum(r["c9Won"] for r in rows),
            "nrgWins": sum(r["nrgWon"] for r in rows),
            "cloud9PostPlantWins": sum(r["c9Won"] for r in rows if r["planted"]),
            "cloud9NoPlantWins": sum(r["c9Won"] for r in rows if not r["planted"]),
        },
        "queue": {"version": 1, "count": len(items), "items": items},
    }
    js = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    if check:
        problems = []
        if not OUT_MD.exists() or OUT_MD.read_text() != md:
            problems.append(str(OUT_MD))
        if not OUT_JSON.exists() or OUT_JSON.read_text() != js:
            problems.append(str(OUT_JSON))
        if problems:
            print("Out of date: " + ", ".join(problems))
            return 1
        print(f"OK: {len(rows)} NRG attack rounds, {len(items)} queued rounds, files match")
        return 0
    OUT_MD.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_MD.write_text(md)
    OUT_JSON.write_text(js)
    print(f"wrote {OUT_MD.relative_to(ROOT)} and {OUT_JSON.relative_to(ROOT)}")
    print(f"queue token {len(token)} chars; 30 rounds, 27 plants, C9 11 wins (10 post-plant, 1 no-plant)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
