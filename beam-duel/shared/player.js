// Reversible playback over a trace. "position" is the number of events applied, 0..length.
// Variables change only through stateDelta, so stepping back restores them exactly.

export const SPEEDS = Object.freeze([0.25, 0.5, 1, 2, 5, 10, Infinity])
const EVENTS_PER_SECOND = 4 // at 1x
const TICK_MS = 40

const CATEGORY_TYPES = {
  decision: ['PLACE_BALL', 'PLACE_EMPTY', 'SELECT_PORT'],
  partition: ['PARTITION_CANDIDATES', 'CREATE_OUTCOME'],
  bound: ['CALCULATE_LOWER_BOUND', 'CALCULATE_UPPER_BOUND', 'COMPARE_BOUND'],
  prune: ['PRUNE_TOO_MANY', 'PRUNE_INSUFFICIENT', 'PRUNE_CONTRADICTION', 'PRUNE_BY_BOUND', 'PRUNE_WORST_CASE'],
  backtrack: ['BACKTRACK'],
  incumbent: ['UPDATE_INCUMBENT'],
  solution: ['VALID_SOLUTION', 'TERMINAL_CLASS', 'OPTIMAL_PORT_FOUND']
}
export const CATEGORIES = Object.freeze(Object.keys(CATEGORY_TYPES))

export function createPlayer(events, { checkpointEvery = 1000, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const length = events.length
  let position = 0
  let vars = new Map()
  let counts = {}
  let speed = 1
  let timer = null
  let owed = 0
  const listeners = new Set()

  const write = (map, key, value) => value === undefined ? map.delete(key) : map.set(key, value)

  function apply(event, map, tally) {
    for (const { key, to } of event.stateDelta ?? []) write(map, key, to)
    if (tally) tally[event.eventType] = (tally[event.eventType] ?? 0) + 1
  }

  // What each change actually overwrote, so that stepping back is exact.
  const overwritten = new Array(length)

  function revert(index, map, tally) {
    const delta = events[index].stateDelta ?? []
    for (let i = delta.length - 1; i >= 0; i--) write(map, delta[i].key, overwritten[index][i])
    if (tally) tally[events[index].eventType]--
  }

  // One pass: periodic snapshots and an index of positions per category.
  const checkpoints = [{ vars: new Map(), counts: {} }]
  const positions = Object.fromEntries(CATEGORIES.map(c => [c, []]))
  const categoryOf = new Map(CATEGORIES.flatMap(c => CATEGORY_TYPES[c].map(type => [type, c])))
  {
    const map = new Map()
    const tally = {}
    events.forEach((event, i) => {
      if (event.stateDelta) overwritten[i] = event.stateDelta.map(({ key, to }) => {
        const before = map.get(key)
        write(map, key, to)
        return before
      })
      apply(event, map, tally)
      const category = categoryOf.get(event.eventType)
      if (category) positions[category].push(i + 1)
      if ((i + 1) % checkpointEvery === 0) checkpoints.push({ vars: new Map(map), counts: { ...tally } })
    })
  }

  const clamp = p => Math.max(0, Math.min(length, Math.trunc(p)))

  // State at any position without moving the cursor.
  function snapshot(target) {
    const p = clamp(target)
    const base = Math.floor(p / checkpointEvery)
    const map = new Map(checkpoints[base].vars)
    const tally = { ...checkpoints[base].counts }
    for (let i = base * checkpointEvery; i < p; i++) apply(events[i], map, tally)
    return { vars: map, counts: tally }
  }

  const emit = () => { for (const listener of listeners) listener() }

  function move(target) {
    const p = clamp(target)
    if (Math.abs(p - position) > checkpointEvery) ({ vars, counts } = snapshot(p))
    else {
      for (let i = position; i < p; i++) apply(events[i], vars, counts)
      for (let i = position - 1; i >= p; i--) revert(i, vars, counts)
    }
    position = p
  }

  function seek(target) {
    move(target)
    emit()
  }

  function pause() {
    if (timer === null) return
    clearTimer(timer)
    timer = null
    emit()
  }

  function tick() {
    owed += (EVENTS_PER_SECOND * speed * TICK_MS) / 1000
    const steps = Math.floor(owed)
    owed -= steps
    if (steps) move(position + steps)
    timer = position < length ? setTimer(tick, TICK_MS) : null
    if (steps) emit()
  }

  function play() {
    if (timer !== null) return
    if (speed === Infinity) return seek(length)
    if (position >= length) move(0)
    owed = 0
    timer = setTimer(tick, TICK_MS)
    emit()
  }

  // Jumps to the next (direction 1) or previous (-1) event of a category. False if none.
  function jump(category, direction = 1) {
    const list = positions[category]
    if (!list) throw new RangeError(`Unknown category ${category}`)
    let lo = 0
    let hi = list.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (list[mid] < position + (direction > 0 ? 1 : 0)) lo = mid + 1
      else hi = mid
    }
    const target = list[direction > 0 ? lo : lo - 1]
    if (target === undefined) return false
    pause()
    seek(target)
    return true
  }

  return Object.freeze({
    length,
    get position() { return position },
    get playing() { return timer !== null },
    get speed() { return speed },
    get vars() { return vars },
    get counts() { return counts },
    current: () => position ? events[position - 1] : null,
    snapshot,
    seek,
    stepForward() { pause(); seek(position + 1) },
    stepBackward() { pause(); seek(position - 1) },
    restart() { pause(); seek(0) },
    finish() { pause(); seek(length) },
    jump,
    count: category => positions[category].length,
    play,
    pause,
    setSpeed(value) {
      if (!SPEEDS.includes(value)) throw new RangeError(`Unsupported speed ${value}`)
      speed = value
      if (speed === Infinity && timer !== null) { pause(); seek(length) }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  })
}
