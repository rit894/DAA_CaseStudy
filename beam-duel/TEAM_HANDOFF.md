# Beam Duel team handoff

## Ownership

| Phase | Owner | Status |
|---|---|---|
| 0 Audit | Rithwik | Done |
| 1A Engine and contracts | Rithwik | Done |
| 1B Gameplay | Rithwik | Done |
| 1C 3D board | Rithwik | Done |
| 2A–2B Events, playback, tree | Rithwik | Done |
| 2C–2D Lab interface | Rithwik | Done |
| 3 Backtracking solver | Yash | Done, in `beam-duel-game` |
| 4–5 Backtracking tree and playback | Yash | In the Lab (integration branch, awaiting review) |
| 6–7 Branch and Bound | MNSS | Solver and Lab view on the integration branch, awaiting review |
| 8–9 Metrics and integration | Rithu | Can start |

## Get started

```
git fetch origin
git switch -c beam-duel/<yourname> origin/beam-duel-game
npm ci
cd beam-duel
npm test
```

Use your own Git identity. Open pull requests into `beam-duel-game`. Never into `main`.
Phases 1–3 are merged into `beam-duel-game`. Phases 4–7 are on `beam-duel/integration-fixes` until reviewed.

## Shared representations

| Item | Form |
|---|---|
| Cell | `0..24 = (row-1)*5 + (column-1)`, rows downward, columns rightward |
| Board | ascending array of 3 distinct cells |
| Ports | `T1..T5, R1..R5, B1..B5, L1..L5` (this order) |
| Outcome | `{type:'HIT'}`, `{type:'REFLECTION'}`, `{type:'EXIT', port}` |
| Outcome key | `'HIT'`, `'REFLECTION'`, `'EXIT:B3'` |
| Clue | `{port, outcome: key}` from `makeClue` |
| Signature | 20 outcome keys in port order |

## Engine API (`engine/index.js`)

- `cellIndex(row, col)`, `cellCoord(cell)`, `createBoard(cells)`, `generateBoard(rng)`, `allBoards()`
- `portEntry(port)` → `{row, col, dir}`, `portAt(row, col)`, `UP DOWN LEFT RIGHT`
- `simulateBeam(board, port)` → outcome; `simulateBeamDetailed` → also `path`, `deflections`, `absorbedAt`
- `turnLeft`, `turnRight`, `reverse`, `outcomeKey`, `parseOutcome`
- `getSignature`, `signatureKey`, `areEquivalent`, `groupBySignature`, `makeClue`, `matchesClues`

## Solver contracts (`shared/contracts.js`)

- `solveBacktracking(clues, {onEvent})` → `{candidates, statistics, complete}`
- `findBestShot(candidates, {usedPorts, onEvent, onProgress, budgetMs})` → `{port, lowerBound, upperBound, status, statistics}`
- Solvers are pure: no DOM, no rendering, no access to the hidden board.
- Emit events through `onEvent(event)`. Check them with `eventProblems(event)` in tests.
- `eventId` and `nodeId` are integers counting from 0; the root's `parentId` is `null`.
- `stateDelta` must be reversible (record both the old and new value), so playback can step back.
- Cancel a worker-run search by terminating the worker.

## Making your solver visible

Add your entry point here, then set `ready: true` for it in `beam-duel/lab/registry.js`.
The Lab loads it in a Web Worker:

| Owner | File | Export |
|---|---|---|
| Yash | `beam-duel/backtracking/solver.js` | `solveBacktracking(clues, {onEvent, onProgress})` |
| MNSS | `beam-duel/bnb/solver.js` | `findBestShot(candidates, {usedPorts, onEvent, onProgress, budgetMs})` |

Rules the player and tree rely on (`shared/player.js`, `shared/tree-model.js`):

- The first event that names a `nodeId` creates that node. Its `parentId` must already exist.
  That event also fixes its `decision`, `coordinate`, `port` and `outcome`; later events cannot change them.
- Set `pseudocodeLine` to a line of your listing in `lab/pseudocode.js` (1 = first line), and
  `explanation` to the sentence the audience should read.
- `result.statistics` is shown as "final" values. Call `onProgress({...})` during long searches.
- The Lab calls your solver with `onEvent` omitted when Branch and Bound has more than 50 candidates.
- Backtracking: one node per recursive call. Branch and Bound: one node per state, port choice
  (`SELECT_PORT`, drawn as a square) and outcome (`CREATE_OUTCOME`, drawn as a diamond).
- Labels come from `decision` (`'BALL'`/`'EMPTY'`), `coordinate`, `port`, `outcome`, `candidateCount`.
- Colour comes from the event type: `PRUNE_*` red, `VALID_SOLUTION`, `TERMINAL_CLASS` and
  `OPTIMAL_PORT_FOUND` green, `UPDATE_INCUMBENT` gold, `BACKTRACK` purple.
- The mini board reads `stateDelta` keys `cell:<0..24>` with values `UNKNOWN`, `BALL`, `EMPTY`.
  Every change needs the true previous value in `from`.
- Branch and Bound may attach `boards` (hypothetical arrangements) to an outcome event.
- Call `onEvent` only if it was passed: it is omitted for searches too large to visualize.
- In your tests, record with `createRecorder` and assert `traceProblems(events)` returns `[]`
  (`shared/trace.js`). It checks parents, `from` values and balanced `ENTER_NODE`/`EXIT_NODE`.
- A trace stops being recorded after 400,000 events and is marked truncated.

## One Lab, two algorithms

`lab/` is the interface for both. `backtracking/viewer.html` and `bnb/viewer.html` are kept for reference.

- Backtracking: `backtracking/solver.js`. `RECURSIVE_CALL` events carry pseudocode lines 13 and 16.
- Branch and Bound: `lab/pipeline.js` runs Backtracking, then `bnb/solver.js` on its candidates.
  Up to 50 candidates it records a tree; above 50 it reports counters only. Budget: 20 s.
- Bounds in events are proven (`lowerBound == upperBound` means exact). `cutoff` is the cost to beat.
- Statuses: `OPTIMAL`, `INCOMPLETE` (best so far), `SOLVED` (one class), `INCONSISTENT` (no arrangement).
- Demonstration match: tick the box at setup, then open the Lab from the game. The Lab proposes a port
  (`game/assist.js`, BroadcastChannel, public clues only) and the player confirms it in the game.
- Not done: the Backtracking viewer rebuilds its whole tree on every step, so it is slow on large traces.

## For Rithu (Phase 8)

- `runInWorker(...)` resolves to `{trace, result, computeMs, recordMs}`. Pass `measure: true` in the job:
  `computeMs` is then a second, unrecorded run and `recordMs` the recorded one. The Lab also times tree preparation.
- `recommendShot` adds `candidateCount, signatureCount, candidateMs, candidateRecursiveCalls, detail`.

- Read `statistics` from both results; do not recompute solver counters in the dashboard.
- Demo scenarios: the fixture clues above; equivalent pair `(1,1)(1,3)(5,3)` and `(1,3)(5,1)(5,3)`.
- The demo arrangement `(1,5)(3,3)(5,1)` is not one of the 45 demo-clue candidates. Present separately.

## Verified facts

2300 arrangements, 46,000 simulations, 2292 distinct signatures, 8 equivalent pairs, beams reversible.

## Game modules

- `game/match.js`: `createMatch` and `createSeries`; all rules, no DOM. `state()` never contains the hidden board.
- `scene/board-scene.js`: 3D board. It receives the arrangement only through `reveal()` after a win.
- `app/main.js`: screen flow. Phase 2 adds the Algorithm Lab beside it.
- Reverse shots are allowed with a warning.
- `lab/`: Algorithm Lab at `/beam-duel/lab/`. The game's link passes it the public clues only.
- `lab/registry.js`: solvers and demonstration scenarios (Rithu: reuse `SCENARIOS`).

## Run the game

From the repository root (not `beam-duel/`):

```
python -m http.server 8095 --bind 127.0.0.1
```

Open http://127.0.0.1:8095/beam-duel/

## Test commands

Inside `beam-duel/`:

- `npm test`: engine, contracts and rules.
- `npm run test:ui`: browser checks for the game, tree viewport and Lab (needs Playwright's Chromium: `npx playwright-core install chromium`).
  Set `SHOTS=docs/screenshots` to refresh the committed screenshots.

## Pending and limitations

- Load sample trace shows hand-written test data and is labelled as such. Run always executes the solver.
- A clicked node shows the board as it was when the node was created.
- `engine` rejects anything but three distinct cells.
- The board needs WebGL; there is no 2D fallback yet.
- A match is lost on page reload.
