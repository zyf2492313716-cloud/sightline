#!/usr/bin/env python3
"""Regression checks for web/data/tactics.json and the honesty copy in web/index.html."""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "web/data/tactics.json").read_text())
HTML = (ROOT / "web/index.html").read_text()
APP = (ROOT / "web/app.js").read_text()


def walk(d, key):
    if isinstance(d, dict) and key in d:
        yield d
    elif isinstance(d, dict):
        for v in d.values():
            yield from walk(v, key)


def check(cond, msg):
    if not cond:
        raise AssertionError(msg)


def main():
    meta = DATA["meta"]
    check(meta["targetTeam"] == "Cloud9", "target team")
    check(meta["series"] == 19, "19 series")
    check(meta["maps"] == 10, "10 maps")
    check(meta["rounds"] == 965, "965 rounds")
    check(meta["grid"] == 36, "36x36 grid")

    utility = list(walk(DATA["utility"], "casts"))
    weapons = list(walk(DATA["weapons"], "kills"))
    check(len(utility) == 1628, f"utility slices {len(utility)}")
    check(sum(x["casts"] for x in utility) == 33144, "33,144 casts")
    check(len(weapons) == 44, f"weapon slices {len(weapons)}")
    op_kills = sum(side.get("operator", {}).get("kills", 0) for tm in DATA["weapons"].values() for mp in tm.values() for side in mp.values())
    odin_kills = sum(side.get("odin", {}).get("kills", 0) for tm in DATA["weapons"].values() for mp in tm.values() for side in mp.values())
    check((op_kills, odin_kills) == (118, 36), "Operator/Odin totals")

    for s in utility:
        check(s["casts"] >= s["rounds"] >= 1, "casts >= rounds")
        check(0 < s["rounds"] <= s["eligibleRounds"] <= 965, "rounds bounded by eligible rounds")
        check(len(s["roundsList"]) == s["rounds"], "roundsList length equals distinct rounds")
        check(sum(len(r["events"]) for r in s["roundsList"]) == s["casts"], "every cast appears once in roundsList")
        check(sum(p["casts"] for p in s["players"]) == s["casts"], "player casts sum to total")
        check(all(len(r["cells"]) >= 1 for r in s["roundsList"]), "round cell list")

    for s in weapons:
        check(s["rounds"] == len(s["roundsList"]), "weapon roundsList length")
        check(s["rounds"] <= s["eligibleRounds"] <= 965, "weapon denominator")
        check(s["killRounds"] <= s["rounds"] and s["damageRounds"] <= s["rounds"], "kill/damage rounds subset of engagement rounds")
        check(sum(1 for r in s["roundsList"] for e in r["events"] if e["kind"] == "kill") == s["kills"], "kill events sum")
        check(sum(1 for r in s["roundsList"] for e in r["events"] if e["kind"] == "damage") == s["damageEvents"], "damage events sum")
        check(len({r["id"] for r in s["roundsList"]}) == s["rounds"], "weapon round ids unique")

    # A spot check on the default utility slice and the documented weapon example.
    nrg_lotus_vyse = DATA["utility"]["NRG"]["lotus"]["attack"]["vyse"]["razorvine"]
    check((nrg_lotus_vyse["casts"], nrg_lotus_vyse["rounds"], nrg_lotus_vyse["eligibleRounds"]) == (43, 22, 30), "NRG Lotus attack Vyse Razorvine slice")
    nrg_lotus_odin = DATA["weapons"]["NRG"]["lotus"]["attack"]["odin"]
    check((nrg_lotus_odin["kills"], nrg_lotus_odin["rounds"], nrg_lotus_odin["eligibleRounds"]) == (11, 7, 30), "NRG Lotus attack Odin slice")
    check(nrg_lotus_odin["openingKills"] == 0, "Odin opening kills")
    eg_icebox_op = DATA["weapons"]["Evil Geniuses"]["icebox"]["defense"]["operator"]
    check((eg_icebox_op["kills"], eg_icebox_op["killRounds"], eg_icebox_op["rounds"], eg_icebox_op["openingKills"], eg_icebox_op["eligibleRounds"]) == (8, 5, 6, 4, 14), "EG Icebox defense Operator slice")

    for phrase in ["Cast origins", "ORIGIN, NOT LANDING POINT", "Kill and damage events only", "observed engagement rounds", "does not mean “0 purchases.”"]:
        check(phrase in HTML, f"honesty phrase missing: {phrase}")
    for phrase in ["PRIORITY REVIEW CANDIDATE", "EVIDENCE GRADE", "What the event data shows", "Click a map cell, or focus the map and use the arrow keys", "First observed event by round"]:
        check(phrase in HTML or phrase in APP, f"scout polish copy missing: {phrase}")
    check("Weapon engagements" in HTML, "weapon engagements label")
    check("Copy share link" in HTML and "queueShareUrl" in APP and "hydrateQueueFromHash" in APP, "shareable review queue link")
    sample = ROOT / "docs/examples/sightline-review-queue.md"
    check(sample.exists() and "20 rounds" in sample.read_text() and "2025-08-30" in sample.read_text(), "checked-in review queue export")
    watch = (ROOT / "watch.html").read_text() if (ROOT / "watch.html").exists() else ""
    check("sightline-main-demo.mp4" in watch and "100-second" in watch, "current walkthrough page")
    for phrase in ["sideFirstBlood", "Cloud9 split comparison", "reasons merged", "unique round"]:
        check(phrase in APP, f"scout logic missing: {phrase}")
    for bad in ["placement heatmap", "purchase tracker", "hold probability"]:
        check(bad.lower() not in HTML.lower(), f"forbidden phrase in HTML: {bad}")

    print("tactics regression checks passed: 1,628 utility slices, 44 weapon slices, denominators and honesty copy")


if __name__ == "__main__":
    try:
        main()
    except AssertionError as e:
        print("FAIL:", e, file=sys.stderr)
        sys.exit(1)
