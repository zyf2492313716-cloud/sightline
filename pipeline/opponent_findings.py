#!/usr/bin/env python3
"""Scan opponent-map samples for one evidence-backed preparation brief.

Reads the same GRID event feeds as build_scout.py and site_conversion.py and
writes web/data/findings.json. This is a small, reproducible findings engine:
it enumerates every opponent-map sample, evaluates five descriptive metrics,
applies minimum-sample rules, compares each rate with a map-matched baseline
(other opponents on the same map for the same side/metric), keeps the all-map
pooled rate as an auxiliary column only, and ranks by a transparent gap x sample factor.

It is exploratory. Every finding carries its numerator, denominator, series,
comparison baseline, round IDs, a proposed review action and a falsification
condition. It is not a prediction or a causal claim.
"""
import csv
import json
import math
import os
import pathlib
import sys
from collections import defaultdict

from site_conversion import (
    DATA_DIR, HERE, ROOT, TARGET_TEAM, add_round_indexes, load_maps, read_rounds,
)

OUT = ROOT / "web" / "data" / "findings.json"
MIN_ROUNDS = 20
MIN_PLANTS = 15
MIN_SERIES = 2


def wilson(k, n, z=1.959963984540054):
    if not n:
        return [0.0, 0.0]
    p = k / n
    den = 1 + z * z / n
    c = (p + z * z / (2 * n)) / den
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
    return [round(max(0.0, c - h), 4), round(min(1.0, c + h), 4)]


def display_team(name):
    return "MIBR" if name == "MIBR (1)" else name


def round_id(r):
    return f"{r['sid']}-{r['game_id'][:8]}-r{r['round_no']}"


def side_rows(rounds):
    """Yield one row per team-round with side-specific outcome flags."""
    for r in rounds:
        if not r.get("winner_id") or not r.get("teams"):
            continue
        for tid, tname in r["teams"].items():
            raw_side = (r["sides"].get(tid) or "").lower()
            if raw_side.startswith("attack"):
                side = "attack"
            elif raw_side.startswith("defen"):
                side = "defense"
            else:
                continue
            opponent = next((n for x, n in r["teams"].items() if x != tid), None)
            if not opponent:
                continue
            plant = r.get("plant")
            planted_by_team = bool(plant and plant.get("team_id") == tid)
            opponent_planted = bool(plant and plant.get("team_id") != tid)
            won = r["winner_id"] == tid
            # Round is treated as ended by team-won-round; kills before plant only
            # affect round-state fields, not these outcome counts.
            yield {
                "id": round_id(r),
                "seriesId": r["sid"],
                "gameId": r["game_id"],
                "game": r.get("game_no"),
                "round": r.get("round_no"),
                "date": r["date"],
                "event": r["event"],
                "series": r["series"],
                "map": r["map"],
                "team": display_team(tname),
                "teamKey": tname,
                "opponent": display_team(opponent),
                "side": side,
                "won": won,
                "planted": planted_by_team,
                "opponentPlanted": opponent_planted,
                "postPlantWin": won and planted_by_team,
                "retakeWin": won and opponent_planted,
            }


def metric_specs():
    return [
        {
            "key": "attack_win_rate", "side": "attack", "label": "Attack round win rate",
            "denom": lambda r: True, "num": lambda r: r["won"],
            "what": "attack rounds won", "baselineLabel": "all other opponent attack rounds",
        },
        {
            "key": "attack_plant_rate", "side": "attack", "label": "Attack plant rate",
            "denom": lambda r: True, "num": lambda r: r["planted"],
            "what": "attack rounds with a completed plant", "baselineLabel": "all other opponent attack rounds",
        },
        {
            "key": "post_plant_win_rate", "side": "attack", "label": "Post-plant conversion",
            "denom": lambda r: r["planted"], "num": lambda r: r["postPlantWin"],
            "what": "rounds won after planting", "baselineLabel": "all other opponent planted rounds",
        },
        {
            "key": "defense_win_rate", "side": "defense", "label": "Defense round win rate",
            "denom": lambda r: True, "num": lambda r: r["won"],
            "what": "defense rounds won", "baselineLabel": "all other opponent defense rounds",
        },
        {
            "key": "defense_retake_rate", "side": "defense", "label": "Retake rate",
            "denom": lambda r: r["opponentPlanted"], "num": lambda r: r["retakeWin"],
            "what": "retakes won after the opponent planted", "baselineLabel": "all other opponent planted-against-defense rounds",
        },
    ]


def summarize(rows, spec):
    den = [r for r in rows if r["side"] == spec["side"] and spec["denom"](r)]
    k = sum(1 for r in den if spec["num"](r))
    n = len(den)
    series = sorted({r["seriesId"] for r in den})
    return {
        "converted": k, "rounds": n, "rate": round(k / n, 4) if n else 0.0,
        "wilson": wilson(k, n), "series": len(series), "seriesIds": series,
        "games": len({r["gameId"] for r in den}),
    }


def grade_evidence(obs, base, sample_rows, spec, gap):
    """Grade one comparison with explicit, reproducible rules.

    B is the top grade this observational scan can award: at least three
    series, at least 30 denominator rounds, a leave-one-series-out gap that
    keeps its sign, and a Wilson 95% interval that clears the baseline rate.
    C is limited descriptive evidence (passes thresholds, misses a B check).
    D is reserved for the below-threshold monitor row.
    """
    loo = []
    for sid in obs["seriesIds"]:
        sub = [r for r in sample_rows if r["seriesId"] != sid]
        if sub:
            s = summarize(sub, spec)
            loo.append((s["rate"] - base["rate"]) * 100)
    loo_range = [round(min(loo), 1), round(max(loo), 1)] if loo else None
    sign = 1 if gap > 0 else -1
    sign_stable = bool(loo) and all((g > 0 and sign > 0) or (g < 0 and sign < 0) for g in loo)
    clears = obs["wilson"][0] > base["rate"] if gap > 0 else obs["wilson"][1] < base["rate"]
    reasons = [
        f"{obs['series']} series",
        f"{obs['rounds']} denominator rounds",
        f"leave-one-series-out {'keeps the sign' if sign_stable else 'changes sign'} ({loo_range[0]:+.1f} to {loo_range[1]:+.1f} pts)" if loo_range else "leave-one-series-out unavailable",
        f"Wilson 95% CI for the observed rate {'clears' if clears else 'overlaps'} the {base['rate']*100:.1f}% map-matched baseline (proportion interval, not an interval for the gap)",
    ]
    if obs["series"] >= 3 and obs["rounds"] >= 30 and sign_stable and clears:
        grade, label = "B", "Moderate descriptive evidence"
    else:
        grade, label = "C", "Limited descriptive evidence"
    return {
        "grade": grade, "label": label, "reasons": reasons,
        "checks": {
            "series": obs["series"], "rounds": obs["rounds"],
            "wilsonClearsBaseline": clears, "leaveOneSeriesOutSignStable": sign_stable,
            "leaveOneSeriesOutRangePp": loo_range,
        },
    }


def main():
    maps = load_maps()
    rows = list(csv.DictReader(open(DATA_DIR / "val" / "series.csv", newline="")))
    series_rows = [
        r for r in rows
        if TARGET_TEAM in [x.strip() for x in r["teams"].replace(" vs ", ",").split(",")]
        and "Cloud9 GC" not in r["teams"]
    ]
    raw = read_rounds(maps, series_rows)
    add_round_indexes(raw)
    all_rows = list(side_rows(raw))

    # Opponents only: Cloud9's opponent in each round, excluding Cloud9 itself.
    opp_rows = [r for r in all_rows if r["team"] != TARGET_TEAM]
    # Keep only team-map samples where the opponent appears in at least one game.
    samples = defaultdict(list)
    for r in opp_rows:
        samples[(r["team"], r["map"])].append(r)

    # Pooled baselines computed once per metric across every opponent team-map sample.
    specs = metric_specs()
    baselines = {}
    for spec in specs:
        pool = [r for rows_ in samples.values() for r in rows_]
        baselines[spec["key"]] = summarize(pool, spec)

    comparisons = []
    scanned = 0
    for (team, map_slug), rows_ in sorted(samples.items()):
        for spec in specs:
            scanned += 1
            obs = summarize(rows_, spec)
            min_n = MIN_PLANTS if spec["key"] == "defense_retake_rate" else MIN_ROUNDS
            if obs["rounds"] < min_n or obs["series"] < MIN_SERIES:
                continue
            # Baseline excludes this sample so a strong team-map does not lift its own bar.
            others = [r for key, rs in samples.items() if key != (team, map_slug) for r in rs]
            base = summarize(others, spec)
            map_others = [r for (t, m), rs in samples.items()
                          if m == map_slug and (t, m) != (team, map_slug) for r in rs]
            map_base = summarize(map_others, spec)
            # The comparator must clear the same minimum-sample bar as the observed
            # sample; a one-series baseline is not a stable reference.
            if map_base["rounds"] < min_n or map_base["series"] < MIN_SERIES:
                continue
            gap = obs["rate"] - map_base["rate"]
            # Sample-aware ranking: absolute gap in points times sqrt(n), capped so one
            # huge sample cannot dominate purely by size.
            score = abs(gap) * 100 * math.sqrt(min(obs["rounds"], 60))
            comparisons.append({
                "team": team, "map": map_slug, "side": spec["side"], "metric": spec["key"],
                "label": spec["label"], "what": spec["what"],
                "observed": obs, "baseline": map_base,
                "baselineScope": f"other opponents' {spec['side']} rounds on {maps[map_slug]['name']}"
                                 if spec["key"] not in ("post_plant_win_rate", "defense_retake_rate")
                                 else f"other opponents' qualifying {spec['side']} rounds on {maps[map_slug]['name']}",
                "allMapsBaseline": {k: base[k] for k in ("converted", "rounds", "rate", "wilson", "series")},
                "gapPp": round(gap * 100, 1),
                "score": round(score, 2),
                "evidence": grade_evidence(obs, map_base, rows_, spec, gap),
            })
        # Keep track of low-sample notable cases for the inconclusive row.
    comparisons.sort(key=lambda x: x["score"], reverse=True)

    # Coverage and missingness: every opponent-map sample stays visible even
    # when none of its five metric comparisons clears the sample rules.
    from collections import Counter
    excluded_reasons = Counter()
    coverage_rows = []
    by_opponent = defaultdict(lambda: {"maps": set(), "attackRounds": 0, "defenseRounds": 0,
                                       "comparisons": 0, "eligible": 0, "series": set()})
    for (team, map_slug), rows_ in sorted(samples.items()):
        attack_n = sum(1 for r in rows_ if r["side"] == "attack")
        defense_n = sum(1 for r in rows_ if r["side"] == "defense")
        series_ids = sorted({r["seriesId"] for r in rows_})
        eligible = sum(1 for c in comparisons if c["team"] == team and c["map"] == map_slug)
        for spec in specs:
            obs = summarize(rows_, spec)
            min_n = MIN_PLANTS if spec["key"] == "defense_retake_rate" else MIN_ROUNDS
            if obs["rounds"] < min_n:
                excluded_reasons[f"fewer than {min_n} {'opponent plants' if spec['key'] == 'defense_retake_rate' else 'rounds'}"] += 1
            if obs["series"] < MIN_SERIES:
                excluded_reasons[f"fewer than {MIN_SERIES} series"] += 1
            if obs["rounds"] >= min_n and obs["series"] >= MIN_SERIES:
                map_others = [r for (t, m), rs in samples.items()
                              if m == map_slug and (t, m) != (team, map_slug) for r in rs]
                mb = summarize(map_others, spec)
                if mb["rounds"] < min_n or mb["series"] < MIN_SERIES:
                    excluded_reasons["map-matched baseline below minimum sample"] += 1
        coverage_rows.append({
            "team": display_team(team), "map": map_slug, "series": len(series_ids),
            "attackRounds": attack_n, "defenseRounds": defense_n, "rounds": attack_n + defense_n,
            "comparisons": len(specs), "eligible": eligible,
        })
        agg = by_opponent[display_team(team)]
        agg["maps"].add(map_slug)
        agg["attackRounds"] += attack_n
        agg["defenseRounds"] += defense_n
        agg["comparisons"] += len(specs)
        agg["eligible"] += eligible
        agg["series"].update(series_ids)
    coverage = {
        "series": len(series_rows),
        "opponentMapSamples": len(samples),
        "rawRounds": len(raw),
        "rounds": len({r["id"] for r in opp_rows}),
        "droppedRounds": len(raw) - len({r["id"] for r in opp_rows}),
        "attackRounds": sum(1 for r in opp_rows if r["side"] == "attack"),
        "defenseRounds": sum(1 for r in opp_rows if r["side"] == "defense"),
        "comparisons": scanned,
        "eligibleComparisons": len(comparisons),
        "eligibleSamples": sum(1 for row in coverage_rows if row["eligible"] > 0),
        "excludedReasons": dict(sorted(excluded_reasons.items())),
        "samples": coverage_rows,
        "byOpponent": [
            {"team": name, "maps": len(v["maps"]), "series": len(v["series"]),
             "attackRounds": v["attackRounds"], "defenseRounds": v["defenseRounds"],
             "comparisons": v["comparisons"], "eligible": v["eligible"]}
            for name, v in sorted(by_opponent.items(), key=lambda kv: (-kv[1]["eligible"], kv[0]))
        ],
    }

    # Materialise round lists for the top candidates plus one low-sample near-miss.
    def rows_for(c, subset=None):
        spec = next(s for s in specs if s["key"] == c["metric"])
        sel = [r for r in samples[(c["team"], c["map"])] if r["side"] == spec["side"] and spec["denom"](r)]
        if subset == "won":
            sel = [r for r in sel if spec["num"](r)]
        elif subset == "lost":
            sel = [r for r in sel if not spec["num"](r)]
        sel.sort(key=lambda r: (r["date"], r["seriesId"], r["game"] or 0, r["round"] or 0), reverse=True)
        out = []
        for r in sel:
            row = {
                "id": r["id"], "seriesId": r["seriesId"], "gameId": r["gameId"],
                "game": r["game"], "round": r["round"], "date": r["date"],
                "series": r["series"], "opponent": r["opponent"], "side": r["side"],
                "won": r["won"], "planted": r["planted"],
            }
            if c["metric"] == "defense_retake_rate":
                row["detail"] = f"{'retake won' if r['retakeWin'] else 'retake lost'} · opponent planted"
            elif c["metric"] == "attack_plant_rate":
                row["detail"] = "planted" if r["planted"] else "no plant"
                row["detail"] += f" · {'won' if r['won'] else 'lost'}"
            elif c["metric"] == "post_plant_win_rate":
                row["detail"] = f"planted · {'won' if r['won'] else 'lost'} post-plant"
            else:
                row["detail"] = f"{'won' if r['won'] else 'lost'} {r['side']} round"
            out.append(row)
        return out

    # Pick featured: highest score with >=3 series if any; otherwise top overall.
    featured = next((c for c in comparisons if c["observed"]["series"] >= 3), comparisons[0] if comparisons else None)
    if featured:
        featured = dict(featured)
        featured["sampleLabel"] = f"{display_team(featured['team'])} on {maps[featured['map']]['name']}"
        if featured["metric"] == "defense_retake_rate":
            featured["recommendation"] = (
                f"When preparing {maps[featured['map']]['name']} attack against {display_team(featured['team'])}, plan the post-plant around their retake: "
                f"they won {featured['observed']['converted']} of {featured['observed']['rounds']} retakes "
                f"({featured['observed']['rate']*100:.1f}%), versus {featured['baseline']['rate']*100:.1f}% "
                f"across other opponents' planted-against-defense rounds on the same map. Hold one recon/smoke or ultimate for the "
                f"retake, plant for a crossfire instead of an early peek, and review the {featured['observed']['rounds']-featured['observed']['converted']} "
                f"lost retakes first to see which utility they used to re-enter."
            )
            featured["limitation"] = (
                f"{featured['observed']['rounds']} opponent plants across {featured['observed']['series']} series; "
                f"Wilson 95% CI for the observed rate {featured['observed']['wilson'][0]*100:.1f}-{featured['observed']['wilson'][1]*100:.1f}% "
                f"(proportion interval, not an interval for the gap). "
                f"Descriptive, not causal: it does not separate Sentinel utility usage, positioning and Cloud9's own post-plant choices. "
                f"Falsify by charting the {featured['observed']['rounds']} rounds: if their retake wins cluster in one map side or one "
                f"economy bucket, treat it as context-specific rather than a durable tendency."
            )
        elif featured["metric"] == "attack_plant_rate":
            pspec = next(s for s in specs if s["key"] == "post_plant_win_rate")
            post = summarize(samples[(featured["team"], featured["map"])], pspec)
            featured["postPlant"] = post
            featured["recommendation"] = (
                f"Against {display_team(featured['team'])} on {maps[featured['map']]['name']} attack, prepare for a high plant rate: "
                f"{featured['observed']['converted']} of {featured['observed']['rounds']} rounds ({featured['observed']['rate']*100:.1f}%) "
                f"ended in a plant versus {featured['baseline']['rate']*100:.1f}% across other opponents' attack rounds on the same map. "
                f"Prioritise pre-plant map control and keep retake utility rather than expecting free entry kills; review the "
                f"{featured['observed']['rounds']-featured['observed']['converted']} no-plant rounds first, then chart the {featured['observed']['converted']} plants by site and timing "
                f"(their post-plant conversion is {post['converted']}/{post['rounds']}, {post['rate']*100:.1f}%) to decide where to stack retakes."
            )
            featured["limitation"] = (
                f"{featured['observed']['rounds']} attack rounds across {featured['observed']['series']} series; "
                f"Wilson 95% CI for the observed rate {featured['observed']['wilson'][0]*100:.1f}-{featured['observed']['wilson'][1]*100:.1f}% "
                f"(proportion interval, not an interval for the gap). "
                f"Descriptive, not causal: economy and opponent quality are not controlled. Falsify by checking whether the "
                f"{featured['observed']['rounds']-featured['observed']['converted']} no-plant rounds are eco or unusual compositions, "
                f"and whether the plant rate survives splitting the sample by series and economy."
            )
        else:
            featured["recommendation"] = (
                f"VOD-review {display_team(featured['team'])} on {maps[featured['map']]['name']} {featured['side']} first: "
                f"{featured['observed']['converted']}/{featured['observed']['rounds']} ({featured['observed']['rate']*100:.1f}%) "
                f"versus {featured['baseline']['rate']*100:.1f}% map-matched baseline; check the listed rounds before changing the game plan."
            )
            featured["limitation"] = (
                f"{featured['observed']['rounds']} rounds across {featured['observed']['series']} series; exploratory, "
                f"not causal, and not a match prediction."
            )
        featured["rounds"] = rows_for(featured)

    # Featured row first, then the next three eligible comparisons for display;
    # the low-sample monitor row is stored separately and never counted as eligible.
    top = []
    seen = set()
    for c in ([featured] if featured else []) + comparisons:
        key = (c["team"], c["map"], c["metric"])
        if key in seen:
            continue
        seen.add(key)
        c = dict(c)
        c["sampleLabel"] = f"{display_team(c['team'])} on {maps[c['map']]['name']}"
        c["rounds"] = rows_for(c)
        c["tier"] = "review" if c["observed"]["series"] >= 3 else "low-confidence"
        if c["metric"] == "defense_retake_rate":
            c["note"] = (
                f"Retake rate {c['observed']['rate']*100:.1f}% vs {c['baseline']['rate']*100:.1f}% map-matched baseline. "
                f"Review the {c['observed']['rounds']-c['observed']['converted']} lost retakes first and chart utility used to re-enter."
            )
        elif c["metric"] == "attack_win_rate":
            c["note"] = (
                f"Attack win rate {c['observed']['rate']*100:.1f}% vs {c['baseline']['rate']*100:.1f}% map-matched baseline. "
                f"Low-sample VOD-review prompt: check whether the losses cluster in one half or economy bucket."
            )
        elif c["metric"] == "attack_plant_rate":
            c["note"] = (
                f"Plant rate {c['observed']['rate']*100:.1f}% vs {c['baseline']['rate']*100:.1f}% map-matched baseline. "
                f"Chart plant site and timing across the {c['observed']['converted']} plants before adjusting the game plan."
            )
        elif c["metric"] == "defense_win_rate":
            c["note"] = (
                f"Defense win rate {c['observed']['rate']*100:.1f}% vs {c['baseline']['rate']*100:.1f}% map-matched baseline. "
                f"Check the listed rounds for context before changing preparation."
            )
        top.append(c)
        if len(top) == 4:
            break

    low_note = None
    for (team, map_slug), rows_ in sorted(samples.items()):
        spec = next(s for s in specs if s["key"] == "defense_retake_rate")
        obs = summarize(rows_, spec)
        if obs["rounds"] >= 8 and obs["series"] >= 1 and obs["rounds"] < MIN_PLANTS:
            others = [r for (t, m), rs in samples.items()
                      if m == map_slug and (t, m) != (team, map_slug) for r in rs]
            base = summarize(others, spec)
            if base["rounds"] < MIN_PLANTS or base["series"] < MIN_SERIES:
                continue
            gap = (obs["rate"] - base["rate"]) * 100
            cand = {"team": display_team(team), "map": map_slug, "mapName": maps[map_slug]["name"],
                    "side": "defense", "metric": "defense_retake_rate", "label": spec["label"],
                    "observed": obs, "baseline": base, "gapPp": round(gap, 1),
                    "tier": "inconclusive", "eligible": False,
                    "baselineScope": f"other opponents' qualifying {spec['side']} rounds on {maps[map_slug]['name']}",
                    "sampleLabel": f"{display_team(team)} on {maps[map_slug]['name']}",
                    "evidence": {
                        "grade": "D", "label": "Inconclusive, monitor only",
                        "reasons": [f"{obs['series']} series (below {MIN_SERIES}-series rule)", f"{obs['rounds']} opponent plants (below {MIN_PLANTS}-plant rule)"],
                        "checks": {"series": obs["series"], "rounds": obs["rounds"]},
                    }}
            if low_note is None or abs(gap) > abs(low_note["gapPp"]):
                low_note = cand
    if low_note:
        low_note["note"] = (
            f"{low_note['observed']['converted']}/{low_note['observed']['rounds']} retakes ({low_note['observed']['rate']*100:.1f}%) "
            f"vs {low_note['baseline']['rate']*100:.1f}% map-matched baseline, but only {low_note['observed']['series']} series; "
            f"below the {MIN_PLANTS}-plant threshold. Monitor, do not act yet."
        )

    payload = {
        "generated": "2026-12-31",
        "method": (
            f"Enumerated {len(samples)} opponent-map samples and {scanned} team-map-metric comparisons from the GRID feeds. "
            f"Eligible: at least {MIN_ROUNDS} rounds, or {MIN_PLANTS} opponent plants for retake rate, and at least {MIN_SERIES} series. "
            "Each rate is compared with a map-matched pooled rate from other opponents on the same map and side/metric; "
            "the all-map pooled rate is retained only as an auxiliary column. Ranking is |gap in points| x sqrt(min(denominator, 60)). "
            "Exploratory, descriptive, not causal."
        ),
        "thresholds": {"minRounds": MIN_ROUNDS, "minPlants": MIN_PLANTS, "minSeries": MIN_SERIES},
        "evidenceScale": {
            "A": "Reserved for pre-registered or held-out validation with independent coding; not awarded by this scan.",
            "B": "Moderate descriptive evidence: at least 3 series, at least 30 denominator rounds, leave-one-series-out gap keeps its sign, and the Wilson 95% interval for the observed rate (a proportion interval) excludes the map-matched baseline rate.",
            "C": "Limited descriptive evidence: passes the minimum sample rules but misses at least one Grade B check.",
            "D": "Inconclusive: below the minimum sample threshold; monitor only, do not act.",
        },
        "scanned": {"samples": len(samples), "comparisons": scanned, "eligible": len(comparisons)},
        "selection": {
            "unit": "opponent team x map x metric",
            "scanned": scanned,
            "eligible": len(comparisons),
            "featured": "Highest-ranked eligible comparison with at least 3 series (if any); the next three eligible comparisons are shown below it.",
            "multiplicity": "190 metric comparisons were scanned; grades are fixed screening rules, not p-values. There is no multiple-comparison correction, so every row is an exploratory review target, not a confirmatory finding.",
            "baseline": "Map-matched pooled rate from other opponents on the same map; the map-matched baseline must also clear 20 rounds (15 opponent plants for retake rate) and 2 series. The all-map pooled rate is an auxiliary column only.",
        },
        "coverage": coverage,
        "featured": featured,
        "top": top,
        "inconclusive": low_note,
    }
    OUT.write_text(json.dumps(payload, separators=(",", ":")))
    print("wrote", OUT, OUT.stat().st_size, "bytes", file=sys.stderr)
    print(json.dumps({
        "scanned": payload["scanned"],
        "featured": {k: featured[k] for k in ("team", "map", "metric", "observed", "baseline", "gapPp", "score")} if featured else None,
        "top": [{"team": c["team"], "map": c["map"], "metric": c["metric"], "gapPp": c["gapPp"], "score": c["score"], "n": c["observed"]["rounds"], "s": c["observed"]["series"], "k": c["observed"]["converted"]} for c in top],
        "inconclusive": {k: low_note[k] for k in ("team", "map", "observed", "baseline", "gapPp")} if low_note else None,
    }, indent=2))


if __name__ == "__main__":
    main()
