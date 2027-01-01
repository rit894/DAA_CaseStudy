// Contracts shared by the solvers, the Algorithm Lab and the dashboard.
// Changing a name or shape here affects every team member: update TEAM_HANDOFF.md too.

export const ALGORITHM = Object.freeze({ BACKTRACKING: 'backtracking', BRANCH_AND_BOUND: 'branch-and-bound' })

const names = list => Object.freeze(Object.fromEntries(list.map(n => [n, n])))

export const BACKTRACKING_EVENT = names([
  'ENTER_NODE', 'PLACE_BALL', 'PLACE_EMPTY', 'CHECK_CLUE', 'CLUE_MATCH', 'CLUE_UNRESOLVED',
  'CLUE_CONTRADICTION', 'PRUNE_TOO_MANY', 'PRUNE_INSUFFICIENT', 'PRUNE_CONTRADICTION',
  'VALID_SOLUTION', 'BACKTRACK', 'EXIT_NODE', 'SEARCH_COMPLETE', 'RECURSIVE_CALL'
])

export const BNB_EVENT = names([
  'CREATE_STATE', 'SELECT_PORT', 'PARTITION_CANDIDATES', 'CREATE_OUTCOME', 'CALCULATE_LOWER_BOUND',
  'CALCULATE_UPPER_BOUND', 'COMPARE_BOUND', 'UPDATE_INCUMBENT', 'PRUNE_BY_BOUND', 'PRUNE_WORST_CASE',
  'SKIP_UNINFORMATIVE_PORT', 'TERMINAL_CLASS', 'RETURN_COST', 'OPTIMAL_PORT_FOUND',
  'SEARCH_INCOMPLETE', 'SEARCH_COMPLETE', 'RECURSIVE_CALL'
])

const EVENTS_BY_ALGORITHM = {
  [ALGORITHM.BACKTRACKING]: BACKTRACKING_EVENT,
  [ALGORITHM.BRANCH_AND_BOUND]: BNB_EVENT
}

const EVENT_FIELDS = new Set([
  'eventId', 'algorithm', 'eventType', 'nodeId', 'parentId', 'depth', 'decision', 'coordinate', 'port',
  'outcome', 'candidateCount', 'signatureCount', 'lowerBound', 'upperBound', 'incumbent',
  'pruningReason', 'pseudocodeLine', 'stateDelta', 'explanation', 'boards', 'cutoff'
])

// Returns a list of problems; an empty list means the event follows the contract.
export function eventProblems(event) {
  const problems = []
  const types = EVENTS_BY_ALGORITHM[event.algorithm]
  if (!types) problems.push(`unknown algorithm ${event.algorithm}`)
  else if (!types[event.eventType]) problems.push(`unknown eventType ${event.eventType}`)
  for (const field of ['eventId', 'nodeId'])
    if (!Number.isInteger(event[field]) || event[field] < 0) problems.push(`${field} must be a non-negative integer`)
  if (event.parentId !== undefined && event.parentId !== null && !Number.isInteger(event.parentId))
    problems.push('parentId must be an integer or null')
  if (event.stateDelta !== undefined &&
      !(Array.isArray(event.stateDelta) && event.stateDelta.every(d => typeof d?.key === 'string' && 'from' in d && 'to' in d)))
    problems.push('stateDelta must be a list of {key, from, to}')
  for (const field of Object.keys(event))
    if (!EVENT_FIELDS.has(field)) problems.push(`unknown field ${field}`)
  return problems
}

/**
 * @typedef {number} Cell               0..24 = (row-1)*5 + (col-1)
 * @typedef {readonly Cell[]} Board     three distinct cells, ascending
 * @typedef {{port:string, outcome:string}} Clue   outcome is 'HIT' | 'REFLECTION' | 'EXIT:<port>'
 *
 * @typedef {Object} BacktrackingResult
 * @property {Board[]} candidates       every arrangement matching the clues, lexicographic order
 * @property {Object} statistics        counters listed in TEAM_HANDOFF.md
 * @property {boolean} complete         false when cancelled or over budget
 *
 * @typedef {Object} BestShotResult
 * @property {?string} port             null when one signature class remains
 * @property {number} lowerBound
 * @property {number} upperBound
 * @property {'OPTIMAL'|'INCOMPLETE'|'SOLVED'|'INCONSISTENT'} status
 *   SOLVED: one signature class remains. INCONSISTENT: no arrangement matches; both bounds are null.
 *
 * In events, lowerBound and upperBound are proven bounds (equal means exact). cutoff is the cost a
 * branch must beat, and incumbent the best cost found so far; neither is a bound on the node.
 * @property {Object} statistics
 *
 * solveBacktracking(clues: Clue[], options: {onEvent?}) => BacktrackingResult
 * findBestShot(candidates: Board[], options: {usedPorts?, onEvent?, onProgress?, budgetMs?}) => BestShotResult
 * Neither function may receive the hidden arrangement.
 */
