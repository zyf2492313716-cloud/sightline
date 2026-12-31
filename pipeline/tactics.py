#!/usr/bin/env python3
"""Build utility and weapon-engagement slices from the GRID VALORANT feeds.

Reads raw feeds from STL_DATA_DIR (default: ../grid-data) and writes aggregate
counts, 36x36 bins, and round-level event summaries to
web/data/tactics.json. Raw GRID data stays outside the repository.

Two honest limits shape the schema:
- Ability-cast supplements carry the caster's world position at activation,
  not the deployed object's position. The UI labels these as cast origins.
- Weapon kills and damage events do not reveal buys or uneventful holds.
  The weapon slices therefore count observed engagements only.
"""
import csv
import json
import os
import pathlib
import sys
from collections import Counter, defaultdict

import zstandard as zstd

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from build_scout import DATA_DIR, GRID, OUT_DATA, TARGET_TEAM, load_maps, parse_ts, world_to_norm  # noqa: E402

ROOT = HERE.parent
OUT = OUT_DATA / "tactics.json"

ABILITY_GROUP = {
    # placeable traps, bots, walls, cages, turrets
    "trapwire": "placeable", "alarmbot": "placeable", "nanoswarm": "placeable",
    "turret": "placeable", "shear": "placeable", "razorvine": "placeable",
    "trademark": "placeable", "boom-bot": "placeable",
    "cyber-cage": "placeable",
    # information tools
    "recon-bolt": "recon", "owl-drone": "recon", "spycam": "recon",
    "haunt": "recon", "prowler": "recon", "stealth-drone": "recon",
    "trailblazer": "recon", "dizzy": "recon",
    # vision denial
    "dark-cover": "smokes", "sky-smoke": "smokes", "toxic-screen": "smokes",
    "poison-cloud": "smokes", "nebula-dissipate": "smokes", "ruse": "smokes",
    "cloudburst": "smokes", "high-tide": "smokes", "cove": "smokes",
    "barrier-orb": "smokes", "contingency": "smokes",
    # flashes
    "flashpoint": "flashes", "flash-drive": "flashes", "blindside": "flashes",
    "paranoia": "flashes", "guiding-light": "flashes", "flash-drive": "flashes",
    "arc-rose": "flashes",
    # area denial or tether
    "slow-orb": "stall", "gravity-well": "stall", "seize": "stall",
    "saturate": "stall", "meddle": "stall",
}
GROUP_ORDER = ["placeable", "recon", "smokes", "flashes", "stall", "other"]
WEAPONS = ("operator", "odin")


def is_excluded_slot(slot):
    return slot == "ULTIMATE"


def new_round(row, st, now):
    gid = st.get("id")
    teams = {}
    sides = {}
    players = {}
    for tm in st.get("teams", []) or []:
        tid = str(tm["id"])
        side = "attack" if tm.get("side") in ("attack", "attacker") else "defense"
        teams[tid] = tm.get("name")
        sides[tid] = side
        for p in tm.get("players", []) or []:
            pid = str(p["id"])
            ch = p.get("character") or {}
            players[pid] = {
                "id": pid, "name": p.get("name"), "team_id": tid, "team": tm.get("name"),
                "side": side, "agent": ch.get("name") or "unknown",
            }
    return {
        "series_id": str(row["series_id"]), "series": row["teams"], "date": row["scheduled_start"][:10],
        "event": row["event"], "game_id": gid, "map": ((st.get("map") or {}).get("name") or "").lower(),
        "teams": teams, "sides": sides, "players": players, "winner_id": None,
        "start": now, "barrier": None, "end": None, "ended": False,
        "weapon_events": [], "first_kill_seen": False,
    }


def add_weapon_event(rt, kind, pid, weapon, pos, now, damage=None, opening=False):
    p = rt["players"].get(str(pid))
    if not p or weapon not in WEAPONS:
        return
    n = world_to_norm(MAPS, rt["map"], pos.get("x"), pos.get("y")) if pos else None
    if not n:
        return
    t0 = rt.get("barrier") or rt.get("start")
    elapsed = round((now - t0).total_seconds(), 1) if (now and t0) else None
    ix = min(GRID - 1, int(n[0] * GRID))
    iy = min(GRID - 1, int(n[1] * GRID))
    ev = {
        "kind": kind, "weapon": weapon, "pid": str(pid), "player": p["name"],
        "agent": p["agent"], "team": p["team"], "side": p["side"],
        "x": round(n[0], 4), "y": round(n[1], 4), "cell": f"{ix},{iy}",
        "time": elapsed,
    }
    if kind == "kill":
        ev["opening"] = bool(opening)
    if damage is not None:
        ev["damage"] = int(damage)
    rt["weapon_events"].append(ev)


def finish_round(rt, rounds):
    if rt and not rt.get("_done"):
        rt["_done"] = True
        if rt.get("barrier") is None:
            rt["barrier"] = rt.get("start")
        rounds.append(rt)


def number_rounds(rounds):
    by_game = defaultdict(list)
    for r in rounds:
        by_game[r["game_id"]].append(r)
    for rs in by_game.values():
        rs.sort(key=lambda x: x["start"] or 0)
        for i, r in enumerate(rs, 1):
            r["round_no"] = i
    by_series = defaultdict(set)
    first_start = {}
    for r in rounds:
        by_series[r["series_id"]].add(r["game_id"])
        key = (r["series_id"], r["game_id"])
        if key not in first_start or r["start"] < first_start[key]:
            first_start[key] = r["start"]
    for sid, gids in by_series.items():
        for i, gid in enumerate(sorted(gids, key=lambda g: first_start[(sid, g)]), 1):
            for r in by_game[gid]:
                r["game_no"] = i
    for r in rounds:
        r["round_id"] = f"{r['series_id']}-{r['game_id'][:8]}-r{r['round_no']}"


def round_meta(rt, team):
    tid = next((k for k, v in rt["teams"].items() if v == team), None)
    rno = rt["round_no"]
    return {
        "id": f"{rt['series_id']}-{rt['game_id'][:8]}-r{rno}",
        "seriesId": rt["series_id"], "gameId": rt["game_id"], "game": rt["game_no"], "round": rno,
        "date": rt["date"], "event": rt["event"], "series": rt["series"],
        "opponent": next((v for k, v in rt["teams"].items() if k != tid), None),
        "side": rt["sides"].get(tid), "won": rt["winner_id"] == tid,
    }


def build_rounds(maps, series_rows, rounds):
    for row in series_rows:
        sid = str(row["series_id"])
        feed = DATA_DIR / "val" / f"events_{sid}_grid.jsonl.zst"
        if not feed.exists():
            print("missing", feed, file=sys.stderr)
            continue
        state = {"round": None}
        with zstd.open(feed, "rt", encoding="utf-8") as fh:
            for line in fh:
                env = json.loads(line)
                now = parse_ts(env.get("occurredAt"))
                for ev in env.get("events", []):
                    et = ev.get("type")
                    a = ev.get("actor") or {}
                    rt = state["round"]
                    if et == "game-started-round":
                        if rt:
                            finish_round(rt, rounds)
                        st = a.get("state") or {}
                        state["round"] = new_round(row, st, now)
                    elif et == "round-ended-freezetime" and rt is not None:
                        rt["barrier"] = now
                    elif et == "team-won-round" and rt is not None:
                        rt["winner_id"] = str(a.get("id")) if a.get("id") is not None else rt["winner_id"]
                        rt["end"] = now
                        rt["ended"] = True
                        finish_round(rt, rounds)
                        state["round"] = None
                    elif et in ("game-stopped-gameClock", "series-ended-game") and rt is not None:
                        rt["end"] = now
                        rt["ended"] = True
                        finish_round(rt, rounds)
                        state["round"] = None
                    elif et in ("player-killed-player", "player-selfkilled-player", "player-teamkilled-player") and rt is not None and not rt["ended"]:
                        if et != "player-killed-player":
                            continue
                        target = ev.get("target") or {}
                        ast = str(a.get("id")) if a.get("id") is not None else None
                        bst = str(target.get("id")) if target.get("id") is not None else None
                        pa = rt["players"].get(ast)
                        pb = rt["players"].get(bst)
                        if not pa or not pb or pa["team_id"] == pb["team_id"]:
                            continue
                        delta = a.get("stateDelta") or {}
                        wk = ((delta.get("game") or {}).get("weaponKills") or {})
                        weapons = [w for w in wk if w in WEAPONS]
                        opening = not rt["first_kill_seen"]
                        rt["first_kill_seen"] = True
                        if weapons:
                            st = a.get("state") or {}
                            pos = ((st.get("game") or {}).get("position")) or {}
                            for w in weapons:
                                add_weapon_event(rt, "kill", ast, w, pos, now, opening=opening)
                    elif et == "player-damaged-player" and rt is not None and not rt["ended"]:
                        delta = a.get("stateDelta") or {}
                        st = a.get("state") or {}
                        sources = ((delta.get("game") or {}).get("damageDealtSources")
                                   or (st.get("game") or {}).get("damageDealtSources") or [])
                        pos = ((st.get("game") or {}).get("position")) or {}
                        for src in sources:
                            w = ((src.get("source") or {}).get("name") or "").lower()
                            if w in WEAPONS:
                                add_weapon_event(rt, "damage", a.get("id"), w, pos, now,
                                                 damage=src.get("damageAmount") or 0)
        if state["round"]:
            finish_round(state["round"], rounds)


def join_utility(maps, series_rows, rounds):
    by_game = defaultdict(list)
    for r in rounds:
        by_game[r["game_id"]].append(r)
    for rs in by_game.values():
        rs.sort(key=lambda x: x["start"] or 0)
    casts = []
    skipped = 0
    for row in series_rows:
        sid = str(row["series_id"])
        sup = DATA_DIR / "val-ability-supplements" / f"{sid}.jsonl.zst"
        if not sup.exists():
            continue
        with zstd.open(sup, "rt", encoding="utf-8") as fh:
            for line in fh:
                c = json.loads(line)
                if not c.get("in_grid") or is_excluded_slot(c.get("slot")):
                    continue
                gid = c.get("game_id")
                t = parse_ts(c.get("occurred_at"))
                if not t or not gid:
                    skipped += 1
                    continue
                rs = by_game.get(gid, [])
                if not rs:
                    skipped += 1
                    continue
                rt = None
                for cand in rs:
                    if cand["start"] and t >= cand["start"]:
                        rt = cand
                    else:
                        break
                if rt is None:
                    skipped += 1
                    continue
                if rt.get("end") and t > rt["end"]:
                    rt = None
                pid = str(c.get("player_id"))
                if rt is None or pid not in rt["players"]:
                    skipped += 1
                    continue
                pos = (c.get("interpolated") or {}).get("position") or {}
                n = world_to_norm(maps, rt["map"], pos.get("x"), pos.get("y"))
                if not n:
                    skipped += 1
                    continue
                p = rt["players"][pid]
                t0 = rt.get("barrier") or rt.get("start")
                elapsed = round((t - t0).total_seconds(), 1) if t0 else None
                ix = min(GRID - 1, int(n[0] * GRID))
                iy = min(GRID - 1, int(n[1] * GRID))
                casts.append({
                    "rt": rt, "team": p["team"], "team_id": p["team_id"], "side": p["side"],
                    "agent": p["agent"], "ability": c.get("ability"), "slot": c.get("slot"),
                    "player": p["name"], "pid": pid, "x": round(n[0], 4), "y": round(n[1], 4),
                    "cell": f"{ix},{iy}", "time": elapsed,
                })
    return casts, skipped


def main():
    global MAPS
    maps = MAPS = load_maps()
    series_rows = [r for r in csv.DictReader(open(DATA_DIR / "val" / "series.csv", newline=""))
                   if TARGET_TEAM in [x.strip() for x in r["teams"].replace(" vs ", ",").split(",")]
                   and "Cloud9 GC" not in r["teams"]]
    rounds = []
    build_rounds(maps, series_rows, rounds)
    number_rounds(rounds)
    print("rounds", len(rounds), file=sys.stderr)

    side_rounds = defaultdict(set)
    agent_rounds = defaultdict(set)
    for rt in rounds:
        for tid, team in rt["teams"].items():
            side = rt["sides"].get(tid)
            key = (team, rt["map"], side)
            side_rounds[key].add(rt["round_id"] if "round_id" in rt else f"{rt['series_id']}-{rt['game_id'][:8]}-r{rt['round_no']}")
        for p in rt["players"].values():
            key2 = (p["team"], rt["map"], p["side"], p["agent"])
            agent_rounds[key2].add(f"{rt['series_id']}-{rt['game_id'][:8]}-r{rt['round_no']}")

    # Utility slices
    u = defaultdict(lambda: {"casts": 0, "rounds": {}, "players": defaultdict(lambda: {"casts": 0, "rounds": set()}),
                             "grid": Counter(), "series": set()})
    casts, skipped = join_utility(maps, series_rows, rounds)
    print("casts", len(casts), "skipped", skipped, file=sys.stderr)
    abilities = {}
    for c in casts:
        rt = c["rt"]
        rmeta = round_meta(rt, c["team"])
        team, m, side, agent, ab = c["team"], rt["map"], c["side"], c["agent"], c["ability"]
        key = (team, m, side, agent, ab)
        d = u[key]
        d["casts"] += 1
        d["series"].add(rt["series_id"])
        rid = rmeta["id"]
        rd = d["rounds"].setdefault(rid, {"meta": rmeta, "casts": 0, "players": set(), "cells": [], "events": []})
        rd["casts"] += 1
        rd["players"].add(c["player"])
        rd["cells"].append(c["cell"])
        rd["events"].append([c["cell"], c["time"], c["player"]])
        pl = d["players"][c["player"]]
        pl["casts"] += 1
        pl["rounds"].add(rid)
        d["grid"][c["cell"]] += 1
        abilities.setdefault(ab, {"id": ab, "group": ABILITY_GROUP.get(ab, "other"), "slot": c.get("slot") or "OTHER"})

    utility = {}
    for (team, m, side, agent, ab), d in u.items():
        utility.setdefault(team, {}).setdefault(m, {}).setdefault(side, {}).setdefault(agent, {})[ab] = {
            "casts": d["casts"], "rounds": len(d["rounds"]), "eligibleRounds": len(agent_rounds.get((team, m, side, agent), set())),
            "series": len(d["series"]), "players": sorted(
                [{"player": name, "casts": v["casts"], "rounds": len(v["rounds"])} for name, v in d["players"].items()],
                key=lambda x: (-x["casts"], x["player"])),
            "grid": dict(d["grid"]),
            "roundsList": sorted([
                {**rd["meta"], "casts": rd["casts"], "players": sorted(rd["players"]),
                 "events": sorted(rd["events"], key=lambda e: (e[1] is None, e[1] or 0)), "cells": sorted(set(rd["cells"]))}
                for rd in d["rounds"].values()
            ], key=lambda x: (x["date"], x["seriesId"], x["game"], x["round"])),
        }

    # Weapon slices
    w = defaultdict(lambda: {"kills": 0, "killRounds": set(), "damageEvents": 0, "damageRounds": set(),
                             "damageTotal": 0, "openingKills": 0, "rounds": {}, "players": defaultdict(
                                 lambda: {"kills": 0, "killRounds": set(), "damageRounds": set(), "rounds": set(),
                                          "openingKills": 0, "damageTotal": 0, "times": []}),
                             "series": set(), "grid": Counter()})
    for rt in rounds:
        by_team = defaultdict(list)
        for ev in rt.get("weapon_events", []):
            by_team[ev["team"]].append(ev)
        for team, evs in by_team.items():
            tid = next((k for k, v in rt["teams"].items() if v == team), None)
            side = rt["sides"].get(tid)
            rmeta = round_meta(rt, team)
            for weapon in WEAPONS:
                wevs = [e for e in evs if e["weapon"] == weapon]
                if not wevs:
                    continue
                key = (team, rt["map"], side, weapon)
                d = w[key]
                d["series"].add(rt["series_id"])
                rid = rmeta["id"]
                rd = d["rounds"].setdefault(rid, {"meta": rmeta, "events": [], "players": set(), "kills": 0, "damage": 0})
                for e in wevs:
                    e2 = {k: e[k] for k in ("kind", "player", "agent", "side", "cell", "time") if k in e}
                    if "opening" in e: e2["opening"] = e["opening"]
                    if "damage" in e:
                        e2["damage"] = e["damage"]
                        d["damageEvents"] += 1
                        d["damageRounds"].add(rid)
                        d["damageTotal"] += e["damage"]
                    if e["kind"] == "kill":
                        e2["opening"] = e.get("opening", False)
                        d["kills"] += 1
                        d["killRounds"].add(rid)
                        if e.get("opening"):
                            d["openingKills"] += 1
                    e2["player"] = e["player"]; e2["agent"] = e["agent"]
                    rd["events"].append(e2)
                    rd["players"].add(e["player"])
                    if e["kind"] == "kill": rd["kills"] += 1
                    else: rd["damage"] += e.get("damage", 0)
                    d["grid"][e["cell"]] += 1
                    pl = d["players"][(e["player"], e["agent"])]
                    pl["kills" if e["kind"] == "kill" else "damageTotal"] += (1 if e["kind"] == "kill" else e.get("damage", 0))
                    pl["rounds"].add(rid)
                    if e["kind"] == "kill":
                        pl["killRounds"].add(rid)
                        if e.get("opening"): pl["openingKills"] += 1
                    else:
                        pl["damageRounds"].add(rid)
                    if e.get("time") is not None:
                        pl["times"].append(e["time"])

    weapons = {}
    for (team, m, side, weapon), d in w.items():
        eng_rounds = set(d["killRounds"]) | set(d["damageRounds"])
        players = []
        for (name, agent), v in d["players"].items():
            players.append({
                "player": name, "agent": agent, "kills": v["kills"], "killRounds": len(v["killRounds"]),
                "damageRounds": len(v["damageRounds"]), "rounds": len(v["rounds"]),
                "openingKills": v["openingKills"], "damage": v["damageTotal"],
                "avgTime": round(sum(v["times"]) / len(v["times"]), 1) if v["times"] else None,
            })
        rounds_list = []
        for rid, rd in d["rounds"].items():
            evs = sorted(rd["events"], key=lambda e: (e.get("time") is None, e.get("time") or 0))
            rounds_list.append({**rd["meta"], "events": evs, "players": sorted(rd["players"]),
                                "kills": rd["kills"], "damage": rd["damage"],
                                "opening": any(e.get("opening") for e in evs if e["kind"] == "kill")})
        weapons.setdefault(team, {}).setdefault(m, {}).setdefault(side, {})[weapon] = {
            "kills": d["kills"], "killRounds": len(d["killRounds"]), "damageEvents": d["damageEvents"],
            "damageRounds": len(d["damageRounds"]), "rounds": len(eng_rounds),
            "eligibleRounds": len(side_rounds.get((team, m, side), set())), "series": len(d["series"]),
            "openingKills": d["openingKills"], "damageTotal": d["damageTotal"],
            "players": sorted(players, key=lambda x: (-x["rounds"], -x["kills"], x["player"])),
            "grid": dict(d["grid"]),
            "roundsList": sorted(rounds_list, key=lambda x: (x["date"], x["seriesId"], x["game"], x["round"])),
        }

    # ability metadata actually present
    used_abilities = {}
    for team, bymap in utility.items():
        for m, byside in bymap.items():
            for side, byagent in byside.items():
                for agent, byab in byagent.items():
                    for ab in byab:
                        used_abilities.setdefault(ab, abilities.get(ab, {"id": ab, "group": "other", "slot": "OTHER"}))

    payload = {
        "meta": {
            "targetTeam": TARGET_TEAM, "series": len(series_rows), "maps": len({rt["map"] for rt in rounds}), "rounds": len(rounds),
            "grid": GRID,
            "abilityGroups": GROUP_ORDER,
            "abilities": {ab: {**meta, "name": ab.replace("-", " ").title()} for ab, meta in sorted(used_abilities.items())},
            "utilityRule": "Cast origin = caster's event-derived world position at activation, converted to the radar frame and binned to 36x36. The feed does not include the deployed object's position or landing point.",
            "weaponRule": "Observed weapon engagements = recorded player-damaged-player events with that weapon source plus player-killed-player events whose kill weapon is that weapon. The feed does not include buy-phase inventory, purchases, or uneventful weapon holds.",
            "weaponNote": "Rates divide observed engagement rounds by all rounds for the selected team, map and side; they are not weapon purchase or hold rates.",
        },
        "abilities": used_abilities,
        "utility": utility,
        "weapons": weapons,
    }
    OUT.write_text(json.dumps(payload, separators=(",", ":")))
    print("wrote", OUT, OUT.stat().st_size, "bytes", file=sys.stderr)
    print("utility slices", sum(1 for _, a in u.items()), "weapon slices", sum(1 for _, a in w.items()), file=sys.stderr)
    print("weapon totals", {w: sum(1 for rt in rounds for e in rt.get("weapon_events", []) if e["weapon"] == w and e["kind"] == "kill") for w in WEAPONS}, file=sys.stderr)


if __name__ == "__main__":
    main()
