import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlayer, SPEEDS } from '../shared/player.js'
import { syntheticBacktracking } from './fixtures/events.js'

const events = syntheticBacktracking(6)
const same = (a, b) => assert.deepEqual([[...a.vars].sort(), a.counts], [[...b.vars].sort(), b.counts])
const nonZero = counts => Object.fromEntries(Object.entries(counts).filter(([, n]) => n))
const at = p => { const s = createPlayer(events, { checkpointEvery: 1e9 }).snapshot(p); return s }

test('stepping forward and back restores variables and counters exactly', () => {
  const player = createPlayer(events, { checkpointEvery: 16 })
  const history = []
  while (player.position < player.length) {
    history.push([[...player.vars].sort(), nonZero(player.counts)])
    player.stepForward()
  }
  while (player.position > 0) {
    player.stepBackward()
    assert.deepEqual([[...player.vars].sort(), nonZero(player.counts)], history[player.position])
  }
  assert.equal(player.current(), null)
})

test('seeking across checkpoints matches a straight replay', () => {
  const player = createPlayer(events, { checkpointEvery: 16 })
  for (const p of [0, 1, 500, 17, 16, 15, events.length, 3, 250]) {
    player.seek(p)
    assert.equal(player.position, p)
    same({ vars: player.vars, counts: nonZero(player.counts) }, { vars: at(p).vars, counts: nonZero(at(p).counts) })
  }
  player.seek(-5)
  assert.equal(player.position, 0)
  player.seek(1e9)
  assert.equal(player.position, events.length)
})

test('jump finds the next and previous event of a category', () => {
  const player = createPlayer(events)
  assert.ok(player.jump('prune'))
  assert.match(player.current().eventType, /^PRUNE/)
  const first = player.position
  assert.ok(player.jump('prune'))
  assert.ok(player.position > first)
  assert.ok(player.jump('prune', -1))
  assert.equal(player.position, first)
  assert.ok(!player.jump('prune', -1))
  assert.ok(!player.jump('incumbent'))
  assert.throws(() => player.jump('nope'), RangeError)
})

function fakeTimers() {
  let queued = null
  return {
    setTimer: fn => { queued = fn; return 1 },
    clearTimer: () => { queued = null },
    run(ticks) { for (let i = 0; i < ticks && queued; i++) { const fn = queued; queued = null; fn() } },
    get pending() { return queued !== null }
  }
}

test('play advances with speed, pause holds, and playback stops at the end', () => {
  const timers = fakeTimers()
  const player = createPlayer(events, timers)
  player.play()
  timers.run(25) // one second at 1x
  assert.ok(player.position >= 3 && player.position <= 4, String(player.position))
  player.pause()
  assert.ok(!player.playing && !timers.pending)
  player.setSpeed(10)
  const from = player.position
  player.play()
  timers.run(25)
  assert.ok(player.position - from >= 39 && player.position - from <= 40)
  timers.run(1e5)
  assert.equal(player.position, player.length)
  assert.ok(!player.playing)
})

test('instant speed finishes at once, and only listed speeds are allowed', () => {
  assert.deepEqual([...SPEEDS], [0.25, 0.5, 1, 2, 5, 10, Infinity])
  const player = createPlayer(events, fakeTimers())
  player.setSpeed(Infinity)
  player.play()
  assert.equal(player.position, player.length)
  assert.throws(() => player.setSpeed(3), RangeError)
})

test('a very large trace stays responsive', () => {
  const big = syntheticBacktracking(15)
  assert.ok(big.length > 150000)
  const started = performance.now()
  const player = createPlayer(big)
  for (let i = 0; i < 200; i++) player.seek((i * 7919) % big.length)
  assert.ok(performance.now() - started < 5000)
})
