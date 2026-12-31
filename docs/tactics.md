# Utility cast origins and observed weapon engagements

Sightline reads two parts of the GRID feed that the original scout desk did not expose: ability-cast supplements and weapon kill/damage events. This note defines what each number counts and what it cannot claim.

## Sample

`pipeline/tactics.py` parses the same 19 Cloud9 VCT Americas 2025 series as the scout desk: 965 rounds, 10 maps, 33,144 ability cast rows and 154 Operator/Odin kills. Raw GRID events stay outside the repository; `web/data/tactics.json` stores aggregate counts, 36 × 36 bins and round-level event summaries only.

## Utility cast origins

- **Source:** `val-ability-supplements/<seriesId>.jsonl.zst`, joined to rounds by game and timestamp. Rows excluded by GRID (`in_grid:false`) and ultimate casts are skipped. 158 further rows are skipped because they have no usable timestamp, game, round, player or map coordinate. A cast is assigned to a team, map, side, agent and ability using the player's round roster.
- **Coordinate meaning:** each event's `interpolated.position` is the *caster's world position at activation*, converted with Riot's per-map transform and binned into 36 × 36 cells. This is a **cast-origin** map, not a placement or landing-point map. The feed does not report where a Trapwire, Alarm Bot, Shear wall, smoke or recon projectile ended up. Every utility panel labels this limit in the header, footnote and Methods view.
- **Counts:** `casts` is every matching cast. `rounds` is the number of distinct rounds with at least one matching cast, so repeated casts in one round never inflate round frequency. `eligibleRounds` is the number of rounds on that team, map, side and **agent** where the agent was on the roster, whether or not the ability was cast. `rounds / eligibleRounds` is therefore an agent-conditioned round frequency, not a share of all team rounds. `series` is the number of distinct series contributing a cast.
- **Players and events:** each slice lists player cast and round counts and the per-round events `[cell, time, player]`. Time is seconds from `round-ended-freezetime` (barrier drop). `before barrier` (`t <= 0`) is kept as reported by the feed; most come from pre-round activation or first-round timing rows and should not be read as during-round placement.
- **Time buckets:** before barrier (`t <= 0`), early (`0 < t <= 30s`), mid (`30 < t <= 60s`), late (`t > 60s`). They are descriptive cuts, not tested effects.
- **Ability groups:** placeable (Trapwire, Alarm Bot, Nanoswarm, Turret, Shear, Razorvine, Trademark, Boom Bot, Cyber Cage), recon, smokes, flashes, stall and other. The default selection prefers a placeable ability with at least five casts in the slice. Group labels follow the ability id and are editable in `pipeline/tactics.py`.

## Observed weapon engagements

- **Source:** Operator and Odin kills from `player-killed-player` (`weaponKills`) and damage from `player-damaged-player` (`damageDealtSources`). Both events use the recorded position of the player who dealt the damage/kill.
- **What a row counts:** `kills` is recorded Operator/Odin kills; `killRounds` is distinct rounds with a kill; `damageEvents` and `damageRounds` are recorded damage events and distinct rounds with damage; `rounds` is the union of kill and damage rounds, so a kill and its damage in the same round count once in the engagement denominator. `openingKills` is the first kill of the round when it is recorded with Operator or Odin. Average time is the mean event time from barrier drop, not time-to-first-contact for every round.
- **Denominator:** every rate divides by **all eligible rounds** on that team, map and side, not by rounds in which the weapon was held. A row with 0 observed kills or 0 observed engagements does not mean the team did not buy or hold the weapon.
- **Inventory limit:** the GRID event feed used here does not expose buy-phase purchases, weapon inventory, credits or weapons held without a recorded fight. Sightline therefore names the view **Weapon engagements** and the rows **observed engagements**, and never labels them purchase rates, hold rates or "Operator hold probability". Player and agent columns show who appears in the recorded kill/damage events; a player with no event is not evidence of never using the weapon.
- **Switch patterns:** the UI shows every player who recorded an Operator/Odin event in a slice, with kills, rounds, opening kills and average event time. That supports "which player/agent did it in this sample", not a full buy-round usage split.

## Reproduce

```bash
STL_DATA_DIR=../grid-data python3 pipeline/tactics.py
```

Writes `web/data/tactics.json` (~8.2 MB, ~0.54 MB gzipped) and prints cast, slice and weapon totals. The site loads it once alongside `scout.json`, `findings.json`, `site_conversion.json` and `backtest.json`.
