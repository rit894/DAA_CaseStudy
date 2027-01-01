// A signature is the ordered outcome keys of all 20 ports.
import { PORTS } from './board.js'
import { simulateBeam, outcomeKey, parseOutcome } from './beam.js'

export const getSignature = board => PORTS.map(port => outcomeKey(simulateBeam(board, port)))

export const signatureKey = signature => signature.join('|')

// Two arrangements are observationally equivalent when no beam can tell them apart.
export const areEquivalent = (a, b) => signatureKey(getSignature(a)) === signatureKey(getSignature(b))

// A clue is { port, outcome } where outcome is a key string.
export function makeClue(port, outcome) {
  if (!PORTS.includes(port)) throw new RangeError(`Unknown port ${port}`)
  const key = typeof outcome === 'string' ? outcome : outcomeKey(outcome)
  parseOutcome(key)
  return Object.freeze({ port, outcome: key })
}

export const matchesClues = (board, clues) =>
  clues.every(({ port, outcome }) => outcomeKey(simulateBeam(board, port)) === outcome)

// Groups arrangements into observational classes, keeping first-seen order.
export function groupBySignature(boards) {
  const groups = new Map()
  for (const board of boards) {
    const signature = getSignature(board)
    const key = signatureKey(signature)
    if (!groups.has(key)) groups.set(key, { key, signature, boards: [] })
    groups.get(key).boards.push(board)
  }
  return [...groups.values()]
}
