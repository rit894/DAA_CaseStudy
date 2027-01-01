import test from 'node:test'
import assert from 'node:assert/strict'
import { refusal, clueKey } from '../game/assist.js'
import { createMatch } from '../game/match.js'

const match = createMatch({ board: [0, 7, 19] })
match.fire('T3')
const state = match.state()
const game = { demo: true, match: 'm1', mode: 'play', clues: clueKey(state.clues), availablePorts: state.availablePorts }
const request = { match: 'm1', port: 'R2', clues: game.clues }

test('a current recommendation for an unused port is accepted', () => {
  assert.equal(refusal(request, game), null)
})

test('stale, foreign, used or ill-timed recommendations are refused', () => {
  assert.match(refusal(request, { ...game, demo: false }), /another match/)
  assert.match(refusal({ ...request, match: 'old' }, game), /another match/)
  assert.match(refusal({ ...request, clues: '' }, game), /out of date/)
  assert.match(refusal({ ...request, port: 'T3' }, game), /cannot be fired/)
  assert.match(refusal(request, { ...game, mode: 'guess' }), /private guess/)
  assert.match(refusal(request, { ...game, mode: 'won' }), /over/)
})
