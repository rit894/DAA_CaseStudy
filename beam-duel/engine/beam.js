// Deterministic beam traversal. No rendering, no randomness.
import { createBoard, cellIndex, isInside, portEntry, portAt } from './board.js'

export const OUTCOME = Object.freeze({ HIT: 'HIT', REFLECTION: 'REFLECTION', EXIT: 'EXIT' })

// Heading-relative turns, as [rowStep, colStep].
export const turnLeft = ([dr, dc]) => [-dc, dr]
export const turnRight = ([dr, dc]) => [dc, -dr]
export const reverse = ([dr, dc]) => [-dr, -dc]

// Canonical string form: 'HIT', 'REFLECTION' or 'EXIT:B3'.
export const outcomeKey = outcome => outcome.type === OUTCOME.EXIT ? `EXIT:${outcome.port}` : outcome.type

export function parseOutcome(key) {
  if (key === OUTCOME.HIT || key === OUTCOME.REFLECTION) return { type: key }
  const port = /^EXIT:([TRBL][1-5])$/.exec(key)?.[1]
  if (!port) throw new RangeError(`Unknown outcome ${key}`)
  return { type: OUTCOME.EXIT, port }
}

export class BeamLoopError extends Error {}

/**
 * Traces one beam.
 * path: positions visited in order, starting one step outside the entry port.
 *       A leaving beam's last position is outside the board.
 * deflections: every turn or reversal, with the balls that caused it.
 */
export function simulateBeamDetailed(board, port) {
  const balls = new Set(createBoard(board))
  const ballAt = (r, c) => isInside(r, c) && balls.has(cellIndex(r, c))
  let { row, col, dir } = portEntry(port)
  const path = [{ row, col }]
  const deflections = []
  const seen = new Set()
  let entering = true

  const finish = (outcome, extra) => ({
    port, outcome, key: outcomeKey(outcome), path, deflections,
    absorbedAt: null, exitPort: null, reflectionCause: null, ...extra
  })

  for (;;) {
    const state = `${row},${col},${dir}`
    // Unreachable for a beam that starts outside; fail loudly rather than invent a result.
    if (seen.has(state)) throw new BeamLoopError(`Beam from ${port} repeated state ${state} on board ${[...balls]}`)
    seen.add(state)

    const [dr, dc] = dir
    const ahead = [row + dr, col + dc]
    // Rule 1: direct absorption outranks any diagonal interaction.
    if (ballAt(...ahead)) return finish({ type: OUTCOME.HIT }, { absorbedAt: cellIndex(...ahead) })

    const diagonal = side => [ahead[0] + side[0], ahead[1] + side[1]]
    const leftCell = diagonal(turnLeft(dir))
    const rightCell = diagonal(turnRight(dir))
    const left = ballAt(...leftCell)
    const right = ballAt(...rightCell)

    if (left || right) {
      const causes = [left && cellIndex(...leftCell), right && cellIndex(...rightCell)].filter(c => c !== false)
      // Rule 2: a diagonal ball at the entrance reflects immediately.
      if (entering) return finish({ type: OUTCOME.REFLECTION }, { reflectionCause: 'ENTRANCE' })
      // Rules 3 and 4: change heading, then re-examine from the same position.
      const kind = left && right ? 'REVERSE' : left ? 'RIGHT' : 'LEFT'
      dir = kind === 'REVERSE' ? reverse(dir) : kind === 'RIGHT' ? turnRight(dir) : turnLeft(dir)
      deflections.push({ row, col, kind, balls: causes })
      continue
    }

    // Rule 5: advance.
    row += dr
    col += dc
    entering = false
    path.push({ row, col })

    // Rule 6: exit. Leaving by the entry port counts as a reflection.
    if (!isInside(row, col)) {
      const exit = portAt(row, col)
      return exit === port
        ? finish({ type: OUTCOME.REFLECTION }, { reflectionCause: 'RETURN', exitPort: exit })
        : finish({ type: OUTCOME.EXIT, port: exit }, { exitPort: exit })
    }
  }
}

// Public result only: never exposes the internal path.
export const simulateBeam = (board, port) => simulateBeamDetailed(board, port).outcome
