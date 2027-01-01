// The Branch and Bound route: public clues -> Backtracking -> candidate arrangements -> optimiser.
// Runs in the solver worker. Nothing here can see a hidden board.
import { solveBacktracking } from '../backtracking/solver.js'
import { findBestShot, evaluateRootPorts } from '../bnb/solver.js'
import { groupBySignature } from '../engine/signature.js'
import { DETAIL_LIMIT } from './registry.js'

function candidatesFrom(clues) {
  const { candidates, statistics } = solveBacktracking(clues)
  return { candidates, statistics }
}

export function recommendShot(clues, { usedPorts = [], onEvent, onProgress, budgetMs } = {}) {
  const { candidates, statistics } = candidatesFrom(clues)
  const detail = candidates.length <= DETAIL_LIMIT
  const result = findBestShot(candidates, { usedPorts, onEvent: detail ? onEvent : undefined, onProgress, budgetMs })
  return {
    ...result,
    candidateCount: candidates.length,
    signatureCount: groupBySignature(candidates).length,
    candidateRecursiveCalls: statistics.recursiveCalls,
    candidateMs: statistics.computeMs,
    detail
  }
}

// Every first beam's exact worst case. Only offered for candidate sets small enough to be quick.
export function comparePorts(clues, { usedPorts = [], budgetMs } = {}) {
  const { candidates } = candidatesFrom(clues)
  if (candidates.length > DETAIL_LIMIT) throw new Error(`Comparison is limited to ${DETAIL_LIMIT} candidates`)
  return evaluateRootPorts(candidates, { usedPorts, budgetMs })
}
