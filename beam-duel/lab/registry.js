// What the Lab can run. Solver owners: put your module in place and set ready to true.
import { ALGORITHM } from '../shared/contracts.js'
import { makeClue } from '../engine/signature.js'
import { PSEUDOCODE } from './pseudocode.js'

const url = path => new URL(path, import.meta.url).href

export const ALGORITHMS = Object.freeze({
  [ALGORITHM.BACKTRACKING]: {
    id: ALGORITHM.BACKTRACKING,
    title: 'Backtracking',
    question: 'Where could the balls be?',
    owner: 'Yash, Phase 3',
    ready: true,
    moduleUrl: url('../backtracking/solver.js'),
    exportName: 'solveBacktracking',
    sample: { moduleUrl: url('./fixtures/backtracking-sample.js'), exportName: 'sampleBacktracking' },
    pseudocode: PSEUDOCODE[ALGORITHM.BACKTRACKING]
  },
  [ALGORITHM.BRANCH_AND_BOUND]: {
    id: ALGORITHM.BRANCH_AND_BOUND,
    title: 'Branch and Bound',
    question: 'Which beam should be fired next?',
    owner: 'MNSS, Phase 6',
    ready: true,
    // Backtracking finds the candidates, then Branch and Bound chooses the beam.
    moduleUrl: url('./pipeline.js'),
    exportName: 'recommendShot',
    sample: { moduleUrl: url('./fixtures/bnb-sample.js'), exportName: 'sampleBranchAndBound' },
    pseudocode: PSEUDOCODE[ALGORITHM.BRANCH_AND_BOUND]
  }
})

// Above this many physical candidates a Branch and Bound search runs without a tree.
export const DETAIL_LIMIT = 50

const clues = list => Object.freeze(list.map(([port, outcome]) => makeClue(port, outcome)))

export const SCENARIOS = Object.freeze([
  { id: 'none', title: 'No clues', clues: clues([]) },
  { id: 'demo', title: 'Main demonstration', clues: clues([['T2', 'EXIT:L1'], ['L3', 'EXIT:B2']]) },
  { id: 'physics', title: 'Beam physics', clues: clues([['T3', 'HIT'], ['T2', 'EXIT:L2'], ['T4', 'REFLECTION']]) },
  // T1 leaving at L1 means L1 leaves at T1, so L1 cannot also be a hit.
  { id: 'impossible', title: 'Contradiction', clues: clues([['T1', 'EXIT:L1'], ['L1', 'HIT']]) }
])
