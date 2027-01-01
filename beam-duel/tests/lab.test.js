import test from 'node:test'
import assert from 'node:assert/strict'
import { allBoards, matchesClues } from '../engine/index.js'
import { SCENARIOS, ALGORITHMS } from '../lab/registry.js'
import { createRecorder, traceProblems } from '../shared/trace.js'
import { sampleBacktracking } from '../lab/fixtures/backtracking-sample.js'
import { sampleBranchAndBound } from '../lab/fixtures/bnb-sample.js'

const count = id => allBoards().filter(b => matchesClues(b, SCENARIOS.find(s => s.id === id).clues)).length

test('demonstration scenarios match the stated numbers of arrangements', () => {
  assert.equal(count('none'), 2300)
  assert.equal(count('demo'), 45)
  assert.ok(count('physics') > 0)
  assert.equal(count('impossible'), 0)
})

for (const [algorithm, solver] of [['backtracking', sampleBacktracking], ['branch-and-bound', sampleBranchAndBound]]) {
  test(`the ${algorithm} sample trace follows the event contract`, () => {
    const recorder = createRecorder({ algorithm })
    solver(SCENARIOS[1].clues, { onEvent: recorder.record })
    const { events } = recorder.trace()
    assert.ok(events.length > 10)
    assert.deepEqual(traceProblems(events), [])
    for (const event of events) {
      assert.match(event.explanation, /^Sample: /)
      assert.ok(event.pseudocodeLine >= 1 && event.pseudocodeLine <= ALGORITHMS[algorithm].pseudocode.length)
    }
  })
}
