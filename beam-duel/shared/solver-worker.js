// Runs one solver off the main thread, sending its events back in batches.
// Cancelling is done by the owner terminating this worker.
const BATCH = 2000
const send = typeof self !== 'undefined' && self.postMessage.bind(self)

export async function runSolver({ moduleUrl, exportName, args, options = {}, collectEvents = true }, post) {
  let batch = []
  const flush = () => {
    if (batch.length) post({ type: 'events', events: batch })
    batch = []
  }
  try {
    const solver = (await import(moduleUrl))[exportName]
    if (typeof solver !== 'function') throw new Error(`${exportName} is not exported by ${moduleUrl}`)
    const started = performance.now()
    const result = await solver(...args, {
      ...options,
      onEvent: collectEvents ? event => { batch.push(event); if (batch.length >= BATCH) flush() } : undefined,
      onProgress: progress => post({ type: 'progress', progress })
    })
    const computeMs = performance.now() - started
    flush()
    post({ type: 'done', result, computeMs })
  } catch (error) {
    flush()
    post({ type: 'error', message: String(error?.message ?? error) })
  }
}

if (send) self.onmessage = ({ data }) => runSolver(data, send)
