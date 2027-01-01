// DEVELOPMENT FIXTURE. Hand-written events that exercise the Lab. This is not the
// Backtracking algorithm: its verdicts are invented and say nothing about Beam Duel.
const A = 'backtracking'

export function sampleBacktracking(clues, { onEvent }) {
  let node = 0
  const emit = (eventType, nodeId, parentId, line, explanation, extra = {}) =>
    onEvent({ algorithm: A, eventType, nodeId, parentId, pseudocodeLine: line, explanation: `Sample: ${explanation}`, ...extra })

  // Invented verdicts for the eight leaves, in visiting order.
  const verdicts = ['PRUNE_TOO_MANY', 'VALID_SOLUTION', 'VALID_SOLUTION', 'PRUNE_CONTRADICTION',
    'VALID_SOLUTION', 'PRUNE_INSUFFICIENT', 'PRUNE_CONTRADICTION', 'VALID_SOLUTION']
  let leaf = 0

  ;(function visit(level, parent, decision) {
    const id = node++
    const here = { depth: level, decision, coordinate: level ? level - 1 : undefined }
    emit('ENTER_NODE', id, parent, 2, `entering a node at depth ${level}.`, here)
    if (level === 3) {
      const verdict = verdicts[leaf++]
      const port = clues[0]?.port
      if (verdict === 'VALID_SOLUTION') emit(verdict, id, parent, 10, 'this leaf is marked as a solution.')
      else {
        if (verdict === 'PRUNE_CONTRADICTION' && port) emit('CLUE_CONTRADICTION', id, parent, 7, `clue ${port} is shown as contradicted.`, { port })
        emit(verdict, id, parent, verdict === 'PRUNE_TOO_MANY' ? 4 : verdict === 'PRUNE_INSUFFICIENT' ? 5 : 8,
          'this branch is marked as pruned.', { pruningReason: `Sample ${verdict.slice(6).toLowerCase().replace('_', ' ')} pruning`, port: verdict === 'PRUNE_CONTRADICTION' ? port : undefined })
      }
    } else {
      for (const { port } of clues.slice(0, 2)) emit('CLUE_UNRESOLVED', id, parent, 7, `clue ${port} is shown as undecided.`, { port })
      for (const [type, value, place, call, undo] of [['PLACE_BALL', 'BALL', 12, 13, 14], ['PLACE_EMPTY', 'EMPTY', 15, 16, 17]]) {
        const key = `cell:${level}`
        emit(type, id, parent, place, `trying ${value} in square ${level + 1}.`, { stateDelta: [{ key, from: 'UNKNOWN', to: value }], decision: undefined })
        visit(level + 1, id, value)
        emit('BACKTRACK', id, parent, undo, 'undoing that choice.', { stateDelta: [{ key, from: value, to: 'UNKNOWN' }] })
      }
    }
    emit('EXIT_NODE', id, parent, 18, 'leaving the node.')
  })(0, null)

  emit('SEARCH_COMPLETE', 0, null, 18, 'end of the sample trace.')
  return { complete: true }
}
