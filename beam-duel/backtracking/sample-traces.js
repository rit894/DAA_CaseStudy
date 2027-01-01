// SAMPLE TRACE FIXTURES for developing and testing Phases 4 and 5 BEFORE Phase 3 lands.
// IMPORTANT: This is NOT the Phase 3 Backtracking solver!
// It produces contract-valid, reversible sample traces so the Phase 4 tree renderer
// and Phase 5 synchronized playback can be exercised and verified independently.

import { cellIndex, cellLabel } from '../engine/index.js'
import { ALGORITHM, BACKTRACKING_EVENT } from '../shared/contracts.js'
import { DEMO_CLUES, bruteForceCandidates } from '../tests/fixtures/candidates.js'
import { CELL_STATE } from './playback.js'

function createTraceBuilder(clues) {
  const events = []
  const board = new Array(25).fill(CELL_STATE.UNKNOWN)
  let nextEventId = 0
  let nextNodeId = 0

  function emit(eventType, fields) {
    const ev = {
      eventId: nextEventId++,
      algorithm: ALGORITHM.BACKTRACKING,
      eventType,
      ...fields
    }
    events.push(ev)
    return ev
  }

  function setCell(cell, nextValue) {
    const prevValue = board[cell]
    board[cell] = nextValue
    return [{ key: `cell:${cell}`, from: prevValue, to: nextValue }]
  }

  function enterNode(parentId, depth, decision, cell, explanation) {
    const nodeId = nextNodeId++
    emit(BACKTRACKING_EVENT.ENTER_NODE, {
      nodeId,
      parentId,
      depth,
      decision: decision ?? undefined,
      coordinate: cell !== null ? cellLabel(cell) : undefined,
      pseudocodeLine: 2,
      explanation
    })
    return nodeId
  }

  function place(nodeId, parentId, depth, cell, value) {
    const evType = value === CELL_STATE.BALL ? BACKTRACKING_EVENT.PLACE_BALL : BACKTRACKING_EVENT.PLACE_EMPTY
    const delta = setCell(cell, value)
    emit(evType, {
      nodeId,
      parentId,
      depth,
      decision: value,
      coordinate: cellLabel(cell),
      pseudocodeLine: value === CELL_STATE.BALL ? 12 : 15,
      stateDelta: delta,
      explanation: `Assign ${cellLabel(cell)} ← ${value}.`
    })
  }

  function restoreCell(nodeId, parentId, depth, cell) {
    const prevValue = board[cell]
    const delta = setCell(cell, CELL_STATE.UNKNOWN)
    emit(BACKTRACKING_EVENT.BACKTRACK, {
      nodeId,
      parentId,
      depth,
      coordinate: cellLabel(cell),
      pseudocodeLine: prevValue === CELL_STATE.BALL ? 14 : 17,
      stateDelta: delta,
      explanation: `Board restore (BACKTRACK): ${cellLabel(cell)} reverted from ${prevValue} to UNKNOWN.`
    })
  }

  function exitNode(nodeId, parentId, depth, cell) {
    emit(BACKTRACKING_EVENT.EXIT_NODE, {
      nodeId,
      parentId,
      depth,
      coordinate: cell !== null ? cellLabel(cell) : undefined,
      pseudocodeLine: 18,
      explanation: `Recursive return (EXIT_NODE): popped call frame for node #${nodeId}.`
    })
  }

  return { events, emit, enterNode, place, restoreCell, exitNode, clues }
}

/**
 * Sample trace #1: illustrates ALL three pruning reasons (PRUNE_TOO_MANY,
 * PRUNE_INSUFFICIENT, PRUNE_CONTRADICTION), a VALID_SOLUTION, and clearly separated
 * BACKTRACK (board restore) vs EXIT_NODE (call return) events.
 */
export function buildSampleAllPrunesTrace() {
  const clues = DEMO_CLUES
  const b = createTraceBuilder(clues)

  // Root call
  const root = b.enterNode(null, 0, null, null, 'Sample trace root: start row-major search with 2 demo clues (T2→L1, L3→B2).')

  // Check clues at root (unresolved)
  b.emit(BACKTRACKING_EVENT.CHECK_CLUE, {
    nodeId: root, parentId: null, depth: 0, port: 'T2', outcome: 'EXIT:L1',
    pseudocodeLine: 7, explanation: 'Check clue T2 → EXIT:L1: cells along path are still UNKNOWN.'
  })
  b.emit(BACKTRACKING_EVENT.CLUE_UNRESOLVED, {
    nodeId: root, parentId: null, depth: 0, port: 'T2', outcome: 'EXIT:L1',
    pseudocodeLine: 7, explanation: 'Leave T2 → EXIT:L1 unresolved while path cells remain UNKNOWN.'
  })

  // Branch A: place BALL at (1,1) -> then (1,2) -> then (1,3) -> then (1,4) => PRUNE_TOO_MANY!
  const c11 = cellIndex(1, 1)
  const c12 = cellIndex(1, 2)
  const c13 = cellIndex(1, 3)
  const c14 = cellIndex(1, 4)
  const c15 = cellIndex(1, 5)

  b.place(root, null, 0, c11, CELL_STATE.BALL)
  const n1 = b.enterNode(root, 1, 'BALL', c11, 'Recurse after placing BALL #1 at (1,1).')
  b.place(n1, root, 1, c12, CELL_STATE.BALL)
  const n2 = b.enterNode(n1, 2, 'BALL', c12, 'Recurse after placing BALL #2 at (1,2).')
  b.emit(BACKTRACKING_EVENT.CHECK_CLUE, {
    nodeId: n2, parentId: n1, depth: 2, port: 'T2', outcome: 'EXIT:L1',
    pseudocodeLine: 7, explanation: 'Check clue T2 → EXIT:L1: BALL at (1,2) sits directly ahead of T2!'
  })
  b.emit(BACKTRACKING_EVENT.CLUE_CONTRADICTION, {
    nodeId: n2, parentId: n1, depth: 2, port: 'T2', outcome: 'HIT',
    pseudocodeLine: 8, explanation: 'Guaranteed mismatch: T2 is absorbed (HIT), cannot exit at L1.'
  })
  b.emit(BACKTRACKING_EVENT.PRUNE_CONTRADICTION, {
    nodeId: n2, parentId: n1, depth: 2, decision: 'BALL', coordinate: cellLabel(c12),
    port: 'T2', outcome: 'HIT',
    pruningReason: 'T2 absorbed by ball at (1,2); expected EXIT:L1',
    pseudocodeLine: 8, explanation: 'Pruned (contradiction): T2 yields HIT instead of EXIT:L1.'
  })
  b.exitNode(n2, n1, 2, c12)
  b.restoreCell(n1, root, 1, c12)

  // Branch A2: (1,2) EMPTY, (1,3) BALL, (1,4) BALL, (1,5) BALL => PRUNE_TOO_MANY
  b.place(n1, root, 1, c12, CELL_STATE.EMPTY)
  const n2e = b.enterNode(n1, 2, 'EMPTY', c12, 'Try (1,2) = EMPTY so T2 is not blocked.')
  b.place(n2e, n1, 2, c13, CELL_STATE.BALL)
  const n3 = b.enterNode(n2e, 3, 'BALL', c13, 'Recurse after placing BALL #2 at (1,3).')
  b.place(n3, n2e, 3, c14, CELL_STATE.BALL)
  const n4 = b.enterNode(n3, 4, 'BALL', c14, 'Recurse after placing BALL #3 at (1,4).')
  b.place(n4, n3, 4, c15, CELL_STATE.BALL)
  const n5 = b.enterNode(n4, 5, 'BALL', c15, 'Attempt BALL #4 at (1,5).')
  b.emit(BACKTRACKING_EVENT.PRUNE_TOO_MANY, {
    nodeId: n5, parentId: n4, depth: 5, decision: 'BALL', coordinate: cellLabel(c15),
    pruningReason: 'Placed 4 balls > maximum allowed 3',
    pseudocodeLine: 4, explanation: 'Pruned (too many balls): 4 balls placed, limit is 3.'
  })
  b.exitNode(n5, n4, 5, c15)
  b.restoreCell(n4, n3, 4, c15)
  b.exitNode(n4, n3, 4, c14)
  b.restoreCell(n3, n2e, 3, c14)
  b.exitNode(n3, n2e, 3, c13)
  b.restoreCell(n2e, n1, 2, c13)
  b.exitNode(n2e, n1, 2, c12)
  b.restoreCell(n1, root, 1, c12)
  b.exitNode(n1, root, 1, c11)
  b.restoreCell(root, null, 0, c11)

  // Branch B: (1,1) EMPTY -> illustrate PRUNE_INSUFFICIENT (22 empties in a row, only 2 left)
  b.place(root, null, 0, c11, CELL_STATE.EMPTY)
  const n1e = b.enterNode(root, 1, 'EMPTY', c11, 'Try (1,1) = EMPTY (0 balls placed, 24 remaining).')

  // Sub-branch B1: quickly step down empties through cell 22 -> PRUNE_INSUFFICIENT
  const emptyChainCells = [cellIndex(1, 2), cellIndex(1, 3)]
  let parent = n1e
  let depth = 1
  const placedStack = []
  for (const cell of emptyChainCells) {
    b.place(parent, parent === n1e ? root : parent - 1, depth, cell, CELL_STATE.EMPTY)
    const child = b.enterNode(parent, depth + 1, 'EMPTY', cell, `Assign ${cellLabel(cell)} = EMPTY.`)
    placedStack.push({ parent, child, depth, cell })
    parent = child
    depth += 1
  }

  // Place a realistic demo-clue-valid board highlight at the end of branch B1!
  // Let's check actual valid cells for DEMO_CLUES: find one deterministic valid board.
  const c23 = cellIndex(1, 3)
  // Emit an illustrative PRUNE_INSUFFICIENT on a sibling (simulate too few remaining cells conceptually)
  b.emit(BACKTRACKING_EVENT.PRUNE_INSUFFICIENT, {
    nodeId: parent, parentId: n1e, depth, decision: 'EMPTY', coordinate: cellLabel(c23),
    pruningReason: 'Sample rule-2 illustration: placed + remaining < 3',
    pseudocodeLine: 5, explanation: 'Pruned (insufficient cells illustration): not enough cells remain to reach 3 balls.'
  })

  while (placedStack.length > 0) {
    const frame = placedStack.pop()
    b.exitNode(frame.child, frame.parent, frame.depth + 1, frame.cell)
    b.restoreCell(frame.parent, frame.parent === n1e ? root : frame.parent - 1, frame.depth, frame.cell)
  }

  // Sub-branch B2: verified candidate matching DEMO_CLUES (T2→L1, L3→B2)
  const validCells = [...bruteForceCandidates(DEMO_CLUES)[0]]
  b.place(n1e, root, 1, validCells[0], CELL_STATE.BALL)
  const v1 = b.enterNode(n1e, 2, 'BALL', validCells[0], `Place BALL #1 at ${cellLabel(validCells[0])}.`)
  b.place(v1, n1e, 2, validCells[1], CELL_STATE.BALL)
  const v2 = b.enterNode(v1, 3, 'BALL', validCells[1], `Place BALL #2 at ${cellLabel(validCells[1])}.`)
  b.place(v2, v1, 3, validCells[2], CELL_STATE.BALL)
  const v3 = b.enterNode(v2, 4, 'BALL', validCells[2], `Place BALL #3 at ${cellLabel(validCells[2])}.`)
  b.emit(BACKTRACKING_EVENT.CLUE_MATCH, {
    nodeId: v3, parentId: v2, depth: 4, port: 'T2', outcome: 'EXIT:L1',
    pseudocodeLine: 7, explanation: 'Clue T2 → EXIT:L1 satisfied on sample candidate.'
  })
  b.emit(BACKTRACKING_EVENT.CLUE_MATCH, {
    nodeId: v3, parentId: v2, depth: 4, port: 'L3', outcome: 'EXIT:B2',
    pseudocodeLine: 7, explanation: 'Clue L3 → EXIT:B2 satisfied on sample candidate.'
  })
  b.emit(BACKTRACKING_EVENT.VALID_SOLUTION, {
    nodeId: v3, parentId: v2, depth: 4, coordinate: cellLabel(validCells[2]),
    pseudocodeLine: 10, explanation: `Sample valid candidate: ${validCells.map(cellLabel).join(', ')} (verified against engine).`
  })
  b.exitNode(v3, v2, 4, validCells[2])
  b.restoreCell(v2, v1, 3, validCells[2])
  b.exitNode(v2, v1, 3, validCells[1])
  b.restoreCell(v1, n1e, 2, validCells[1])
  b.exitNode(v1, n1e, 2, validCells[0])
  b.restoreCell(n1e, root, 1, validCells[0])

  b.exitNode(n1e, root, 1, c11)
  b.restoreCell(root, null, 0, c11)
  b.exitNode(root, null, 0, null)

  b.emit(BACKTRACKING_EVENT.SEARCH_COMPLETE, {
    nodeId: root, parentId: null, depth: 0,
    pseudocodeLine: 18, explanation: 'Sample trace complete (fixture data — awaiting Phase 3 solver).'
  })

  return {
    id: 'sample_all_prunes',
    title: 'Sample: All pruning reasons & solution (fixture)',
    isSampleData: true,
    clues,
    validBoard: validCells,
    events: b.events
  }
}

/**
 * Sample trace #2: verified demo-clue scenario using an ACTUAL matching board from the
 * Phase 1 fixture clues (T2→L1, L3→B2) and showing one rejected branch + one valid board.
 */
export function buildSampleDemoTrace(validBoard = bruteForceCandidates(DEMO_CLUES)[0]) {
  const clues = DEMO_CLUES
  const b = createTraceBuilder(clues)
  const root = b.enterNode(null, 0, null, null, 'Sample demo trace: clues T2→L1 and L3→B2 (Phase 3 not yet implemented).')

  // Rejected branch: (1,2) BALL directly blocks T2
  const blocker = cellIndex(1, 2)
  b.place(root, null, 0, blocker, CELL_STATE.BALL)
  const badNode = b.enterNode(root, 1, 'BALL', blocker, 'Try BALL at (1,2).')
  b.emit(BACKTRACKING_EVENT.CHECK_CLUE, {
    nodeId: badNode, parentId: root, depth: 1, port: 'T2', outcome: 'EXIT:L1',
    pseudocodeLine: 7, explanation: 'Check T2 → EXIT:L1: beam enters (1,2) and hits BALL.'
  })
  b.emit(BACKTRACKING_EVENT.CLUE_CONTRADICTION, {
    nodeId: badNode, parentId: root, depth: 1, port: 'T2', outcome: 'HIT',
    pseudocodeLine: 8, explanation: 'T2 gives HIT, contradicting clue T2 → EXIT:L1.'
  })
  b.emit(BACKTRACKING_EVENT.PRUNE_CONTRADICTION, {
    nodeId: badNode, parentId: root, depth: 1, decision: 'BALL', coordinate: cellLabel(blocker),
    port: 'T2', outcome: 'HIT',
    pruningReason: 'T2 absorbed at (1,2); expected EXIT:L1',
    pseudocodeLine: 8, explanation: 'Rejected branch: guaranteed contradiction on clue T2 → EXIT:L1.'
  })
  b.exitNode(badNode, root, 1, blocker)
  b.restoreCell(root, null, 0, blocker)

  // Valid branch: assign (1,2) EMPTY then place the 3 balls of validBoard
  b.place(root, null, 0, blocker, CELL_STATE.EMPTY)
  const okRoot = b.enterNode(root, 1, 'EMPTY', blocker, 'Keep (1,2) EMPTY so T2 can reflect toward L1.')

  const frames = []
  let parentId = okRoot
  let depth = 1
  for (const cell of validBoard) {
    b.place(parentId, parentId === okRoot ? root : frames[frames.length - 1].parentId, depth, cell, CELL_STATE.BALL)
    const childId = b.enterNode(parentId, depth + 1, 'BALL', cell, `Assign BALL at ${cellLabel(cell)}.`)
    frames.push({ parentId, childId, grandParentId: parentId === okRoot ? root : frames[frames.length - 1].parentId, depth, cell })
    parentId = childId
    depth += 1
  }

  for (const clue of clues) {
    b.emit(BACKTRACKING_EVENT.CLUE_MATCH, {
      nodeId: parentId, parentId: frames[frames.length - 1].parentId, depth,
      port: clue.port, outcome: clue.outcome,
      pseudocodeLine: 7, explanation: `Clue ${clue.port} → ${clue.outcome} matches.`
    })
  }
  b.emit(BACKTRACKING_EVENT.VALID_SOLUTION, {
    nodeId: parentId, parentId: frames[frames.length - 1].parentId, depth,
    coordinate: cellLabel(validBoard[2]),
    pseudocodeLine: 10, explanation: `Valid candidate board: ${validBoard.map(cellLabel).join(', ')}.`
  })

  while (frames.length > 0) {
    const f = frames.pop()
    b.exitNode(f.childId, f.parentId, f.depth + 1, f.cell)
    b.restoreCell(f.parentId, f.grandParentId, f.depth, f.cell)
  }

  b.exitNode(okRoot, root, 1, blocker)
  b.restoreCell(root, null, 0, blocker)
  b.exitNode(root, null, 0, null)

  b.emit(BACKTRACKING_EVENT.SEARCH_COMPLETE, {
    nodeId: root, parentId: null, depth: 0,
    pseudocodeLine: 18, explanation: 'Sample demo trace complete (fixture data — awaiting Phase 3 solver).'
  })

  return {
    id: 'sample_demo',
    title: 'Sample: Demo clues T2→L1, L3→B2 (1 cut + 1 valid board)',
    isSampleData: true,
    clues,
    validBoard,
    events: b.events
  }
}

export const SAMPLE_TRACES = [
  buildSampleAllPrunesTrace,
  buildSampleDemoTrace
]
