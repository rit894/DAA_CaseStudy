// Web Worker for running Branch and Bound without freezing the UI.
// Terminating the worker cancels an in-progress search immediately.

import { allBoards, groupBySignature, makeClue, matchesClues } from '../engine/index.js'
import { evaluateRootPorts, findBestShot } from './solver.js'

const DETAIL_LIMIT = 50

self.onmessage = message => {
  const { type, payload } = message.data || {}
  try {
    if (type === 'RUN') {
      const clues = (payload.clues || []).map(c => makeClue(c.port, c.outcome))
      const usedPorts = payload.usedPorts || []
      const budgetMs = Number(payload.budgetMs) > 0 ? Number(payload.budgetMs) : 10000
      const candidates = allBoards().filter(board => matchesClues(board, clues))
      const signatureCount = groupBySignature(candidates).length
      const detailMode = candidates.length <= DETAIL_LIMIT
      const events = []

      self.postMessage({
        type: 'CANDIDATES',
        candidateCount: candidates.length,
        signatureCount,
        detailMode,
        detailLimit: DETAIL_LIMIT
      })

      const result = findBestShot(candidates, {
        usedPorts,
        budgetMs,
        progressIntervalMs: 80,
        onEvent: detailMode ? ev => events.push(ev) : undefined,
        onProgress: progress => self.postMessage({ type: 'PROGRESS', progress })
      })

      self.postMessage({
        type: 'DONE',
        candidateCount: candidates.length,
        signatureCount,
        detailMode,
        result,
        events: detailMode ? events : []
      })
    } else if (type === 'EVAL_ALL_ROOT') {
      const clues = (payload.clues || []).map(c => makeClue(c.port, c.outcome))
      const usedPorts = payload.usedPorts || []
      const budgetMs = Number(payload.budgetMs) > 0 ? Number(payload.budgetMs) : 10000
      const candidates = allBoards().filter(board => matchesClues(board, clues))
      const evaluation = evaluateRootPorts(candidates, { usedPorts, budgetMs })
      self.postMessage({ type: 'ALL_ROOT_DONE', evaluation })
    }
  } catch (error) {
    self.postMessage({
      type: 'ERROR',
      message: error instanceof Error ? error.message : String(error)
    })
  }
}
