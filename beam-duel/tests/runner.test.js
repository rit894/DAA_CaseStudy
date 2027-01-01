import test from 'node:test'
import assert from 'node:assert/strict'
import { runSolver } from '../shared/solver-worker.js'
import { runInWorker, CancelledError } from '../shared/runner.js'
import { syntheticBacktracking } from './fixtures/events.js'

// A stand-in worker that runs the real worker function in this process.
const localWorker = () => {
  const worker = {
    terminated: false,
    postMessage(job) { runSolver(job, data => queueMicrotask(() => !worker.terminated && worker.onmessage({ data }))) },
    terminate() { worker.terminated = true }
  }
  return worker
}
const job = (exportName, args = []) =>
  ({ moduleUrl: new URL('./fixtures/solvers.js', import.meta.url).href, exportName, args })

test('the runner records a solver’s events and returns its result', async () => {
  const { trace, result, computeMs } = await runInWorker(job('replay', [syntheticBacktracking(2)]),
    { algorithm: 'backtracking', createWorker: localWorker }).done
  assert.equal(trace.events.length, syntheticBacktracking(2).length)
  assert.deepEqual(result, { complete: true })
  assert.ok(computeMs >= 0)
})

test('the runner reports solver errors and supports cancellation', async () => {
  const options = { algorithm: 'backtracking', createWorker: localWorker }
  await assert.rejects(runInWorker(job('explode'), options).done, /fixture failure/)
  await assert.rejects(runInWorker(job('missing'), options).done, /not exported/)
  const run = runInWorker(job('never'), options)
  run.cancel()
  await assert.rejects(run.done, CancelledError)
})
