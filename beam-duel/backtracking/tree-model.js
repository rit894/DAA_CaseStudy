// Pure Backtracking recursion tree builder and layout module (Phase 4, Yash).
// Draws each actual BALL/EMPTY decision, marks pruning reasons, highlights every
// successful root-to-solution path, and keeps all recorded cuts and solutions accessible.

import { BACKTRACKING_EVENT } from '../shared/contracts.js'
import { PRUNE_TYPES } from './playback.js'

/**
 * Builds the recursion tree up to upToEventIndex inclusive.
 */
export function buildBacktrackingTree(events, upToEventIndex = events.length - 1) {
  const nodes = new Map()
  const roots = []
  const cuts = []
  const solutions = []
  const limit = Math.min(events.length - 1, upToEventIndex)

  for (let i = 0; i <= limit; i++) {
    const ev = events[i]
    let node = nodes.get(ev.nodeId)
    if (!node) {
      node = {
        id: ev.nodeId,
        parentId: ev.parentId ?? null,
        depth: ev.depth ?? 0,
        decision: ev.decision ?? null,
        coordinate: ev.coordinate ?? null,
        status: 'active', // 'active' | 'pruned' | 'solution' | 'returned'
        pruningReason: null,
        pruneType: null,
        backtracked: false,
        returned: false,
        onSolutionPath: false,
        createdAtEvent: i,
        lastEvent: i,
        children: []
      }
      nodes.set(node.id, node)
      if (node.parentId === null) roots.push(node.id)
      else {
        const parent = nodes.get(node.parentId)
        if (parent) parent.children.push(node.id)
      }
    }

    node.lastEvent = i

    if (PRUNE_TYPES.has(ev.eventType)) {
      node.status = 'pruned'
      node.pruneType = ev.eventType
      node.pruningReason = ev.pruningReason || ev.explanation || ev.eventType
      cuts.push({
        eventIndex: i,
        nodeId: node.id,
        coordinate: node.coordinate,
        decision: node.decision,
        pruneType: ev.eventType,
        reason: node.pruningReason
      })
    } else if (ev.eventType === BACKTRACKING_EVENT.VALID_SOLUTION) {
      node.status = 'solution'
      solutions.push({
        eventIndex: i,
        nodeId: node.id,
        depth: node.depth,
        explanation: ev.explanation || 'Valid solution found'
      })
      // Highlight the entire successful path from this leaf back to the root.
      let cursor = node
      while (cursor) {
        cursor.onSolutionPath = true
        cursor = cursor.parentId !== null ? nodes.get(cursor.parentId) : null
      }
    } else if (ev.eventType === BACKTRACKING_EVENT.BACKTRACK) {
      node.backtracked = true
    } else if (ev.eventType === BACKTRACKING_EVENT.EXIT_NODE) {
      node.returned = true
      if (node.status === 'active') node.status = 'returned'
    }
  }

  for (const node of nodes.values()) {
    node.label = node.parentId === null
      ? 'ROOT'
      : `${node.decision === 'BALL' ? '●' : node.decision === 'EMPTY' ? '○' : ''}${node.coordinate || node.id}`
  }

  return {
    nodes,
    roots,
    cuts,
    solutions,
    activeNodeId: limit >= 0 ? events[limit].nodeId : null,
    activeEvent: limit >= 0 ? events[limit] : null
  }
}

/**
 * Computes tidy horizontal layout coordinates while respecting collapsed branches.
 */
export function layoutBacktrackingTree(tree, collapsedSet = new Set(), options = {}) {
  const xSpacing = options.xSpacing ?? 76
  const ySpacing = options.ySpacing ?? 84
  const positions = new Map()
  const edges = []
  const hiddenCounts = new Map()
  let nextX = 0

  function countDescendants(nodeId) {
    const node = tree.nodes.get(nodeId)
    if (!node) return 0
    let count = 0
    for (const cid of node.children) count += 1 + countDescendants(cid)
    return count
  }

  function assign(nodeId, depth) {
    const node = tree.nodes.get(nodeId)
    if (!node) return null

    const isCollapsed = collapsedSet.has(nodeId) && node.children.length > 0
    if (isCollapsed) hiddenCounts.set(nodeId, countDescendants(nodeId))

    if (node.children.length === 0 || isCollapsed) {
      const x = nextX * xSpacing
      const y = depth * ySpacing
      nextX += 1
      positions.set(nodeId, { x, y, node })
      return x
    }

    const childXs = []
    for (const cid of node.children) {
      const cx = assign(cid, depth + 1)
      if (cx !== null) {
        childXs.push(cx)
        const child = tree.nodes.get(cid)
        edges.push({
          from: nodeId,
          to: cid,
          decision: child?.decision || null,
          status: child?.status || 'active',
          onSolutionPath: Boolean(child?.onSolutionPath)
        })
      }
    }
    const x = childXs.length > 0 ? (childXs[0] + childXs[childXs.length - 1]) / 2 : nextX++ * xSpacing
    const y = depth * ySpacing
    positions.set(nodeId, { x, y, node })
    return x
  }

  for (const rootId of tree.roots) assign(rootId, 0)

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const pos of positions.values()) {
    if (pos.x < minX) minX = pos.x
    if (pos.x > maxX) maxX = pos.x
    if (pos.y < minY) minY = pos.y
    if (pos.y > maxY) maxY = pos.y
  }
  if (!Number.isFinite(minX)) minX = maxX = minY = maxY = 0

  return {
    positions,
    edges,
    hiddenCounts,
    bounds: { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY }
  }
}

/**
 * Returns ancestor IDs from root down to nodeId's parent so jumping to a cut or
 * solution inside a collapsed branch expands its ancestors automatically.
 */
export function ancestorPath(tree, nodeId) {
  const path = []
  let current = tree.nodes.get(nodeId)
  while (current && current.parentId !== null) {
    path.push(current.parentId)
    current = tree.nodes.get(current.parentId)
  }
  return path.reverse()
}
