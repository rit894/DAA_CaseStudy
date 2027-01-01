// Starts a solver in a worker and records its events.
import { createRecorder } from './trace.js'

export class CancelledError extends Error {}

const browserWorker = () => new Worker(new URL('./solver-worker.js', import.meta.url), { type: 'module' })

export function runInWorker(job, { algorithm, onProgress, maxEvents, createWorker = browserWorker } = {}) {
  const recorder = createRecorder({ algorithm, maxEvents })
  const worker = createWorker()
  let settle

  const done = new Promise((resolve, reject) => {
    const fail = error => { worker.terminate(); reject(error) }
    settle = fail
    worker.onerror = event => fail(new Error(event.message || 'The solver worker failed to load'))
    worker.onmessage = ({ data }) => {
      try {
        if (data.type === 'events') for (const event of data.events) recorder.record(event)
        else if (data.type === 'progress') onProgress?.({ ...data.progress, events: recorder.trace().events.length })
        else if (data.type === 'error') fail(new Error(data.message))
        else if (data.type === 'done') {
          worker.terminate()
          resolve({ trace: recorder.trace(), result: data.result, computeMs: data.computeMs, recordMs: data.recordMs })
        }
      } catch (error) {
        fail(error)
      }
    }
  })
  worker.postMessage(job)
  return { done, cancel: () => settle(new CancelledError('Search cancelled')) }
}
