import test from 'node:test'
import assert from 'node:assert/strict'
import { PORTS, cellIndex, cellCoord, createBoard, generateBoard, allBoards, portEntry, portAt } from '../engine/board.js'

test('cell indices follow row-major (row, column) order', () => {
  assert.equal(cellIndex(1, 1), 0)
  assert.equal(cellIndex(1, 5), 4)
  assert.equal(cellIndex(3, 3), 12)
  assert.equal(cellIndex(5, 1), 20)
  assert.equal(cellIndex(5, 5), 24)
  for (let i = 0; i < 25; i++) assert.equal(cellIndex(cellCoord(i).row, cellCoord(i).col), i)
  assert.throws(() => cellIndex(0, 1), RangeError)
  assert.throws(() => cellCoord(25), RangeError)
})

test('there are 20 ports in canonical order, each entering from outside', () => {
  assert.equal(PORTS.length, 20)
  assert.deepEqual([PORTS[0], PORTS[5], PORTS[10], PORTS[15]], ['T1', 'R1', 'B1', 'L1'])
  for (const port of PORTS) {
    const { row, col } = portEntry(port)
    assert.equal(portAt(row, col), port)
  }
  assert.throws(() => portEntry('T6'), RangeError)
})

test('arrangements are three distinct cells, 2300 in total', () => {
  assert.equal(allBoards().length, 2300)
  assert.deepEqual([...createBoard([20, 4, 12])], [4, 12, 20])
  assert.throws(() => createBoard([1, 1, 2]), RangeError)
  assert.throws(() => createBoard([1, 2]), RangeError)
  assert.throws(() => createBoard([1, 2, 25]), RangeError)
})

test('generateBoard always yields a legal arrangement', () => {
  for (const rng of [() => 0, () => 0.999999, Math.random])
    for (let i = 0; i < 50; i++) {
      const board = generateBoard(rng)
      assert.deepEqual(createBoard(board), board)
    }
})
