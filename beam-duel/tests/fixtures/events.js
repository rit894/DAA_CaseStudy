// TEST FIXTURE. Synthetic events for exercising playback and trees. Not algorithm output.
// A full binary tree over "depth" cells, with leaves alternately pruned and successful.
export function syntheticBacktracking(depth = 2) {
  const events = []
  let nextNode = 0
  const push = (eventType, node, parent, extra) =>
    events.push({ algorithm: 'backtracking', eventId: events.length, eventType, nodeId: node, parentId: parent, ...extra })

  ;(function visit(level, parent, decision) {
    const node = nextNode++
    push('ENTER_NODE', node, parent, { depth: level, decision, coordinate: level ? level - 1 : undefined })
    if (level === depth) {
      if (node % 2) push('PRUNE_TOO_MANY', node, parent, { pruningReason: 'Fixture pruning' })
      else push('VALID_SOLUTION', node, parent)
    } else {
      for (const [place, value] of [['PLACE_BALL', 'BALL'], ['PLACE_EMPTY', 'EMPTY']]) {
        const key = `cell:${level}`
        push(place, node, parent, { stateDelta: [{ key, from: 'UNKNOWN', to: value }] })
        visit(level + 1, node, value)
        push('BACKTRACK', node, parent, { stateDelta: [{ key, from: value, to: 'UNKNOWN' }] })
      }
    }
    push('EXIT_NODE', node, parent)
  })(0, null)
  return events
}
