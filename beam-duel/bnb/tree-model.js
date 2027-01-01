// Pure optimization-tree builder and layout engine for Branch and Bound events (Phase 7, MNSS).
// Distinguishes state nodes (circle), port choices (square), and outcome partitions (diamond).

import { BNB_EVENT } from '../shared/contracts.js'

export const NODE_KIND = Object.freeze({
  STATE: 'state',
  PORT: 'port',
  OUTCOME: 'outcome'
})

export const BNB_PSEUDOCODE = Object.freeze([
  'DEPTH(S, best)',
  '  if S has one signature class: return 0',
  '  for each informative port p:',
  '    split S by the outcome of p',
  '    bound ← 1 + max LB(part)',
  '    if bound ≥ best: prune p',
  '    worst ← 0',
  '    for each part:',
  '      worst ← max(worst, DEPTH(part, best − 1))',
  '      if 1 + worst ≥ best: stop, p cannot improve',
  '    if 1 + worst < best: best ← 1 + worst',
  '  return best'
])

function nodeKindForEvent(eventType) {
  if (eventType === BNB_EVENT.SELECT_PORT) return NODE_KIND.PORT
  if (eventType === BNB_EVENT.CREATE_OUTCOME) return NODE_KIND.OUTCOME
  return NODE_KIND.STATE
}

function nodeLabel(node) {
  if (node.kind === NODE_KIND.PORT) return node.port || '?'
  if (node.kind === NODE_KIND.OUTCOME) return node.outcome || '?'
  return `${node.signatureCount ?? node.candidateCount ?? '?'}c`
}

/**
 * Builds the optimization tree from a prefix of BNB events (0..upToEventIndex inclusive).
 */
export function buildBnbTree(events, upToEventIndex = events.length - 1) {
  const nodes = new Map()
  const roots = []
  const cuts = []
  const incumbents = []
  let optimalNodeId = null
  let optimalPort = null
  let optimalCost = null

  const limit = Math.min(events.length - 1, upToEventIndex)

  for (let i = 0; i <= limit; i++) {
    const ev = events[i]
    let node = nodes.get(ev.nodeId)
    if (!node) {
      node = {
        id: ev.nodeId,
        parentId: ev.parentId ?? null,
        kind: nodeKindForEvent(ev.eventType),
        depth: ev.depth ?? 0,
        port: ev.port ?? null,
        outcome: ev.outcome ?? null,
        candidateCount: ev.candidateCount ?? null,
        signatureCount: ev.signatureCount ?? null,
        lowerBound: ev.lowerBound ?? null,
        upperBound: ev.upperBound ?? null,
        incumbent: ev.incumbent ?? null,
        pruningReason: null,
        status: 'normal',
        partitionText: null,
        createdAtEvent: i,
        lastEvent: i,
        children: [],
        events: []
      }
      nodes.set(node.id, node)
      if (node.parentId === null) {
        roots.push(node.id)
      } else {
        const parent = nodes.get(node.parentId)
        if (parent) parent.children.push(node.id)
      }
    }

    node.lastEvent = i
    node.events.push(i)
    if (ev.lowerBound !== undefined) node.lowerBound = ev.lowerBound
    if (ev.upperBound !== undefined) node.upperBound = ev.upperBound
    if (ev.incumbent !== undefined) node.incumbent = ev.incumbent
    if (ev.candidateCount !== undefined) node.candidateCount = ev.candidateCount
    if (ev.signatureCount !== undefined) node.signatureCount = ev.signatureCount

    if (ev.eventType === BNB_EVENT.PARTITION_CANDIDATES) {
      node.partitionText = ev.explanation || null
    } else if (ev.eventType === BNB_EVENT.TERMINAL_CLASS) {
      node.status = 'terminal'
    } else if (ev.eventType === BNB_EVENT.PRUNE_BY_BOUND || ev.eventType === BNB_EVENT.PRUNE_WORST_CASE) {
      node.status = 'pruned'
      node.pruningReason = ev.pruningReason || ev.explanation || 'Pruned by bound'
      cuts.push({ eventIndex: i, nodeId: node.id, port: node.port, outcome: node.outcome, reason: node.pruningReason })
    } else if (ev.eventType === BNB_EVENT.UPDATE_INCUMBENT) {
      node.status = 'incumbent'
      incumbents.push({ eventIndex: i, nodeId: node.id, port: node.port, cost: ev.incumbent })
    } else if (ev.eventType === BNB_EVENT.OPTIMAL_PORT_FOUND) {
      optimalPort = ev.port ?? null
      optimalCost = ev.upperBound ?? ev.incumbent ?? null
      // Mark the matching root-level port node as optimal so it stands out in the tree.
      const rootNode = nodes.get(0)
      if (rootNode && optimalPort) {
        const matchingChild = rootNode.children
          .map(cid => nodes.get(cid))
          .find(child => child && child.kind === NODE_KIND.PORT && child.port === optimalPort)
        if (matchingChild) {
          matchingChild.status = 'optimal'
          optimalNodeId = matchingChild.id
        }
      }
    }
  }

  for (const node of nodes.values()) {
    node.label = nodeLabel(node)
  }

  return {
    nodes,
    roots,
    cuts,
    incumbents,
    optimalNodeId,
    optimalPort,
    optimalCost,
    activeNodeId: limit >= 0 ? events[limit].nodeId : null,
    activeEvent: limit >= 0 ? events[limit] : null
  }
}

/**
 * Computes tidy horizontal positions for visible tree nodes while respecting collapsed subtrees.
 */
export function layoutTree(tree, collapsedSet = new Set(), options = {}) {
  const xSpacing = options.xSpacing ?? 76
  const ySpacing = options.ySpacing ?? 84
  const positions = new Map()
  const visibleEdges = []
  const hiddenCounts = new Map()
  let nextX = 0

  function countDescendants(nodeId) {
    const node = tree.nodes.get(nodeId)
    if (!node) return 0
    let count = 0
    for (const cid of node.children) {
      count += 1 + countDescendants(cid)
    }
    return count
  }

  function assign(nodeId, depth) {
    const node = tree.nodes.get(nodeId)
    if (!node) return null

    const isCollapsed = collapsedSet.has(nodeId) && node.children.length > 0
    if (isCollapsed) {
      hiddenCounts.set(nodeId, countDescendants(nodeId))
    }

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
        visibleEdges.push({ from: nodeId, to: cid, childStatus: tree.nodes.get(cid)?.status || 'normal' })
      }
    }
    const x = childXs.length > 0 ? (childXs[0] + childXs[childXs.length - 1]) / 2 : nextX++ * xSpacing
    const y = depth * ySpacing
    positions.set(nodeId, { x, y, node })
    return x
  }

  for (const rootId of tree.roots) {
    assign(rootId, 0)
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const pos of positions.values()) {
    if (pos.x < minX) minX = pos.x
    if (pos.x > maxX) maxX = pos.x
    if (pos.y < minY) minY = pos.y
    if (pos.y > maxY) maxY = pos.y
  }
  if (!Number.isFinite(minX)) {
    minX = maxX = minY = maxY = 0
  }

  return {
    positions,
    edges: visibleEdges,
    hiddenCounts,
    bounds: { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY }
  }
}

/**
 * Returns the ancestor IDs from root down to nodeId so jumping to a cut/optimal node
 * can automatically expand any collapsed parent branch.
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

/**
 * Collects jump targets (cuts, incumbents, optimal port) from the full event list.
 */
export function collectJumpTargets(events) {
  const cuts = []
  const incumbents = []
  let optimal = null
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]
    if (ev.eventType === BNB_EVENT.PRUNE_BY_BOUND || ev.eventType === BNB_EVENT.PRUNE_WORST_CASE) {
      cuts.push(i)
    } else if (ev.eventType === BNB_EVENT.UPDATE_INCUMBENT) {
      incumbents.push(i)
    } else if (ev.eventType === BNB_EVENT.OPTIMAL_PORT_FOUND) {
      optimal = i
    }
  }
  return { cuts, incumbents, optimal }
}
