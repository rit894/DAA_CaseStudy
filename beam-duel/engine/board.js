// Board coordinates, ports and arrangements. Shared by every Beam Duel module.
// A cell is an index 0..24 = (row-1)*5 + (column-1). Rows grow downward, columns rightward.
export const SIZE = 5
export const CELL_COUNT = SIZE * SIZE
export const BALL_COUNT = 3

export const UP = Object.freeze([-1, 0])
export const DOWN = Object.freeze([1, 0])
export const LEFT = Object.freeze([0, -1])
export const RIGHT = Object.freeze([0, 1])

const ONE_TO_SIZE = Array.from({ length: SIZE }, (_, i) => i + 1)

// Canonical port order: T1..T5, R1..R5, B1..B5, L1..L5.
export const PORTS = Object.freeze(['T', 'R', 'B', 'L'].flatMap(side => ONE_TO_SIZE.map(n => side + n)))

export const isPort = port => PORTS.includes(port)

export const isInside = (row, col) => row >= 1 && row <= SIZE && col >= 1 && col <= SIZE

export function cellIndex(row, col) {
  if (!Number.isInteger(row) || !Number.isInteger(col) || !isInside(row, col))
    throw new RangeError(`Cell (${row},${col}) is outside the board`)
  return (row - 1) * SIZE + (col - 1)
}

export function cellCoord(index) {
  if (!Number.isInteger(index) || index < 0 || index >= CELL_COUNT)
    throw new RangeError(`Invalid cell index ${index}`)
  return { row: Math.floor(index / SIZE) + 1, col: (index % SIZE) + 1 }
}

export const cellLabel = index => {
  const { row, col } = cellCoord(index)
  return `(${row},${col})`
}

// Start position one step outside the board, plus the inward direction.
export function portEntry(port) {
  if (!isPort(port)) throw new RangeError(`Unknown port ${port}`)
  const side = port[0]
  const n = Number(port.slice(1))
  if (side === 'T') return { row: 0, col: n, dir: DOWN }
  if (side === 'B') return { row: SIZE + 1, col: n, dir: UP }
  if (side === 'L') return { row: n, col: 0, dir: RIGHT }
  return { row: n, col: SIZE + 1, dir: LEFT }
}

// Port at an off-board position reached by a leaving beam.
export function portAt(row, col) {
  if (row < 1 && col >= 1 && col <= SIZE) return 'T' + col
  if (row > SIZE && col >= 1 && col <= SIZE) return 'B' + col
  if (col < 1 && row >= 1 && row <= SIZE) return 'L' + row
  if (col > SIZE && row >= 1 && row <= SIZE) return 'R' + row
  throw new RangeError(`(${row},${col}) is not next to a port`)
}

// Returns a new sorted copy of a legal arrangement: three distinct cells.
export function createBoard(cells) {
  const board = [...cells].sort((a, b) => a - b)
  if (board.length !== BALL_COUNT || new Set(board).size !== BALL_COUNT)
    throw new RangeError(`An arrangement needs ${BALL_COUNT} distinct cells`)
  board.forEach(cellCoord)
  return Object.freeze(board)
}

// Uniform over all C(25,3) arrangements. rng returns a number in [0,1).
export function generateBoard(rng = Math.random) {
  const pool = Array.from({ length: CELL_COUNT }, (_, i) => i)
  for (let i = 0; i < BALL_COUNT; i++) {
    const j = i + Math.floor(rng() * (pool.length - i))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return createBoard(pool.slice(0, BALL_COUNT))
}

// Every legal arrangement in lexicographic order.
export function allBoards() {
  const boards = []
  for (let a = 0; a < CELL_COUNT; a++)
    for (let b = a + 1; b < CELL_COUNT; b++)
      for (let c = b + 1; c < CELL_COUNT; c++) boards.push(Object.freeze([a, b, c]))
  return boards
}
