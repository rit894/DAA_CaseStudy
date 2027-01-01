// Two-player match rules. No DOM. The hidden arrangement never leaves this closure
// until the match has been won.
import {
  PORTS, createBoard, generateBoard, simulateBeamDetailed, getSignature, signatureKey, makeClue
} from '../engine/index.js'

const cleanName = (name, i) => String(name ?? '').trim().slice(0, 20) || `Player ${i + 1}`

export function createMatch({ names = [], rng = Math.random, board, starter = 0 } = {}) {
  if (starter !== 0 && starter !== 1) throw new RangeError('starter must be 0 or 1')
  const hidden = board ? createBoard(board) : generateBoard(rng)
  const secret = signatureKey(getSignature(hidden))
  const players = [0, 1].map(i => cleanName(names[i], i))
  const penalties = [0, 0]
  const clues = []
  const log = []
  let current = starter
  let winner = null
  let result = null

  const requirePlaying = () => {
    if (winner !== null) throw new Error('The match is over')
  }

  // Spec scheduler: advance, consume one pending penalty, repeat until someone may play.
  function advance() {
    for (;;) {
      current = 1 - current
      if (penalties[current] === 0) return
      penalties[current]--
      log.push(Object.freeze({ type: 'SKIP', player: current }))
    }
  }

  // The port whose earlier shot already fixes this one's outcome (beams are reversible).
  const reverseOf = port => clues.find(c => c.outcome === `EXIT:${port}`)?.port ?? null

  const isUsed = port => clues.some(c => c.port === port)

  function fire(port) {
    requirePlaying()
    if (!PORTS.includes(port)) throw new RangeError(`Unknown port ${port}`)
    if (isUsed(port)) throw new Error(`${port} has already been fired`)
    const redundantWith = reverseOf(port)
    const clue = makeClue(port, simulateBeamDetailed(hidden, port).outcome)
    const player = current
    clues.push(clue)
    log.push(Object.freeze({ type: 'SHOT', player, ...clue, redundantWith }))
    advance()
    return { ...clue, player, redundantWith }
  }

  function guess(cells) {
    requirePlaying()
    const attempt = createBoard(cells)
    const player = current
    const correct = signatureKey(getSignature(attempt)) === secret
    if (correct) {
      winner = player
      result = Object.freeze({
        winner,
        match: attempt.every((c, i) => c === hidden[i]) ? 'EXACT' : 'EQUIVALENT',
        guess: attempt,
        hidden
      })
      log.push(Object.freeze({ type: 'WIN', player }))
      return { correct, ...result }
    }
    // The wrong cells are deliberately not recorded: guesses are private.
    penalties[player]++
    log.push(Object.freeze({ type: 'WRONG_GUESS', player }))
    advance()
    return { correct, player }
  }

  // A snapshot safe to show both players.
  const state = () => ({
    players: [...players],
    current,
    starter,
    penalties: [...penalties],
    clues: [...clues],
    log: [...log],
    availablePorts: PORTS.filter(p => !isUsed(p)),
    winner,
    result
  })

  // Internal paths are available only after the match.
  function replay(port) {
    if (winner === null) throw new Error('Beam paths stay hidden until the match is won')
    return simulateBeamDetailed(hidden, port)
  }

  return Object.freeze({ fire, guess, state, replay, reverseOf })
}

// A series keeps names and scores across rematches; the starting player alternates.
export function createSeries({ names = [], rng = Math.random, createBoardFor } = {}) {
  const wins = [0, 0]
  let round = 0
  let match
  let counted = false

  function deal() {
    match = createMatch({ names, rng, starter: round % 2, board: createBoardFor?.(round) })
    counted = false
    return match
  }
  deal()

  function score() {
    const { winner } = match.state()
    if (winner !== null && !counted) {
      wins[winner]++
      counted = true
    }
    return [...wins]
  }

  return Object.freeze({
    get match() { return match },
    get round() { return round + 1 },
    score,
    rematch() {
      score()
      round++
      return deal()
    }
  })
}
