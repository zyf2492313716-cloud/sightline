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
from datetime import datetime

import zstandard as zstd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import site_conversion as sc  # noqa: E402

OUT_MD = ROOT / "docs" / "examples" / "nrg-lotus-defensive-review.md"
OUT_JSON = HERE / "fixtures" / "nrg-lotus-defense-queue.json"
OUT_JS = ROOT / "web" / "worked-case.js"
OUT_HTML = ROOT / "web" / "worked-review.html"
LIVE_BASE = "https://zyf2492313716-cloud.github.io/sightline/web/"

# Chosen by stated rules before any VOD was watched:
# R4 / R11 are C-site plants in the same game with Cloud9 +1 alive at plant;
# R11 is the only C-site lead Cloud9 lost in the sample, R4 is a same-game 5v4 win.
# R15 is the latest of the two rounds Cloud9 won while behind at the plant (4v5 at A).
# R6 / R9 are two of the three no-plant rounds, both in the same game (one won, one lost).
PICKED = [
    ("2748746-67293f23-r4", "pair_a"),
    ("2748746-67293f23-r11", "pair_b"),
    ("2843069-876e4568-r15", "comeback"),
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
            "roundStart": r.get("round_start") or "",
            "flags": r.get("state_flags") or {},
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



def _parse_ts(text):
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def load_timelines(rows):
    """Read feed timestamps for the queued rounds and cross-check alive counts.

    Clocks are seconds relative to the end of freeze time (the feed's
    round-ended-freezetime event), rounded to the nearest second. Counts are
    player-killed-player events; the queued rounds have no revives or
    reversals, which validate() asserts against read_rounds' state flags.
    """
    by_id = {r["id"]: r for r in rows}
    wanted = {}
    by_sid = {}
    for rid in [x[0] for x in PICKED]:
        r = by_id[rid]
        assert not any(r["flags"].get(k) for k in ("revives", "reversals", "selfkills", "orphanReversals")), (rid, r["flags"])
        key = (r["sid"], r["gameId"], _parse_ts(r["roundStart"]))
        wanted[key] = rid
        by_sid.setdefault(r["sid"], set()).add((r["gameId"], _parse_ts(r["roundStart"])))
    raw = {}
    for sid, keys in by_sid.items():
        feed = sc.DATA_DIR / "val" / f"events_{sid}_grid.jsonl.zst"
        cur = None
        cur_id = None
        with zstd.open(feed, "rt", encoding="utf-8") as fh:
            for line in fh:
                env = json.loads(line)
                now = _parse_ts(env["occurredAt"])
                for ev in env.get("events", []):
                    et = ev.get("type")
                    a = ev.get("actor") or {}
                    if et == "game-started-round":
                        st = a.get("state", {})
                        key = ((st.get("id") or ""), now)
                        if key in keys:
                            cur_id = wanted[(sid, key[0], key[1])]
                            players = {}
                            teams = {}
                            for tm in st.get("teams", []) or []:
                                tname = tm.get("name")
                                teams[str(tm.get("id"))] = tname
                                for pl in tm.get("players", []) or []:
                                    players[str(pl.get("id"))] = tname
                            cur = {"id": cur_id, "teams": teams, "players": players, "freeze": None,
                                   "kills": [], "other": [], "plant": None, "defuse": None, "end": None, "winnerId": None, "done": False}
                            raw[cur_id] = cur
                        else:
                            cur = None
                    elif cur is not None and et and not cur["done"]:
                        if et == "round-ended-freezetime":
                            cur["freeze"] = now
                        elif et == "player-killed-player":
                            target = ev.get("target") or {}
                            cur["kills"].append((now, cur["players"].get(str(a.get("id"))), cur["players"].get(str(target.get("id")))))
                        elif et in ("player-teamkilled-player", "player-selfkilled-player"):
                            cur["other"].append((now, "teamkill" if et == "player-teamkilled-player" else "selfkill", cur["players"].get(str(a.get("id")))))
                        elif et == "player-completed-plantBomb":
                            cur["plant"] = now
                        elif et == "player-completed-defuseBomb":
                            cur["defuse"] = now
                        elif et == "team-won-round":
                            cur["winnerId"] = str(a.get("id"))
                            cur["end"] = now
                            cur["done"] = True
    out = {}
    for rid, r in by_id.items():
        if rid not in raw:
            continue
        c = raw[rid]
        freeze = c["freeze"] or _parse_ts(r["roundStart"])
        assert c["end"] is not None, rid
        pre = [k for k in c["kills"] if not r["planted"] or c["plant"] is None or k[0] < c["plant"]]
        post = [k for k in c["kills"] if r["planted"] and c["plant"] is not None and k[0] >= c["plant"]]
        assert all(k[1] in ("Cloud9", "NRG") and k[2] in ("Cloud9", "NRG") for k in c["kills"]), (rid, c["kills"])
        if r["planted"]:
            assert c["plant"] is not None, rid
            # No revives on these rounds: dead players before plant equal 5 minus alive at plant.
            assert 5 - sum(1 for k in pre if k[1] == "Cloud9" and k[2] == "NRG") == r["aliveNRG"], (rid, "NRG alive mismatch")
            assert 5 - sum(1 for k in pre if k[1] == "NRG" and k[2] == "Cloud9") == r["aliveC9"], (rid, "C9 alive mismatch")
        winner = "Cloud9" if r["c9Won"] else "NRG"
        assert c["teams"].get(c["winnerId"]) == winner, (rid, c["teams"], c["winnerId"])
        def clk(t):
            sec = max(0, int((t - freeze).total_seconds()))
            return f"{sec // 60}:{sec % 60:02d}"
        other = []
        for when, kind, team in c["other"]:
            if when <= c["end"]:
                sec = max(0, int((when - freeze).total_seconds()))
                other.append(f"{team} {kind} {sec // 60}:{sec % 60:02d}")
        out[rid] = {
            "other": other,
            "preC9": sum(1 for k in pre if k[1] == "Cloud9" and k[2] == "NRG"),
            "preNRG": sum(1 for k in pre if k[1] == "NRG" and k[2] == "Cloud9"),
            "postC9": sum(1 for k in post if k[1] == "Cloud9" and k[2] == "NRG"),
            "postNRG": sum(1 for k in post if k[1] == "NRG" and k[2] == "Cloud9"),
            "plant": clk(c["plant"]) if c["plant"] else None,
            "end": clk(c["end"]),
            "endType": "Defused" if c["defuse"] else "Elimination",
        }
    assert set(out) == set(x[0] for x in PICKED), set(out)
    return out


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
    r15 = by_id["2843069-876e4568-r15"]
    assert (r15["site"], r15["diff"], r15["c9Won"], r15["aliveNRG"], r15["aliveC9"]) == ("A", -1, True, 5, 4)
    behind_wins = sorted([r for r in s["behind"] if r["c9Won"]], key=lambda r: (r["date"], r["id"]))
    assert len(behind_wins) == 2 and behind_wins[-1]["id"] == "2843069-876e4568-r15"
    c_ahead = [r for r in s["planted"] if r["site"] == "C" and r["diff"] > 0]
    assert len(c_ahead) == 5 and sum(r["c9Won"] for r in c_ahead) == 4
    assert [r["id"] for r in c_ahead if not r["c9Won"]] == ["2748746-67293f23-r11"]
    assert len(s["no_plant"]) == 3 and sorted(r["id"] for r in s["no_plant"] if r["sid"] == "2748746") == ["2748746-67293f23-r6", "2748746-67293f23-r9"]
    return s


def build_queue(rows):
    by_id = {r["id"]: r for r in rows}
    items = []
    for order, (rid, label) in enumerate(PICKED, 1):
        r = by_id[rid]
        won = r["c9Won"]
        if label == "pair_a":
            title = "Start here · comparison A · post-plant C9 win · 5v4 at plant · Site C"
            reason = "5v4 at plant (0:49) → first C9 post-plant kill at 1:13 → C9 recorded 4 kills and conceded 3 → defused at 1:27 · compare with comparison B in Round 11: same site and +1 lead, but 3v2 at plant"
            filt = "NRG Lotus attack · post-plant · C9 ahead at plant · Site C"
        elif label == "pair_b":
            title = "Start here · comparison B · post-plant C9 loss · 3v2 at plant · Site C"
            reason = "3v2 at plant (0:44) → 3v1 at 0:46 (v1c killed FNS) → Ethan killed OXY at 0:53, v1c at 1:05 and mitch at 1:16 · same site and +1 lead as Round 4, but 3v2 rather than 5v4"
            filt = "NRG Lotus attack · post-plant · C9 ahead at plant · Site C"
        elif label == "comeback":
            title = "Behind-state example · post-plant C9 win · 4v5 at plant · Site A"
            reason = "4v5 at plant (1:09) → C9 recorded 5 post-plant kills and conceded 1 → defused at 1:38 (Cloud9 teamkill at 1:27 after all NRG players were dead) · latest of the two behind-state wins"
            filt = "NRG Lotus attack · post-plant · C9 behind at plant · Site A"
        elif label == "control_win":
            title = "No-plant contrast · Cloud9 won"
            reason = "No plant → C9 recorded 5 kills to NRG 4 → last kill at 1:18 · compare with the no-plant loss in Round 9"
            filt = "NRG Lotus attack vs Cloud9 defense · no plant · 2025-01-18"
        else:
            title = "No-plant contrast · Cloud9 lost"
            reason = "No plant → NRG recorded 5 kills to C9 1 → round ended at 1:00 · compare with the no-plant win in Round 6"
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


def render_md(rows, items, token, timelines):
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
            "pair_a": "Start here. Comparison A: C9 +1 alive at a C plant (5v4); converted.",
            "pair_b": "Start here. Comparison B: same site and +1 lead as comparison A, but 3v2 at plant; lost after leading 3v1.",
            "comeback": "Behind-state example: C9 down a player at the A plant (4v5); won. Latest of two behind-state wins.",
            "control_win": "No-plant contrast: one of two no-plant rounds in the same game; Cloud9 won.",
            "control_loss": "No-plant contrast: the other no-plant round in the same game; lost.",
        }[label]
        picked_rows.append(
            f"| {r['date']} · {r['event']} · G{r['game']} R{r['round']} | {site} | {alive} | {result} | {why} |"
        )
    timeline_rows = []
    for rid, label in PICKED:
        r = by_id[rid]
        t = timelines[rid]
        plant = t["plant"] or "—"
        post = f"{t['postC9']}–{t['postNRG']}" if r["planted"] else "—"
        other = ", ".join(t["other"]) if t["other"] else "—"
        timeline_rows.append(
            f"| G{r['game']} R{r['round']} | {plant} | {t['preC9']}–{t['preNRG']} | {post} | {other} | {t['end']} | {t['endType']} | {'Cloud9 won' if r['c9Won'] else 'NRG won'} |"
        )
    md = f"""# NRG on Lotus: Cloud9's defensive results by plant state

Across the three 2025 VCT Americas series where Cloud9 defended Lotus against NRG, Cloud9 won 11 of 30 defensive rounds. Ten of those 11 wins came after NRG had planted. One came in a round without a plant.

Read these as observed, unadjusted counts: 30 rounds across three 2025 series, with no economy, agent or utility matching and no human-coach or time-saved validation. The player-count cells are small and descriptive.

Most of the sample is post-plant defence: 10 wins and 17 losses after the spike went down. "Stop the plant" covers one of the 11 wins. Player count at the plant separates the outcomes: Cloud9 won 6 of 7 rounds with a one-player lead, 2 of 6 even rounds and 2 of 14 rounds when behind (n = 7, 6 and 14).

Round 11 is a useful review target because the lead changed after the plant. Cloud9 reached the C plant at 3v2, then went up 3v1 at 0:46 when v1c killed FNS. The remaining NRG player, Ethan, then killed OXY at 0:53, v1c at 1:05 and mitch at 1:16. Cloud9 lost from 3v1.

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

## Five-round review order

Watch Round 4 and Round 11 first: same game, same C site, Cloud9 one player ahead at the plant, one converted and one lost. Then watch Round 15, the latest of the two rounds Cloud9 won while behind at the plant (4v5 at A). Keep Round 6 and Round 9 as the no-plant contrast if there is time.

Five rounds are queued in that order. The pick rules are stated here and were not preregistered:

- **Same-site lead comparison (Rounds 4 and 11):** C-site plants in the same game where Cloud9 had a one-player lead at the plant. Round 11 is the only C-site round in the sample where Cloud9 led at the plant and lost (4 of 5 such rounds were wins); Round 4 is a same-game 5v4 win as the comparison. The comparison matches site, game and the size of the lead, not total alive: Round 4 plants at 5v4, Round 11 at 3v2. Economy, agents, utility and positions are not matched.
- **Behind-state example (Round 15):** the latest of the two rounds Cloud9 won after reaching the plant behind. It is one look at the more common behind state (2 wins in 14), not a matched control.
- **No-plant contrasts (Rounds 6 and 9):** two of the three no-plant rounds in the sample and the two in the same game, split one win and one loss. They are comparison examples, not experimental controls. The third, 2025-03-21 G1 R18, was also a loss and is not queued.

| Round | Site | Alive at plant | Result | Why it is here |
|---|---|---|---|---|
{chr(10).join(picked_rows)}

### What the five-round queue covers

The queue watches 5 of 30 rounds (16.7%), leaving 25 unwatched. Against the seven rounds named by the four review categories above, it covers 5 of 7 (71.4%), including 4 of 6 ahead-loss, behind-win and no-plant rounds. A random five-round draw averages 1.17 of the seven targets; the exact chance of covering at least five is 0.0147% (21 of 142,506 draws). This is a post hoc coverage check of the stated pick rules, not a preregistered outcome, proof of coaching value or a time-saved estimate. See [the coverage report](nrg-lotus-queue-coverage.md); reproduce with `python3 pipeline/queue_coverage.py --check`.

### What the event record shows

Clocks are seconds after the end of freeze time, taken from GRID event timestamps and rounded down to the whole second. Kill counts are `player-killed-player` events by team: C9–NRG. None of these five rounds has a revive or reversal in the feed. Round 15 also has a Cloud9 teamkill at 1:27, after all five NRG players were dead and before the defuse; it is listed separately and not counted as an enemy kill.

| Round | Plant | Kills before plant | Kills after plant | Other deaths | Round ended | Final action | Result |
|---|---|---:|---:|---|---:|---|---|
{chr(10).join(timeline_rows)}

Read across the two C-site lead rounds. Cloud9 got the first post-plant kill in both: at 1:13 in Round 4 and at 0:46 in Round 11. The outcomes then differ. In Round 4 Cloud9 recorded four post-plant kills and conceded three deaths, and defused at 1:27. In Round 11, after the 3v1 at 0:46, Ethan killed all three remaining Cloud9 players at 0:53, 1:05 and 1:16. The event sequence to review is the 3v1 at 0:46 followed by three Cloud9 deaths by 1:16. In Round 15 Cloud9 was down a player at the plant and still recorded five of the six post-plant kills, defusing at 1:38. In Round 9 NRG got the first kill at 0:08 and recorded five kills to one; Round 6 went the other way, 5–4 to Cloud9, with the last kill at 1:18.

The feed records kill order and clock times, not spacing, utility or economy, so it can point the VOD review at those minutes but cannot say why a kill went one way.

Open the queue: {url}

The same five rounds are in `pipeline/fixtures/nrg-lotus-defense-queue.json` (compact share payload). The queue opens in that review order: cards 1 and 2 are marked Start here, card 3 is the behind-state example, cards 4 and 5 are no-plant contrasts. Each card carries its event sequence in the reason line. Each title carries the state at plant and the contrast so a card can be read without reopening this page.

## Questions for the review session

1. **No plant (Rounds 6 and 9):** Round 9 conceded the first kill at 0:08 and lost five kills to one. Round 6 went 5–4 to Cloud9 and ended at 1:18. What differed in the first contact and the site anchor?
2. **Same-site C-site leads (Rounds 4 and 11):** both C plants, both Cloud9 +1 alive, 5v4 in Round 4 and 3v2 in Round 11. Both got the first post-plant kill, then Round 4 closed with four NRG kills and a defuse at 1:27 while Round 11 lost from 3v1. What changed in spacing and utility left after the plant?
3. **Behind-state example (Round 15):** down a player at the 4v5 A plant, Cloud9 recorded five of six post-plant kills and defused at 1:38 after conceding a kill at 1:16. What positions and utility were available after the 1:16 death?

These are VOD prompts. They are not claims that one action caused the result.

## Not established

- **No causal claim.** This is a descriptive split of 30 rounds across 3 series. Economy, agent composition, utility and player positions are not controlled.
- **Small cells.** Seven, six and fourteen rounds are small samples; the rates are counts, not stable estimates. One round moves the "ahead" rate by double digits.
- **Site assignment is geometric.** A plant is assigned to the nearest site centre on the Lotus minimap; it is not a coach's site call.
- **Alive counts are event-replayed.** They come from kills, self/team kills, revives, reversals and abnormals before the plant; they do not describe spacing or utility.
- **The comparison is not fully matched.** Round 4 plants at 5v4 and Round 11 at 3v2: site, game and the one-player margin match, total players alive, economy, agents and utility do not.
- **Timeline clocks are feed-derived.** They are GRID event timestamps relative to the end of freeze time, rounded down to the whole second, not broadcast clock overlays. Kill counts are player-kills events; no revive or reversal occurs in the five queued rounds.
- **Not a validated coach workflow.** No human coach has reviewed or timed this queue; the separate model-run usability check in `docs/validation.md` is not coach validation. The case shows the review target the event record surfaces, not measured time saved or confirmed impact.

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
    timelines = load_timelines(rows)
    token = encode_queue(items)
    md = render_md(rows, items, token, timelines)
    worked_js = (
        "window.SIGHTLINE_WORKED_CASE = "
        + json.dumps({
            "label": "Worked example: 5 defensive rounds",
            "note": "Cloud9 reached 3v1 after the C plant in R11 and still lost. Compare with R4.",
            "href": f"#view=review&queue={token}",
            "source": "docs/examples/nrg-lotus-defensive-review.md",
        }, ensure_ascii=False)
        + ";\n"
    )
    worked_html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sightline: worked example review queue</title>
<meta http-equiv="refresh" content="0; url=./#view=review&amp;queue={token}">
</head>
<body>
<p><a href="./#view=review&amp;queue={token}">Open the Sightline five-round worked-example review queue</a></p>
<script>location.replace("./#view=review&queue={token}");</script>
</body>
</html>
"""
    payload = {
        "generatedBy": "pipeline/nrg_lotus_case.py",
        "source": "GRID event feed via pipeline/site_conversion.py; timelines from feed timestamps relative to freeze end",
        "sample": {"series": 3, "rounds": len(rows), "nrgAttackRounds": len(rows)},
        "counts": {
            "planted": len([r for r in rows if r["planted"]]),
            "noPlant": len([r for r in rows if not r["planted"]]),
            "cloud9Wins": sum(r["c9Won"] for r in rows),
            "nrgWins": sum(r["nrgWon"] for r in rows),
            "cloud9PostPlantWins": sum(r["c9Won"] for r in rows if r["planted"]),
            "cloud9NoPlantWins": sum(r["c9Won"] for r in rows if not r["planted"]),
        },
        "timelines": timelines,
        "queue": {"version": 1, "count": len(items), "items": items},
    }
    js = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    if check:
        problems = []
        if not OUT_MD.exists() or OUT_MD.read_text() != md:
            problems.append(str(OUT_MD))
        if not OUT_JSON.exists() or OUT_JSON.read_text() != js:
            problems.append(str(OUT_JSON))
        if not OUT_JS.exists() or OUT_JS.read_text() != worked_js:
            problems.append(str(OUT_JS))
        if not OUT_HTML.exists() or OUT_HTML.read_text() != worked_html:
            problems.append(str(OUT_HTML))
        if problems:
            print("Out of date: " + ", ".join(problems))
            return 1
        print(f"OK: {len(rows)} NRG attack rounds, {len(items)} queued rounds, files match")
        return 0
    OUT_MD.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JS.parent.mkdir(parents=True, exist_ok=True)
    OUT_MD.write_text(md)
    OUT_JSON.write_text(js)
    OUT_JS.write_text(worked_js)
    OUT_HTML.write_text(worked_html)
    print(f"wrote {OUT_MD.relative_to(ROOT)} and {OUT_JSON.relative_to(ROOT)}")
    print(f"queue token {len(token)} chars; 30 rounds, 27 plants, C9 11 wins (10 post-plant, 1 no-plant)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
