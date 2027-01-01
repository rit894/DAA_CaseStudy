import assert from 'node:assert/strict'
import test from 'node:test'
import { allBoards, matchesClues } from '../engine/index.js'
import { BACKTRACKING_EVENT } from '../shared/contracts.js'
import { DEMO_CLUES } from './fixtures/candidates.js'
import {
  CELL_STATE,
  createBacktrackingPlayer,
  validateBacktrackingTrace
} from '../backtracking/playback.js'
import {
  ancestorPath,
  buildBacktrackingTree,
  layoutBacktrackingTree
} from '../backtracking/tree-model.js'
import {
  buildSampleAllPrunesTrace,
  buildSampleDemoTrace
} from '../backtracking/sample-traces.js'

test('sample traces are explicitly marked as fixtures and pass contract/balance validation', () => {
  for (const build of [buildSampleAllPrunesTrace, buildSampleDemoTrace]) {
    const trace = build()
    assert.equal(trace.isSampleData, true)
    assert.ok(matchesClues(trace.validBoard, DEMO_CLUES), 'sample valid board must satisfy DEMO_CLUES')
    const problems = validateBacktrackingTrace(trace.events)
    assert.deepEqual(problems, [])
  }
})

test('no fixture shows a pruning that discards a real solution', () => {
  for (const build of [buildSampleAllPrunesTrace, buildSampleDemoTrace]) {
    const { events, clues } = build()
    const solutions = allBoards().filter(board => matchesClues(board, clues))
    const cells = new Map()
    for (const event of events) {
      for (const { key, to } of event.stateDelta ?? []) cells.set(Number(key.slice(5)), to)
      if (!event.eventType.startsWith('PRUNE_')) continue
      const alive = solutions.filter(board => [...cells].every(([cell, value]) =>
        value === 'UNKNOWN' || (value === 'BALL') === board.includes(cell)))
      assert.equal(alive.length, 0, `${event.eventType} discards ${alive.length} solutions`)
    }
  }
})

test('playback restores exact state stepping forward, backward, and via seeks', () => {
  const trace = buildSampleAllPrunesTrace()
  const player = createBacktrackingPlayer(trace.events, trace.clues)

  const forwardSnapshots = []
  forwardSnapshots.push(player.snapshot())
  for (let i = 0; i < trace.events.length; i++) {
    forwardSnapshots.push(player.stepForward())
  }

  // Final state must restore all 25 cells to UNKNOWN and close all recursive frames.
  const endSnap = forwardSnapshots[forwardSnapshots.length - 1]
  assert.ok(endSnap.board.every(c => c === CELL_STATE.UNKNOWN))
  assert.equal(endSnap.callStack.length, 0)
  assert.equal(endSnap.boardCounts.unknowns, 25)

  // Step backward all the way and assert exact equality with forward snapshots at every step.
  for (let i = trace.events.length - 1; i >= 0; i--) {
    const backSnap = player.stepBackward()
    const expected = forwardSnapshots[i]
    assert.equal(backSnap.index, expected.index)
    assert.deepEqual(backSnap.board, expected.board)
    assert.deepEqual(backSnap.callStack, expected.callStack)
    assert.deepEqual(backSnap.counters, expected.counters)
    assert.equal(backSnap.pseudocodeLine, expected.pseudocodeLine)
  }

  // Random seek round-trip check.
  for (const idx of [12, 3, 25, 0, trace.events.length - 1, 7, -1]) {
    const snap = player.seekTo(idx)
    const expected = forwardSnapshots[idx + 1]
    assert.deepEqual(snap.board, expected.board)
    assert.deepEqual(snap.counters, expected.counters)
    assert.deepEqual(snap.callStack, expected.callStack)
  }
})

test('BACKTRACK (board restoration) is strictly separate from EXIT_NODE (recursive return)', () => {
  const trace = buildSampleAllPrunesTrace()
  const player = createBacktrackingPlayer(trace.events, trace.clues)

  let sawBacktrack = false
  let sawExit = false
  for (let i = 0; i < trace.events.length; i++) {
    const snap = player.stepForward()
    if (snap.event.eventType === BACKTRACKING_EVENT.BACKTRACK) {
      sawBacktrack = true
      assert.equal(snap.kindBadge, 'BOARD_RESTORE')
      assert.ok(snap.event.stateDelta && Object.keys(snap.event.stateDelta).length === 1)
    } else if (snap.event.eventType === BACKTRACKING_EVENT.EXIT_NODE) {
      sawExit = true
      assert.equal(snap.kindBadge, 'CALL_RETURN')
      assert.equal(snap.event.stateDelta, undefined)
    }
  }
  assert.ok(sawBacktrack)
  assert.ok(sawExit)

  const finalCounters = player.snapshot().counters
  assert.ok(finalCounters.backtracks > 0)
  assert.ok(finalCounters.recursiveReturns > 0)
  assert.equal(finalCounters.recursiveCalls, finalCounters.recursiveReturns)
  assert.ok(trace.events.filter(e => e.eventType === BACKTRACKING_EVENT.BACKTRACK).length === finalCounters.backtracks)
})

test('jump targets cover prunes, solutions, returns, and backtracks', () => {
  const trace = buildSampleAllPrunesTrace()
  const player = createBacktrackingPlayer(trace.events, trace.clues)

  assert.ok(player.jumps.prunes.length >= 3)
  assert.ok(player.jumps.solutions.length >= 1)
  assert.ok(player.jumps.returns.length >= 1)
  assert.ok(player.jumps.backtracks.length >= 1)

  const pruneSnap = player.jumpNext('prunes')
  assert.ok(pruneSnap.event.eventType.startsWith('PRUNE_'))

  const solSnap = player.jumpNext('solutions')
  assert.equal(solSnap.event.eventType, BACKTRACKING_EVENT.VALID_SOLUTION)
  assert.equal(solSnap.boardCounts.balls, 3)

  const prevPruneSnap = player.jumpPrev('prunes')
  assert.ok(prevPruneSnap.event.eventType.startsWith('PRUNE_'))
})

test('tree-model highlights solution path, records cuts, supports collapse and ancestorPath', () => {
  const trace = buildSampleAllPrunesTrace()
  const tree = buildBacktrackingTree(trace.events)

  assert.equal(tree.cuts.length, 3)
  const pruneTypes = new Set(tree.cuts.map(c => c.pruneType))
  assert.ok(pruneTypes.has(BACKTRACKING_EVENT.PRUNE_TOO_MANY))
  assert.ok(pruneTypes.has(BACKTRACKING_EVENT.PRUNE_INSUFFICIENT))
  assert.ok(pruneTypes.has(BACKTRACKING_EVENT.PRUNE_CONTRADICTION))

  assert.equal(tree.solutions.length, 1)
  const solNodeId = tree.solutions[0].nodeId
  assert.equal(tree.nodes.get(solNodeId).onSolutionPath, true)
  assert.equal(tree.nodes.get(0).onSolutionPath, true)

  const path = ancestorPath(tree, solNodeId)
  assert.equal(path[0], 0)
  for (const ancId of path) {
    assert.equal(tree.nodes.get(ancId).onSolutionPath, true)
  }

  const fullLayout = layoutBacktrackingTree(tree, new Set())
  const collapsedNodeId = path[1]
  const collapsedLayout = layoutBacktrackingTree(tree, new Set([collapsedNodeId]))
  assert.ok(collapsedLayout.positions.size < fullLayout.positions.size)
  assert.ok(collapsedLayout.hiddenCounts.get(collapsedNodeId) > 0)
})
