// DEVELOPMENT FIXTURE. Hand-written events that exercise the Lab. This is not Branch and
// Bound: ports "A" to "C", outcomes and numbers are placeholders.
const A = 'branch-and-bound'

export function sampleBranchAndBound(candidates, { onEvent }) {
  const emit = (eventType, nodeId, parentId, line, explanation, extra = {}) =>
    onEvent({ algorithm: A, eventType, nodeId, parentId, pseudocodeLine: line, explanation: `Sample: ${explanation}`, ...extra })
  const boards = [[0, 6, 12], [4, 12, 20], [2, 10, 24]]

  emit('CREATE_STATE', 0, null, 1, 'the starting set.', { candidateCount: 3, signatureCount: 3, boards })

  emit('SELECT_PORT', 1, 0, 3, 'considering port A.', { port: 'A' })
  emit('PARTITION_CANDIDATES', 1, 0, 4, 'splitting by placeholder outcomes.', { port: 'A' })
  emit('CREATE_OUTCOME', 2, 1, 4, 'first outcome.', { outcome: 'x', candidateCount: 1, boards: [boards[0]] })
  emit('TERMINAL_CLASS', 2, 1, 2, 'one class left.')
  emit('CREATE_OUTCOME', 3, 1, 4, 'second outcome.', { outcome: 'y', candidateCount: 2, boards: boards.slice(1) })
  emit('CALCULATE_LOWER_BOUND', 3, 1, 5, 'placeholder bound.', { lowerBound: 1 })
  emit('RETURN_COST', 3, 1, 12, 'placeholder cost.', { upperBound: 1 })
  emit('UPDATE_INCUMBENT', 1, 0, 11, 'port A becomes the best so far.', { incumbent: 2, port: 'A' })

  emit('SELECT_PORT', 4, 0, 3, 'considering port B.', { port: 'B' })
  emit('CALCULATE_LOWER_BOUND', 4, 0, 5, 'placeholder bound.', { lowerBound: 2 })
  emit('COMPARE_BOUND', 4, 0, 6, 'bound 2 against best 2.', { lowerBound: 2, incumbent: 2 })
  emit('PRUNE_BY_BOUND', 4, 0, 6, 'port B cannot improve.', { pruningReason: 'Sample bound 2 ≥ best 2' })

  emit('SKIP_UNINFORMATIVE_PORT', 5, 0, 3, 'port C does not split the set.', { port: 'C' })
  emit('OPTIMAL_PORT_FOUND', 1, 0, 12, 'end of the search.', { port: 'A' })
  emit('RETURN_COST', 0, null, 12, 'placeholder total.', { upperBound: 2 })
  emit('SEARCH_COMPLETE', 0, null, 12, 'end of the sample trace.')
  return { status: 'SAMPLE' }
}
