import test from 'node:test'
import assert from 'node:assert/strict'
import { cellIndex as at } from '../engine/index.js'
import { createMatch, createSeries } from '../game/match.js'

const demo = [at(1, 5), at(3, 3), at(5, 1)]
const wrong = [0, 1, 2]
const newMatch = extra => createMatch({ names: ['Asha', 'Ben'], board: demo, ...extra })

test('players alternate and share every clue', () => {
  const m = newMatch()
  assert.deepEqual(m.fire('T3'), { port: 'T3', outcome: 'HIT', player: 0, redundantWith: null })
  assert.equal(m.state().current, 1)
  assert.equal(m.fire('T2').outcome, 'EXIT:L2')
  assert.equal(m.state().current, 0)
  assert.deepEqual(m.state().clues.map(c => c.port), ['T3', 'T2'])
})

test('a used entrance cannot be fired again', () => {
  const m = newMatch()
  m.fire('T3')
  assert.throws(() => m.fire('T3'), /already/)
  assert.throws(() => m.fire('Z1'), RangeError)
  assert.equal(m.state().current, 1)
})

test('a reverse shot is allowed but flagged as adding nothing', () => {
  const m = newMatch()
  m.fire('T2')
  assert.equal(m.reverseOf('L2'), 'T2')
  assert.equal(m.reverseOf('T1'), null)
  assert.equal(m.fire('L2').redundantWith, 'T2')
})

test('a wrong guess costs the next turn and stays private', () => {
  const m = newMatch()
  assert.deepEqual(m.guess(wrong), { correct: false, player: 0 })
  assert.equal(m.state().current, 1)
  m.fire('T1')
  // Asha is skipped, so Ben plays twice.
  assert.equal(m.state().current, 1)
  assert.deepEqual(m.state().penalties, [0, 0])
  assert.deepEqual(m.state().log.map(e => e.type), ['WRONG_GUESS', 'SHOT', 'SKIP'])
  assert.ok(!JSON.stringify(m.state()).includes('[0,1,2]'))
})

test('double penalty skips both and returns control to the second player', () => {
  const m = newMatch()
  m.fire('T1')
  m.guess(wrong) // Ben misses: his skip stays pending while Asha plays
  assert.equal(m.state().current, 0)
  assert.deepEqual(m.state().penalties, [0, 1])
  m.guess(wrong) // Asha misses too
  assert.equal(m.state().current, 1)
  assert.deepEqual(m.state().penalties, [0, 0])
  assert.deepEqual(m.state().log.slice(-2), [{ type: 'SKIP', player: 1 }, { type: 'SKIP', player: 0 }])
})

test('exact and equivalent guesses both win, and only then is the board revealed', () => {
  const m = newMatch()
  assert.throws(() => m.replay('T1'), /hidden/)
  assert.equal(m.state().result, null)
  const won = m.guess([demo[2], demo[0], demo[1]])
  assert.equal(won.match, 'EXACT')
  assert.equal(m.state().winner, 0)
  assert.equal(m.replay('T3').key, 'HIT')
  assert.throws(() => m.fire('T1'), /over/)

  const twin = createMatch({ board: [at(1, 1), at(1, 3), at(5, 3)] })
  assert.equal(twin.guess([at(1, 3), at(5, 1), at(5, 3)]).match, 'EQUIVALENT')
})

test('matching only the observed clues is not enough to win', () => {
  const m = newMatch()
  // (3,3) (5,4) (5,5) agrees that T3 is a HIT, but differs on other ports.
  m.fire('T3')
  assert.equal(m.guess([at(3, 3), at(5, 4), at(5, 5)]).correct, false)
})

test('the public state never contains the hidden arrangement during play', () => {
  const m = newMatch()
  m.fire('T3')
  assert.equal(m.state().result, null)
  assert.ok(!JSON.stringify(m).includes('hidden'))
  assert.ok(!JSON.stringify(m.state()).includes(JSON.stringify(demo.slice().sort((a, b) => a - b))))
})

test('all 20 ports can be used up, leaving only guesses', () => {
  const m = newMatch()
  for (const port of m.state().availablePorts) m.fire(port)
  assert.equal(m.state().availablePorts.length, 0)
  assert.equal(m.guess(demo).correct, true)
})

test('a rematch keeps names and score and alternates the starter', () => {
  const series = createSeries({ names: ['Asha', 'Ben'], createBoardFor: () => demo })
  series.match.guess(demo)
  assert.deepEqual(series.score(), [1, 0])
  assert.deepEqual(series.score(), [1, 0], 'counted once')
  series.rematch()
  assert.equal(series.round, 2)
  assert.equal(series.match.state().current, 1)
  assert.deepEqual(series.match.state().clues, [])
  series.match.guess(demo)
  assert.deepEqual(series.score(), [1, 1])
})

test('blank names get defaults', () => {
  assert.deepEqual(createMatch({ names: ['  ', undefined] }).state().players, ['Player 1', 'Player 2'])
})
