// All 2300 arrangements x 20 ports = 46,000 simulations.
import test from 'node:test'
import assert from 'node:assert/strict'
import { PORTS, allBoards, cellIndex, cellCoord, simulateBeamDetailed, getSignature, groupBySignature, matchesClues, makeClue } from '../engine/index.js'

const boards = allBoards()
const results = boards.map(board => PORTS.map(port => simulateBeamDetailed(board, port)))

test('all 46,000 simulations end in a legal, well-formed outcome', () => {
  let count = 0
  for (const row of results)
    for (const r of row) {
      count++
      assert.match(r.key, /^(HIT|REFLECTION|EXIT:[TRBL][1-5])$/)
      assert.equal(r.absorbedAt !== null, r.key === 'HIT')
      assert.notEqual(r.key, `EXIT:${r.port}`)
      for (let i = 1; i < r.path.length; i++) {
        const [a, b] = [r.path[i - 1], r.path[i]]
        assert.equal(Math.abs(a.row - b.row) + Math.abs(a.col - b.col), 1)
      }
    }
  assert.equal(count, 46000)
})

test('the path never enters a ball', () => {
  boards.forEach((board, i) => {
    for (const r of results[i])
      for (const { row, col } of r.path)
        if (row >= 1 && row <= 5 && col >= 1 && col <= 5) assert.ok(!board.includes(cellIndex(row, col)))
  })
})

test('beams are reversible: if a exits at b then b exits at a', () => {
  results.forEach(row => row.forEach((r, p) => {
    if (r.outcome.type === 'EXIT') assert.equal(row[PORTS.indexOf(r.outcome.port)].key, `EXIT:${PORTS[p]}`)
  }))
})

// Rotating or mirroring the whole problem must transform the answer the same way.
const SYMMETRIES = {
  'quarter turn': {
    cell: (r, c) => [c, 6 - r],
    port: (side, n) => ({ T: 'R' + n, R: 'B' + (6 - n), B: 'L' + n, L: 'T' + (6 - n) })[side]
  },
  mirror: {
    cell: (r, c) => [r, 6 - c],
    port: (side, n) => ({ T: 'T' + (6 - n), B: 'B' + (6 - n), L: 'R' + n, R: 'L' + n })[side]
  }
}
for (const [name, map] of Object.entries(SYMMETRIES)) {
  test(`all simulations respect board symmetry: ${name}`, () => {
    const movePort = p => map.port(p[0], Number(p.slice(1)))
    const moveKey = k => k.startsWith('EXIT:') ? 'EXIT:' + movePort(k.slice(5)) : k
    boards.forEach((board, i) => {
      const moved = board.map(cell => {
        const { row, col } = cellCoord(cell)
        return cellIndex(...map.cell(row, col))
      })
      const signature = getSignature(moved)
      results[i].forEach((r, p) => assert.equal(signature[PORTS.indexOf(movePort(PORTS[p]))], moveKey(r.key)))
    })
  })
}

test('2292 distinct signatures, with 8 equivalent pairs', () => {
  const groups = groupBySignature(boards)
  assert.equal(groups.length, 2292)
  const shared = groups.filter(g => g.boards.length > 1)
  assert.equal(shared.length, 8)
  assert.ok(shared.every(g => g.boards.length === 2))
})

test('clues T2>L1 and L3>B2 leave 45 arrangements in 45 classes', () => {
  const clues = [makeClue('T2', 'EXIT:L1'), makeClue('L3', 'EXIT:B2')]
  const left = boards.filter(b => matchesClues(b, clues))
  assert.equal(left.length, 45)
  assert.equal(groupBySignature(left).length, 45)
})
