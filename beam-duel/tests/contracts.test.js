import test from 'node:test'
import assert from 'node:assert/strict'
import { ALGORITHM, BACKTRACKING_EVENT, BNB_EVENT, eventProblems } from '../shared/contracts.js'

test('event names match the specification', () => {
  assert.equal(Object.keys(BACKTRACKING_EVENT).length, 14)
  assert.equal(Object.keys(BNB_EVENT).length, 16)
})

test('eventProblems accepts a valid event and names each violation', () => {
  const ok = { eventId: 0, algorithm: ALGORITHM.BACKTRACKING, eventType: 'ENTER_NODE', nodeId: 0, parentId: null, depth: 0 }
  assert.deepEqual(eventProblems(ok), [])
  assert.equal(eventProblems({ ...ok, eventType: 'SELECT_PORT' }).length, 1)
  assert.equal(eventProblems({ ...ok, algorithm: 'greedy' }).length, 1)
  assert.equal(eventProblems({ ...ok, nodeId: 'a', colour: 'red' }).length, 2)
})
