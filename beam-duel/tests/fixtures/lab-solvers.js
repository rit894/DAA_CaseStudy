// TEST FIXTURE standing in for the real solvers, to check how the Lab calls them.
import { allBoards, matchesClues } from '../../engine/index.js'

export function solveBacktracking(clues, { onEvent }) {
  onEvent?.({ algorithm: 'backtracking', eventType: 'ENTER_NODE', nodeId: 0, parentId: null })
  onEvent?.({ algorithm: 'backtracking', eventType: 'EXIT_NODE', nodeId: 0, parentId: null })
  return { candidates: allBoards().filter(b => matchesClues(b, clues)), statistics: {}, complete: true }
}

export function findBestShot(candidates, { onEvent }) {
  onEvent?.({ algorithm: 'branch-and-bound', eventType: 'CREATE_STATE', nodeId: 0, parentId: null })
  return { statistics: { received: candidates.length, traced: !!onEvent } }
}
