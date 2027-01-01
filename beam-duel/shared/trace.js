// Collects solver events into a trace. No DOM.
import { eventProblems, ALGORITHM, BACKTRACKING_EVENT } from './contracts.js'

export const MAX_EVENTS = 400000

/**
 * record(event) validates and stores one event, numbering it if needed.
 * Past maxEvents nothing more is stored and the trace is marked truncated.
 */
export function createRecorder({ algorithm, maxEvents = MAX_EVENTS } = {}) {
  const events = []
  let dropped = 0

  function record(event) {
    const full = { algorithm, ...event, eventId: events.length + dropped }
    const problems = eventProblems(full)
    if (problems.length) throw new Error(`Bad ${full.eventType} event: ${problems.join('; ')}`)
    if (events.length < maxEvents) events.push(full)
    else dropped++
    return full
  }

  const trace = () => ({ algorithm, events, dropped, truncated: dropped > 0 })
  return Object.freeze({ record, trace })
}

// Structural checks for a complete trace. Solver tests can assert this returns [].
export function traceProblems(events) {
  const problems = []
  const parents = new Map()
  const entered = new Map()
  const exited = new Map()
  const values = new Map()
  const bump = (map, id) => map.set(id, (map.get(id) ?? 0) + 1)

  for (const event of events) {
    const { nodeId, parentId, eventType } = event
    if (!parents.has(nodeId)) {
      const parent = parentId ?? null
      if (parent !== null && !parents.has(parent)) problems.push(`node ${nodeId} appears before its parent ${parent}`)
      parents.set(nodeId, parent)
    } else if (parentId !== undefined && (parentId ?? null) !== parents.get(nodeId)) {
      problems.push(`node ${nodeId} changes parent`)
    }
    for (const { key, from, to } of event.stateDelta ?? []) {
      if (values.has(key) && values.get(key) !== from) problems.push(`event ${event.eventId} has a wrong "from" for ${key}`)
      values.set(key, to)
    }
    if (eventType === BACKTRACKING_EVENT.ENTER_NODE) bump(entered, nodeId)
    if (eventType === BACKTRACKING_EVENT.EXIT_NODE) bump(exited, nodeId)
  }

  if (events[0]?.algorithm === ALGORITHM.BACKTRACKING)
    for (const id of parents.keys())
      if (entered.get(id) !== 1 || exited.get(id) !== 1)
        problems.push(`node ${id} has ${entered.get(id) ?? 0} ENTER_NODE and ${exited.get(id) ?? 0} EXIT_NODE`)
  return problems
}
