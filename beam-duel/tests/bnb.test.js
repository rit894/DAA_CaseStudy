import assert from 'node:assert/strict'
import test from 'node:test'
import { PORTS, allBoards, cellIndex, createBoard, groupBySignature } from '../engine/index.js'
import { BNB_EVENT, eventProblems } from '../shared/contracts.js'
import { DEMO_CLUES, bruteForceCandidates } from './fixtures/candidates.js'
import {
  ceilLogInt,
  computeFeasibleUpperBound,
  computeLowerBound,
  evaluateRootPorts,
  findBestShot
} from '../bnb/index.js'
import {
  NODE_KIND,
  ancestorPath,
  buildBnbTree,
  collectJumpTargets,
  layoutTree
} from '../bnb/tree-model.js'

const REQUIRED_STAT_KEYS = [
  'statesEvaluated', 'uniqueStates', 'repeatedStates', 'decisionNodes', 'outcomeNodes',
  'partitions', 'lowerBounds', 'upperBounds', 'prunedByBound', 'worstCaseCutoffs',
  'terminalStates', 'incumbentUpdates', 'maxDepth', 'computeMs'
]

// Independent unpruned minimax search for validating small candidate sets.
function naiveMinimax(classes, usedPorts = new Set()) {
  if (classes.length <= 1) return { cost: 0, optimalPorts: [] }
  let best = Number.POSITIVE_INFINITY
  const scores = []
  for (let i = 0; i < PORTS.length; i++) {
    const port = PORTS[i]
    if (usedPorts.has(port)) continue
    const buckets = new Map()
    for (const cls of classes) {
      const out = cls.signature[i]
      if (!buckets.has(out)) buckets.set(out, [])
      buckets.get(out).push(cls)
    }
    if (buckets.size <= 1) continue
    const nextUsed = new Set(usedPorts)
    nextUsed.add(port)
    let worst = 0
    for (const sub of buckets.values()) {
      worst = Math.max(worst, naiveMinimax(sub, nextUsed).cost)
      if (1 + worst > best) break
    }
    const total = 1 + worst
    scores.push({ port, cost: total })
    if (total < best) best = total
  }
  return {
    cost: best,
    optimalPorts: scores.filter(s => s.cost === best).map(s => s.port)
  }
}

test('ceilLogInt computes exact integer ceiling logs without floating-point drift', () => {
  assert.equal(ceilLogInt(0, 3), 0)
  assert.equal(ceilLogInt(1, 3), 0)
  assert.equal(ceilLogInt(2, 2), 1)
  assert.equal(ceilLogInt(3, 2), 2)
  assert.equal(ceilLogInt(4, 2), 2)
  assert.equal(ceilLogInt(5, 2), 3)
  assert.equal(ceilLogInt(27, 3), 3)
  assert.equal(ceilLogInt(28, 3), 4)
  assert.equal(ceilLogInt(45, 8), 2)
  assert.equal(ceilLogInt(64, 8), 2)
  assert.equal(ceilLogInt(65, 8), 3)
  assert.equal(ceilLogInt(10, 1), Number.POSITIVE_INFINITY)
})

test('terminal states return SOLVED with port null (1 and equivalent pair); none is INCONSISTENT', () => {
  const emptyRes = findBestShot([])
  assert.equal(emptyRes.port, null)
  assert.equal(emptyRes.status, 'INCONSISTENT')
  assert.equal(emptyRes.lowerBound, null)
  assert.equal(emptyRes.upperBound, null)

  const single = [createBoard([cellIndex(1, 5), cellIndex(3, 3), cellIndex(5, 1)])]
  const singleRes = findBestShot(single)
  assert.equal(singleRes.port, null)
  assert.equal(singleRes.status, 'SOLVED')

  // Known observationally equivalent pair from TEAM_HANDOFF.md
  const eqA = createBoard([cellIndex(1, 1), cellIndex(1, 3), cellIndex(5, 3)])
  const eqB = createBoard([cellIndex(1, 3), cellIndex(5, 1), cellIndex(5, 3)])
  const events = []
  const eqRes = findBestShot([eqA, eqB], { onEvent: e => events.push(e) })
  assert.equal(eqRes.port, null)
  assert.equal(eqRes.status, 'SOLVED')
  assert.equal(eqRes.lowerBound, 0)
  assert.equal(eqRes.upperBound, 0)
  assert.ok(events.some(e => e.eventType === BNB_EVENT.TERMINAL_CLASS))
  assert.equal(events.flatMap(eventProblems).length, 0)
})

test('bounds and exact shot match independent minimax search on small sets', () => {
  const all = allBoards()
  const samples = [
    all.slice(0, 2),
    all.slice(0, 4),
    all.slice(10, 15),
    [all[0], all[100], all[250], all[500], all[900], all[1400]],
    bruteForceCandidates(DEMO_CLUES).slice(0, 6)
  ]
  const allPortIndices = PORTS.map((_, i) => i)

  for (const subset of samples) {
    const groups = groupBySignature(subset)
    const classes = groups.map((g, id) => ({ id, signature: g.signature, boardCount: g.boards.length }))
    const ref = naiveMinimax(classes)
    const lb = computeLowerBound(classes, allPortIndices).lowerBound
    const ub = computeFeasibleUpperBound(classes, allPortIndices).upperBound

    assert.ok(lb <= ref.cost, `LB ${lb} exceeded exact cost ${ref.cost}`)
    assert.ok(ub >= ref.cost, `UB ${ub} fell below exact cost ${ref.cost}`)

    const res = findBestShot(subset)
    assert.equal(res.status, 'OPTIMAL')
    assert.equal(res.lowerBound, ref.cost)
    assert.equal(res.upperBound, ref.cost)
    assert.ok(ref.optimalPorts.includes(res.port), `port ${res.port} not in optimal set ${ref.optimalPorts}`)
  }
})

test('demo clues regression: 45 classes, optimal worst case 4, exact 7 optimal ports', () => {
  const candidates = bruteForceCandidates(DEMO_CLUES)
  assert.equal(candidates.length, 45)
  assert.equal(groupBySignature(candidates).length, 45)

  const events = []
  const res = findBestShot(candidates, {
    usedPorts: DEMO_CLUES.map(c => c.port),
    onEvent: e => events.push(e)
  })

  assert.equal(res.status, 'OPTIMAL')
  assert.equal(res.lowerBound, 4)
  assert.equal(res.upperBound, 4)
  assert.deepEqual(
    Object.keys(res.statistics).sort(),
    [...REQUIRED_STAT_KEYS].sort()
  )
  for (const key of REQUIRED_STAT_KEYS) {
    assert.ok(Number.isFinite(res.statistics[key]) && res.statistics[key] >= 0, `invalid stat ${key}`)
  }

  const expectedOptimal = ['T4', 'R1', 'R2', 'R3', 'R4', 'B3', 'B5']
  assert.ok(expectedOptimal.includes(res.port), `unexpected optimal port ${res.port}`)

  // Validate every emitted event against shared/contracts.js and tree invariants.
  const seenNodes = new Set()
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]
    assert.deepEqual(eventProblems(ev), [], `event ${i} failed contract`)
    assert.equal(ev.eventId, i)
    if (ev.parentId === null) {
      assert.equal(ev.nodeId, 0)
    } else {
      assert.ok(seenNodes.has(ev.parentId), `parent ${ev.parentId} missing before node ${ev.nodeId}`)
    }
    seenNodes.add(ev.nodeId)
  }
  assert.ok(events.some(e => e.eventType === BNB_EVENT.OPTIMAL_PORT_FOUND))
  assert.ok(events.some(e => e.eventType === BNB_EVENT.SEARCH_COMPLETE))

  // Prove the full set of optimal ports matches the Phase 0 independent check.
  const rootEval = evaluateRootPorts(candidates, { usedPorts: DEMO_CLUES.map(c => c.port) })
  assert.equal(rootEval.incomplete, false)
  assert.equal(rootEval.optimalCost, 4)
  assert.deepEqual(rootEval.optimalPorts, expectedOptimal)
  for (const score of rootEval.portScores) {
    if (expectedOptimal.includes(score.port)) assert.equal(score.worstCase, 4)
    else assert.ok(score.worstCase > 4, `non-optimal port ${score.port} should cost > 4`)
  }
})

test('usedPorts are excluded from recommended shots', () => {
  const candidates = bruteForceCandidates(DEMO_CLUES)
  const excludeOne = ['T2', 'L3', 'R1']
  const res = findBestShot(candidates, { usedPorts: excludeOne })
  assert.equal(res.status, 'OPTIMAL')
  assert.ok(!excludeOne.includes(res.port), `excluded port ${res.port} should not be returned`)
  assert.ok(['T4', 'R2', 'R3', 'R4', 'B3', 'B5'].includes(res.port))
  assert.equal(res.upperBound, 4)

  // Removing all 6 other optimal ports leaves classes indistinguishable by the remaining ports.
  const impossible = findBestShot(candidates, { usedPorts: ['T2', 'L3', 'T4', 'R1', 'R2', 'R3', 'R4', 'B3'] })
  assert.equal(impossible.port, null)
  assert.equal(impossible.lowerBound, Number.POSITIVE_INFINITY)
  assert.equal(impossible.upperBound, Number.POSITIVE_INFINITY)
})

test('budget interruption returns provisional INCOMPLETE result and emits live progress', () => {
  const all = allBoards()
  const progress = []
  const events = []
  const res = findBestShot(all, {
    budgetMs: 650,
    progressIntervalMs: 80,
    maxEvents: 500,
    onProgress: p => progress.push(p),
    onEvent: e => events.push(e)
  })
  assert.equal(res.status, 'INCOMPLETE')
  assert.ok(progress.length >= 1)
  assert.equal(progress[progress.length - 1].status, 'INCOMPLETE')
  assert.ok(events.some(e => e.eventType === BNB_EVENT.SEARCH_INCOMPLETE) || events.length >= 500)
})

test('tree-model builds distinct state/port/outcome shapes, supports collapse and jumps', () => {
  const candidates = bruteForceCandidates(DEMO_CLUES)
  const events = []
  const res = findBestShot(candidates, { onEvent: e => events.push(e) })
  const tree = buildBnbTree(events)

  assert.equal(tree.optimalPort, res.port)
  assert.equal(tree.optimalCost, 4)
  assert.ok(tree.optimalNodeId !== null)

  const kinds = new Set([...tree.nodes.values()].map(n => n.kind))
  assert.ok(kinds.has(NODE_KIND.STATE))
  assert.ok(kinds.has(NODE_KIND.PORT))
  assert.ok(kinds.has(NODE_KIND.OUTCOME))

  const optNode = tree.nodes.get(tree.optimalNodeId)
  assert.equal(optNode.status, 'optimal')
  assert.equal(optNode.kind, NODE_KIND.PORT)

  const fullLayout = layoutTree(tree, new Set())
  const collapsedLayout = layoutTree(tree, new Set([tree.optimalNodeId]))
  assert.ok(collapsedLayout.positions.size < fullLayout.positions.size)
  assert.ok(collapsedLayout.hiddenCounts.get(tree.optimalNodeId) > 0)

  const path = ancestorPath(tree, tree.optimalNodeId)
  assert.deepEqual(path, [0])

  const jumps = collectJumpTargets(events)
  assert.ok(jumps.cuts.length > 0)
  assert.ok(jumps.incumbents.length > 0)
  assert.ok(jumps.optimal !== null)
})
