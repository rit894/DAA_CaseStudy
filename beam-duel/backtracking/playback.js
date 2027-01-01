// Pure reversible Backtracking playback engine (Phase 5, Yash).
// Links tree node, 5x5 partial board, pseudocode line, call stack, and counters
// to the same event index. Explicitly keeps board restoration (BACKTRACK)
// separate from a recursive call ending (EXIT_NODE).

import { CELL_COUNT } from '../engine/index.js'
import { BACKTRACKING_EVENT, eventProblems } from '../shared/contracts.js'

export const CELL_STATE = Object.freeze({
  UNKNOWN: 'UNKNOWN',
  BALL: 'BALL',
  EMPTY: 'EMPTY'
})

export const BACKTRACKING_PSEUDOCODE = Object.freeze([
  'BACKTRACK(index, placed, board)',
  '  record ENTER_NODE',
  '  remaining ← 25 − index',
  '  if placed > 3: prune, too many balls',
  '  if placed + remaining < 3: prune, too few squares',
  '  for each clue:',
  '    result ← simulatePartial(board, clue.port)',
  '    if result is known and ≠ clue: prune',
  '  if index = 25:',
  '    if placed = 3 and all clues match: save board',
  '    return',
  '  board[index] ← BALL',
  '  BACKTRACK(index + 1, placed + 1, board)',
  '  board[index] ← UNKNOWN',
  '  board[index] ← EMPTY',
  '  BACKTRACK(index + 1, placed, board)',
  '  board[index] ← UNKNOWN',
  '  record EXIT_NODE'
])

export const PRUNE_TYPES = new Set([
  BACKTRACKING_EVENT.PRUNE_TOO_MANY,
  BACKTRACKING_EVENT.PRUNE_INSUFFICIENT,
  BACKTRACKING_EVENT.PRUNE_CONTRADICTION
])

function createInitialCounters() {
  return {
    recursiveCalls: 0,
    visitedNodes: 0,
    ballDecisions: 0,
    emptyDecisions: 0,
    prunedTooMany: 0,
    prunedInsufficient: 0,
    prunedContradiction: 0,
    validCandidates: 0,
    // Kept strictly separate per Phase 5 specification:
    backtracks: 0,        // board cell restored to UNKNOWN (BACKTRACK event)
    recursiveReturns: 0,  // recursive call frame ended (EXIT_NODE event)
    clueChecks: 0,
    maxDepth: 0
  }
}

function countBoard(board) {
  let balls = 0
  let empties = 0
  let unknowns = 0
  for (let i = 0; i < board.length; i++) {
    if (board[i] === CELL_STATE.BALL) balls += 1
    else if (board[i] === CELL_STATE.EMPTY) empties += 1
    else unknowns += 1
  }
  return { balls, empties, unknowns }
}

function parseCellDeltaKey(key) {
  if (!key.startsWith('cell:')) return null
  const idx = Number(key.slice(5))
  return Number.isInteger(idx) && idx >= 0 && idx < CELL_COUNT ? idx : null
}

/**
 * Validates a backtracking trace for contract compliance, balanced ENTER/EXIT,
 * and reversible stateDelta consistency.
 */
export function validateBacktrackingTrace(events) {
  const problems = []
  const seenNodes = new Set()
  const stack = []
  const board = new Array(CELL_COUNT).fill(CELL_STATE.UNKNOWN)

  for (let i = 0; i < events.length; i++) {
    const ev = events[i]
    for (const p of eventProblems(ev)) {
      problems.push(`event ${i}: ${p}`)
    }
    if (ev.eventId !== i) {
      problems.push(`event ${i}: expected eventId ${i}, got ${ev.eventId}`)
    }
    if (ev.parentId !== null && ev.parentId !== undefined && !seenNodes.has(ev.parentId)) {
      problems.push(`event ${i}: parentId ${ev.parentId} not seen before node ${ev.nodeId}`)
    }
    seenNodes.add(ev.nodeId)

    if (ev.stateDelta) {
      for (const [key, change] of Object.entries(ev.stateDelta)) {
        const cellIdx = parseCellDeltaKey(key)
        if (cellIdx === null) continue
        if (!change || typeof change !== 'object' || !('from' in change) || !('to' in change)) {
          problems.push(`event ${i}: stateDelta[${key}] must have { from, to }`)
          continue
        }
        if (board[cellIdx] !== change.from) {
          problems.push(`event ${i}: stateDelta[${key}] expected from=${board[cellIdx]}, got ${change.from}`)
        }
        board[cellIdx] = change.to
      }
    }

    if (ev.eventType === BACKTRACKING_EVENT.ENTER_NODE) {
      stack.push(ev.nodeId)
    } else if (ev.eventType === BACKTRACKING_EVENT.EXIT_NODE) {
      const top = stack.pop()
      if (top !== ev.nodeId) {
        problems.push(`event ${i}: EXIT_NODE ${ev.nodeId} did not match ENTER_NODE ${top}`)
      }
    }
  }

  if (stack.length !== 0) {
    problems.push(`unbalanced ENTER_NODE/EXIT_NODE: ${stack.length} open frame(s) remaining`)
  }
  return problems
}

/**
 * Applies a single event's stateDelta forward or backward onto board.
 */
function applyDelta(board, stateDelta, direction) {
  const changedCells = []
  if (!stateDelta) return changedCells
  for (const [key, change] of Object.entries(stateDelta)) {
    const idx = parseCellDeltaKey(key)
    if (idx === null || !change) continue
    board[idx] = direction === 'forward' ? change.to : change.from
    changedCells.push(idx)
  }
  return changedCells
}

function applyCounters(counters, ev, sign) {
  const t = ev.eventType
  if (t === BACKTRACKING_EVENT.ENTER_NODE) {
    counters.recursiveCalls += sign
    counters.visitedNodes += sign
  } else if (t === BACKTRACKING_EVENT.PLACE_BALL) {
    counters.ballDecisions += sign
  } else if (t === BACKTRACKING_EVENT.PLACE_EMPTY) {
    counters.emptyDecisions += sign
  } else if (t === BACKTRACKING_EVENT.PRUNE_TOO_MANY) {
    counters.prunedTooMany += sign
  } else if (t === BACKTRACKING_EVENT.PRUNE_INSUFFICIENT) {
    counters.prunedInsufficient += sign
  } else if (t === BACKTRACKING_EVENT.PRUNE_CONTRADICTION) {
    counters.prunedContradiction += sign
  } else if (t === BACKTRACKING_EVENT.VALID_SOLUTION) {
    counters.validCandidates += sign
  } else if (t === BACKTRACKING_EVENT.BACKTRACK) {
    counters.backtracks += sign
  } else if (t === BACKTRACKING_EVENT.EXIT_NODE) {
    counters.recursiveReturns += sign
  } else if (t === BACKTRACKING_EVENT.CHECK_CLUE) {
    counters.clueChecks += sign
  }
}

/**
 * Creates a deterministic, reversible playback controller for a backtracking trace.
 */
export function createBacktrackingPlayer(events, clues = []) {
  const list = Array.isArray(events) ? events : []
  const jumps = {
    prunes: [],
    solutions: [],
    returns: [],    // EXIT_NODE (recursive call ending)
    backtracks: []  // BACKTRACK (board restoration)
  }

  // Precompute maxDepth progression and jump indices.
  const maxDepthAt = new Array(list.length)
  let runningMaxDepth = 0
  for (let i = 0; i < list.length; i++) {
    const ev = list[i]
    if ((ev.depth ?? 0) > runningMaxDepth) runningMaxDepth = ev.depth
    maxDepthAt[i] = runningMaxDepth
    if (PRUNE_TYPES.has(ev.eventType)) jumps.prunes.push(i)
    else if (ev.eventType === BACKTRACKING_EVENT.VALID_SOLUTION) jumps.solutions.push(i)
    else if (ev.eventType === BACKTRACKING_EVENT.EXIT_NODE) jumps.returns.push(i)
    else if (ev.eventType === BACKTRACKING_EVENT.BACKTRACK) jumps.backtracks.push(i)
  }

  let index = -1
  const board = new Array(CELL_COUNT).fill(CELL_STATE.UNKNOWN)
  const callStack = []
  const counters = createInitialCounters()
  let lastChangedCells = []

  function applyForward(ev) {
    lastChangedCells = applyDelta(board, ev.stateDelta, 'forward')
    applyCounters(counters, ev, 1)
    if (ev.eventType === BACKTRACKING_EVENT.ENTER_NODE) {
      callStack.push({ nodeId: ev.nodeId, depth: ev.depth ?? 0, decision: ev.decision ?? null, coordinate: ev.coordinate ?? null })
    } else if (ev.eventType === BACKTRACKING_EVENT.EXIT_NODE) {
      callStack.pop()
    }
    counters.maxDepth = maxDepthAt[index] ?? 0
  }

  function applyBackward(ev, prevIndex) {
    applyDelta(board, ev.stateDelta, 'backward')
    applyCounters(counters, ev, -1)
    if (ev.eventType === BACKTRACKING_EVENT.ENTER_NODE) {
      callStack.pop()
    } else if (ev.eventType === BACKTRACKING_EVENT.EXIT_NODE) {
      // Restore the exact frame that ENTER_NODE pushed earlier for this nodeId.
      let enterEv = null
      for (let j = index - 1; j >= 0; j--) {
        if (list[j].eventType === BACKTRACKING_EVENT.ENTER_NODE && list[j].nodeId === ev.nodeId) {
          enterEv = list[j]
          break
        }
      }
      callStack.push({
        nodeId: ev.nodeId,
        depth: enterEv?.depth ?? ev.depth ?? 0,
        decision: enterEv?.decision ?? null,
        coordinate: enterEv?.coordinate ?? null
      })
    }
    counters.maxDepth = prevIndex >= 0 ? maxDepthAt[prevIndex] : 0
    lastChangedCells = prevIndex >= 0 && list[prevIndex].stateDelta
      ? Object.keys(list[prevIndex].stateDelta).map(parseCellDeltaKey).filter(c => c !== null)
      : []
  }

  function snapshot() {
    const ev = index >= 0 ? list[index] : null
    const counts = countBoard(board)
    return {
      index,
      total: list.length,
      event: ev,
      board: [...board],
      boardCounts: counts,
      lastChangedCells: [...lastChangedCells],
      callStack: callStack.map(frame => ({ ...frame })),
      counters: { ...counters },
      clues: [...clues],
      pseudocodeLine: ev?.pseudocodeLine ?? null,
      kindBadge: !ev
        ? 'IDLE'
        : ev.eventType === BACKTRACKING_EVENT.BACKTRACK
          ? 'BOARD_RESTORE'
          : ev.eventType === BACKTRACKING_EVENT.EXIT_NODE
            ? 'CALL_RETURN'
            : PRUNE_TYPES.has(ev.eventType)
              ? 'PRUNED'
              : ev.eventType === BACKTRACKING_EVENT.VALID_SOLUTION
                ? 'SOLUTION'
                : 'STEP'
    }
  }

  function stepForward() {
    if (index >= list.length - 1) return snapshot()
    index += 1
    applyForward(list[index])
    return snapshot()
  }

  function stepBackward() {
    if (index < 0) return snapshot()
    const current = list[index]
    const prevIndex = index - 1
    applyBackward(current, prevIndex)
    index = prevIndex
    return snapshot()
  }

  function seekTo(targetIndex) {
    const clamped = Math.max(-1, Math.min(list.length - 1, targetIndex))
    while (index < clamped) stepForward()
    while (index > clamped) stepBackward()
    return snapshot()
  }

  function reset() {
    return seekTo(-1)
  }

  function jumpNext(category) {
    const targets = jumps[category] || []
    const next = targets.find(i => i > index)
    if (next === undefined) return snapshot()
    return seekTo(next)
  }

  function jumpPrev(category) {
    const targets = jumps[category] || []
    const prev = [...targets].reverse().find(i => i < index)
    if (prev === undefined) return snapshot()
    return seekTo(prev)
  }

  return {
    jumps,
    snapshot,
    stepForward,
    stepBackward,
    seekTo,
    reset,
    jumpNext,
    jumpPrev
  }
}
