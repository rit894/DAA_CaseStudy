// Every number a Branch and Bound trace presents as a bound is checked against an exact reference.
import test from 'node:test'
import assert from 'node:assert/strict'
import { PORTS, allBoards, getSignature, makeClue, matchesClues } from '../engine/index.js'
import { findBestShot } from '../bnb/solver.js'
import { createRecorder } from '../shared/trace.js'

const candidatesFor = list => allBoards().filter(b => matchesClues(b, list.map(([p, o]) => makeClue(p, o))))
const DEMO = candidatesFor([['T2', 'EXIT:L1'], ['L3', 'EXIT:B2']])

// Plain memoised minimax, written separately from the solver (memoisation is fine in a test).
const memo = new Map()
const key = boards => boards.map(b => b.join('.')).sort().join(';')
const split = (boards, port) => {
  const parts = new Map()
  for (const board of boards) {
    const outcome = getSignature(board)[port]
    if (!parts.has(outcome)) parts.set(outcome, [])
    parts.get(outcome).push(board)
  }
  return [...parts.values()]
}
const classCount = boards => new Set(boards.map(b => getSignature(b).join())).size
function depth(boards) {
  if (classCount(boards) <= 1) return 0
  const k = key(boards)
  if (memo.has(k)) return memo.get(k)
  let best = Infinity
  for (let port = 0; port < 20; port++) best = Math.min(best, portCost(boards, port, best))
  memo.set(k, best)
  return best
}
function portCost(boards, port, limit = Infinity) {
  const parts = split(boards, port)
  if (parts.length < 2) return Infinity
  let worst = 0
  for (const part of parts) {
    worst = Math.max(worst, depth(part))
    if (1 + worst > limit) break
  }
  return 1 + worst
}

function checkBounds(candidates) {
  const recorder = createRecorder({ algorithm: 'branch-and-bound' })
  const result = findBestShot(candidates, { onEvent: recorder.record })
  const { events } = recorder.trace()
  const boardsOf = new Map()
  const kinds = new Map()
  let checked = 0
  for (const e of events) {
    if (e.boards) boardsOf.set(e.nodeId, e.boards)
    if (e.eventType === 'SELECT_PORT') kinds.set(e.nodeId, e.port)
    // A cut proves a port is no better than the incumbent; it never establishes an upper bound.
    if (e.eventType.startsWith('PRUNE_')) assert.equal(e.upperBound, undefined, `${e.eventType} ${e.port} claims an upper bound`)
    if (e.lowerBound === undefined && e.upperBound === undefined) continue
    const boards = boardsOf.get(e.nodeId)
    assert.ok(boards, `event ${e.eventId} ${e.eventType} has a bound but its node has no boards`)
    const port = kinds.get(e.nodeId)
    const exact = port ? portCost(boards, PORTS.indexOf(port)) : depth(boards)
    if (e.lowerBound !== undefined) assert.ok(e.lowerBound <= exact, `${e.eventType} ${port ?? ''}: lower bound ${e.lowerBound} > true ${exact}`)
    if (e.upperBound !== undefined) assert.ok(e.upperBound >= exact, `${e.eventType} ${port ?? ''}: upper bound ${e.upperBound} < true ${exact}`)
    checked++
  }
  return { result, events, checked }
}

test('no event presents a false lower or upper bound (demonstration)', () => {
  const { result, events, checked } = checkBounds(DEMO)
  assert.equal(result.upperBound, 4)
  assert.ok(checked > 400)
  assert.ok(events.some(e => e.eventType === 'PRUNE_WORST_CASE'))
})

test('no event presents a false bound on other candidate sets', () => {
  let seed = 7
  const random = n => (seed = seed * 48271 % 2147483647) % n
  const all = allBoards()
  for (let i = 0; i < 25; i++) {
    const set = new Map()
    const size = 2 + random(20)
    while (set.size < size) {
      const board = all[random(all.length)]
      set.set(board.join(), board)
    }
    const { result } = checkBounds([...set.values()])
    assert.equal(result.upperBound, depth([...set.values()]))
  }
})

test('contradictory clues are inconsistent, not solved, and recommend nothing', () => {
  const none = candidatesFor([['T1', 'EXIT:L1'], ['L1', 'HIT']])
  assert.equal(none.length, 0)
  const events = []
  const result = findBestShot(none, { onEvent: e => events.push(e) })
  assert.equal(result.status, 'INCONSISTENT')
  assert.equal(result.port, null)
  assert.equal(result.lowerBound, null)
  assert.equal(result.upperBound, null)
  assert.ok(!events.some(e => e.eventType === 'TERMINAL_CLASS' || e.eventType === 'OPTIMAL_PORT_FOUND'))
})

test('a search stopped by its budget still offers the rollout port and its true upper bound', () => {
  const result = findBestShot(allBoards(), { budgetMs: 1500 })
  assert.equal(result.status, 'INCOMPLETE')
  assert.ok(PORTS.includes(result.port), 'no provisional port')
  assert.ok(result.lowerBound <= result.upperBound && result.upperBound >= 7, `${result.lowerBound}..${result.upperBound}`)
})

test('each cut is counted once', () => {
  const events = []
  const { statistics: s } = findBestShot(DEMO, { onEvent: e => events.push(e) })
  const count = type => events.filter(e => e.eventType === type).length
  assert.equal(s.prunedByBound, count('PRUNE_BY_BOUND'))
  assert.equal(s.worstCaseCutoffs, count('PRUNE_WORST_CASE'))
})
