import {
  BALL_COUNT, CELL_COUNT, BeamLoopError, cellIndex, cellLabel, createBoard, isInside,
  makeClue, portAt, portEntry, reverse, turnLeft, turnRight
} from '../engine/index.js'
import { ALGORITHM } from '../shared/contracts.js'

// Only return a key when every cell needed to justify it is known.
// Outside cells are empty. Unassigned inside cells are never assumed empty.
export function simulatePartial(cells, port) {
  const read = (r, c) => isInside(r, c) ? cells[cellIndex(r, c)] : 'EMPTY'
  let { row, col, dir } = portEntry(port)
  let entering = true
  const seen = new Set()
  for (;;) {
    const key = [row, col, ...dir].join(',')
    if (seen.has(key)) throw new BeamLoopError('Repeated partial beam state ' + key)
    seen.add(key)
    const r = row + dir[0], c = col + dir[1]
    const ahead = read(r, c)
    if (ahead === 'BALL') return 'HIT'
    if (ahead !== 'EMPTY') return 'UNRESOLVED'
    const left = read(r - dir[1], c + dir[0])
    const right = read(r + dir[1], c - dir[0])
    if (entering && (left === 'BALL' || right === 'BALL')) return 'REFLECTION'
    if (left === 'UNKNOWN' || right === 'UNKNOWN') return 'UNRESOLVED'
    if (left === 'BALL' || right === 'BALL') {
      dir = left === right ? reverse(dir) : left === 'BALL' ? turnRight(dir) : turnLeft(dir)
      continue
    }
    if (!isInside(r, c)) {
      const exit = portAt(r, c)
      return exit === port ? 'REFLECTION' : 'EXIT:' + exit
    }
    row = r
    col = c
    entering = false
  }
}

export function solveBacktracking(clues, { onEvent, onProgress } = {}) {
  const start = performance.now()
  const observations = clues.map(({ port, outcome }) => makeClue(port, outcome))
  const cells = Array(CELL_COUNT).fill('UNKNOWN')
  const balls = []
  const candidates = []
  const s = {
    recursiveCalls: 0, visitedNodes: 0, ballDecisions: 0, emptyDecisions: 0,
    prunedTooMany: 0, prunedInsufficient: 0, prunedContradiction: 0, backtracks: 0,
    completedArrangements: 0, validCandidates: 0, maxDepth: 0, beamSimulations: 0
  }
  let eventId = 0

  function visit(depth, parentId, decision) {
    const nodeId = s.recursiveCalls++
    s.visitedNodes++
    s.maxDepth = Math.max(depth, s.maxDepth)
    const remaining = CELL_COUNT - depth
    const emit = onEvent && ((eventType, pseudocodeLine, explanation, extra) =>
      onEvent({ algorithm: ALGORITHM.BACKTRACKING, eventId: eventId++, nodeId, parentId,
        depth, eventType, pseudocodeLine, explanation, ...extra }))
    emit?.('ENTER_NODE', 2, `${balls.length} balls placed, ${remaining} cells undecided.`,
      depth ? { decision, coordinate: depth - 1 } : {})
    try {
      if (s.visitedNodes % 2000 === 0) onProgress?.({ ...s })
      if (balls.length > BALL_COUNT) {
        s.prunedTooMany++
        const reason = `${balls.length} balls exceed the limit of ${BALL_COUNT}.`
        emit?.('PRUNE_TOO_MANY', 4, reason, { pruningReason: reason })
        return
      }
      if (balls.length + remaining < BALL_COUNT) {
        s.prunedInsufficient++
        const reason = `Only ${balls.length + remaining} balls are possible. We need ${BALL_COUNT}.`
        emit?.('PRUNE_INSUFFICIENT', 5, reason, { pruningReason: reason })
        return
      }
      if (!remaining) s.completedArrangements++
      for (const { port, outcome } of observations) {
        s.beamSimulations++
        emit?.('CHECK_CLUE', 6, `Check ${port} against ${outcome}.`, { port, outcome })
        const actual = simulatePartial(cells, port)
        if (actual === 'UNRESOLVED') {
          if (!remaining) throw new Error('Unresolved beam on a complete board')
          emit?.('CLUE_UNRESOLVED', 7, `${port} depends on an undecided cell.`, { port })
        } else if (actual !== outcome) {
          s.prunedContradiction++
          const reason = `${port} must give ${actual}. The observed result is ${outcome}.`
          emit?.('CLUE_CONTRADICTION', 7, reason, { port, outcome: actual })
          emit?.('PRUNE_CONTRADICTION', 8, reason, { port, outcome: actual, pruningReason: reason })
          return
        } else {
          emit?.('CLUE_MATCH', 7, `${port} matches ${actual}.`, { port, outcome })
        }
      }
      if (!remaining) {
        candidates.push(createBoard(balls))
        s.validCandidates++
        emit?.('VALID_SOLUTION', 10, `Arrangement ${s.validCandidates} satisfies every clue.`,
          { candidateCount: s.validCandidates })
        return
      }
      for (const value of ['BALL', 'EMPTY']) {
        const place = value === 'BALL'
        if (place) {
          s.ballDecisions++
          balls.push(depth)
        } else s.emptyDecisions++
        cells[depth] = value
        const key = 'cell:' + depth
        emit?.(place ? 'PLACE_BALL' : 'PLACE_EMPTY', place ? 12 : 15,
          `Try ${value} at ${cellLabel(depth)}.`, { stateDelta: [{ key, from: 'UNKNOWN', to: value }] })
        emit?.('RECURSIVE_CALL', place ? 13 : 16, `Recurse to decide the remaining ${remaining - 1} cells.`)
        visit(depth + 1, nodeId, value)
        cells[depth] = 'UNKNOWN'
        if (place) balls.pop()
        s.backtracks++
        emit?.('BACKTRACK', place ? 14 : 17, `Undo ${value} at ${cellLabel(depth)}.`,
          { stateDelta: [{ key, from: value, to: 'UNKNOWN' }] })
      }
    } finally {
      emit?.('EXIT_NODE', 18, `Leave node ${nodeId}.`)
    }
  }

  visit(0, null)
  onEvent?.({ algorithm: ALGORITHM.BACKTRACKING, eventId, nodeId: 0, parentId: null,
    eventType: 'SEARCH_COMPLETE', pseudocodeLine: 18, candidateCount: candidates.length,
    explanation: `Search complete. Found ${candidates.length} arrangements.` })
  s.computeMs = performance.now() - start
  return { candidates, statistics: s, complete: true }
}
