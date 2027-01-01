import test from 'node:test'
import assert from 'node:assert/strict'
import { createBoard, cellIndex as at } from '../engine/board.js'
import { simulateBeam, simulateBeamDetailed, outcomeKey, parseOutcome } from '../engine/beam.js'

// Extra balls are parked where they cannot touch the beam under test.
const run = (cells, port) => simulateBeamDetailed(createBoard(cells.map(([r, c]) => at(r, c))), port)

test('a beam with no ball nearby travels straight to the opposite port', () => {
  const r = run([[1, 5], [2, 5], [3, 5]], 'T2')
  assert.equal(r.key, 'EXIT:B2')
  assert.equal(r.path.length, 7)
  assert.equal(r.deflections.length, 0)
})

test('a ball directly ahead absorbs the beam', () => {
  const r = run([[3, 2], [1, 5], [5, 5]], 'T2')
  assert.equal(r.key, 'HIT')
  assert.equal(r.absorbedAt, at(3, 2))
})

test('direct absorption outranks a diagonal ball', () => {
  assert.equal(run([[1, 2], [1, 3], [5, 5]], 'T2').key, 'HIT')
  assert.equal(run([[3, 2], [3, 1], [3, 3]], 'T2').key, 'HIT')
})

test('a diagonal ball at the entrance reflects immediately', () => {
  for (const cell of [[1, 1], [1, 3]]) {
    const r = run([cell, [5, 5], [4, 5]], 'T2')
    assert.equal(r.key, 'REFLECTION')
    assert.equal(r.reflectionCause, 'ENTRANCE')
    assert.equal(r.path.length, 1)
  }
})

test('a single diagonal ball turns the beam away from it', () => {
  // Heading down, the beam's left is the higher column.
  const left = run([[3, 3], [5, 5], [5, 4]], 'T2')
  assert.equal(left.deflections[0].kind, 'RIGHT')
  assert.equal(left.key, 'EXIT:L2')
  const right = run([[3, 3], [5, 1], [5, 2]], 'T4')
  assert.equal(right.deflections[0].kind, 'LEFT')
  assert.equal(right.key, 'EXIT:R2')
})

test('two diagonal balls inside the board reverse the beam', () => {
  const r = run([[3, 2], [3, 4], [5, 5]], 'T3')
  assert.equal(r.deflections[0].kind, 'REVERSE')
  assert.deepEqual(r.deflections[0].balls.sort((a, b) => a - b), [at(3, 2), at(3, 4)])
  assert.equal(r.key, 'REFLECTION')
  assert.equal(r.reflectionCause, 'RETURN')
})

test('a beam can be deflected more than once', () => {
  // Hand trace: L3 runs right, turns up at (3,3), turns right at (2,3), leaves at R2.
  const r = run([[1, 1], [1, 2], [4, 4]], 'L3')
  assert.deepEqual(r.deflections.map(d => [d.row, d.col, d.kind]), [[3, 3, 'LEFT'], [2, 3, 'RIGHT']])
  assert.equal(r.key, 'EXIT:R2')
})

test('the specified demonstration arrangement', () => {
  const demo = [[1, 5], [3, 3], [5, 1]]
  assert.equal(run(demo, 'T3').key, 'HIT')
  assert.equal(run(demo, 'T2').key, 'EXIT:L2')
  assert.equal(run(demo, 'T4').key, 'REFLECTION')
})

test('public result carries no path, and keys round-trip', () => {
  const board = createBoard([4, 12, 20])
  assert.deepEqual(simulateBeam(board, 'T2'), { type: 'EXIT', port: 'L2' })
  for (const key of ['HIT', 'REFLECTION', 'EXIT:B3']) assert.equal(outcomeKey(parseOutcome(key)), key)
  assert.throws(() => parseOutcome('EXIT:Z9'), RangeError)
  assert.throws(() => simulateBeam([1, 2], 'T1'), RangeError)
})
