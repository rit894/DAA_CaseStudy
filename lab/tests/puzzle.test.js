'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const puzzleApi = require('../puzzle.js');

const {
  ILLUSTRATIVE_PUZZLE,
  keyOf,
  inBounds,
  getRowColCounts,
  findAdjacentTentPairs,
  findTreeTentPairing,
  validatePlacement,
  evaluateBoard,
  getStepState,
  getNextStepIndex,
  getPreviousStepIndex,
  getResetStepIndex,
} = puzzleApi;

// Test-only uniqueness check to confirm the handcrafted 4x4 fixture has one valid solution.
// Deliberately kept in tests, not in the lab runtime module.
function enumerateSolutions(puzzle, limit = 5) {
  const n = puzzle.size;
  const treeSet = new Set(puzzle.trees.map((t) => keyOf(t.row, t.col)));
  const candidates = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (treeSet.has(keyOf(r, c))) continue;
      if (puzzleApi.getAdjacentTrees(puzzle, r, c).length > 0) {
        candidates.push({ row: r, col: c });
      }
    }
  }

  const solutions = [];
  const chosen = [];
  const rowCnt = new Array(n).fill(0);
  const colCnt = new Array(n).fill(0);

  function touchesChosen(r, c) {
    return chosen.some(
      (t) => Math.abs(t.row - r) <= 1 && Math.abs(t.col - c) <= 1
    );
  }

  function dfs(idx) {
    if (solutions.length >= limit) return;
    if (chosen.length === puzzle.trees.length) {
      if (evaluateBoard(puzzle, chosen).isComplete) {
        solutions.push(chosen.map((t) => ({ ...t })));
      }
      return;
    }
    if (idx === candidates.length) return;
    if (candidates.length - idx < puzzle.trees.length - chosen.length) return;

    const { row, col } = candidates[idx];
    if (
      rowCnt[row] < puzzle.rowTargets[row] &&
      colCnt[col] < puzzle.colTargets[col] &&
      !touchesChosen(row, col)
    ) {
      chosen.push({ row, col });
      rowCnt[row] += 1;
      colCnt[col] += 1;
      dfs(idx + 1);
      chosen.pop();
      rowCnt[row] -= 1;
      colCnt[col] -= 1;
    }
    dfs(idx + 1);
  }

  dfs(0);
  return solutions;
}

test('fixture metadata marks puzzle as illustrative and provisional', () => {
  assert.equal(ILLUSTRATIVE_PUZZLE.illustrative, true);
  assert.equal(ILLUSTRATIVE_PUZZLE.provisional, true);
  assert.equal(ILLUSTRATIVE_PUZZLE.size, 4);
  assert.equal(ILLUSTRATIVE_PUZZLE.trees.length, 4);
  assert.equal(ILLUSTRATIVE_PUZZLE.rowTargets.length, 4);
  assert.equal(ILLUSTRATIVE_PUZZLE.colTargets.length, 4);

  const rowSum = ILLUSTRATIVE_PUZZLE.rowTargets.reduce((a, b) => a + b, 0);
  const colSum = ILLUSTRATIVE_PUZZLE.colTargets.reduce((a, b) => a + b, 0);
  assert.equal(rowSum, ILLUSTRATIVE_PUZZLE.trees.length);
  assert.equal(colSum, ILLUSTRATIVE_PUZZLE.trees.length);

  const treeKeys = new Set();
  for (const t of ILLUSTRATIVE_PUZZLE.trees) {
    assert.ok(inBounds(ILLUSTRATIVE_PUZZLE.size, t.row, t.col));
    treeKeys.add(keyOf(t.row, t.col));
  }
  assert.equal(treeKeys.size, ILLUSTRATIVE_PUZZLE.trees.length);
});

test('handcrafted 4x4 fixture has a unique valid completion matching declared solution', () => {
  const solutions = enumerateSolutions(ILLUSTRATIVE_PUZZLE, 5);
  assert.equal(solutions.length, 1);

  const expected = [...ILLUSTRATIVE_PUZZLE.solution]
    .map((t) => keyOf(t.row, t.col))
    .sort();
  const actual = solutions[0].map((t) => keyOf(t.row, t.col)).sort();
  assert.deepEqual(actual, expected);

  const evalSol = evaluateBoard(ILLUSTRATIVE_PUZZLE, ILLUSTRATIVE_PUZZLE.solution);
  assert.equal(evalSol.isComplete, true);
  assert.equal(evalSol.allCountsExact, true);
  assert.equal(evalSol.noAdjacency, true);
  assert.equal(evalSol.pairing.isPerfect, true);
  assert.equal(evalSol.pairing.pairs.length, 4);
});

test('pairing verifier requires orthogonal 1-to-1 tree-to-tent bijection', () => {
  // Diagonal to tree R1C2 (no orthogonal tree) -> unpaired
  const diagOnly = findTreeTentPairing(ILLUSTRATIVE_PUZZLE, [{ row: 1, col: 0 }]);
  assert.equal(diagOnly.allTentsPaired, false);
  assert.equal(diagOnly.matchedCount, 0);

  // Two tents competing for the same single tree R1C2 ([0,0] and [0,2] both only touch [0,1])
  const crowdedTree = findTreeTentPairing(ILLUSTRATIVE_PUZZLE, [
    { row: 0, col: 0 },
    { row: 0, col: 2 },
  ]);
  assert.equal(crowdedTree.allTentsPaired, false);
  assert.equal(crowdedTree.matchedCount, 1);

  // Augmenting path case: tent [1,1] touches both [0,1] and [2,1], tent [0,0] only touches [0,1].
  // Must re-route [0,1] -> [0,0] and [2,1] -> [1,1].
  const augmenting = findTreeTentPairing(ILLUSTRATIVE_PUZZLE, [
    { row: 1, col: 1 },
    { row: 0, col: 0 },
  ]);
  assert.equal(augmenting.allTentsPaired, true);
  assert.equal(augmenting.matchedCount, 2);
});

test('adjacency check catches orthogonal and diagonal tent contacts', () => {
  assert.equal(
    findAdjacentTentPairs([
      { row: 0, col: 0 },
      { row: 1, col: 1 },
    ]).length,
    1
  );
  assert.equal(
    findAdjacentTentPairs([
      { row: 0, col: 0 },
      { row: 1, col: 1 },
    ])[0].diagonal,
    true
  );
  assert.equal(
    findAdjacentTentPairs([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
    ])[0].diagonal,
    false
  );
  assert.equal(findAdjacentTentPairs(ILLUSTRATIVE_PUZZLE.solution).length, 0);
});

test('validatePlacement returns specific reasons for every rule violation', () => {
  // Out of bounds
  assert.equal(
    validatePlacement(ILLUSTRATIVE_PUZZLE, [], -1, 0).reasonCode,
    'OUT_OF_BOUNDS'
  );
  // Tree cell
  assert.equal(
    validatePlacement(ILLUSTRATIVE_PUZZLE, [], 0, 1).reasonCode,
    'OCCUPIED_TREE'
  );
  // Already occupied tent
  assert.equal(
    validatePlacement(ILLUSTRATIVE_PUZZLE, [{ row: 0, col: 0 }], 0, 0).reasonCode,
    'ALREADY_TENT'
  );
  // No orthogonally adjacent tree (R2C1 has only diagonal tree R1C2 / R3C2)
  assert.equal(
    validatePlacement(ILLUSTRATIVE_PUZZLE, [], 1, 0).reasonCode,
    'NO_ADJACENT_TREE'
  );
  // Diagonal tent conflict (R2C2 vs R1C1)
  const diag = validatePlacement(ILLUSTRATIVE_PUZZLE, [{ row: 0, col: 0 }], 1, 1);
  assert.equal(diag.valid, false);
  assert.equal(diag.reasonCode, 'ADJACENT_DIAGONAL');
  assert.match(diag.reason, /R1C1/);
  assert.match(diag.reason, /diagonal/i);
  assert.deepEqual(diag.conflicts, [{ row: 0, col: 0 }]);

  // Orthogonal tent conflict
  const ortho = validatePlacement(ILLUSTRATIVE_PUZZLE, [{ row: 1, col: 2 }], 1, 1);
  assert.equal(ortho.valid, false);
  assert.equal(ortho.reasonCode, 'ADJACENT_ORTHOGONAL');
  assert.match(ortho.reason, /side-by-side/i);

  // Row target exceeded (row 3 target is 0; cell R3C1 has adjacent tree R3C2)
  const rowFull = validatePlacement(ILLUSTRATIVE_PUZZLE, [], 2, 0);
  assert.equal(rowFull.valid, false);
  assert.equal(rowFull.reasonCode, 'ROW_FULL');
  assert.equal(rowFull.rowConflict, 2);

  // Column target exceeded (col 2 target is 1, filled by R4C2; R1C2 tree has R1C3 open on row 1, col 3 target 1)
  // Test R1C1 already placed -> col 1 full, try R1C1's col via a hypothetical row-with-room cell:
  // With tent at R1C1 (row 1 full), use R4C2 (col 2 full) and try R2C2 with row 2 open? R2C2 touches R4C2? No, distance 2!
  // Wait: R2C2 touches R1C1 diagonally! So test with NO R1C1, only R4C2 placed:
  const colFull = validatePlacement(ILLUSTRATIVE_PUZZLE, [{ row: 3, col: 1 }], 1, 1);
  assert.equal(colFull.valid, false);
  assert.equal(colFull.reasonCode, 'COL_FULL');
  assert.equal(colFull.colConflict, 1);

  // Valid candidate that would over-pair tree R1C2 when both R1C1 and R1C3? Row 1 target is 1, so check row/col counts.
  const counts = getRowColCounts(ILLUSTRATIVE_PUZZLE, ILLUSTRATIVE_PUZZLE.solution);
  assert.deepEqual(counts.rows, [1, 1, 0, 2]);
  assert.deepEqual(counts.cols, [1, 1, 1, 1]);
});

test('walkthrough covers candidate, specific rejection, undo, and verified completion', () => {
  const steps = ILLUSTRATIVE_PUZZLE.steps;
  assert.ok(steps.length >= 6);

  const kinds = new Set(steps.map((s) => s.kind));
  assert.ok(kinds.has('intro'));
  assert.ok(kinds.has('candidate'));
  assert.ok(kinds.has('reject'));
  assert.ok(kinds.has('undo'));
  assert.ok(kinds.has('complete'));

  for (let i = 0; i < steps.length; i += 1) {
    const state = getStepState(ILLUSTRATIVE_PUZZLE, i);
    assert.ok(state.step.narration.length > 15, `step ${i} needs narration`);
    assert.ok(state.step.heading.length > 3, `step ${i} needs heading`);
    assert.equal(
      state.evaluation.isValidPartial,
      true,
      `committed tents at step ${i} must stay valid`
    );

    if (state.step.kind === 'candidate') {
      assert.equal(state.candidateCheck.valid, true);
    }
    if (state.step.kind === 'reject') {
      assert.equal(state.rejectedCheck.valid, false);
      assert.equal(state.rejectedCheck.reasonCode, state.step.expectedReason);
      assert.match(state.rejectedCheck.reason, /diagonal/i);
    }
    if (state.step.kind === 'undo') {
      // Must match the committed valid tents immediately before the rejection
      const priorValid = getStepState(ILLUSTRATIVE_PUZZLE, i - 1);
      assert.deepEqual(state.tents, priorValid.tents);
    }
    if (state.step.kind === 'complete') {
      assert.equal(state.evaluation.isComplete, true);
      assert.equal(state.evaluation.allCountsExact, true);
      assert.equal(state.evaluation.noAdjacency, true);
      assert.equal(state.evaluation.pairing.isPerfect, true);
    }
  }
});

test('Previous, Next, and Reset deterministically replay walkthrough states', () => {
  const total = ILLUSTRATIVE_PUZZLE.steps.length;
  const forwardPass1 = [];
  let idx = 0;
  for (let i = 0; i < total; i += 1) {
    forwardPass1.push(getStepState(ILLUSTRATIVE_PUZZLE, idx));
    idx = getNextStepIndex(ILLUSTRATIVE_PUZZLE, idx);
  }
  assert.equal(idx, total - 1); // clamped at end

  // Walk backward to start
  for (let i = total - 1; i >= 0; i -= 1) {
    const snap = getStepState(ILLUSTRATIVE_PUZZLE, idx);
    assert.deepEqual(snap, forwardPass1[i]);
    idx = getPreviousStepIndex(ILLUSTRATIVE_PUZZLE, idx);
  }
  assert.equal(idx, 0); // clamped at start

  // Jump mid-way and Reset
  idx = 4;
  idx = getResetStepIndex();
  assert.equal(idx, 0);
  assert.deepEqual(getStepState(ILLUSTRATIVE_PUZZLE, idx), forwardPass1[0]);
});

test('manual step-by-step solve reaches verified completion and rejects invalid detours', () => {
  const placed = [];
  const moveOrder = [
    [0, 0], // R1C1
    [3, 1], // R4C2
    [3, 3], // R4C4
    [1, 2], // R2C3
  ];

  // After R1C1, diagonal R2C2 must fail specifically with ADJACENT_DIAGONAL
  const first = validatePlacement(ILLUSTRATIVE_PUZZLE, placed, moveOrder[0][0], moveOrder[0][1]);
  assert.equal(first.valid, true);
  placed.push({ row: moveOrder[0][0], col: moveOrder[0][1] });

  const diagFail = validatePlacement(ILLUSTRATIVE_PUZZLE, placed, 1, 1);
  assert.equal(diagFail.valid, false);
  assert.equal(diagFail.reasonCode, 'ADJACENT_DIAGONAL');

  // Row 3 target is 0 -> trying R3C1 fails with ROW_FULL
  const rowFail = validatePlacement(ILLUSTRATIVE_PUZZLE, placed, 2, 0);
  assert.equal(rowFail.valid, false);
  assert.equal(rowFail.reasonCode, 'ROW_FULL');

  // Complete the remaining three valid placements
  for (let i = 1; i < moveOrder.length; i += 1) {
    const [r, c] = moveOrder[i];
    const check = validatePlacement(ILLUSTRATIVE_PUZZLE, placed, r, c);
    assert.equal(check.valid, true, `expected ${r},${c} valid`);
    placed.push({ row: r, col: c });
  }

  const finalEval = evaluateBoard(ILLUSTRATIVE_PUZZLE, placed);
  assert.equal(finalEval.isComplete, true);
  assert.equal(finalEval.pairing.isPerfect, true);
  assert.equal(finalEval.noAdjacency, true);
  assert.equal(finalEval.allCountsExact, true);
});

