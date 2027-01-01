import test from 'node:test'
import assert from 'node:assert/strict'
import * as engine from '../engine/index.js'

const { PORTS, getSignature, areEquivalent, makeClue, matchesClues, groupBySignature, createBoard, cellIndex: at } = engine

const demo = createBoard([at(1, 5), at(3, 3), at(5, 1)])
const twinA = createBoard([at(1, 1), at(1, 3), at(5, 3)])
const twinB = createBoard([at(1, 3), at(5, 1), at(5, 3)])

test('a signature lists all 20 port outcomes in port order', () => {
  const s = getSignature(demo)
  assert.equal(s.length, 20)
  assert.equal(s[PORTS.indexOf('T3')], 'HIT')
  assert.equal(s[PORTS.indexOf('T2')], 'EXIT:L2')
})

test('different arrangements can be observationally equivalent', () => {
  assert.notDeepEqual(twinA, twinB)
  assert.ok(areEquivalent(twinA, twinB))
  assert.ok(!areEquivalent(twinA, demo))
  assert.deepEqual(groupBySignature([twinA, demo, twinB]).map(g => g.boards.length), [2, 1])
})

test('clues are validated and matched against an arrangement', () => {
  const clues = [makeClue('T2', 'EXIT:L2'), makeClue('T3', { type: 'HIT' })]
  assert.ok(matchesClues(demo, clues))
  assert.ok(!matchesClues(demo, [makeClue('T3', 'REFLECTION')]))
  assert.ok(matchesClues(demo, []))
  assert.throws(() => makeClue('T9', 'HIT'), RangeError)
  assert.throws(() => makeClue('T1', 'MISS'), RangeError)
})
