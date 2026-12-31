# NRG Lotus review queue: coverage check

This is a post hoc check of the five-round worked-example queue's stated pick rules. It is not a preregistered outcome, a coaching-impact estimate or evidence that the queue makes anyone faster.

- Case sample: **30** NRG-attack rounds on Lotus across three 2025 series.
- Worked queue: **5** rounds, a **83.3%** reduction in rounds to watch.
- Stated review targets: **7** rounds named by four categories: every ahead-at-plant loss, every behind-at-plant win, every no-plant round, plus the same-game C-site lead win control.
- Queue covers **5 of 7** targets (**71.4%**) and **4 of 6** rare-state targets (ahead loss, behind wins, no-plant).
- A random five-round draw from the 30 rounds averages **1.17** of the 7 targets; exact hypergeometric probability of matching the queue's 5 targets is **0.0147%** (21 of 142506 draws).
- For the 6 rare-state rounds alone, the queue covers 4 and the exact chance of a random five-round draw covering at least 4 is **0.2568%**.

## Targets and status

| Target round | Category | In worked queue |
|---|---|---|
| 2025-01-18 G2 R10 | behind at plant, won | no |
| 2025-01-18 G2 R11 | ahead at plant, lost | yes |
| 2025-01-18 G2 R4 | same-game C-site lead control | yes |
| 2025-01-18 G2 R6 | no plant | yes |
| 2025-01-18 G2 R9 | no plant | yes |
| 2025-03-21 G1 R18 | no plant | no |
| 2025-08-30 G3 R15 | behind at plant, won | yes |

## Read this honestly

- The seven targets come from categories named in the worked case; the check was run after the case was written, not preregistered.
- The queue includes all five of its picks as targets because R4 is the named control and the other four are examples of the other categories. It misses one behind-state win (G2 R10) and one no-plant round (G1 R18).
- Coverage is not clinical or coaching value. It shows the queue is concentrated on the stated contrast rounds rather than a random list.
- No human coach has reviewed or timed the queue; see `docs/validation.md` for the non-human model rollout.

## Reproduce

```bash
python3 pipeline/queue_coverage.py --check
```
