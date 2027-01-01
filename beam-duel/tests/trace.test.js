import test from 'node:test'
import assert from 'node:assert/strict'
import { createRecorder, traceProblems } from '../shared/trace.js'
import { syntheticBacktracking } from './fixtures/events.js'

const enter = { eventType: 'ENTER_NODE', nodeId: 0, parentId: null }

test('the recorder numbers events and rejects ones that break the contract', () => {
  const recorder = createRecorder({ algorithm: 'backtracking' })
  assert.equal(recorder.record(enter).eventId, 0)
  assert.equal(recorder.record({ ...enter, eventType: 'EXIT_NODE' }).eventId, 1)
  assert.throws(() => recorder.record({ ...enter, eventType: 'NOPE' }), /unknown eventType/)
  assert.throws(() => recorder.record({ ...enter, stateDelta: [{ key: 'a', to: 1 }] }), /stateDelta/)
  assert.equal(recorder.trace().events.length, 2)
})

test('a trace past its limit is reported as truncated, not silently cut', () => {
  const recorder = createRecorder({ algorithm: 'backtracking', maxEvents: 3 })
  for (let i = 0; i < 5; i++) recorder.record(enter)
  const { events, dropped, truncated } = recorder.trace()
  assert.deepEqual([events.length, dropped, truncated], [3, 2, true])
})

test('traceProblems accepts a balanced trace and names what is broken', () => {
  const events = syntheticBacktracking(3)
  assert.deepEqual(traceProblems(events), [])
  assert.match(traceProblems(events.slice(0, -1))[0], /EXIT_NODE/)
  const wrongFrom = events.map(e => e.eventType === 'BACKTRACK' ? { ...e, stateDelta: [{ ...e.stateDelta[0], from: 'x' }] } : e)
  assert.match(traceProblems(wrongFrom)[0], /wrong "from"/)
  assert.match(traceProblems([{ ...enter, algorithm: 'branch-and-bound', nodeId: 1, parentId: 7 }])[0], /before its parent/)
})
