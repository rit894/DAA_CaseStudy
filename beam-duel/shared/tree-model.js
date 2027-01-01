// Builds a tree from a trace, keeping each node's history so that its appearance
// at any playback position can be looked up directly. No DOM.

const STATUS_AFTER = {
  PRUNE_TOO_MANY: 'pruned', PRUNE_INSUFFICIENT: 'pruned', PRUNE_CONTRADICTION: 'pruned',
  PRUNE_BY_BOUND: 'pruned', PRUNE_WORST_CASE: 'pruned', SKIP_UNINFORMATIVE_PORT: 'skipped',
  VALID_SOLUTION: 'success', TERMINAL_CLASS: 'success', OPTIMAL_PORT_FOUND: 'success',
  EXIT_NODE: 'explored', RETURN_COST: 'explored'
}
// A verdict is not overwritten by simply leaving the node.
const FINAL = new Set(['pruned', 'success', 'skipped'])
const KIND_FROM = { SELECT_PORT: 'decision', SKIP_UNINFORMATIVE_PORT: 'decision', CREATE_OUTCOME: 'outcome' }

// What a node is comes from the event that created it. Later events may mention another
// port or square (a clue being checked, the next cell being tried) without renaming it.
const IDENTITY_FIELDS = ['decision', 'coordinate', 'port', 'outcome']
const PROGRESS_FIELDS = ['candidateCount', 'signatureCount', 'lowerBound', 'upperBound', 'incumbent', 'cutoff', 'pruningReason', 'boards']

export function buildTree(events) {
  const nodes = new Map()
  const roots = []
  const incumbentOf = new Map() // parent id -> node currently holding the best cost

  events.forEach((event, index) => {
    let node = nodes.get(event.nodeId)
    const created = !node
    if (created) {
      const parent = event.parentId == null ? null : nodes.get(event.parentId) ?? null
      node = {
        id: event.nodeId, parent, children: [], kind: 'state', first: index, events: [],
        status: [], incumbent: [], data: {}, depth: parent ? parent.depth + 1 : 0, hasSuccess: false
      }
      nodes.set(node.id, node)
      if (parent) parent.children.push(node)
      else roots.push(node)
    }
    node.events.push(index)
    if (KIND_FROM[event.eventType]) node.kind = KIND_FROM[event.eventType]
    for (const field of created ? [...IDENTITY_FIELDS, ...PROGRESS_FIELDS] : PROGRESS_FIELDS)
      if (event[field] !== undefined) node.data[field] = event[field]

    const next = STATUS_AFTER[event.eventType]
    if (next) {
      const now = node.status.at(-1)?.[1]
      if (!(next === 'explored' && FINAL.has(now))) node.status.push([index, next])
      if (next === 'success')
        for (let n = node; n && !n.hasSuccess; n = n.parent) n.hasSuccess = true
    }
    // The route from the root to each real solution, for highlighting.
    if (event.eventType === 'VALID_SOLUTION')
      for (let n = node; n && n.solutionAt === undefined; n = n.parent) n.solutionAt = index
    // The optimiser names the winning port on the state's event; mark that port's node.
    if (event.eventType === 'OPTIMAL_PORT_FOUND') {
      const best = node.children.find(child => child.data.port === event.port)
      if (best) best.optimalAt = index
    }
    if (event.eventType === 'UPDATE_INCUMBENT') {
      const key = node.parent?.id ?? null
      const previous = incumbentOf.get(key)
      if (previous && previous !== node) previous.incumbent.push([index, false])
      node.incumbent.push([index, true])
      incumbentOf.set(key, node)
    }
  })
  return { nodes, roots }
}

// Last value recorded before "position" events had been applied.
function valueAt(history, position, fallback) {
  for (let i = history.length - 1; i >= 0; i--) if (history[i][0] < position) return history[i][1]
  return fallback
}

export const statusAt = (node, position) =>
  node.first >= position ? 'unexplored' : valueAt(node.status, position, 'open')

export const incumbentAt = (node, position) => valueAt(node.incumbent, position, false)

export const onSolutionPath = (node, position) => node.solutionAt !== undefined && node.solutionAt < position
export const isOptimalAt = (node, position) => node.optimalAt !== undefined && node.optimalAt < position

// What was known about a node after "position" events. Identity is fixed at creation;
// counts, bounds and reasons must not appear before the events that established them.
export function dataAt(node, events, position) {
  const data = {}
  for (const field of IDENTITY_FIELDS) if (node.data[field] !== undefined) data[field] = node.data[field]
  for (const index of node.events) {
    if (index >= position) break
    for (const field of PROGRESS_FIELDS) if (events[index][field] !== undefined) data[field] = events[index][field]
  }
  return data
}

export function pathTo(node) {
  const path = []
  for (let n = node; n; n = n.parent) path.push(n)
  return path.reverse()
}

// Opens nodes breadth-first until about "budget" nodes are on screen.
export function initialExpansion(tree, budget = 250) {
  const open = new Set()
  const queue = [...tree.roots]
  let shown = queue.length
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head]
    if (!node.children.length || shown + node.children.length > budget) continue
    open.add(node.id)
    shown += node.children.length
    queue.push(...node.children)
  }
  return open
}

export const FILTERS = Object.freeze(['all', 'success', 'no-pruned'])

/**
 * Tidy layout of the visible part of the tree: leaves take successive columns and each
 * parent is centred over its children. isOpen(node) says whether children are shown.
 */
export function layoutTree(tree, isOpen, { filter = 'all', columnWidth = 74, rowHeight = 86 } = {}) {
  const keep = child =>
    filter === 'success' ? child.hasSuccess :
    filter === 'no-pruned' ? child.status.at(-1)?.[1] !== 'pruned' : true
  const items = new Map()
  let column = 0

  const place = (node, row) => {
    const children = isOpen(node) ? node.children.filter(keep) : []
    const placed = children.map(child => place(child, row + 1))
    const x = placed.length ? (placed[0].x + placed.at(-1).x) / 2 : column++ * columnWidth
    const item = { node, x, y: row * rowHeight, hidden: node.children.length - children.length }
    items.set(node.id, item)
    return item
  }
  for (const root of tree.roots) place(root, 0)
  return { items, width: Math.max(0, column - 1) * columnWidth }
}
