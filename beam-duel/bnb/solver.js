// Pure exact Branch and Bound solver for Beam Duel (Phase 6, MNSS).
// Minimizes worst-case additional beams until only one signature class remains.
// No DOM, no rendering, no hidden-board access, and NO memoization in Review 1
// (repeated states are counted for analysis without reusing solved answers).

import { PORTS, groupBySignature } from '../engine/index.js'
import { ALGORITHM, BNB_EVENT } from '../shared/contracts.js'
import {
  analyzeAndOrderPorts,
  computeFeasibleUpperBound,
  computeLowerBound,
  stateSignatureId
} from './bounds.js'

const PORT_TO_INDEX = new Map(PORTS.map((port, idx) => [port, idx]))

function createStats() {
  return {
    statesEvaluated: 0,
    uniqueStates: 0,
    repeatedStates: 0,
    decisionNodes: 0,
    outcomeNodes: 0,
    partitions: 0,
    lowerBounds: 0,
    upperBounds: 0,
    prunedByBound: 0,
    worstCaseCutoffs: 0,
    terminalStates: 0,
    incumbentUpdates: 0,
    maxDepth: 0,
    computeMs: 0
  }
}

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

function normalizeUsedPorts(usedPorts) {
  const used = new Set()
  if (!usedPorts) return used
  for (const port of usedPorts) {
    if (PORT_TO_INDEX.has(port)) used.add(port)
  }
  return used
}

/**
 * Finds an optimal next beam minimizing the worst-case number of additional beams
 * needed to uniquely identify the observational signature class.
 *
 * @param {readonly (readonly number[])[]} candidates - legal 3-ball arrangements
 * @param {Object} [options]
 * @param {Iterable<string>} [options.usedPorts] - ports already fired
 * @param {(event: Object) => void} [options.onEvent] - optional trace callback
 * @param {(progress: Object) => void} [options.onProgress] - optional live progress callback
 * @param {number} [options.budgetMs] - optional wall-clock time budget in milliseconds
 * @param {number} [options.progressIntervalMs] - min ms between onProgress calls (default 80)
 * @param {number} [options.maxEvents] - cap for emitted events (default 400000)
 * @returns {{ port: ?string, lowerBound: number, upperBound: number, status: 'OPTIMAL'|'INCOMPLETE'|'SOLVED', statistics: Object }}
 */
export function findBestShot(candidates, options = {}) {
  const startTime = nowMs()
  const usedSet = normalizeUsedPorts(options.usedPorts)
  const onEvent = typeof options.onEvent === 'function' ? options.onEvent : null
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null
  const budgetMs = Number.isFinite(options.budgetMs) && options.budgetMs > 0 ? options.budgetMs : Number.POSITIVE_INFINITY
  const progressIntervalMs = Number.isFinite(options.progressIntervalMs) ? options.progressIntervalMs : 80
  const maxEvents = Number.isInteger(options.maxEvents) && options.maxEvents > 0 ? options.maxEvents : 400000

  const stats = createStats()
  const seenStates = new Set()

  // Group physical candidate boards by their full 20-port observational signatures.
  const rawGroups = groupBySignature(candidates || [])
  const classes = rawGroups.map((group, id) => ({
    id,
    key: group.key,
    signature: group.signature,
    boardCount: group.boards.length,
    boards: group.boards
  }))

  const availablePortIndices = []
  let initialMask = 0
  for (let i = 0; i < PORTS.length; i++) {
    if (!usedSet.has(PORTS[i])) {
      availablePortIndices.push(i)
      initialMask |= (1 << i)
    }
  }

  // The boards a node stands for, attached only to recorded events.
  const boardsOf = list => onEvent ? { boards: list.flatMap(c => c.boards) } : undefined

  let nextEventId = 0
  let nextNodeId = 0
  let eventsEmitted = 0
  let truncated = false
  let timedOut = false
  let lastProgressTime = startTime
  let bestRootPort = null
  let bestRootCost = Number.POSITIVE_INFINITY
  let rootLowerBound = 0
  let rootUpperBound = null
  let rolloutPort = null

  function emit(eventType, fields) {
    if (!onEvent || eventsEmitted >= maxEvents) {
      if (onEvent && eventsEmitted >= maxEvents) truncated = true
      return
    }
    const event = {
      eventId: nextEventId++,
      algorithm: ALGORITHM.BRANCH_AND_BOUND,
      eventType,
      ...fields
    }
    eventsEmitted += 1
    onEvent(event)
  }

  function countBoards(classList) {
    let total = 0
    for (let i = 0; i < classList.length; i++) total += classList[i].boardCount
    return total
  }

  function checkBudgetAndProgress(forceProgress = false) {
    const elapsed = nowMs() - startTime
    if (elapsed >= budgetMs) {
      timedOut = true
    }
    if (onProgress && (forceProgress || elapsed - lastProgressTime >= progressIntervalMs)) {
      lastProgressTime = elapsed
      stats.computeMs = elapsed
      onProgress({
        statesEvaluated: stats.statesEvaluated,
        uniqueStates: stats.uniqueStates,
        repeatedStates: stats.repeatedStates,
        prunedByBound: stats.prunedByBound,
        worstCaseCutoffs: stats.worstCaseCutoffs,
        lowerBound: rootLowerBound,
        upperBound: Number.isFinite(bestRootCost) ? bestRootCost : rootUpperBound,
        incumbentPort: bestRootPort ?? rolloutPort,
        elapsedMs: elapsed,
        status: timedOut ? 'INCOMPLETE' : 'RUNNING'
      })
    }
    return timedOut
  }

  // No arrangement matches: the clues contradict each other. This is not a solved board.
  if (classes.length === 0) {
    const rootNode = nextNodeId++
    stats.statesEvaluated = 1
    stats.uniqueStates = 1
    stats.computeMs = nowMs() - startTime
    const node = { nodeId: rootNode, parentId: null, depth: 0, candidateCount: 0, signatureCount: 0 }
    emit(BNB_EVENT.CREATE_STATE, { ...node, pseudocodeLine: 1, explanation: 'No candidate arrangements match the clues.' })
    emit(BNB_EVENT.SEARCH_COMPLETE, { ...node, pseudocodeLine: 12, explanation: 'Inconsistent clues: no arrangement matches, so there is no beam to recommend.' })
    return { port: null, lowerBound: null, upperBound: null, status: 'INCONSISTENT', statistics: stats }
  }

  // Edge case: a single observational signature class already identifies the board.
  if (classes.length === 1) {
    const totalBoards = countBoards(classes)
    const rootNode = nextNodeId++
    stats.statesEvaluated = 1
    stats.uniqueStates = 1
    stats.terminalStates = 1
    stats.computeMs = nowMs() - startTime
    emit(BNB_EVENT.CREATE_STATE, {
      nodeId: rootNode,
      parentId: null,
      depth: 0,
      candidateCount: totalBoards,
      signatureCount: classes.length,
      lowerBound: 0,
      upperBound: 0,
      incumbent: 0,
      pseudocodeLine: 1,
      ...boardsOf(classes),
      explanation: `One signature class remains (${totalBoards} board${totalBoards === 1 ? '' : 's'}); no more beams needed.`
    })
    emit(BNB_EVENT.TERMINAL_CLASS, {
      nodeId: rootNode,
      parentId: null,
      depth: 0,
      candidateCount: totalBoards,
      signatureCount: classes.length,
      lowerBound: 0,
      upperBound: 0,
      incumbent: 0,
      pseudocodeLine: 2,
      explanation: 'All remaining boards share one 20-port signature — terminal cost 0.'
    })
    emit(BNB_EVENT.SEARCH_COMPLETE, {
      nodeId: rootNode,
      parentId: null,
      depth: 0,
      candidateCount: totalBoards,
      signatureCount: classes.length,
      lowerBound: 0,
      upperBound: 0,
      incumbent: 0,
      pseudocodeLine: 12,
      explanation: 'Solved: no additional beam is required.'
    })
    return {
      port: null,
      lowerBound: 0,
      upperBound: 0,
      status: 'SOLVED',
      statistics: stats
    }
  }

  /**
   * Exact recursive Branch and Bound minimax search.
   * Returns { cost, bestPort, lowerBound, completed }.
   *
   * @param {Array} stateClasses - signature classes still possible
   * @param {number[]} portIndices - unused port indices
   * @param {number} portMask - bitmask of unused ports (for state-key tracking only)
   * @param {number} alphaLimit - strict upper threshold; any strategy with cost >= alphaLimit cannot improve parent
   * @param {number} depth - recursion depth (0 = root)
   * @param {?number} parentId - parent event nodeId
   */
  function search(stateClasses, portIndices, portMask, alphaLimit, depth, parentId) {
    if (checkBudgetAndProgress()) {
      return { cost: Number.POSITIVE_INFINITY, bestPort: null, lowerBound: 0, completed: false }
    }

    const nodeId = nextNodeId++
    const totalBoards = countBoards(stateClasses)
    const sigCount = stateClasses.length

    stats.statesEvaluated += 1
    if (depth > stats.maxDepth) stats.maxDepth = depth

    const sKey = stateSignatureId(stateClasses, portMask)
    if (seenStates.has(sKey)) {
      stats.repeatedStates += 1
    } else {
      seenStates.add(sKey)
      stats.uniqueStates += 1
    }

    const { lowerBound: stateLB, maxBranching } = computeLowerBound(stateClasses, portIndices)
    stats.lowerBounds += 1

    emit(BNB_EVENT.CREATE_STATE, {
      nodeId,
      parentId,
      depth,
      candidateCount: totalBoards,
      signatureCount: sigCount,
      lowerBound: Number.isFinite(stateLB) ? stateLB : undefined,
      cutoff: Number.isFinite(alphaLimit) ? alphaLimit : undefined,
      ...boardsOf(stateClasses),
      pseudocodeLine: 1,
      explanation: `State at depth ${depth}: ${sigCount} signature classes (${totalBoards} board${totalBoards === 1 ? '' : 's'}), ${portIndices.length} unused ports.`
    })

    // Terminal state: one signature class remains.
    if (sigCount <= 1) {
      stats.terminalStates += 1
      emit(BNB_EVENT.TERMINAL_CLASS, {
        nodeId,
        parentId,
        depth,
        candidateCount: totalBoards,
        signatureCount: sigCount,
        lowerBound: 0,
        upperBound: 0,
        pseudocodeLine: 2,
        explanation: 'Single signature class reached — 0 additional beams required.'
      })
      return { cost: 0, bestPort: null, lowerBound: 0, completed: true }
    }

    emit(BNB_EVENT.CALCULATE_LOWER_BOUND, {
      nodeId,
      parentId,
      depth,
      candidateCount: totalBoards,
      signatureCount: sigCount,
      lowerBound: Number.isFinite(stateLB) ? stateLB : undefined,
      cutoff: Number.isFinite(alphaLimit) ? alphaLimit : undefined,
      pseudocodeLine: 5,
      explanation: maxBranching > 1
        ? `Integer lower bound: ceil(log_${maxBranching}(${sigCount})) = ${stateLB} beam${stateLB === 1 ? '' : 's'}.`
        : 'No remaining port can distinguish these signature classes.'
    })

    if (depth === 0) {
      rootLowerBound = Number.isFinite(stateLB) ? stateLB : 0
    }

    // If even the state's lower bound cannot beat alphaLimit, prune immediately.
    if (stateLB >= alphaLimit) {
      stats.prunedByBound += 1
      emit(BNB_EVENT.PRUNE_BY_BOUND, {
        nodeId,
        parentId,
        depth,
        candidateCount: totalBoards,
        signatureCount: sigCount,
        lowerBound: Number.isFinite(stateLB) ? stateLB : undefined,
        cutoff: Number.isFinite(alphaLimit) ? alphaLimit : undefined,
        pruningReason: `State lower bound ${stateLB} >= threshold ${alphaLimit}`,
        pseudocodeLine: 6,
        explanation: `Pruned state: lower bound ${stateLB} cannot improve threshold ${alphaLimit}.`
      })
      return { cost: stateLB, bestPort: null, lowerBound: stateLB, completed: true }
    }

    let bestCost = alphaLimit
    let bestPort = null
    let foundImprovement = false

    // At root, establish a real feasible upper bound first via greedy min-max rollout.
    if (depth === 0) {
      const ubInfo = computeFeasibleUpperBound(stateClasses, portIndices)
      stats.upperBounds += 1
      rootUpperBound = Number.isFinite(ubInfo.upperBound) ? ubInfo.upperBound : null
      rolloutPort = ubInfo.portIndex !== null && Number.isFinite(ubInfo.upperBound) ? PORTS[ubInfo.portIndex] : null
      emit(BNB_EVENT.CALCULATE_UPPER_BOUND, {
        nodeId,
        parentId,
        depth,
        port: ubInfo.portIndex !== null ? PORTS[ubInfo.portIndex] : undefined,
        candidateCount: totalBoards,
        signatureCount: sigCount,
        lowerBound: rootLowerBound,
        upperBound: Number.isFinite(ubInfo.upperBound) ? ubInfo.upperBound : undefined,
        pseudocodeLine: 1,
        explanation: Number.isFinite(ubInfo.upperBound)
          ? `Feasible rollout upper bound: ${ubInfo.upperBound} beams (starting with ${PORTS[ubInfo.portIndex]}).`
          : 'No finite rollout upper bound available.'
      })
      if (ubInfo.upperBound < bestCost && ubInfo.portIndex !== null) {
        // Note: we allow the search to re-verify or strictly beat ubInfo.upperBound + 1
        // so that the chosen port is proven optimal (not just assumed from the rollout).
        bestCost = ubInfo.upperBound + 1
      }
    }

    const { informative, uninformative } = analyzeAndOrderPorts(stateClasses, portIndices)

    for (let u = 0; u < uninformative.length; u++) {
      const info = uninformative[u]
      const portName = PORTS[info.portIndex]
      emit(BNB_EVENT.SKIP_UNINFORMATIVE_PORT, {
        nodeId,
        parentId,
        depth,
        port: portName,
        outcome: info.outcome ?? undefined,
        candidateCount: totalBoards,
        signatureCount: sigCount,
        pseudocodeLine: 3,
        explanation: `Skipped ${portName}: all ${sigCount} classes give ${info.outcome}.`
      })
    }

    if (informative.length === 0) {
      return { cost: Number.POSITIVE_INFINITY, bestPort: null, lowerBound: Number.POSITIVE_INFINITY, completed: true }
    }

    for (let i = 0; i < informative.length; i++) {
      if (checkBudgetAndProgress()) {
        return { cost: bestCost, bestPort, lowerBound: rootLowerBound, completed: false }
      }

      const { portIndex, buckets } = informative[i]
      const portName = PORTS[portIndex]
      const nextPorts = portIndices.filter(idx => idx !== portIndex)
      const nextMask = portMask & ~(1 << portIndex)

      const portNodeId = nextNodeId++
      stats.decisionNodes += 1
      stats.partitions += 1

      emit(BNB_EVENT.SELECT_PORT, {
        nodeId: portNodeId,
        parentId: nodeId,
        depth: depth + 1,
        port: portName,
        candidateCount: totalBoards,
        signatureCount: sigCount,
        cutoff: Number.isFinite(bestCost) ? bestCost : undefined,
        ...boardsOf(stateClasses),
        pseudocodeLine: 3,
        explanation: `Evaluate port ${portName} (${buckets.length} outcome partitions).`
      })

      emit(BNB_EVENT.PARTITION_CANDIDATES, {
        nodeId: portNodeId,
        parentId: nodeId,
        depth: depth + 1,
        port: portName,
        candidateCount: totalBoards,
        signatureCount: sigCount,
        pseudocodeLine: 4,
        explanation: `Partitioned ${sigCount} classes by ${portName} into ${buckets.length} outcomes: ${buckets.map(b => `${b.outcome}(${b.classes.length})`).join(', ')}.`
      })

      // Compute partition lower bound: 1 + max_j LB(bucket_j).
      let maxBucketLB = 0
      const bucketLBs = new Array(buckets.length)
      for (let j = 0; j < buckets.length; j++) {
        const bLB = buckets[j].classes.length <= 1
          ? 0
          : computeLowerBound(buckets[j].classes, nextPorts).lowerBound
        bucketLBs[j] = bLB
        stats.lowerBounds += 1
        if (bLB > maxBucketLB) maxBucketLB = bLB
      }
      const portLB = Number.isFinite(maxBucketLB) ? 1 + maxBucketLB : Number.POSITIVE_INFINITY

      emit(BNB_EVENT.COMPARE_BOUND, {
        nodeId: portNodeId,
        parentId: nodeId,
        depth: depth + 1,
        port: portName,
        candidateCount: totalBoards,
        signatureCount: sigCount,
        lowerBound: Number.isFinite(portLB) ? portLB : undefined,
        incumbent: Number.isFinite(bestCost) ? bestCost : undefined,
        pseudocodeLine: 5,
        explanation: Number.isFinite(bestCost)
          ? `Port ${portName} lower bound = 1 + ${maxBucketLB} = ${portLB} vs incumbent ${bestCost}.`
          : `Port ${portName} lower bound = 1 + ${maxBucketLB} = ${portLB} (no incumbent yet).`
      })

      if (portLB >= bestCost) {
        stats.prunedByBound += 1
        emit(BNB_EVENT.PRUNE_BY_BOUND, {
          nodeId: portNodeId,
          parentId: nodeId,
          depth: depth + 1,
          port: portName,
          candidateCount: totalBoards,
          signatureCount: sigCount,
          lowerBound: Number.isFinite(portLB) ? portLB : undefined,
          incumbent: Number.isFinite(bestCost) ? bestCost : undefined,
          pruningReason: `Port lower bound ${portLB} >= incumbent ${bestCost}`,
          pseudocodeLine: 6,
          explanation: `Pruned ${portName}: lower bound ${portLB} cannot improve incumbent ${bestCost}.`
        })
        continue
      }

      // Explore larger buckets first to trigger worst-case cutoffs sooner.
      const orderedBuckets = buckets
        .map((bucket, idx) => ({ ...bucket, lb: bucketLBs[idx] }))
        .sort((a, b) => b.classes.length - a.classes.length || b.lb - a.lb)

      let worstChildCost = 0
      let portPruned = false
      let incomplete = false

      for (let j = 0; j < orderedBuckets.length; j++) {
        const bucket = orderedBuckets[j]
        const outcomeNodeId = nextNodeId++
        const bucketBoards = countBoards(bucket.classes)
        stats.outcomeNodes += 1

        emit(BNB_EVENT.CREATE_OUTCOME, {
          nodeId: outcomeNodeId,
          parentId: portNodeId,
          depth: depth + 2,
          port: portName,
          outcome: bucket.outcome,
          candidateCount: bucketBoards,
          signatureCount: bucket.classes.length,
          lowerBound: Number.isFinite(bucket.lb) ? bucket.lb : undefined,
          cutoff: Number.isFinite(bestCost - 1) ? bestCost - 1 : undefined,
          ...boardsOf(bucket.classes),
          pseudocodeLine: 8,
          explanation: `${portName} -> ${bucket.outcome}: ${bucket.classes.length} class${bucket.classes.length === 1 ? '' : 'es'} (${bucketBoards} board${bucketBoards === 1 ? '' : 's'}).`
        })

        // If this bucket alone already forces 1 + worst >= bestCost, stop evaluating port.
        if (1 + bucket.lb >= bestCost) {
          stats.worstCaseCutoffs += 1
          portPruned = true
          emit(BNB_EVENT.PRUNE_WORST_CASE, {
            nodeId: outcomeNodeId,
            parentId: portNodeId,
            depth: depth + 2,
            port: portName,
            outcome: bucket.outcome,
            candidateCount: bucketBoards,
            signatureCount: bucket.classes.length,
            lowerBound: Number.isFinite(bucket.lb) ? bucket.lb : undefined,
            incumbent: Number.isFinite(bestCost) ? bestCost : undefined,
            pruningReason: `Outcome ${bucket.outcome} LB ${bucket.lb} gives 1 + ${bucket.lb} >= ${bestCost}`,
            pseudocodeLine: 10,
            explanation: `Stopped ${portName}: outcome ${bucket.outcome} already needs at least ${1 + bucket.lb} total beams (>= incumbent ${bestCost}).`
          })
          break
        }

        const childLimit = Number.isFinite(bestCost) ? bestCost - 1 : Number.POSITIVE_INFINITY
        emit(BNB_EVENT.RECURSIVE_CALL, {
          nodeId: outcomeNodeId, parentId: portNodeId, depth: depth + 2, port: portName, outcome: bucket.outcome,
          pseudocodeLine: 9, explanation: `Recurse on the ${bucket.classes.length} classes left after ${portName} -> ${bucket.outcome}.`
        })
        const child = search(bucket.classes, nextPorts, nextMask, childLimit, depth + 2, outcomeNodeId)
        if (!child.completed) {
          incomplete = true
          break
        }

        if (child.cost > worstChildCost) worstChildCost = child.cost

        if (1 + worstChildCost >= bestCost) {
          stats.worstCaseCutoffs += 1
          portPruned = true
          emit(BNB_EVENT.PRUNE_WORST_CASE, {
            nodeId: outcomeNodeId,
            parentId: portNodeId,
            depth: depth + 2,
            port: portName,
            outcome: bucket.outcome,
            candidateCount: bucketBoards,
            signatureCount: bucket.classes.length,
            // child.cost is exact or a proven minimum for this outcome: a lower bound, never an upper one.
            lowerBound: Number.isFinite(child.cost) ? child.cost : undefined,
            incumbent: Number.isFinite(bestCost) ? bestCost : undefined,
            pruningReason: `${portName} needs at least ${1 + worstChildCost} beams, not below the incumbent ${bestCost}`,
            pseudocodeLine: 10,
            explanation: `Cutoff on ${portName} after ${bucket.outcome}: its worst case is at least 1 + ${worstChildCost}, not below incumbent ${bestCost}.`
          })
          break
        }
      }

      if (incomplete) {
        return { cost: bestCost, bestPort, lowerBound: rootLowerBound, completed: false }
      }

      if (!portPruned) {
        const portTotal = 1 + worstChildCost
        emit(BNB_EVENT.RETURN_COST, {
          nodeId: portNodeId,
          parentId: nodeId,
          depth: depth + 1,
          port: portName,
          candidateCount: totalBoards,
          signatureCount: sigCount,
          lowerBound: portTotal,
          upperBound: portTotal,
          incumbent: Number.isFinite(bestCost) ? bestCost : undefined,
          pseudocodeLine: 11,
          explanation: `${portName} guarantees at most ${portTotal} beam${portTotal === 1 ? '' : 's'} in the worst case.`
        })

        if (portTotal < bestCost) {
          bestCost = portTotal
          bestPort = portName
          foundImprovement = true
          stats.incumbentUpdates += 1
          if (depth === 0) {
            bestRootPort = portName
            bestRootCost = portTotal
          }
          emit(BNB_EVENT.UPDATE_INCUMBENT, {
            nodeId: portNodeId,
            parentId: nodeId,
            depth: depth + 1,
            port: portName,
            candidateCount: totalBoards,
            signatureCount: sigCount,
            upperBound: portTotal,
            incumbent: portTotal,
            pseudocodeLine: 11,
            explanation: `New best strategy: ${portName} with worst-case cost ${portTotal}.`
          })

          // Optimal possible cost at this state already equals its admissible lower bound.
          if (bestCost <= stateLB) {
            break
          }
        }
      }
    }

    if (depth === 0 && bestPort !== null) {
      emit(BNB_EVENT.OPTIMAL_PORT_FOUND, {
        nodeId,
        parentId: null,
        depth: 0,
        port: bestPort,
        candidateCount: totalBoards,
        signatureCount: sigCount,
        lowerBound: rootLowerBound,
        upperBound: bestCost,
        incumbent: bestCost,
        pseudocodeLine: 12,
        explanation: `Proven optimal port: ${bestPort} (worst-case ${bestCost} additional beam${bestCost === 1 ? '' : 's'}).`
      })
    }

    return {
      cost: foundImprovement ? bestCost : alphaLimit,
      bestPort,
      lowerBound: stateLB,
      completed: true
    }
  }

  const result = search(classes, availablePortIndices, initialMask, Number.POSITIVE_INFINITY, 0, null)
  stats.computeMs = nowMs() - startTime

  if (!result.completed || timedOut) {
    emit(BNB_EVENT.SEARCH_INCOMPLETE, {
      nodeId: 0,
      parentId: null,
      depth: 0,
      port: bestRootPort ?? rolloutPort ?? undefined,
      candidateCount: countBoards(classes),
      signatureCount: classes.length,
      lowerBound: rootLowerBound,
      upperBound: Number.isFinite(bestRootCost) ? bestRootCost : rootUpperBound ?? undefined,
      incumbent: Number.isFinite(bestRootCost) ? bestRootCost : undefined,
      pseudocodeLine: 12,
      explanation: `Search stopped before completion (time budget ${budgetMs}ms reached). Result is provisional.`
    })
    checkBudgetAndProgress(true)
    // Before the exact search improves on it, the rollout strategy is the best one known.
    return {
      port: bestRootPort ?? rolloutPort,
      lowerBound: rootLowerBound,
      upperBound: Number.isFinite(bestRootCost) ? bestRootCost : rootUpperBound,
      status: 'INCOMPLETE',
      statistics: stats
    }
  }

  emit(BNB_EVENT.SEARCH_COMPLETE, {
    nodeId: 0,
    parentId: null,
    depth: 0,
    port: result.bestPort ?? undefined,
    candidateCount: countBoards(classes),
    signatureCount: classes.length,
    lowerBound: result.cost,
    upperBound: result.cost,
    incumbent: result.cost,
    pseudocodeLine: 12,
    explanation: `Search complete: ${result.bestPort} solves all ${classes.length} signature classes in at most ${result.cost} beam${result.cost === 1 ? '' : 's'}${truncated ? ' (trace truncated at event cap)' : ''}.`
  })

  if (onProgress) {
    onProgress({
      statesEvaluated: stats.statesEvaluated,
      uniqueStates: stats.uniqueStates,
      repeatedStates: stats.repeatedStates,
      prunedByBound: stats.prunedByBound,
      worstCaseCutoffs: stats.worstCaseCutoffs,
      lowerBound: result.cost,
      upperBound: result.cost,
      incumbentPort: result.bestPort,
      elapsedMs: stats.computeMs,
      status: 'OPTIMAL'
    })
  }

  return {
    port: result.bestPort,
    lowerBound: result.cost,
    upperBound: result.cost,
    status: 'OPTIMAL',
    statistics: stats
  }
}

/**
 * Evaluates every unused informative root port to determine the exact worst-case cost
 * of each port and list ALL proven optimal ports (e.g. T4, R1, R2, R3, R4, B3, B5 on the demo).
 */
export function evaluateRootPorts(candidates, options = {}) {
  const usedSet = normalizeUsedPorts(options.usedPorts)
  const rawGroups = groupBySignature(candidates || [])
  const classes = rawGroups.map((group, id) => ({
    id,
    key: group.key,
    signature: group.signature,
    boardCount: group.boards.length
  }))

  if (classes.length <= 1) {
    return { optimalCost: 0, optimalPorts: [], portScores: [] }
  }

  const availablePortIndices = []
  let initialMask = 0
  for (let i = 0; i < PORTS.length; i++) {
    if (!usedSet.has(PORTS[i])) {
      availablePortIndices.push(i)
      initialMask |= (1 << i)
    }
  }

  const { informative } = analyzeAndOrderPorts(classes, availablePortIndices)
  const portScores = []
  let optimalCost = Number.POSITIVE_INFINITY

  for (const { portIndex, buckets } of informative) {
    const port = PORTS[portIndex]
    const nextPorts = availablePortIndices.filter(idx => idx !== portIndex)
    const nextMask = initialMask & ~(1 << portIndex)
    let worst = 0
    for (const bucket of buckets) {
      if (bucket.classes.length <= 1) continue
      const sub = findBestShot(
        bucket.classes.map(c => rawGroups[c.id].boards[0]),
        { usedPorts: [...usedSet, port], budgetMs: options.budgetMs }
      )
      if (sub.status === 'INCOMPLETE') {
        return { optimalCost: null, optimalPorts: [], portScores, incomplete: true }
      }
      if (sub.upperBound > worst) worst = sub.upperBound
    }
    const total = 1 + worst
    if (total < optimalCost) optimalCost = total
    portScores.push({
      port,
      worstCase: total,
      partitions: buckets.length,
      maxBucket: Math.max(...buckets.map(b => b.classes.length))
    })
  }

  portScores.sort((a, b) => a.worstCase - b.worstCase || a.maxBucket - b.maxBucket || PORT_TO_INDEX.get(a.port) - PORT_TO_INDEX.get(b.port))
  const optimalPorts = portScores
    .filter(p => p.worstCase === optimalCost)
    .map(p => p.port)
    .sort((a, b) => PORT_TO_INDEX.get(a) - PORT_TO_INDEX.get(b))
  return { optimalCost, optimalPorts, portScores, incomplete: false }
}
