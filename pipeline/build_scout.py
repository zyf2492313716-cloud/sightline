#!/usr/bin/env python3
"""Build aggregate scouting cards from the Cloud9 x JetBrains GRID VALORANT feeds.

Raw GRID files stay outside the project repository. This script reads them from
STL_DATA_DIR (default: ../grid-data) and writes only aggregate stats and binned
heat grids to web/data/scout.json, plus maps metadata and radar images.
"""
import csv
import json
import os
import pathlib
import sys
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone

import zstandard as zstd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
DATA_DIR = pathlib.Path(os.environ.get("STL_DATA_DIR", ROOT.parent / "grid-data"))
OUT_DATA = ROOT / "web" / "data"
OUT_IMG = ROOT / "web" / "img" / "maps"
CACHE = HERE / "val_maps_cache.json"
GRID = 36  # heat grid resolution
BINS_FK = [0, 15, 30, 45, 60, 90, 120, 9999]
BINS_PLANT = [0, 45, 60, 75, 90, 105, 120, 9999]

TARGET_TEAM = "Cloud9"
MAP_BOUNDS = {}


def parse_ts(s):
    if not s:
        return None
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def load_maps():
    raw = json.load(open(CACHE))
    out = {}
    for m in raw.get("data", []):
        if not m.get("displayIcon") or not m.get("xMultiplier"):
            continue
        out[m["displayName"].lower()] = {
            "name": m["displayName"],
            "slug": m["displayName"].lower().replace(" ", "-"),
            "uuid": m["uuid"],
            "image": m["displayIcon"],
            "xMultiplier": m["xMultiplier"],
            "yMultiplier": m["yMultiplier"],
            "xScalarToAdd": m["xScalarToAdd"],
            "yScalarToAdd": m["yScalarToAdd"],
        }
    return out


def grid_add(grid, x, y):
    if x is None or y is None:
        return
    if not (0 <= x <= 1 and 0 <= y <= 1):
        return
    ix = min(GRID - 1, int(x * GRID))
    iy = min(GRID - 1, int(y * GRID))
    key = f"{ix},{iy}"
    grid[key] = grid.get(key, 0) + 1


def grid_merge(dst, src):
    for k, v in src.items():
        dst[k] = dst.get(k, 0) + v


def buckets(bins, value):
    for i in range(len(bins) - 1):
        if bins[i] <= value < bins[i + 1]:
            return i
    return len(bins) - 2


def team_new():
    return {
        "rounds": 0, "wins": 0, "games": set(),
        "attack": {"rounds": 0, "wins": 0, "plants": 0, "postPlantWins": 0, "plantTimeSum": 0.0, "plantTimes": 0},
        "defense": {"rounds": 0, "wins": 0, "oppPlants": 0, "retakeWins": 0, "firstBloods": 0},
        "firstBlood": {"got": 0, "lost": 0, "none": 0, "wonAfterGot": 0, "wonAfterLost": 0, "timeSum": 0.0, "times": 0},
        "fkTiming": [0] * (len(BINS_FK) - 1),
        "plantTiming": [0] * (len(BINS_PLANT) - 1),
        "markers": defaultdict(dict),
        "util": {"attack": Counter(), "defense": Counter(), "total": Counter()},
        "players": defaultdict(lambda: {"agents": Counter(), "kills": 0, "deaths": 0, "firstKills": 0, "firstDeaths": 0, "plants": 0, "defuses": 0}),
    }


def add_marker(t, side, name, x, y):
    key = f"{side}:{name}"
    t["markers"][key] = t["markers"].get(key, {})
    grid_add(t["markers"][key], x, y)


def main():
    maps = load_maps()
    series_rows = []
    with open(DATA_DIR / "val" / "series.csv", newline="") as f:
        for row in csv.DictReader(f):
            if TARGET_TEAM in [x.strip() for x in row["teams"].replace(" vs ", ",").split(",")] and "Cloud9 GC" not in row["teams"]:
                series_rows.append(row)

    agg = defaultdict(lambda: defaultdict(team_new))
    series_meta = []
    games_meta = {}
    total_rounds = 0

    for row in series_rows:
        sid = row["series_id"]
        feed = DATA_DIR / "val" / f"events_{sid}_grid.jsonl.zst"
        sup = DATA_DIR / "val-ability-supplements" / f"{sid}.jsonl.zst"
        if not feed.exists():
            print("missing", feed, file=sys.stderr)
            continue
        print("parse", sid, row["teams"], file=sys.stderr)
        # supplement casts grouped by game id, sorted by time
        casts_by_game = defaultdict(list)
        if sup.exists():
            with zstd.open(sup, "rt", encoding="utf-8") as fh:
                for line in fh:
                    c = json.loads(line)
                    if not c.get("in_grid"):
                        continue
                    pos = (c.get("interpolated") or {}).get("position") or {}
                    casts_by_game[c.get("game_id")].append({
                        "player_id": c.get("player_id"),
                        "ability": c.get("ability"),
                        "slot": c.get("slot"),
                        "t": parse_ts(c.get("occurred_at")),
                        "x": pos.get("x"), "y": pos.get("y"),
                    })

        state = {"game_id": None, "map": None, "round_no": None, "round": None}
        round_end_time = None

        def finish_round():
            nonlocal total_rounds
            r = state["round"]
            if not r or not r.get("teams"):
                return
            total_rounds += 1
            for team_id, tm in r["teams"].items():
                tname = tm["name"]
                side = tm["side"]
                opp_id = [x for x in r["teams"] if x != team_id][0]
                opp = r["teams"][opp_id]
                opp_name = opp["name"]
                t = agg[tname][r["map"]]
                t["rounds"] += 1
                t["games"].add(r["game_id"])
                won = r.get("winner_id") == team_id
                if won:
                    t["wins"] += 1
                side_stat = t["attack"] if side == "attacker" else t["defense"]
                side_stat["rounds"] += 1
                if side == "attacker":
                    if won:
                        side_stat["wins"] += 1
                    if r.get("plant"):
                        side_stat["plants"] += 1
                        if won:
                            side_stat["postPlantWins"] += 1
                        t0 = r.get("barrier") or r["start"]
                        dt = (r["plant"]["t"] - t0).total_seconds() if r["plant"]["t"] else None
                        if dt is not None and 0 <= dt < 300:
                            side_stat["plantTimeSum"] += dt
                            side_stat["plantTimes"] += 1
                            t["plantTiming"][buckets(BINS_PLANT, dt)] += 1
                else:
                    if won:
                        side_stat["wins"] += 1
                    opp_planted = bool(r.get("plant") and r["plant"]["team_id"] != team_id)
                    if opp_planted:
                        side_stat["oppPlants"] += 1
                        if won:
                            side_stat["retakeWins"] += 1
                fk = r.get("firstKill")
                if fk:
                    t0 = r.get("barrier") or r["start"]
                    dt = (fk["t"] - t0).total_seconds() if fk["t"] and t0 else None
                    if dt is not None and 0 <= dt < 300:
                        t["firstBlood"]["timeSum"] += dt
                        t["firstBlood"]["times"] += 1
                    if fk["killer_team_id"] == team_id:
                        t["firstBlood"]["got"] += 1
                        if won:
                            t["firstBlood"]["wonAfterGot"] += 1
                        if side == "defender":
                            side_stat["firstBloods"] += 1
                        if dt is not None and 0 <= dt < 300:
                            t["fkTiming"][buckets(BINS_FK, dt)] += 1
                    elif fk["victim_team_id"] == team_id:
                        t["firstBlood"]["lost"] += 1
                        if won:
                            t["firstBlood"]["wonAfterLost"] += 1
                    else:
                        t["firstBlood"]["none"] += 1

            # markers & players per team
            for team_id, tm in r["teams"].items():
                tname = tm["name"]
                side = tm["side"]
                t = agg[tname][r["map"]]
                if r.get("plant") and r["plant"]["team_id"] == team_id:
                    p = r["plant"]
                    add_marker(t, side, "plant", p.get("x"), p.get("y"))
                    if p.get("player"):
                        t["players"][p["player"]]["plants"] += 1
                if side == "defender" and r.get("plant") and r["plant"]["team_id"] != team_id:
                    p = r["plant"]
                    add_marker(t, "defender", "opp_plant", p.get("x"), p.get("y"))
                if r.get("defuse") and r["defuse"]["team_id"] == team_id:
                    d = r["defuse"]
                    if d.get("player"):
                        t["players"][d["player"]]["defuses"] += 1
                fk = r.get("firstKill")
                if fk:
                    if fk["killer_team_id"] == team_id:
                        add_marker(t, side, "firstkill", fk.get("kx"), fk.get("ky"))
                        t["players"][fk["killer"]]["firstKills"] += 1
                    if fk["victim_team_id"] == team_id:
                        add_marker(t, side, "firstdeath", fk.get("vx"), fk.get("vy"))
                        t["players"][fk["victim"]]["firstDeaths"] += 1
                for k in r["kills"]:
                    if k["killer_team_id"] == team_id:
                        add_marker(t, side, "kill", k.get("kx"), k.get("ky"))
                        t["players"][k["killer"]]["kills"] += 1
                    if k["victim_team_id"] == team_id:
                        add_marker(t, side, "death", k.get("vx"), k.get("vy"))
                        t["players"][k["victim"]]["deaths"] += 1
                    # assists from kill event deltas (if present) are omitted on purpose

            # ability casts within the round
            for c in casts_by_game.get(r["game_id"], []):
                if not c["t"] or not r["start"]:
                    continue
                if r.get("end") and c["t"] > r["end"]:
                    continue
                if c["t"] < r["start"]:
                    continue
                p = r["players"].get(c["player_id"])
                if not p:
                    continue
                t = agg[p["team_name"]][r["map"]]
                pos = world_to_norm(maps, r["map"], c["x"], c["y"])
                if pos:
                    add_marker(t, p["side"], "util", pos[0], pos[1])
                t["util"]["total"][c["ability"]] += 1
                if p["side"] == "attacker":
                    t["util"]["attack"][c["ability"]] += 1
                else:
                    t["util"]["defense"][c["ability"]] += 1

            for pid, p in r["players"].items():
                t = agg[p["team_name"]][r["map"]]
                t["players"][p["name"]]["agents"][p.get("character") or "unknown"] += 1
            state["round"] = None

        with zstd.open(feed, "rt", encoding="utf-8") as fh:
            for line in fh:
                env = json.loads(line)
                now = parse_ts(env.get("occurredAt"))
                for ev in env.get("events", []):
                    et = ev.get("type")
                    if et == "game-started-round":
                        finish_round()
                        st = ev.get("actor", {}).get("state", {})
                        state["game_id"] = st.get("id")
                        m = (st.get("map") or {}).get("name")
                        state["map"] = (m or "").lower()
                        b = (st.get("map") or {}).get("bounds")
                        if b and state["map"] not in MAP_BOUNDS:
                            MAP_BOUNDS[state["map"]] = b
                        if state["map"] not in maps:
                            print("unknown map", state["map"], file=sys.stderr)
                        teams = {}
                        players = {}
                        for tm in st.get("teams", []):
                            ps = {}
                            for p in tm.get("players", []):
                                pos = (p.get("position") or {})
                                wpos = world_to_norm(maps, state["map"], pos.get("x"), pos.get("y"))
                                ps[p["id"]] = {
                                    "id": p["id"], "name": p.get("name"), "team_id": tm["id"], "team_name": tm["name"],
                                    "side": tm.get("side"), "character": (p.get("character") or {}).get("name"),
                                    "x": pos.get("x"), "y": pos.get("y"), "npos": wpos,
                                }
                                players[p["id"]] = ps[p["id"]]
                            teams[tm["id"]] = {"id": tm["id"], "name": tm["name"], "side": tm.get("side"), "players": ps}
                        state["round"] = {"game_id": state["game_id"], "map": state["map"], "teams": teams, "players": players,
                                          "kills": [], "start": now, "barrier": None, "end": None, "winner_id": None, "plant": None, "defuse": None, "firstKill": None}
                        state["game_id"] = state["game_id"]
                        games_meta.setdefault(state["game_id"], {"series": sid, "map": state["map"], "teams": [tm["name"] for tm in teams.values()]})
                    elif et == "round-started-freezetime":
                        r = state["round"]
                        if r is not None:
                            st = ev.get("actor", {}).get("state", {})
                            r["start"] = parse_ts(st.get("startedAt")) or now
                    elif et == "round-ended-freezetime":
                        r = state["round"]
                        if r is not None:
                            r["barrier"] = now
                    elif et == "game-ended-round":
                        r = state["round"]
                        if r is not None:
                            r["end"] = now
                    elif et == "team-won-round":
                        r = state["round"]
                        if r is not None:
                            aid = str((ev.get("actor") or {}).get("id"))
                            r["winner_id"] = aid
                            r["win_type"] = (ev.get("target", {}).get("stateDelta", {}).get("round", {}) or {}).get("winType")
                            if not r.get("end"):
                                r["end"] = now
                            finish_round()
                    elif et == "player-killed-player":
                        r = state["round"]
                        if r is None:
                            continue
                        actor = ev.get("actor") or {}
                        target = ev.get("target") or {}
                        a = actor.get("state") or {}
                        b = target.get("state") or {}
                        ast = str(actor.get("id"))
                        bst = str(target.get("id"))
                        ap = (a.get("game") or {}).get("position") or {}
                        bp = (b.get("game") or {}).get("position") or {}
                        if not ap and ast in r["players"]:
                            ap = {"x": r["players"][ast].get("x"), "y": r["players"][ast].get("y")}
                        if not bp and bst in r["players"]:
                            bp = {"x": r["players"][bst].get("x"), "y": r["players"][bst].get("y")}
                        apn = world_to_norm(maps, r["map"], ap.get("x"), ap.get("y"))
                        bpn = world_to_norm(maps, r["map"], bp.get("x"), bp.get("y"))
                        pa = r["players"].get(ast, {})
                        pb = r["players"].get(bst, {})
                        if not pa or not pb:
                            continue
                        if pa["team_id"] == pb["team_id"] or pa["name"] == pb["name"]:
                            continue  # ignore self/team kills
                        if apn:
                            pa["npos"] = apn
                        if bpn:
                            pb["npos"] = bpn
                        k = {"killer": pa["name"], "victim": pb["name"], "killer_team_id": pa["team_id"], "victim_team_id": pb["team_id"],
                             "kx": apn[0] if apn else None, "ky": apn[1] if apn else None,
                             "vx": bpn[0] if bpn else None, "vy": bpn[1] if bpn else None,
                             "t": now}
                        r["kills"].append(k)
                        if r["firstKill"] is None:
                            k["t"] = now
                            r["firstKill"] = k
                    elif et == "player-completed-plantBomb":
                        r = state["round"]
                        if r is None:
                            continue
                        actor = ev.get("actor") or {}
                        a = actor.get("state") or {}
                        pos = (a.get("game") or {}).get("position") or {}
                        pid = str(actor.get("id"))
                        p = r["players"].get(pid, {})
                        n = world_to_norm(maps, r["map"], pos.get("x"), pos.get("y"))
                        if not n and p:
                            n = p.get("npos")
                        r["plant"] = {"team_id": p.get("team_id"), "player": p.get("name"), "t": now,
                                      "x": n[0] if n else None, "y": n[1] if n else None}
                    elif et == "player-completed-defuseBomb":
                        r = state["round"]
                        if r is None:
                            continue
                        actor = ev.get("actor") or {}
                        pid = str(actor.get("id"))
                        p = r["players"].get(pid, {})
                        r["defuse"] = {"team_id": p.get("team_id"), "player": p.get("name"), "t": now}
                    elif et == "team-won-game":
                        r = state["round"]
                        if r is not None and state["game_id"]:
                            a = ev.get("actor") or {}
                            gid = str(a.get("id"))
                            if gid in games_meta:
                                games_meta[gid]["winner"] = (a.get("state") or {}).get("name")
                    elif et == "game-stopped-gameClock" or et == "series-ended-game":
                        finish_round()
                        if state["game_id"] and state["game_id"] in games_meta:
                            st = (ev.get("actor") or {}).get("state") or {}
                            if st.get("teams"):
                                for tm in st["teams"]:
                                    if tm.get("won"):
                                        games_meta[state["game_id"]]["winner"] = tm.get("name")
            finish_round()

        series_meta.append({
            "id": sid, "event": row["event"], "stage": row["stage"], "date": row["scheduled_start"], "teams": row["teams"],
        })

    # Serialize aggregates (no raw rows; only counts, averages and binned grids)
    out_teams = {}
    for team, bymap in sorted(agg.items()):
        out_teams[team] = {}
        for m, t in sorted(bymap.items()):
            if t["rounds"] < 4:
                continue
            at = t["attack"]; de = t["defense"]; fb = t["firstBlood"]
            players = []
            for name, p in sorted(t["players"].items(), key=lambda kv: -(kv[1]["kills"] + kv[1]["firstKills"])):
                kd = p["kills"] / p["deaths"] if p["deaths"] else float(p["kills"])
                players.append({
                    "name": name, "agents": dict(p["agents"].most_common(4)), "kills": p["kills"], "deaths": p["deaths"],
                    "firstKills": p["firstKills"], "firstDeaths": p["firstDeaths"], "plants": p["plants"], "defuses": p["defuses"],
                    "kd": round(kd, 2),
                })
            out_teams[team][m] = {
                "rounds": t["rounds"], "wins": t["wins"], "winRate": round(t["wins"] / t["rounds"], 3), "games": len(t["games"]),
                "attack": {
                    "rounds": at["rounds"], "wins": at["wins"], "winRate": round(at["wins"] / at["rounds"], 3) if at["rounds"] else 0,
                    "plants": at["plants"], "plantRate": round(at["plants"] / at["rounds"], 3) if at["rounds"] else 0,
                    "avgPlantTime": round(at["plantTimeSum"] / at["plantTimes"], 1) if at["plantTimes"] else None,
                    "postPlantRate": round(at["postPlantWins"] / at["plants"], 3) if at["plants"] else None,
                },
                "defense": {
                    "rounds": de["rounds"], "wins": de["wins"], "winRate": round(de["wins"] / de["rounds"], 3) if de["rounds"] else 0,
                    "oppPlants": de["oppPlants"], "oppPlantRate": round(de["oppPlants"] / de["rounds"], 3) if de["rounds"] else 0,
                    "retakeRate": round(de["retakeWins"] / de["oppPlants"], 3) if de["oppPlants"] else None,
                    "firstBloods": de["firstBloods"],
                },
                "firstBlood": {
                    "got": fb["got"], "lost": fb["lost"], "none": fb["none"],
                    "gotRate": round(fb["got"] / t["rounds"], 3) if t["rounds"] else 0,
                    "winAfterGot": round(fb["wonAfterGot"] / fb["got"], 3) if fb["got"] else None,
                    "winAfterLost": round(fb["wonAfterLost"] / fb["lost"], 3) if fb["lost"] else None,
                    "avgTime": round(fb["timeSum"] / fb["times"], 1) if fb["times"] else None,
                },
                "fkTiming": t["fkTiming"], "plantTiming": t["plantTiming"],
                "markers": {k: v for k, v in t["markers"].items() if v},
                "util": {"attack": dict(t["util"]["attack"].most_common(12)), "defense": dict(t["util"]["defense"].most_common(12)),
                         "total": dict(t["util"]["total"].most_common(20))},
                "players": players,
            }
            # attach map metadata
    used_maps = sorted({m for bymap in agg.values() for m in bymap if m in maps})
    maps_out = {m: {**maps[m], "bounds": MAP_BOUNDS.get(m)} for m in used_maps}
    # download map radars
    OUT_IMG.mkdir(parents=True, exist_ok=True)
    for m in used_maps:
        fn = OUT_IMG / f"{maps[m]['slug']}.png"
        if not fn.exists():
            print("download", maps[m]["image"], file=sys.stderr)
            req = urllib.request.Request(maps[m]["image"], headers={"User-Agent": "Sightline/1.0"})
            fn.write_bytes(urllib.request.urlopen(req, timeout=60).read())

    # alpha bounding box of each radar PNG (fraction of image), so heat points sit inside the artwork
    try:
        from PIL import Image
        for m in used_maps:
            fn = OUT_IMG / f"{maps[m]['slug']}.png"
            im = Image.open(fn).convert("RGBA")
            w, h = im.size
            bb = im.getchannel("A").getbbox() or (0, 0, w, h)
            maps_out[m]["bbox"] = [round(bb[0] / w, 4), round(bb[1] / h, 4), round(bb[2] / w, 4), round(bb[3] / h, 4)]
    except Exception as e:
        print("bbox calc skipped:", e, file=sys.stderr)

    OUT_DATA.mkdir(parents=True, exist_ok=True)
    payload = {
        "meta": {
            "generated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "targetTeam": TARGET_TEAM,
            "series": len(series_meta), "maps": len(used_maps), "rounds": total_rounds,
            "grid": GRID,
            "binsFk": BINS_FK, "binsPlant": BINS_PLANT,
            "seriesList": series_meta,
            "dataNote": "Aggregates built from GRID VALORANT event feeds for Cloud9's 2025 VCT Americas series. Raw GRID data is not included.",
        },
        "maps": maps_out,
        "teams": out_teams,
    }
    with open(OUT_DATA / "scout.json", "w") as f:
        json.dump(payload, f, separators=(",", ":"))
    print("wrote", OUT_DATA / "scout.json", (OUT_DATA / "scout.json").stat().st_size, "bytes", file=sys.stderr)
    print("teams", list(out_teams), file=sys.stderr)
    print("rounds", total_rounds, "maps", used_maps, file=sys.stderr)


def world_to_norm(maps, map_name, x, y):
    """Map GRID world coordinates (x, y) to 0..1 radar-image fractions.

    Use Riot's published per-map transform. The axes are swapped on purpose:
    radar horizontal u comes from world y, radar vertical v comes from world x.
    This replaces the earlier bounds-min/max guess, which put plants in the
    middle of the radar instead of on the A and B sites.
    """
    if x is None or y is None:
        return None
    m = maps.get(map_name)
    if not m:
        return None
    try:
        u = float(y) * float(m["xMultiplier"]) + float(m["xScalarToAdd"])
        v = float(x) * float(m["yMultiplier"]) + float(m["yScalarToAdd"])
    except (KeyError, TypeError, ValueError):
        return None
    if -0.02 <= u <= 1.02 and -0.02 <= v <= 1.02:
        return (min(1.0, max(0.0, u)), min(1.0, max(0.0, v)))
    return None


if __name__ == "__main__":
    main()
