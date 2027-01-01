// Independent verification of the Backtracking solver against the complete-board engine.
import test from 'node:test'
import assert from 'node:assert/strict'
import { PORTS, allBoards, getSignature, makeClue, matchesClues } from '../engine/index.js'
import { solveBacktracking, simulatePartial } from '../backtracking/solver.js'
import { ALGORITHMS } from '../lab/registry.js'

const boards = allBoards()
const signatures = boards.map(getSignature)
const masks = boards.map(board => board.reduce((m, cell) => m | (1 << cell), 0))
const clue = (port, outcome) => makeClue(port, outcome)
const matching = clues => boards.filter((_, i) => clues.every(c => signatures[i][PORTS.indexOf(c.port)] === c.outcome))

// simulatePartial depends only on the cells it reads, so branching on the first unknown
// cell it reads covers every one of the 3^25 partial boards.
test('a determined partial result holds for every legal completion', () => {
  let completions = 0
  PORTS.forEach((port, p) => {
    ;(function explore(cells, balls, empties, placed) {
      let unknown = -1
      const watched = new Proxy(cells, {
        get(target, key) {
          const i = Number(key)
          if (Number.isInteger(i) && target[i] === 'UNKNOWN' && unknown < 0) unknown = i
          return target[key]
        }
      })
      const result = simulatePartial(watched, port)
      if (result !== 'UNRESOLVED') {
        for (let i = 0; i < masks.length; i++) {
          if ((masks[i] & balls) !== balls || (masks[i] & empties)) continue
          completions++
          if (signatures[i][p] !== result) assert.fail(`${port} ${result} is wrong for ${boards[i]}`)
        }
        return
      }
      assert.ok(unknown >= 0, 'unresolved although every cell read was known')
      for (const value of ['BALL', 'EMPTY']) {
        const ball = value === 'BALL'
        if (ball && placed === 3) continue
        const next = cells.slice()
        next[unknown] = value
        explore(next, ball ? balls | (1 << unknown) : balls, ball ? empties : empties | (1 << unknown), placed + ball)
      }
    })(Array(25).fill('UNKNOWN'), 0, 0, 0)
  })
  assert.equal(completions, 46000, 'each board and port must be covered exactly once')
})

test('every possible single clue gives exactly the matching arrangements', () => {
  for (const port of PORTS)
    for (const outcome of ['HIT', 'REFLECTION', ...PORTS.filter(p => p !== port).map(p => `EXIT:${p}`)]) {
      const clues = [clue(port, outcome)]
      assert.deepEqual(solveBacktracking(clues).candidates, matching(clues), `${port} ${outcome}`)
    }
})

test('all 20 clues of every arrangement return its whole equivalence class', () => {
  signatures.forEach(signature => {
    const clues = PORTS.map((port, p) => clue(port, signature[p]))
    assert.deepEqual(solveBacktracking(clues).candidates, matching(clues))
  })
})

const SCENARIOS = {
  zero: [],
  one: [clue('T2', 'EXIT:L1')],
  demo: [clue('T2', 'EXIT:L1'), clue('L3', 'EXIT:B2')],
  impossible: [clue('T1', 'EXIT:L1'), clue('L1', 'HIT')],
  repeated: [clue('T2', 'HIT'), clue('T2', 'REFLECTION')]
}
const LINE = {
  ENTER_NODE: [2], PRUNE_TOO_MANY: [4], PRUNE_INSUFFICIENT: [5], CHECK_CLUE: [6], CLUE_MATCH: [7],
  CLUE_UNRESOLVED: [7], CLUE_CONTRADICTION: [7], PRUNE_CONTRADICTION: [8], VALID_SOLUTION: [10],
  PLACE_BALL: [12], RECURSIVE_CALL: [13, 16], PLACE_EMPTY: [15], BACKTRACK: [14, 17], EXIT_NODE: [18], SEARCH_COMPLETE: [18]
}

for (const [name, clues] of Object.entries(SCENARIOS)) {
  test(`no pruned node could have held a solution: ${name}`, () => {
    const solutions = matching(clues).map(board => masks[boards.findIndex(b => String(b) === String(board))])
    let balls = 0
    let empties = 0
    solveBacktracking(clues, {
      onEvent(event) {
        assert.ok(LINE[event.eventType].includes(event.pseudocodeLine), event.eventType)
        assert.ok(event.pseudocodeLine <= ALGORITHMS.backtracking.pseudocode.length)
        for (const { key, to } of event.stateDelta ?? []) {
          const bit = 1 << Number(key.slice(5))
          balls = to === 'BALL' ? balls | bit : balls & ~bit
          empties = to === 'EMPTY' ? empties | bit : empties & ~bit
        }
        if (event.eventType.startsWith('PRUNE_')) {
          assert.ok(event.pruningReason)
          assert.ok(!solutions.some(m => (m & balls) === balls && !(m & empties)), `unsafe prune at node ${event.nodeId}`)
        }
      }
    })
    assert.equal(balls | empties, 0, 'the board was not restored')
  })
}

test('observationally equivalent arrangements are both kept', () => {
  const twins = [[0, 2, 22], [2, 20, 22]]
  assert.deepEqual(getSignature(twins[0]), getSignature(twins[1]))
  const clues = PORTS.map((port, p) => clue(port, getSignature(twins[0])[p]))
  assert.deepEqual(solveBacktracking(clues).candidates.map(b => [...b]), twins)
  assert.ok(twins.every(board => matchesClues(board, clues)))
})

test('the same clues always produce the same trace', () => {
  const trace = () => {
    const events = []
    solveBacktracking(SCENARIOS.demo, { onEvent: e => events.push(e) })
    return JSON.stringify(events)
  }
  assert.equal(trace(), trace())
})
