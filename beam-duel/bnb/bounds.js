// Pure lower/upper bound and partitioning helpers for Beam Duel Branch and Bound.
// Uses integer loops only (never floating-point logs) for exact admissibility.

/**
 * Exact ceil(log_base(k)) using an integer multiplication loop.
 * Returns 0 for k <= 1, Infinity if base <= 1 and k > 1.
 */
export function ceilLogInt(k, base) {
  if (!Number.isInteger(k) || k <= 1) return 0
  if (!Number.isInteger(base) || base <= 1) return Number.POSITIVE_INFINITY
  let exp = 0
  let capacity = 1
  while (capacity < k) {
    capacity *= base
    exp += 1
  }
  return exp
}

/**
 * Partitions signature classes by their outcome on portIndex.
 * Returns buckets sorted by outcome key for deterministic traversal.
 */
export function partitionClassesByPort(classes, portIndex) {
  const map = new Map()
  for (let i = 0; i < classes.length; i++) {
    const cls = classes[i]
    const outcome = cls.signature[portIndex]
    let bucket = map.get(outcome)
    if (!bucket) {
      bucket = []
      map.set(outcome, bucket)
    }
    bucket.push(cls)
  }
  const outcomes = [...map.keys()].sort()
  return outcomes.map(outcome => ({ outcome, classes: map.get(outcome) }))
}

/**
 * Counts distinct outcomes a port produces across classes without allocating bucket arrays.
 */
export function distinctOutcomeCount(classes, portIndex) {
  const seen = new Set()
  for (let i = 0; i < classes.length; i++) {
    seen.add(classes[i].signature[portIndex])
  }
  return seen.size
}

/**
 * Maximum number of outcome partitions produced by any port in portIndices.
 * Also reports which ports are informative (>1 distinct outcome).
 */
export function maxBranchingFactor(classes, portIndices) {
  if (classes.length <= 1) return 0
  let maxM = 1
  for (let i = 0; i < portIndices.length; i++) {
    const count = distinctOutcomeCount(classes, portIndices[i])
    if (count > maxM) maxM = count
  }
  return maxM
}

/**
 * Admissible lower bound on additional beams required to separate all signature classes.
 * Computes ceil(log_M(k)) where M is the maximum branching factor across available ports.
 */
export function computeLowerBound(classes, portIndices) {
  const k = classes.length
  if (k <= 1) return { lowerBound: 0, maxBranching: 0 }
  const maxBranching = maxBranchingFactor(classes, portIndices)
  if (maxBranching <= 1) {
    return { lowerBound: Number.POSITIVE_INFINITY, maxBranching }
  }
  return { lowerBound: ceilLogInt(k, maxBranching), maxBranching }
}

/**
 * Computes a guaranteed-feasible upper bound by recursively choosing the informative port
 * that minimizes the largest resulting partition (greedy min-max rollout).
 */
export function computeFeasibleUpperBound(classes, portIndices) {
  if (classes.length <= 1) return { upperBound: 0, portIndex: null }
  let chosenPort = null
  let chosenBuckets = null
  let bestMaxBucket = Number.POSITIVE_INFINITY
  let bestBucketCount = -1

  for (let i = 0; i < portIndices.length; i++) {
    const pIdx = portIndices[i]
    const buckets = partitionClassesByPort(classes, pIdx)
    if (buckets.length <= 1) continue
    let maxSize = 0
    for (let j = 0; j < buckets.length; j++) {
      if (buckets[j].classes.length > maxSize) maxSize = buckets[j].classes.length
    }
    if (maxSize < bestMaxBucket || (maxSize === bestMaxBucket && buckets.length > bestBucketCount)) {
      bestMaxBucket = maxSize
      bestBucketCount = buckets.length
      chosenPort = pIdx
      chosenBuckets = buckets
    }
  }

  if (chosenPort === null) {
    return { upperBound: Number.POSITIVE_INFINITY, portIndex: null }
  }

  const nextPorts = portIndices.filter(idx => idx !== chosenPort)
  let worst = 0
  for (let j = 0; j < chosenBuckets.length; j++) {
    const sub = computeFeasibleUpperBound(chosenBuckets[j].classes, nextPorts)
    if (sub.upperBound > worst) worst = sub.upperBound
    if (!Number.isFinite(worst)) break
  }
  return { upperBound: Number.isFinite(worst) ? 1 + worst : Number.POSITIVE_INFINITY, portIndex: chosenPort }
}

/**
 * Orders informative ports by largest bucket ascending, then bucket count descending,
 * so strong ports are explored earlier and produce tighter incumbents faster.
 */
export function analyzeAndOrderPorts(classes, portIndices) {
  const informative = []
  const uninformative = []
  for (let i = 0; i < portIndices.length; i++) {
    const portIndex = portIndices[i]
    const buckets = partitionClassesByPort(classes, portIndex)
    if (buckets.length <= 1) {
      uninformative.push({ portIndex, outcome: buckets[0]?.outcome ?? null })
      continue
    }
    let maxBucketSize = 0
    for (let j = 0; j < buckets.length; j++) {
      if (buckets[j].classes.length > maxBucketSize) maxBucketSize = buckets[j].classes.length
    }
    informative.push({ portIndex, buckets, maxBucketSize })
  }
  informative.sort((a, b) => {
    if (a.maxBucketSize !== b.maxBucketSize) return a.maxBucketSize - b.maxBucketSize
    if (a.buckets.length !== b.buckets.length) return b.buckets.length - a.buckets.length
    return a.portIndex - b.portIndex
  })
  return { informative, uninformative }
}

/**
 * Builds a canonical key for a state (remaining signature class IDs + remaining ports).
 * Used ONLY to count unique vs repeated states — never to cache or reuse solved answers.
 */
export function stateSignatureId(classes, portMask) {
  const ids = classes.map(c => c.id).sort((a, b) => a - b)
  return `${ids.join(',')}|${portMask}`
}
