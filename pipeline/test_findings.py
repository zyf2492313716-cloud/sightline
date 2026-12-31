#!/usr/bin/env python3
"""Regression checks for the shipped opponent findings JSON.

Run after `python pipeline/opponent_findings.py`:
    python pipeline/test_findings.py

These checks guard the map-matched baseline and monitor-only separation that
the public brief relies on. They are deliberately dependency-free.
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "web" / "data" / "findings.json").read_text())


def main():
    scanned = DATA["scanned"]
    coverage = DATA["coverage"]
    selection = DATA["selection"]

    assert scanned["samples"] == 38
    assert scanned["comparisons"] == 190
    assert scanned["eligible"] == 17
    assert coverage["eligibleComparisons"] == scanned["eligible"]
    assert coverage["eligibleSamples"] == 5
    assert selection["eligible"] == scanned["eligible"]
    assert "190" in selection["multiplicity"]

    featured = DATA["featured"]
    assert featured["team"] == "NRG" and featured["map"] == "lotus"
    assert featured["metric"] == "attack_plant_rate"
    assert featured["observed"]["converted"] == 27 and featured["observed"]["rounds"] == 30
    assert featured["baseline"]["converted"] == 76 and featured["baseline"]["rounds"] == 104
    assert featured["gapPp"] == 16.9
    assert featured["evidence"]["grade"] == "B"
    assert "on Lotus" in featured["baselineScope"]
    assert featured["allMapsBaseline"]["rounds"] == 457

    top = DATA["top"]
    assert len(top) == 4
    assert (top[0]["team"], top[0]["map"], top[0]["metric"]) == ("NRG", "lotus", "attack_plant_rate")
    for row in top:
        assert row["evidence"]["grade"] in ("B", "C")
        min_rounds = (
            DATA["thresholds"]["minPlants"]
            if row["metric"] == "defense_retake_rate"
            else DATA["thresholds"]["minRounds"]
        )
        assert row["baseline"]["series"] >= DATA["thresholds"]["minSeries"]
        assert row["baseline"]["rounds"] >= min_rounds
        # The map-matched baseline excludes the observed sample's series and
        # lives on the same map.
        assert row["baseline"]["rounds"] > 0
        assert not (set(row["baseline"]["seriesIds"]) & set(row["observed"]["seriesIds"]))
        assert " on " in row["baselineScope"]
        assert "pooled" not in " ".join(row["evidence"]["reasons"]).lower()

    inc = DATA["inconclusive"]
    if inc is not None:
        assert inc["eligible"] is False
        assert inc["evidence"]["grade"] == "D"
        assert inc["observed"]["series"] == 1
        assert inc["observed"]["rounds"] < DATA["thresholds"]["minPlants"]
        assert inc["baseline"]["rounds"] >= DATA["thresholds"]["minPlants"]
        assert inc["baseline"]["series"] >= DATA["thresholds"]["minSeries"]
        assert all((row["team"], row["map"], row["metric"]) != (inc["team"], inc["map"], inc["metric"]) for row in top)

    site = json.loads((ROOT / "web" / "data" / "site_conversion.json").read_text())
    b_rows = site["lotus"]["team"]["B"]["rounds"]
    even = [r for r in b_rows if r.get("alivePlant") == r.get("aliveDef")]
    assert len(b_rows) == 24
    assert len(even) == 14
    assert sum(1 for r in even if r["won"]) == 4
    assert sum(1 for r in even if not r["won"]) == 10
    strata = site["roundState"]["strata"]
    assert strata["even"]["B"]["planted"] == 14 and strata["even"]["B"]["converted"] == 4
    assert strata["even"]["AC"]["planted"] == 23 and strata["even"]["AC"]["converted"] == 15
    app = (ROOT / "web" / "app.js").read_text()
    assert "Review queue · even-player B plants" in app
    assert "Download review sheet (.md)" in app
    assert "Testable hypothesis, not a proven cause" in app

    print("findings regression checks passed: 17 eligible, featured map-matched, monitor-only excluded, Lotus B review queue 10 lost even-player rounds")


if __name__ == "__main__":
    main()
