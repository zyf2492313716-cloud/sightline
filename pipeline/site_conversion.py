#!/usr/bin/env python3
"""Build site-specific post-plant conversion for Cloud9's VALORANT series.

Reads the same local GRID event feeds as build_scout.py (STL_DATA_DIR, default
../grid-data) and writes web/data/site_conversion.json with round-level
contributors for the Lotus site split. Raw GRID events are not redistributed.

Definitions:
  denominator = attacking rounds where Cloud9 completed a plant at that site
  numerator   = those rounds were won by Cloud9 (the planting team)
  comparison  = Cloud9's other sites on the same map, plus opponents' plants
                on the same site in the same series set for context

Site assignment uses nearest-centre on the normalised radar coordinates. The
Lotus centres and A/B/C labels were checked against Riot's minimap (A on the
right, B in the middle, C on the left) and against the plant scatter on the
radar image. Wilson intervals treat rounds as independent; they are
descriptive, not a series-clustered significance test.
"""
import csv
import json
import math
import os
import pathlib
import sys
from collections import Counter, defaultdict
from datetime import datetime

import zstandard as zstd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
DATA_DIR = pathlib.Path(os.environ.get("STL_DATA_DIR", ROOT.parent / "grid-data"))
OUT = ROOT / "web" / "data" / "site_conversion.json"
TARGET_TEAM = "Cloud9"

# Normalised radar coordinates (u right, v down). Derived by deterministic
# k-means on all Lotus plants in the Cloud9 series (Cloud9 + opponents), then
# labelled against Riot's Lotus minimap: A right, B centre, C left.
SITE_CENTRES = {
    "lotus": {"A": (0.875, 0.362), "B": (0.474, 0.440), "C": (0.096, 0.476)},
}
MIN_ROUNDS = 20
MIN_SERIES = 4
Z = 1.959963984540054


def parse_ts(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00")) if s else None


def wilson(k, n, z=Z):
    if not n:
        return [0.0, 0.0]
    p = k / n
    den = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / den
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
    return [round(max(0.0, centre - half), 4), round(min(1.0, centre + half), 4)]


def load_maps():
    raw = json.load(open(HERE / "val_maps_cache.json"))
    out = {}
    for m in raw.get("data", []):
        if not m.get("displayIcon") or not m.get("xMultiplier"):
            continue
        out[m["displayName"].lower()] = {
            "name": m["displayName"],
            "xMultiplier": m["xMultiplier"],
            "yMultiplier": m["yMultiplier"],
            "xScalarToAdd": m["xScalarToAdd"],
            "yScalarToAdd": m["yScalarToAdd"],
        }
    return out


def world_to_norm(maps, map_name, x, y):
    m = maps.get(map_name)
    if not m or x is None or y is None:
        return None
    try:
        u = float(y) * float(m["xMultiplier"]) + float(m["xScalarToAdd"])
        v = float(x) * float(m["yMultiplier"]) + float(m["yScalarToAdd"])
    except (TypeError, ValueError):
        return None
    if -0.02 <= u <= 1.02 and -0.02 <= v <= 1.02:
        return (min(1.0, max(0.0, u)), min(1.0, max(0.0, v)))
    return None


def read_rounds(maps, series_rows):
    rounds = []
    for row in series_rows:
        sid = row["series_id"]
        feed = DATA_DIR / "val" / f"events_{sid}_grid.jsonl.zst"
        if not feed.exists():
            print("missing", feed, file=sys.stderr)
            continue
        state = {"round": None}

        def finish(rt):
            if rt:
                rounds.append(rt)
                state["round"] = None

        with zstd.open(feed, "rt", encoding="utf-8") as fh:
            for line in fh:
                env = json.loads(line)
                now = parse_ts(env.get("occurredAt"))
                for ev in env.get("events", []):
                    et = ev.get("type")
                    a = ev.get("actor") or {}
                    if et == "game-started-round":
                        if state["round"]:
                            finish(state["round"])
                        st = a.get("state", {})
                        m = (st.get("map") or {}).get("name", "").lower()
                        state["round"] = {
                            "sid": sid,
                            "series": row["teams"],
                            "date": row["scheduled_start"][:10],
                            "event": row["event"],
                            "game_id": st.get("id"),
                            "map": m,
                            "teams": {tm["id"]: tm.get("name") for tm in st.get("teams", [])},
                            "sides": {tm["id"]: tm.get("side") for tm in st.get("teams", [])},
                            "winner_id": None,
                            "plant": None,
                            "round_start": now.isoformat() if now else None,
                        }
                    elif et == "player-completed-plantBomb":
                        rt = state["round"]
                        if not rt:
                            continue
                        st = a.get("state", {})
                        pos = (st.get("game") or {}).get("position") or {}
                        tid = str(a.get("id"))
                        pteam = str(st.get("teamId")) if st.get("teamId") is not None else None
                        if pteam is None:
                            pteam = next((k for k, v in rt["teams"].items() if v == st.get("name")), None)
                        rt["plant"] = {
                            "team_id": pteam,
                            "team": rt["teams"].get(pteam),
                            "n": world_to_norm(maps, rt["map"], pos.get("x"), pos.get("y")),
                        }
                    elif et == "team-won-round":
                        rt = state["round"]
                        if not rt:
                            continue
                        rt["winner_id"] = str(a.get("id"))
                        finish(rt)
                    elif et in ("game-stopped-gameClock", "series-ended-game"):
                        if state["round"]:
                            finish(state["round"])
            if state["round"]:
                finish(state["round"])
    return rounds


def add_round_indexes(rounds):
    by_game = defaultdict(list)
    for r in rounds:
        by_game[r["game_id"]].append(r)
    for rs in by_game.values():
        rs.sort(key=lambda x: x["round_start"] or "")
        for i, r in enumerate(rs, 1):
            r["round_no"] = i
    by_series = defaultdict(set)
    first_start = {}
    for r in rounds:
        by_series[r["sid"]].add(r["game_id"])
        key = (r["sid"], r["game_id"])
        if key not in first_start or (r["round_start"] and r["round_start"] < first_start[key]):
            first_start[key] = r["round_start"] or ""
    for sid, gids in by_series.items():
        ordered = sorted(gids, key=lambda g: first_start[(sid, g)])
        for i, g in enumerate(ordered, 1):
            for r in by_game[g]:
                r["game_no"] = i


def site_of(map_name, n):
    centres = SITE_CENTRES.get(map_name)
    if not centres or n is None:
        return None
    return min(centres, key=lambda s: (n[0] - centres[s][0]) ** 2 + (n[1] - centres[s][1]) ** 2)


def site_record(rows):
    n = len(rows)
    w = sum(1 for r in rows if r["won"])
    series = sorted({r["sid"] for r in rows})
    return {
        "planted": n,
        "converted": w,
        "rate": round(w / n, 4) if n else 0.0,
        "wilson": wilson(w, n),
        "series": len(series),
        "seriesIds": series,
        "rounds": [
            {
                "id": f"{r['sid']}-{r['game_id'][:8]}-r{r['round_no']}",
                "seriesId": r["sid"],
                "gameId": r["game_id"],
                "game": r["game_no"],
                "round": r["round_no"],
                "date": r["date"],
                "event": r["event"],
                "series": r["series"],
                "opponent": r["opponent"],
                "site": r["site"],
                "won": r["won"],
                "plant": [round(r["plant"]["n"][0], 3), round(r["plant"]["n"][1], 3)],
            }
            for r in sorted(rows, key=lambda x: (x["date"], x["sid"], x["game_no"], x["round_no"]))
        ],
    }


def main():
    maps = load_maps()
    rows = list(csv.DictReader(open(DATA_DIR / "val" / "series.csv", newline="")))
    series_rows = [
        r for r in rows
        if TARGET_TEAM in [x.strip() for x in r["teams"].replace(" vs ", ",").split(",")]
        and "Cloud9 GC" not in r["teams"]
    ]
    rounds = read_rounds(maps, series_rows)
    add_round_indexes(rounds)
    print("series", len(series_rows), "rounds", len(rounds), file=sys.stderr)

    lotus_all = []
    for r in rounds:
        if r["map"] != "lotus" or not r.get("plant") or not r["plant"].get("n") or not r["winner_id"]:
            continue
        p = r["plant"]
        s = site_of("lotus", p["n"])
        opponent = next((name for tid, name in r["teams"].items() if tid != p["team_id"]), None)
        lotus_all.append({
            **r,
            "site": s,
            "won": r["winner_id"] == p["team_id"],
            "opponent": opponent,
            "is_target": p["team"] == TARGET_TEAM,
        })

    c9 = [r for r in lotus_all if r["is_target"]]
    opp = [r for r in lotus_all if not r["is_target"]]
    c9_sites = {s: site_record([r for r in c9 if r["site"] == s]) for s in "ABC"}
    opp_sites = {s: site_record([r for r in opp if r["site"] == s]) for s in "ABC"}
    other_sites = [r for r in c9 if r["site"] in ("A", "C")]
    comparison = site_record(other_sites)

    # Verification against the existing aggregate pipeline and simple sanity checks.
    scout = json.load(open(ROOT / "web" / "data" / "scout.json"))
    scout_plants = scout["teams"][TARGET_TEAM]["lotus"]["attack"]["plants"]
    assert len(c9) == scout_plants, (len(c9), scout_plants)
    assert len(c9) + len(opp) == len(lotus_all)
    assert sum(v["planted"] for v in c9_sites.values()) == len(c9)
    assert all(v["planted"] >= 0 for v in c9_sites.values())

    headline = {
        "map": "Lotus",
        "site": "B",
        "mapName": "Lotus",
        "planted": c9_sites["B"]["planted"],
        "converted": c9_sites["B"]["converted"],
        "rate": c9_sites["B"]["rate"],
        "wilson": c9_sites["B"]["wilson"],
        "series": c9_sites["B"]["series"],
        "comparison": {
            "label": "A and C combined",
            "planted": comparison["planted"],
            "converted": comparison["converted"],
            "rate": comparison["rate"],
            "wilson": comparison["wilson"],
            "series": comparison["series"],
        },
        "differencePp": round((c9_sites["B"]["rate"] - comparison["rate"]) * 100, 1),
        "passesThreshold": c9_sites["B"]["planted"] >= MIN_ROUNDS and c9_sites["B"]["series"] >= MIN_SERIES,
    }

    payload = {
        "generated": "2026-12-31",
        "team": TARGET_TEAM,
        "source": "GRID open VALORANT event feed via cloud9esports/stl-hackathon-2026-grid-starter; 19 Cloud9 VCT Americas 2025 series",
        "method": (
            "Attacking rounds with a completed plant at a site. Conversion = planting team won the round. "
            "Lotus sites assigned by nearest normalised plant coordinate to the Riot minimap site centres "
            "(A right, B centre, C left). Wilson 95% intervals treat rounds as independent; rounds within a "
            "series are correlated, so intervals are descriptive. Exploratory, not causal; economy, alive "
            "players and utility are not controlled."
        ),
        "thresholds": {"minRounds": MIN_ROUNDS, "minSeries": MIN_SERIES, "wilsonZ": Z},
        "siteCentres": {"lotus": {k: list(v) for k, v in SITE_CENTRES["lotus"].items()}},
        "headline": headline,
        "lotus": {
            "map": "Lotus",
            "team": c9_sites,
            "opponents": opp_sites,
            "comparison": comparison,
            "allPlants": len(lotus_all),
            "teamPlants": len(c9),
            "opponentPlants": len(opp),
        },
    }
    OUT.write_text(json.dumps(payload, separators=(",", ":")))
    print("wrote", OUT, OUT.stat().st_size, "bytes", file=sys.stderr)
    summary = {
        "headline": headline,
        "c9": {s: {k: c9_sites[s][k] for k in ("planted", "converted", "rate", "wilson", "series")} for s in "ABC"},
        "opp": {s: {k: opp_sites[s][k] for k in ("planted", "converted", "rate", "wilson", "series")} for s in "ABC"},
    }
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
