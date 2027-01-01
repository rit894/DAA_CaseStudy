// TEST FIXTURE solvers for the worker runner.
export function replay(events, { onEvent }) {
  events.forEach(event => onEvent(event))
  return { complete: true }
}
export function explode() { throw new Error('fixture failure') }
export function never() { return new Promise(() => {}) }
