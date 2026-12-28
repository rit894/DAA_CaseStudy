(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.TentsLabPuzzle = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DIRS_ORTHO = Object.freeze([
    Object.freeze([-1, 0]),
    Object.freeze([1, 0]),
    Object.freeze([0, -1]),
    Object.freeze([0, 1]),
  ]);

  const DIRS_ALL = Object.freeze([
    Object.freeze([-1, -1]),
    Object.freeze([-1, 0]),
    Object.freeze([-1, 1]),
    Object.freeze([0, -1]),
    Object.freeze([0, 1]),
    Object.freeze([1, -1]),
    Object.freeze([1, 0]),
    Object.freeze([1, 1]),
  ]);

  function keyOf(row, col) {
    return `${row},${col}`;
  }

  function labelOf(row, col) {
    return `R${row + 1}C${col + 1}`;
  }

  function sameCell(a, b) {
    return Boolean(a && b && a.row === b.row && a.col === b.col);
  }

  function normalizeCell(cell) {
    if (Array.isArray(cell)) {
      return { row: cell[0], col: cell[1] };
    }
    return { row: cell.row, col: cell.col };
  }

  function freezeCells(list) {
    return Object.freeze(list.map((c) => Object.freeze(normalizeCell(c))));
  }

  const ILLUSTRATIVE_PUZZLE = Object.freeze({
    id: 'camp-4x4-illustrative-v1',
    title: 'Tents & Trees',
    subtitle: 'Illustrative 4×4 walkthrough',
    provisional: true,
    illustrative: true,
    note: 'Tents & Trees is provisional and shown as an illustrative puzzle only.',
    size: 4,
    rowTargets: Object.freeze([1, 1, 0, 2]),
    colTargets: Object.freeze([1, 1, 1, 1]),
    trees: freezeCells([
      [0, 1],
      [1, 3],
      [2, 1],
      [3, 2],
    ]),
    // Verified unique valid completion for this handcrafted 4x4 fixture.
    solution: freezeCells([
      [0, 0],
      [1, 2],
      [3, 1],
      [3, 3],
    ]),
    steps: Object.freeze([
      Object.freeze({
        id: 'setup',
        kind: 'intro',
        label: 'Start',
        heading: 'The 4×4 campsite',
        tents: freezeCells([]),
        focusCell: Object.freeze({ row: 0, col: 1 }),
        narration:
          'This small illustrative grid holds four trees. Each edge number shows how many tents belong in that row or column.',
      }),
      Object.freeze({
        id: 'candidate',
        kind: 'candidate',
        label: 'Candidate',
        heading: 'Inspect R1C1',
        tents: freezeCells([]),
        candidate: Object.freeze({ row: 0, col: 0 }),
        highlightTree: Object.freeze({ row: 0, col: 1 }),
        focusCell: Object.freeze({ row: 0, col: 0 }),
        narration:
          'Let us examine R1C1 as a candidate beside tree R1C2. Row 1 and column 1 each need one tent, so this corner passes every check.',
      }),
      Object.freeze({
        id: 'place-1',
        kind: 'place',
        label: 'Place 1',
        heading: 'Pitch tent at R1C1',
        tents: freezeCells([[0, 0]]),
        activeCell: Object.freeze({ row: 0, col: 0 }),
        highlightTree: Object.freeze({ row: 0, col: 1 }),
        focusCell: Object.freeze({ row: 0, col: 0 }),
        narration:
          'Place the first tent at R1C1, paired directly with tree R1C2. Row 1 and column 1 are now satisfied.',
      }),
      Object.freeze({
        id: 'reject-diagonal',
        kind: 'reject',
        label: 'Reject',
        heading: 'Rule out R2C2',
        tents: freezeCells([[0, 0]]),
        rejected: Object.freeze({ row: 1, col: 1 }),
        highlightTree: Object.freeze({ row: 2, col: 1 }),
        focusCell: Object.freeze({ row: 1, col: 1 }),
        expectedReason: 'ADJACENT_DIAGONAL',
        narration:
          'Next, R2C2 sits above tree R3C2, and row 2 and column 2 still have room. Rejected: it touches the tent at R1C1 diagonally.',
      }),
      Object.freeze({
        id: 'undo-rejected',
        kind: 'undo',
        label: 'Undo',
        heading: 'Undo the invalid move',
        tents: freezeCells([[0, 0]]),
        undoneCell: Object.freeze({ row: 1, col: 1 }),
        focusCell: Object.freeze({ row: 1, col: 1 }),
        narration:
          'We undo the rejected attempt at R2C2 and return cleanly to the single valid tent at R1C1.',
      }),
      Object.freeze({
        id: 'place-2',
        kind: 'place',
        label: 'Place 2',
        heading: 'Pitch tent at R4C2',
        tents: freezeCells([
          [0, 0],
          [3, 1],
        ]),
        activeCell: Object.freeze({ row: 3, col: 1 }),
        highlightTree: Object.freeze({ row: 2, col: 1 }),
        focusCell: Object.freeze({ row: 3, col: 1 }),
        narration:
          'Row 3 needs zero tents and R2C2 was ruled out, so tree R3C2 pairs below with R4C2. Column 2 is now full.',
      }),
      Object.freeze({
        id: 'place-3',
        kind: 'place',
        label: 'Place 3',
        heading: 'Pitch tent at R4C4',
        tents: freezeCells([
          [0, 0],
          [3, 1],
          [3, 3],
        ]),
        activeCell: Object.freeze({ row: 3, col: 3 }),
        highlightTree: Object.freeze({ row: 3, col: 2 }),
        focusCell: Object.freeze({ row: 3, col: 3 }),
        narration:
          'Tree R4C3 can only pair right into R4C4 because R4C2 is taken and row 3 stays empty. Row 4 and column 4 are satisfied.',
      }),
      Object.freeze({
        id: 'complete',
        kind: 'complete',
        label: 'Solved',
        heading: 'Valid completion',
        tents: freezeCells([
          [0, 0],
          [3, 1],
          [3, 3],
          [1, 2],
        ]),
        activeCell: Object.freeze({ row: 1, col: 2 }),
        highlightTree: Object.freeze({ row: 1, col: 3 }),
        focusCell: Object.freeze({ row: 1, col: 2 }),
        narration:
          'Place the final tent at R2C3 beside tree R2C4. All four pairs are orthogonal, no tents touch, and every row and column count matches.',
      }),
    ]),
  });

  function inBounds(size, row, col) {
    return (
      Number.isInteger(row) &&
      Number.isInteger(col) &&
      row >= 0 &&
      row < size &&
      col >= 0 &&
      col < size
    );
  }

  function makeTreeSet(puzzle) {
    return new Set(puzzle.trees.map((t) => keyOf(t.row, t.col)));
  }

  function dedupeCells(cells) {
    const seen = new Set();
    const out = [];
    for (const raw of cells) {
      const c = normalizeCell(raw);
      const k = keyOf(c.row, c.col);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(c);
      }
    }
    return out;
  }

  function getOrthogonalNeighbors(size, row, col) {
    const out = [];
    for (const [dr, dc] of DIRS_ORTHO) {
      const nr = row + dr;
      const nc = col + dc;
      if (inBounds(size, nr, nc)) {
        out.push({ row: nr, col: nc });
      }
    }
    return out;
  }

  function getSurroundingCoords(size, row, col) {
    const out = [];
    for (const [dr, dc] of DIRS_ALL) {
      const nr = row + dr;
      const nc = col + dc;
      if (inBounds(size, nr, nc)) {
        out.push({ row: nr, col: nc, diagonal: dr !== 0 && dc !== 0 });
      }
    }
    return out;
  }

  function getAdjacentTrees(puzzle, row, col) {
    const treeSet = makeTreeSet(puzzle);
    return getOrthogonalNeighbors(puzzle.size, row, col).filter((n) =>
      treeSet.has(keyOf(n.row, n.col))
    );
  }

  function getRowColCounts(puzzle, tents) {
    const rows = new Array(puzzle.size).fill(0);
    const cols = new Array(puzzle.size).fill(0);
    for (const raw of tents) {
      const t = normalizeCell(raw);
      if (inBounds(puzzle.size, t.row, t.col)) {
        rows[t.row] += 1;
        cols[t.col] += 1;
      }
    }
    return { rows, cols };
  }

  function findAdjacentTentPairs(tents) {
    const list = dedupeCells(tents);
    const conflicts = [];
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        const dr = Math.abs(a.row - b.row);
        const dc = Math.abs(a.col - b.col);
        if (dr <= 1 && dc <= 1 && (dr !== 0 || dc !== 0)) {
          conflicts.push({
            a,
            b,
            diagonal: dr === 1 && dc === 1,
          });
        }
      }
    }
    return conflicts;
  }

  // Verifier-only bipartite matching (not a general puzzle solver):
  // finds the largest valid 1-to-1 orthogonal pairing between given trees and placed tents.
  function findTreeTentPairing(puzzle, tents) {
    const trees = puzzle.trees.map(normalizeCell);
    const tentList = dedupeCells(tents);

    const adj = tentList.map((tent) => {
      const edges = [];
      for (let ti = 0; ti < trees.length; ti += 1) {
        const tree = trees[ti];
        if (Math.abs(tent.row - tree.row) + Math.abs(tent.col - tree.col) === 1) {
          edges.push(ti);
        }
      }
      return edges;
    });

    const treeToTent = new Array(trees.length).fill(-1);

    function tryAugment(tentIdx, visited) {
      for (const treeIdx of adj[tentIdx]) {
        if (visited[treeIdx]) continue;
        visited[treeIdx] = true;
        if (
          treeToTent[treeIdx] === -1 ||
          tryAugment(treeToTent[treeIdx], visited)
        ) {
          treeToTent[treeIdx] = tentIdx;
          return true;
        }
      }
      return false;
    }

    let matchedCount = 0;
    for (let i = 0; i < tentList.length; i += 1) {
      const visited = new Array(trees.length).fill(false);
      if (tryAugment(i, visited)) {
        matchedCount += 1;
      }
    }

    const pairs = [];
    const matchedTentIndices = new Set();
    const matchedTreeIndices = new Set();
    for (let treeIdx = 0; treeIdx < treeToTent.length; treeIdx += 1) {
      const tentIdx = treeToTent[treeIdx];
      if (tentIdx !== -1) {
        matchedTreeIndices.add(treeIdx);
        matchedTentIndices.add(tentIdx);
        pairs.push({
          tree: trees[treeIdx],
          tent: tentList[tentIdx],
        });
      }
    }

    const unpairedTrees = trees.filter((_, i) => !matchedTreeIndices.has(i));
    const unpairedTents = tentList.filter((_, i) => !matchedTentIndices.has(i));

    return {
      pairs,
      matchedCount,
      allTentsPaired: unpairedTents.length === 0,
      allTreesPaired: unpairedTrees.length === 0,
      isPerfect:
        trees.length === tentList.length &&
        matchedCount === trees.length &&
        unpairedTrees.length === 0 &&
        unpairedTents.length === 0,
      unpairedTrees,
      unpairedTents,
    };
  }

  function validatePlacement(puzzle, currentTents, row, col) {
    const cell = { row, col };
    if (!inBounds(puzzle.size, row, col)) {
      return {
        valid: false,
        reasonCode: 'OUT_OF_BOUNDS',
        reason: `Cell ${labelOf(row, col)} is outside the ${puzzle.size}×${puzzle.size} grid.`,
        cell,
        conflicts: [],
        adjacentTrees: [],
      };
    }

    const treeSet = makeTreeSet(puzzle);
    if (treeSet.has(keyOf(row, col))) {
      return {
        valid: false,
        reasonCode: 'OCCUPIED_TREE',
        reason: `${labelOf(row, col)} already holds a tree. Tents go on empty ground beside a tree.`,
        cell,
        conflicts: [{ row, col }],
        adjacentTrees: [],
      };
    }

    const tents = dedupeCells(currentTents);
    if (tents.some((t) => sameCell(t, cell))) {
      return {
        valid: false,
        reasonCode: 'ALREADY_TENT',
        reason: `${labelOf(row, col)} already holds a tent.`,
        cell,
        conflicts: [{ row, col }],
        adjacentTrees: getAdjacentTrees(puzzle, row, col),
      };
    }

    const adjacentTrees = getAdjacentTrees(puzzle, row, col);
    if (adjacentTrees.length === 0) {
      return {
        valid: false,
        reasonCode: 'NO_ADJACENT_TREE',
        reason: `Rejected at ${labelOf(row, col)}: no orthogonally adjacent tree to pair with.`,
        cell,
        conflicts: [],
        adjacentTrees: [],
      };
    }

    const touching = [];
    for (const t of tents) {
      const dr = Math.abs(t.row - row);
      const dc = Math.abs(t.col - col);
      if (dr <= 1 && dc <= 1 && (dr !== 0 || dc !== 0)) {
        touching.push({ row: t.row, col: t.col, diagonal: dr === 1 && dc === 1 });
      }
    }
    if (touching.length > 0) {
      // Prioritize reporting orthogonal or diagonal clearly.
      const diag = touching.find((t) => t.diagonal);
      const ortho = touching.find((t) => !t.diagonal);
      if (ortho) {
        return {
          valid: false,
          reasonCode: 'ADJACENT_ORTHOGONAL',
          reason: `Rejected at ${labelOf(row, col)}: touches tent ${labelOf(ortho.row, ortho.col)} side-by-side.`,
          cell,
          conflicts: [{ row: ortho.row, col: ortho.col }],
          adjacentTrees,
        };
      }
      return {
        valid: false,
        reasonCode: 'ADJACENT_DIAGONAL',
        reason: `Rejected at ${labelOf(row, col)}: touches tent ${labelOf(diag.row, diag.col)} diagonally.`,
        cell,
        conflicts: [{ row: diag.row, col: diag.col }],
        adjacentTrees,
      };
    }

    const counts = getRowColCounts(puzzle, tents);
    if (counts.rows[row] >= puzzle.rowTargets[row]) {
      return {
        valid: false,
        reasonCode: 'ROW_FULL',
        reason: `Rejected at ${labelOf(row, col)}: row ${row + 1} already meets its target of ${puzzle.rowTargets[row]}.`,
        cell,
        conflicts: [],
        adjacentTrees,
        rowConflict: row,
      };
    }

    if (counts.cols[col] >= puzzle.colTargets[col]) {
      return {
        valid: false,
        reasonCode: 'COL_FULL',
        reason: `Rejected at ${labelOf(row, col)}: column ${col + 1} already meets its target of ${puzzle.colTargets[col]}.`,
        cell,
        conflicts: [],
        adjacentTrees,
        colConflict: col,
      };
    }

    const nextPairing = findTreeTentPairing(puzzle, [...tents, cell]);
    if (!nextPairing.allTentsPaired) {
      return {
        valid: false,
        reasonCode: 'UNPAIRABLE',
        reason: `Rejected at ${labelOf(row, col)}: every nearby tree must pair one-to-one with a single tent.`,
        cell,
        conflicts: adjacentTrees,
        adjacentTrees,
      };
    }

    const matchedPair = nextPairing.pairs.find((p) => sameCell(p.tent, cell));
    return {
      valid: true,
      reasonCode: 'VALID',
      reason: `Valid at ${labelOf(row, col)}: pairs with tree ${labelOf(matchedPair.tree.row, matchedPair.tree.col)}, keeps spacing clear, and fits row/column totals.`,
      cell,
      pairedTree: matchedPair.tree,
      conflicts: [],
      adjacentTrees,
    };
  }

  function evaluateBoard(puzzle, tents) {
    const cleanTents = dedupeCells(tents);
    const treeSet = makeTreeSet(puzzle);
    const allOnEmptyInBounds = cleanTents.every(
      (t) => inBounds(puzzle.size, t.row, t.col) && !treeSet.has(keyOf(t.row, t.col))
    );
    const counts = getRowColCounts(puzzle, cleanTents);
    const rowStatuses = puzzle.rowTargets.map((target, i) => ({
      index: i,
      count: counts.rows[i],
      target,
      status:
        counts.rows[i] === target
          ? 'exact'
          : counts.rows[i] > target
            ? 'over'
            : 'under',
    }));
    const colStatuses = puzzle.colTargets.map((target, i) => ({
      index: i,
      count: counts.cols[i],
      target,
      status:
        counts.cols[i] === target
          ? 'exact'
          : counts.cols[i] > target
            ? 'over'
            : 'under',
    }));
    const exactRows = rowStatuses.filter((r) => r.status === 'exact').length;
    const exactCols = colStatuses.filter((c) => c.status === 'exact').length;
    const overAny =
      rowStatuses.some((r) => r.status === 'over') ||
      colStatuses.some((c) => c.status === 'over');
    const allCountsExact =
      exactRows === puzzle.size && exactCols === puzzle.size;
    const adjacencyConflicts = findAdjacentTentPairs(cleanTents);
    const pairing = findTreeTentPairing(puzzle, cleanTents);
    const noAdjacency = adjacencyConflicts.length === 0;
    const isValidPartial =
      allOnEmptyInBounds && noAdjacency && !overAny && pairing.allTentsPaired;
    const isComplete =
      allOnEmptyInBounds && noAdjacency && allCountsExact && pairing.isPerfect;

    return {
      tents: cleanTents,
      counts,
      rowStatuses,
      colStatuses,
      exactRows,
      exactCols,
      overAny,
      allCountsExact,
      adjacencyConflicts,
      noAdjacency,
      pairing,
      allOnEmptyInBounds,
      isValidPartial,
      isComplete,
    };
  }

  function clampStepIndex(puzzle, stepIndex) {
    if (!Number.isFinite(stepIndex)) return 0;
    return Math.max(0, Math.min(puzzle.steps.length - 1, Math.trunc(stepIndex)));
  }

  function getStepState(puzzle, stepIndex) {
    const index = clampStepIndex(puzzle, stepIndex);
    const step = puzzle.steps[index];
    const evaluation = evaluateBoard(puzzle, step.tents);

    let candidateCheck = null;
    if (step.candidate) {
      candidateCheck = validatePlacement(
        puzzle,
        step.tents,
        step.candidate.row,
        step.candidate.col
      );
    }

    let rejectedCheck = null;
    if (step.rejected) {
      rejectedCheck = validatePlacement(
        puzzle,
        step.tents,
        step.rejected.row,
        step.rejected.col
      );
    }

    return {
      index,
      total: puzzle.steps.length,
      step,
      tents: evaluation.tents,
      evaluation,
      candidateCheck,
      rejectedCheck,
      canPrev: index > 0,
      canNext: index < puzzle.steps.length - 1,
      canReset: index > 0,
    };
  }

  function getNextStepIndex(puzzle, currentIndex) {
    return clampStepIndex(puzzle, currentIndex + 1);
  }

  function getPreviousStepIndex(puzzle, currentIndex) {
    return clampStepIndex(puzzle, currentIndex - 1);
  }

  function getResetStepIndex() {
    return 0;
  }

  return Object.freeze({
    ILLUSTRATIVE_PUZZLE,
    keyOf,
    labelOf,
    sameCell,
    inBounds,
    getOrthogonalNeighbors,
    getSurroundingCoords,
    getAdjacentTrees,
    getRowColCounts,
    findAdjacentTentPairs,
    findTreeTentPairing,
    validatePlacement,
    evaluateBoard,
    getStepState,
    getNextStepIndex,
    getPreviousStepIndex,
    getResetStepIndex,
  });
});
