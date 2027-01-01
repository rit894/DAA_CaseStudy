import test from 'node:test'
import assert from 'node:assert/strict'
import { allBoards, PORTS, getSignature, makeClue } from '../engine/index.js'
import { createRecorder, traceProblems } from '../shared/trace.js'
import { bruteForceCandidates, DEMO_CLUES } from './fixtures/candidates.js'
import { solveBacktracking, simulatePartial } from '../backtracking/solver.js'
import { SCENARIOS } from '../lab/registry.js'

test('unknowns cannot establish a direct hit or a clear path', () => {
  const cells = Array(25).fill('UNKNOWN')
  cells[1] = 'BALL'
  assert.equal(simulatePartial(cells, 'T1'), 'UNRESOLVED')
  cells[0] = 'BALL'
  assert.equal(simulatePartial(cells, 'T1'), 'HIT')
  cells[0] = 'EMPTY'
  assert.equal(simulatePartial(cells, 'T1'), 'REFLECTION')
  cells[1] = 'EMPTY'
  assert.equal(simulatePartial(cells, 'T1'), 'UNRESOLVED')
})

test('all 46,000 complete traces agree with the independent board engine', () => {
  for (const board of allBoards()) {
    const cells = Array.from({ length: 25 }, (_, i) => board.includes(i) ? 'BALL' : 'EMPTY')
    assert.deepEqual(PORTS.map(p => simulatePartial(cells, p)), getSignature(board))
  }
})

test('the unconstrained search explores both decisions and restores every cell', () => {
  const { candidates, statistics: s } = solveBacktracking([])
  assert.deepEqual(candidates, allBoards())
  assert.equal(s.recursiveCalls, 30499)
  assert.equal(s.backtracks, s.recursiveCalls - 1)
  assert.equal(s.maxDepth, 25)
  assert.equal(s.completedArrangements, 2300)
})

test('presets and seeded subsets give exactly the brute-force boards in order', () => {
  let seed = 41
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const boards = allBoards()
  const cases = SCENARIOS.map(s => s.clues)
  for (let i = 0; i < 12; i++) {
    const sig = getSignature(boards[Math.floor(random() * boards.length)])
    cases.push(PORTS.map((p, j) => makeClue(p, sig[j])).filter(() => random() < 0.3))
  }
  cases.push([makeClue('L1', 'HIT')])
  cases.push(PORTS.map((p, j) => makeClue(p, getSignature([0, 2, 22])[j])))
  for (const clues of cases) assert.deepEqual(solveBacktracking(clues).candidates, bruteForceCandidates(clues))
  assert.throws(() => solveBacktracking([{ port: 'T8', outcome: 'HIT' }]), RangeError)
})

test('demo trace has nested calls, balanced exits, reversible decisions and real solutions', () => {
  const recorder = createRecorder()
  const { candidates, statistics: s } = solveBacktracking(DEMO_CLUES, { onEvent: recorder.record })
  const { events, truncated } = recorder.trace()
  assert.equal(truncated, false)
  assert.deepEqual(traceProblems(events), [])
  assert.equal(candidates.length, 45)
  assert.ok(s.prunedTooMany && s.prunedInsufficient && s.prunedContradiction)
  const stack = [], cells = Array(25).fill('UNKNOWN')
  let solutions = 0
  for (const e of events) {
    if (e.eventType === 'ENTER_NODE') {
      assert.equal(e.parentId, stack.at(-1) ?? null)
      stack.push(e.nodeId)
    }
    if (e.eventType === 'EXIT_NODE') assert.equal(stack.pop(), e.nodeId)
    for (const { key, from, to } of e.stateDelta ?? []) {
      const index = Number(key.slice(5))
      assert.equal(cells[index], from)
      cells[index] = to
    }
    if (e.eventType === 'VALID_SOLUTION') {
      assert.deepEqual(cells.flatMap((v, i) => v === 'BALL' ? [i] : []), candidates[solutions++])
    }
  }
  assert.equal(solutions, 45)
  assert.equal(stack.length, 0)
  assert.ok(cells.every(v => v === 'UNKNOWN'))
  assert.equal(events.at(-1).eventType, 'SEARCH_COMPLETE')
})

test('the Lab loads the real solver and replays its worker batches', async () => {
  const { ALGORITHMS } = await import('../lab/registry.js')
  const { runSolver } = await import('../shared/solver-worker.js')
  const { createPlayer } = await import('../shared/player.js')
  const { buildTree } = await import('../shared/tree-model.js')
  const { ready, moduleUrl, exportName } = ALGORITHMS.backtracking
  assert.equal(ready, true)
  const messages = []
  await runSolver({ moduleUrl, exportName, args: [DEMO_CLUES] }, msg => messages.push(structuredClone(msg)))
  const done = messages.at(-1)
  assert.equal(done.type, 'done')
  const events = messages.flatMap(m => m.events ?? [])
  assert.equal(buildTree(events).nodes.size, done.result.statistics.recursiveCalls)
  const player = createPlayer(events)
  assert.ok(player.jump('decision', 1))
  assert.equal(player.vars.get('cell:0'), 'BALL')
  player.stepBackward()
  assert.equal(player.vars.get('cell:0'), undefined)
  player.stepForward()
  assert.equal(player.vars.get('cell:0'), 'BALL')
  assert.ok(player.jump('prune', 1))
  assert.ok(player.current().pruningReason)
  player.finish()
  assert.equal(player.counts.VALID_SOLUTION, 45)
})
