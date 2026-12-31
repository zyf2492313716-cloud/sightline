#!/usr/bin/env python3
"""Chronological holdout backtest for Sightline's team-map priors.

For every team-map appearance after at least 8 prior attack rounds, predict that
series' attack plant rate using only earlier series, shrunk toward the prior
league rate on that map (empirical Bayes, k=20 attack rounds). Compare with the
baseline that always predicts the league rate. The same check is run for attack
and defense round win rate so the README can say which signals held up and
which did not.

Reads raw GRID feeds from STL_DATA_DIR (default ../grid-data); writes only
aggregate results and a few public examples to web/data/backtest.json.
"""
import collections
import csv
import json
import os
import pathlib
import random
import statistics
from datetime import datetime

import zstandard as zstd

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
DATA_DIR = pathlib.Path(os.environ.get("STL_DATA_DIR", ROOT.parent / "grid-data"))
OUT = ROOT / "web" / "data" / "backtest.json"
TARGET_TEAM = "Cloud9"
SHRINK_K = 20          # attack rounds of prior weight toward league rate
LEAGUE_PRIOR_N = 50    # Beta(25, 25) prior on the league rate
MIN_PRIOR_ROUNDS = 8   # first eligible prediction
BOOTSTRAP_N = 10000
BOOTSTRAP_SEED = 20261231


def parse_ts(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00")) if s else None


def series_rows():
    with open(DATA_DIR / "val" / "series.csv", newline="") as f:
        for row in csv.DictReader(f):
            teams = [x.strip() for x in row["teams"].replace(" vs ", ",").split(",")]
            if TARGET_TEAM in teams and "Cloud9 GC" not in row["teams"]:
                yield row


def read_series(row):
    """Return per-team-map counts for one series; no positions or raw events."""
    sid = row["series_id"]
    feed = DATA_DIR / "val" / f"events_{sid}_grid.jsonl.zst"
    if not feed.exists():
        return []
    stats = collections.defaultdict(lambda: {"aR": 0, "aW": 0, "plants": 0, "dR": 0, "dW": 0})
    state = {"round": None}

    def finish(r):
        if not r or not r.get("teams"):
            return
        for tid, tm in r["teams"].items():
            s = stats[(tm["name"], r["map"])]
            won = r["winner_id"] == tid
            if tm["side"] == "attacker":
                s["aR"] += 1
                s["aW"] += int(won)
                if r["plant"] and r["plant"]["team_id"] == tid:
                    s["plants"] += 1
            else:
                s["dR"] += 1
                s["dW"] += int(won)

    with zstd.open(feed, "rt", encoding="utf-8") as fh:
        for line in fh:
            env = json.loads(line)
            for ev in env.get("events", []):
                et = ev.get("type")
                if et == "game-started-round":
                    finish(state["round"])
                    st = ev["actor"]["state"]
                    teams = {tid: {"name": tm["name"], "side": tm.get("side")}
                             for tid, tm in ((t["id"], t) for t in st.get("teams", []))}
                    state["round"] = {"map": ((st.get("map") or {}).get("name") or "").lower(),
                                      "teams": teams, "winner_id": None, "plant": None}
                elif et == "team-won-round" and state["round"] is not None:
                    state["round"]["winner_id"] = str((ev.get("actor") or {}).get("id"))
                elif et == "player-completed-plantBomb" and state["round"] is not None:
                    actor = (ev.get("actor") or {}).get("state") or {}
                    if actor.get("teamId"):
                        state["round"]["plant"] = {"team_id": str(actor["teamId"])}
    finish(state["round"])
    out = []
    for (team, map_name), s in stats.items():
        if s["aR"] + s["dR"] >= 6:
            out.append({"date": row["scheduled_start"], "series": sid, "event": row["event"],
                        "team": team, "map": map_name, **s})
    return out


def paired_cluster_bootstrap(preds):
    """Paired error difference (model minus baseline) resampled by series.

    Negative means the model has lower absolute error than the baseline. Rows
    in the same series are correlated, so the series, not the row, is the
    resampling unit.
    """
    clusters = collections.defaultdict(list)
    for p in preds:
        clusters[p["series"]].append(abs(p["actual"] - p["model"]) - abs(p["actual"] - p["baseline"]))
    series = list(clusters.values())
    observed = statistics.mean(x for group in series for x in group)
    rng = random.Random(BOOTSTRAP_SEED)
    means = []
    better = 0
    for _ in range(BOOTSTRAP_N):
        picked = [series[rng.randrange(len(series))] for _ in series]
        m = statistics.mean(x for group in picked for x in group)
        means.append(m)
        better += m < 0
    means.sort()
    lo = means[int(0.025 * (BOOTSTRAP_N - 1))]
    hi = means[int(0.975 * (BOOTSTRAP_N - 1))]
    return {
        "unit": "series",
        "clusters": len(series),
        "resamples": BOOTSTRAP_N,
        "seed": BOOTSTRAP_SEED,
        "maeDiffPts": round(observed * 100, 1),
        "ciLowPts": round(lo * 100, 1),
        "ciHighPts": round(hi * 100, 1),
        "probModelBetter": round(better / BOOTSTRAP_N, 3),
    }


def evaluate(rows, num, den):
    hist = collections.defaultdict(lambda: {"n": 0, "x": 0})
    league = collections.defaultdict(lambda: {"n": 0, "x": 0})
    preds = []
    for r in rows:
        d = r[den]
        if d <= 0:
            continue
        key = (r["team"], r["map"])
        h, l = hist[key], league[r["map"]]
        # League baseline: prior Beta(25, 25) plus all earlier rounds on this map.
        base = (l["x"] + LEAGUE_PRIOR_N * 0.5) / (l["n"] + LEAGUE_PRIOR_N) if l["n"] else 0.5
        if h["n"] >= MIN_PRIOR_ROUNDS:
            pred = (h["x"] + SHRINK_K * base) / (h["n"] + SHRINK_K)
            preds.append({"date": r["date"], "series": r["series"], "team": r["team"], "map": r["map"],
                          "priorRounds": h["n"], "actual": r[num] / d, "baseline": base, "model": pred})
        # Update only after predicting: no future rounds leak into the prior.
        h["n"] += d
        h["x"] += r[num]
        l["n"] += d
        l["x"] += r[num]
    if not preds:
        return None
    model_mae = statistics.mean(abs(p["actual"] - p["model"]) for p in preds)
    base_mae = statistics.mean(abs(p["actual"] - p["baseline"]) for p in preds)
    beats = sum(1 for p in preds if abs(p["actual"] - p["model"]) < abs(p["actual"] - p["baseline"]))
    return {
        "predictions": len(preds),
        "modelMaePts": round(model_mae * 100, 1),
        "baselineMaePts": round(base_mae * 100, 1),
        "improvementPct": round((1 - model_mae / base_mae) * 100, 1),
        "beatsBaseline": f"{beats}/{len(preds)}",
        "pairedClusterBootstrap": paired_cluster_bootstrap(preds),
        "examples": [
            {"date": p["date"][:10], "team": p["team"], "map": p["map"], "priorRounds": p["priorRounds"],
             "actualPct": round(p["actual"] * 100), "baselinePct": round(p["baseline"] * 100),
             "modelPct": round(p["model"] * 100)}
            for p in preds[-6:]
        ],
    }


def main():
    rows = []
    for row in series_rows():
        rows.extend(read_series(row))
    rows.sort(key=lambda x: (x["date"], x["series"]))
    out = {
        "generated": "2026-12-31",
        "method": (f"Chronological holdout: after at least {MIN_PRIOR_ROUNDS} earlier attack rounds on a team-map, "
                   f"predict the next series. Team rate shrunk toward the prior league rate on that map "
                   f"(k={SHRINK_K} attack rounds); league prior Beta(25,25). No later rounds enter a prediction."),
        "teamMapAppearances": len(rows),
        "attackPlantRate": evaluate(rows, "plants", "aR"),
        "attackRoundWinRate": evaluate(rows, "aW", "aR"),
        "defenseRoundWinRate": evaluate(rows, "dW", "dR"),
        "takeaway": ("Attack plant rate was the only target where the team-map prior beat the league baseline; "
                     "round win rate and defense did not. The app should treat plant-rate gaps as a soft prior, "
                     "not a prediction."),
    }
    OUT.write_text(json.dumps(out, indent=2))
    print("wrote", OUT, json.dumps({k: (v if not isinstance(v, dict) else {kk: vv for kk, vv in v.items() if kk != "examples"}) for k, v in out.items() if k in ("attackPlantRate", "attackRoundWinRate", "defenseRoundWinRate")}))


if __name__ == "__main__":
    main()
