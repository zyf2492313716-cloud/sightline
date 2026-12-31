#!/usr/bin/env python3
"""Coverage audit for the five-round NRG Lotus defensive review queue.

This is a post hoc check of the pick rules stated in nrg_lotus_case.py, not a
preregistered outcome and not a coaching-impact estimate. It counts how many
of the rounds named by those categories the five-round queue includes, and
compares that with a random five-round draw from the 30 NRG-attack rounds.
"""
import json
import math
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import nrg_lotus_case as case  # noqa: E402

OUT_MD = ROOT / "docs" / "examples" / "nrg-lotus-queue-coverage.md"
OUT_JSON = HERE / "fixtures" / "nrg-lotus-queue-coverage.json"


def round_label(r):
    return f"{r['date']} G{r['game']} R{r['round']}"


def build():
    rows = case.load_case_rounds()
    picked = {pid for pid, _ in case.PICKED}
    assert len(rows) == 30
    assert len(picked) == 5
    by_id = {r["id"]: r for r in rows}
    assert picked <= set(by_id), "queued id missing from case rounds"

    ahead_loss = [r for r in rows if r["planted"] and r["diff"] and r["diff"] > 0 and not r["c9Won"]]
    behind_wins = [r for r in rows if r["planted"] and r["diff"] and r["diff"] < 0 and r["c9Won"]]
    no_plant = [r for r in rows if not r["planted"]]
    control = [by_id[case.PICKED[0][0]]]  # R4, same-game same-site lead win

    categories = [
        ("ahead_loss", "ahead at plant, lost", ahead_loss),
        ("behind_win", "behind at plant, won", behind_wins),
        ("no_plant", "no plant", no_plant),
        ("same_site_control", "same-game C-site lead control", control),
    ]
    targets = []
    seen = set()
    for key, label, group in categories:
        for r in group:
            if r["id"] in seen:
                continue
            seen.add(r["id"])
            targets.append({"id": r["id"], "label": round_label(r), "category": key,
                            "categoryLabel": label, "queued": r["id"] in picked})
    targets.sort(key=lambda x: x["label"])

    rare = [t for t in targets if t["category"] != "same_site_control"]
    n_total, n_pick = len(rows), len(picked)
    k = len(targets)
    hits = sum(1 for t in targets if t["queued"])
    rare_hits = sum(1 for t in rare if t["queued"])

    def hyper(categories_n, draws, successes, need):
        total = math.comb(categories_n, draws)
        return sum(math.comb(successes, i) * math.comb(categories_n - successes, draws - i)
                   for i in range(need, min(successes, draws) + 1)) / total

    result = {
        "note": "Post hoc coverage of the stated pick rules; not preregistered and not a coaching-impact estimate.",
        "roundsInCase": n_total,
        "queueSize": n_pick,
        "roundReductionPct": round(100.0 * (n_total - n_pick) / n_total, 1),
        "targetRounds": k,
        "targetHits": hits,
        "targetRecallPct": round(100.0 * hits / k, 1),
        "randomExpectedTargetHits": round(n_pick * k / n_total, 2),
        "randomPAtLeastTargetHits": hyper(n_total, n_pick, k, hits),
        "rareTargetRounds": len(rare),
        "rareTargetHits": rare_hits,
        "rareTargetRecallPct": round(100.0 * rare_hits / len(rare), 1),
        "randomPAtLeastRareHits": hyper(n_total, n_pick, len(rare), rare_hits),
        "targets": targets,
        "queuedIds": sorted(picked),
        "missingTargets": [t for t in targets if not t["queued"]],
    }
    return result, rows


def render(result):
    lines = [
        "# NRG Lotus review queue: coverage check",
        "",
        "This is a post hoc check of the five-round worked-example queue's stated pick rules. It is not a preregistered outcome, a coaching-impact estimate or evidence that the queue makes anyone faster.",
        "",
        f"- Case sample: **{result['roundsInCase']}** NRG-attack rounds on Lotus across three 2025 series.",
        f"- Worked queue: **{result['queueSize']}** rounds, a **{result['roundReductionPct']}%** reduction in rounds to watch.",
        f"- Stated review targets: **{result['targetRounds']}** rounds named by four categories: every ahead-at-plant loss, every behind-at-plant win, every no-plant round, plus the same-game C-site lead win control.",
        f"- Queue covers **{result['targetHits']} of {result['targetRounds']}** targets (**{result['targetRecallPct']}%**) and **{result['rareTargetHits']} of {result['rareTargetRounds']}** rare-state targets (ahead loss, behind wins, no-plant).",
        f"- A random five-round draw from the 30 rounds averages **{result['randomExpectedTargetHits']}** of the {result['targetRounds']} targets; exact hypergeometric probability of matching the queue's {result['targetHits']} targets is **{result['randomPAtLeastTargetHits']:.4%}** ({round(result['randomPAtLeastTargetHits'] * math.comb(30, 5), 2):.0f} of {math.comb(30, 5)} draws).",
        f"- For the {result['rareTargetRounds']} rare-state rounds alone, the queue covers {result['rareTargetHits']} and the exact chance of a random five-round draw covering at least {result['rareTargetHits']} is **{result['randomPAtLeastRareHits']:.4%}**.",
        "",
        "## Targets and status",
        "",
        "| Target round | Category | In worked queue |",
        "|---|---|---|",
    ]
    for t in result["targets"]:
        lines.append(f"| {t['label']} | {t['categoryLabel']} | {'yes' if t['queued'] else 'no'} |")
    lines += [
        "",
        "## Read this honestly",
        "",
        "- The seven targets come from categories named in the worked case; the check was run after the case was written, not preregistered.",
        "- The queue includes all five of its picks as targets because R4 is the named control and the other four are examples of the other categories. It misses one behind-state win (G2 R10) and one no-plant round (G1 R18).",
        "- Coverage is not clinical or coaching value. It shows the queue is concentrated on the stated contrast rounds rather than a random list.",
        "- No human coach has reviewed or timed the queue; see `docs/validation.md` for the non-human model rollout.",
        "",
        "## Reproduce",
        "",
        "```bash",
        "python3 pipeline/queue_coverage.py --check",
        "```",
        "",
    ]
    return "\n".join(lines)


def main():
    result, _ = build()
    md = render(result)
    if "--check" in sys.argv:
        assert OUT_MD.read_text() == md, "coverage markdown differs; run without --check"
        assert json.loads(OUT_JSON.read_text()) == result, "coverage JSON differs; run without --check"
        print(f"OK: {result['targetHits']}/{result['targetRounds']} targets, {result['rareTargetHits']}/{result['rareTargetRounds']} rare targets")
        return
    OUT_MD.write_text(md)
    OUT_JSON.write_text(json.dumps(result, indent=2) + "\n")
    print(f"wrote {OUT_MD.relative_to(ROOT)} and {OUT_JSON.relative_to(ROOT)}; {result['targetHits']}/{result['targetRounds']} targets")


if __name__ == "__main__":
    main()
