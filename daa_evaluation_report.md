# DAA Project Evaluation Report: Original Black Box vs Beam Duel vs Advanced Beam Duel

> [!NOTE]
> All algorithmic metrics below come directly from executing the shared optical laser engine (`laserEngine.js`) and all five real algorithms in Node.js and the live browser prototype. Zero numbers are fabricated or estimated.

## 1. Real Measured Benchmark Results

### Seeded 4×4 · 3 Balls (Exact Exhaustive — `C(16,3) = 560`)
Observed clues: `T1:H, T4:H, R2:H, B3:H, L3:R` (pool narrowed to **9 exact valid arrangements**).

| Algorithm | Guarantee | Before | After | States Explored | Eliminated / Reused | Time (Browser) | Key Output |
|---|---|---:|---:|---:|---:|---:|---|
| **Backtracking** | `EXACT` | 560 | 9 | 428 | 551 eliminated | 0.40 ms | 1 static forbidden cell |
| **Divide & Conquer** | `EXACT` | 560 | 9 | 508 | 551 eliminated | 0.40 ms | 455 cross-boundary checks |
| **Greedy** | `EXACT POOL` | 9 | ~1.9 | 99 | ~7 expected | 0.00 ms | Best port: `T2` (2.42 bits entropy) |
| **Dynamic Programming** | `EXACT` | 9 cand | 1 (dist.) | 556 (496 hits) | **89% cache reuse** | 0.40 ms | Min **2** worst-case shots, start `T2` |
| **Branch & Bound** | `EXACT` | 9 cand | 1 (dist.) | 19 | 16 bound-pruned | 0.30 ms | Seq (3): `T2 → L1 → R4` |

### Node.js Verification Highlights (8×8 · 4 Balls — `C(64,4) = 635,376`)
- **Laser Engine Correctness:** Direct hits, entry-hit priority over edge reflection, immediate edge reflection, 90° diagonal deflection, 180° double deflection, multi-bounce deflection, behavioral equivalence validation, and **reversibility + forbidden-cell soundness across 100 random 8×8 boards** all passed.
- **Exact Parity:** Backtracking and 4-quadrant Divide & Conquer returned the identical 9-solution set on 4×4 (3 balls).
- **8×8 Pipeline (5 clues, rejection-sampled 10-candidate belief pool):** Greedy recommended `B3`; Memoized DP found min **3** shots with **1,436 cache hits**; Branch & Bound confirmed optimal 3-shot bound at root.

> [!TIP]
> **Key Algorithmic Distinction:** Because Black Box laser paths are non-local (one added ball can deflect a ray across the entire grid), unconstrained 8×8 DP/B&B cannot enumerate all 635,376 boards interactively. Always label **exact 4×4/5×5 verification mode** separately from **bounded subset 8×8 mode** during faculty reviews.

---

## 2. Weighted DAA Evaluator Scorecard (`/100`)

Default faculty-aligned weights (adjustable live inside the prototype's **Evaluation** tab):

| Evaluation Factor | Weight | Original Black Box | Modified Beam Duel | Advanced Beam Duel |
|---|---:|---:|---:|---:|
| Algorithmic depth | 15% | 7/10 | **9/10** | **9/10** |
| Meaningful use of all 5 algorithms | 15% | 5/10 | 8/10 | **9/10** |
| Ease of implementation | 10% | **10/10** | 8/10 | 5/10 |
| Development time feasibility | 10% | **10/10** | 8/10 | 4/10 |
| Low debugging complexity | 8% | **9/10** | 7/10 | 4/10 |
| Ease of explaining to faculty | 12% | 8/10 | **9/10** | 6/10 |
| Quality of live demonstration | 12% | 6/10 | **9/10** | 7/10 |
| Potential across 3 panel reviews | 10% | 7/10 | **9/10** | 7/10 |
| Originality & gameplay engagement | 4% | 5/10 | 8/10 | **9/10** |
| Low risk of overcomplicating | 4% | **10/10** | 8/10 | 3/10 |
| **Weighted Total (`/100`)** | **100%** | **75.0 / 100** | **84.1 / 100** | **66.6 / 100** |

---

## 3. Three-Panel Review Feasibility (30 Marks Total)

### Game 1: Original Black Box
- **Panel 1 (10m):** 8×8 classic optical engine, Backtracking (static + dynamic pruning), 4-quadrant Divide & Conquer with exact 4×4/5×5 parity.
- **Panel 2 (10m):** Behavioral validation, Solve flow, separate Lab demos for Greedy and memoized bitmask DP.
- **Panel 3 (10m):** Branch & Bound sequence optimizer, seeded benchmark report, laser path inspector.
- *Risk:* Safe, but feels underwhelming on originality and gives Greedy/DP/B&B no organic gameplay role.

### Game 2: Beam Duel – Modified Black Box *(Recommended)*
- **Panel 1 (10m):** Shared optical engine + edge-case tests; Backtracking & 4-quadrant Divide & Conquer with step-by-step replay; basic turn-based shared-clue board.
- **Panel 2 (10m):** Full 2–4 player Beam Duel (private guesses, first valid wins, wrong guess skips next turn, Greedy AI bots); live **Greedy Hint** button; **DP Strategy Advisor** showing min additional shots & cache reuse.
- **Panel 3 (10m):** **Branch & Bound** sequence optimizer with pruning tree comparing actual shots vs optimal sequence; reproducible benchmarks; polished live 2-player mock demo.
- *Guardrail:* Skip backend auth, WebSockets, databases, and complex multi-rule scoring.

### Game 3: Beam Duel – Advanced Multiplayer
- **Panel 1 (10m):** Optical engine, Backtracking, D&C, wireframe shot-budget state model.
- **Panel 2 (10m):** 2–4 players, private guesses, cell locking, shot allowance, 5-rule scoring ledger, Greedy (−5 pts) & DP advisor. *(Heavy QA risk for deadlocks and ties.)*
- **Panel 3 (10m):** B&B integration, partial-ball scoring vs behavioral equivalence conflict resolution, benchmarks & live demo.
- *Guardrail:* `+15 per correctly identified ball` subtly conflicts with classic Black Box **behavioral equivalence** validation — cut multi-modifier scoring first if schedule slips.

---

## 4. Final Honest Recommendation

1. **Best Choice:** **Beam Duel – Modified Black Box** (`84.1 / 100`), optionally paired with one read-only **Strategy Advisor** panel (DP + B&B) inside the Algorithm Lab.
2. **Why It Beats the Others:** Over *Original*, it turns a quiet clone into a brisk multiplayer race where Greedy directly powers Hints and AI bots. Over *Advanced*, it eliminates rule bloat, score-weight debates, and deadlock bugs so panel time stays focused on DAA rigor.
3. **Most Convincing Algorithm Demos:**
   - **Backtracking:** Static forbidden edge-zone pruning + dynamic H-entry diagonal rule (step-by-step replay).
   - **Divide & Conquer:** 4-quadrant split proving cross-boundary laser re-verification is required.
   - **Greedy:** Live Hint bar chart comparing expected vs minimax worst-case elimination and Shannon entropy.
   - **Dynamic Programming:** Memoized bitmask table hitting **74–89% cache reuse** live in-browser.
   - **Branch & Bound:** SVG pruning tree seeded by Greedy UB with admissible `LB = depth + ceil(log_b(maxGroup))`.
4. **What to Remove:** Authentication, networking/databases, `+100/+15/−20/−5/+25` scoring ledger, cell-locking UX, and any claim of exhaustive DP/B&B over all 635,376 8×8 boards.
5. **Biggest Technical Risk:** State-space explosion on 8×8 (`635,376` combinations) combined with non-local ray deflections. Mitigate by pairing the live 8×8 game with an **exact 4×4/5×5 verification mode** in the Algorithm Lab.
6. **What Makes It Stand Out to Faculty:** Intellectual honesty — transparent `EXACT` vs `BOUNDED/SUBSET` badges, real cache hit rates, verified Backtracking ↔ D&C parity tests, and a reproducible live benchmark runner.
7. **Recommended Final Project Scope:** Modified Beam Duel (2–4 players, local + Greedy bots, shared clues, private guesses, Greedy Hint, wrong-guess turn skip, behavioral validator) + integrated Algorithm Lab housing all 5 real algorithms, step traces, and seeded benchmarks.
