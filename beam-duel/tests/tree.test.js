import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTree, dataAt, statusAt, incumbentAt, pathTo, initialExpansion, layoutTree } from '../shared/tree-model.js'
import { syntheticBacktracking } from './fixtures/events.js'

const events = syntheticBacktracking(2)
const tree = buildTree(events)
const nodes = [...tree.nodes.values()]
const leaves = nodes.filter(n => !n.children.length)

test('every node hangs under the parent named by its events', () => {
  assert.equal(tree.nodes.size, 7)
  assert.equal(tree.roots.length, 1)
  for (const node of nodes)
    for (const index of node.events) assert.equal(events[index].parentId, node.parent?.id ?? null)
})

test('later events do not rename a node', () => {
  const base = { algorithm: 'backtracking', nodeId: 0, parentId: null }
  const t = buildTree([
    { ...base, eventType: 'ENTER_NODE', coordinate: 3 },
    { ...base, eventType: 'CLUE_CONTRADICTION', port: 'L3' },
    { ...base, eventType: 'PLACE_BALL', coordinate: 4 }
  ])
  assert.deepEqual(t.nodes.get(0).data, { coordinate: 3 })
})

test('a node’s counts appear only once playback reaches them', () => {
  const base = { algorithm: 'backtracking', nodeId: 0, parentId: null }
  const trace = [
    { ...base, eventType: 'ENTER_NODE', coordinate: 3 },
    { ...base, eventType: 'SEARCH_COMPLETE', candidateCount: 45 }
  ]
  const node = buildTree(trace).nodes.get(0)
  assert.deepEqual(dataAt(node, trace, 1), { coordinate: 3 })
  assert.deepEqual(dataAt(node, trace, 2), { coordinate: 3, candidateCount: 45 })
})

test('status follows playback: unexplored, open, then a verdict that sticks', () => {
  const pruned = leaves.find(n => n.status[0][1] === 'pruned')
  assert.equal(statusAt(pruned, pruned.first), 'unexplored')
  assert.equal(statusAt(pruned, pruned.first + 1), 'open')
  assert.equal(statusAt(pruned, events.length), 'pruned', 'EXIT_NODE must not hide the pruning')
  assert.equal(statusAt(tree.roots[0], events.length), 'explored')
  assert.ok(leaves.some(n => statusAt(n, events.length) === 'success'))
})

test('a newer incumbent replaces its sibling’s mark', () => {
  const base = { algorithm: 'branch-and-bound', parentId: 0 }
  const t = buildTree([
    { ...base, eventType: 'CREATE_STATE', nodeId: 0, parentId: null },
    { ...base, eventType: 'SELECT_PORT', nodeId: 1, port: 'T1' },
    { ...base, eventType: 'UPDATE_INCUMBENT', nodeId: 1 },
    { ...base, eventType: 'SELECT_PORT', nodeId: 2, port: 'T2' },
    { ...base, eventType: 'UPDATE_INCUMBENT', nodeId: 2 }
  ])
  const [first, second] = [t.nodes.get(1), t.nodes.get(2)]
  assert.equal(first.kind, 'decision')
  assert.deepEqual([incumbentAt(first, 3), incumbentAt(second, 3)], [true, false])
  assert.deepEqual([incumbentAt(first, 5), incumbentAt(second, 5)], [false, true])
})

test('layout centres parents and counts hidden children', () => {
  const all = layoutTree(tree, () => true)
  assert.equal(all.items.size, 7)
  const xs = [...all.items.values()].filter(i => !i.node.children.length).map(i => i.x)
  assert.equal(new Set(xs).size, 4, 'leaves must not overlap')
  const root = all.items.get(0)
  assert.equal(root.x, (all.items.get(root.node.children[0].id).x + all.items.get(root.node.children[1].id).x) / 2)
  const closed = layoutTree(tree, () => false)
  assert.equal(closed.items.size, 1)
  assert.equal(closed.items.get(0).hidden, 2)
})

test('filters drop pruned branches or keep only successful paths', () => {
  assert.equal(layoutTree(tree, () => true, { filter: 'no-pruned' }).items.size, 5)
  const success = layoutTree(tree, () => true, { filter: 'success' })
  for (const { node } of success.items.values()) assert.ok(node.hasSuccess)
})

test('large trees start collapsed and build quickly', () => {
  const big = syntheticBacktracking(14)
  const started = performance.now()
  const t = buildTree(big)
  const open = initialExpansion(t, 250)
  const { items } = layoutTree(t, n => open.has(n.id))
  assert.equal(t.nodes.size, 2 ** 15 - 1)
  assert.ok(items.size <= 250)
  assert.ok(performance.now() - started < 4000)
  assert.equal(pathTo([...t.nodes.values()].at(-1)).length, 15)
})
