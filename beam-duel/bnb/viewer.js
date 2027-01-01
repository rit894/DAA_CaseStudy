// Interactive Branch & Bound optimization tree viewer (Phase 7, MNSS).
// Supports detailed tree replay for <= 50 physical candidates and responsive
// live worker counters for > 50 candidates.

import { BNB_EVENT } from '../shared/contracts.js'
import {
  BNB_PSEUDOCODE,
  NODE_KIND,
  ancestorPath,
  buildBnbTree,
  collectJumpTargets,
  layoutTree
} from './tree-model.js'

const SCENARIOS = {
  demo: [{ port: 'T2', outcome: 'EXIT:L1' }, { port: 'L3', outcome: 'EXIT:B2' }],
  small: [{ port: 'T2', outcome: 'EXIT:L1' }, { port: 'L3', outcome: 'EXIT:B2' }, { port: 'T4', outcome: 'EXIT:L4' }],
  physics: [{ port: 'T3', outcome: 'HIT' }, { port: 'T2', outcome: 'EXIT:L2' }, { port: 'T4', outcome: 'REFLECTION' }],
  none: []
}

const el = id => document.getElementById(id)

const state = {
  worker: null,
  running: false,
  detailMode: true,
  events: [],
  currentIndex: -1,
  tree: null,
  layout: null,
  collapsed: new Set(),
  selectedNodeId: null,
  jumps: { cuts: [], incumbents: [], optimal: null },
  playTimer: null,
  camera: { x: 0, y: 0, zoom: 1 },
  drag: { active: false, startX: 0, startY: 0, camX: 0, camY: 0, moved: false },
  lastResult: null,
  candidateCount: 0,
  signatureCount: 0
}

function renderPseudocode(activeLine = null) {
  const list = el('pseudocodeList')
  if (list.children.length === 0) {
    for (const line of BNB_PSEUDOCODE) {
      const li = document.createElement('li')
      li.textContent = line
      list.appendChild(li)
    }
  }
  for (let i = 0; i < list.children.length; i++) {
    list.children[i].classList.toggle('active', i + 1 === activeLine)
  }
}

function setBadge(id, text, cls) {
  const node = el(id)
  node.textContent = text
  node.className = `badge ${cls}`
}

function parseCluesFromUI() {
  const key = el('scenarioSelect').value
  if (key !== 'custom') return SCENARIOS[key] || []
  const raw = el('customCluesInput').value.trim()
  if (!raw) return []
  return raw.split(',').map(part => {
    const [port, outcome] = part.split('=').map(s => (s || '').trim())
    if (!port || !outcome) throw new Error(`Invalid clue "${part}". Use PORT=OUTCOME.`)
    return { port: port.toUpperCase(), outcome: outcome.toUpperCase() }
  })
}

function stopPlayback() {
  if (state.playTimer) {
    clearInterval(state.playTimer)
    state.playTimer = null
  }
  el('playBtn').textContent = 'Play'
}

function stopWorker() {
  if (state.worker) {
    state.worker.terminate()
    state.worker = null
  }
  state.running = false
  el('cancelBtn').disabled = true
  el('runBtn').disabled = false
}

function updateStatsPanel(stats) {
  el('statCand').textContent = state.candidateCount
    ? `${state.candidateCount} / ${state.signatureCount}`
    : '—'
  if (!stats) return
  el('statStates').textContent = String(stats.statesEvaluated ?? 0)
  el('statUniqRep').textContent = `${stats.uniqueStates ?? 0} / ${stats.repeatedStates ?? 0}`
  el('statDecOut').textContent = `${stats.decisionNodes ?? 0} / ${stats.outcomeNodes ?? 0}`
  el('statParts').textContent = String(stats.partitions ?? 0)
  el('statBounds').textContent = `${stats.lowerBounds ?? 0} / ${stats.upperBounds ?? 0}`
  el('statPruned').textContent = `${stats.prunedByBound ?? 0} / ${stats.worstCaseCutoffs ?? 0}`
  el('statInc').textContent = String(stats.incumbentUpdates ?? 0)
  el('statTerm').textContent = String(stats.terminalStates ?? 0)
  el('statDepthTime').textContent = `${stats.maxDepth ?? 0} / ${Math.round(stats.computeMs ?? 0)} ms`
}

function updateLivePanel(progress, provisional = false) {
  el('liveStatus').textContent = progress.status || 'RUNNING'
  el('liveElapsed').textContent = `${Math.round(progress.elapsedMs ?? 0)} ms`
  el('liveLB').textContent = progress.lowerBound ?? '—'
  el('liveUB').textContent = progress.upperBound ?? '—'
  el('livePort').textContent = progress.incumbentPort || '—'
  el('liveStates').textContent = String(progress.statesEvaluated ?? 0)
  el('liveUniqRep').textContent = `${progress.uniqueStates ?? 0} / ${progress.repeatedStates ?? 0}`
  el('livePruned').textContent = `${progress.prunedByBound ?? 0} / ${progress.worstCaseCutoffs ?? 0}`
  el('provisionalNote').hidden = !provisional
}

function rebuildAndRender() {
  if (!state.detailMode || state.events.length === 0) {
    drawCanvas()
    return
  }
  state.tree = buildBnbTree(state.events, state.currentIndex)
  state.layout = layoutTree(state.tree, state.collapsed)
  drawCanvas()
  updateInspector()
  el('scrubber').value = String(state.currentIndex)
  el('eventCounter').textContent = `${state.currentIndex + 1} / ${state.events.length}`
  const selNode = state.selectedNodeId !== null ? state.tree.nodes.get(state.selectedNodeId) : null
  el('toggleCollapseBtn').disabled = !(selNode && selNode.children.length > 0)
  el('toggleCollapseBtn').textContent = selNode && state.collapsed.has(selNode.id) ? 'Expand Node' : 'Collapse Node'
}

function updateInspector() {
  const ev = state.events[state.currentIndex]
  const inspectedNode = state.selectedNodeId !== null && state.tree?.nodes.get(state.selectedNodeId)
    ? state.tree.nodes.get(state.selectedNodeId)
    : (ev ? state.tree?.nodes.get(ev.nodeId) : null)

  if (!ev) {
    renderPseudocode(null)
    return
  }

  const pill = el('eventTypeLabel')
  pill.textContent = ev.eventType
  pill.className = 'event-pill'
  if (ev.eventType === BNB_EVENT.PRUNE_BY_BOUND || ev.eventType === BNB_EVENT.PRUNE_WORST_CASE) pill.classList.add('cut')
  else if (ev.eventType === BNB_EVENT.UPDATE_INCUMBENT) pill.classList.add('best')
  else if (ev.eventType === BNB_EVENT.OPTIMAL_PORT_FOUND || ev.eventType === BNB_EVENT.TERMINAL_CLASS) pill.classList.add('ok')

  el('eventExplanation').textContent = ev.explanation || ''
  renderPseudocode(ev.pseudocodeLine ?? null)

  if (inspectedNode) {
    el('detailNode').textContent = `#${inspectedNode.id} (${inspectedNode.kind}, d=${inspectedNode.depth})`
    el('detailPort').textContent = inspectedNode.port
      ? `${inspectedNode.port}${inspectedNode.outcome ? ' → ' + inspectedNode.outcome : ''}`
      : '—'
    el('detailCounts').textContent = `${inspectedNode.signatureCount ?? '—'} / ${inspectedNode.candidateCount ?? '—'}`
    el('detailLB').textContent = inspectedNode.lowerBound ?? '—'
    el('detailUB').textContent = inspectedNode.upperBound ?? '—'
    el('detailIncumbent').textContent = inspectedNode.incumbent ?? '—'

    el('detailPartition').hidden = !inspectedNode.partitionText
    el('detailPartition').textContent = inspectedNode.partitionText || ''
    el('detailPrune').hidden = !inspectedNode.pruningReason
    el('detailPrune').textContent = inspectedNode.pruningReason ? `Cut reason: ${inspectedNode.pruningReason}` : ''
  }
}

function populateJumpLists() {
  const cutsList = el('cutsList')
  const incList = el('incList')
  cutsList.innerHTML = ''
  incList.innerHTML = ''
  el('cutsCount').textContent = String(state.jumps.cuts.length)
  el('incListCount').textContent = String(state.jumps.incumbents.length)

  state.jumps.cuts.slice(0, 80).forEach(idx => {
    const ev = state.events[idx]
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.textContent = `#${idx + 1} ${ev.port || ''}${ev.outcome ? '→' + ev.outcome : ''}`
    btn.title = ev.pruningReason || ev.explanation || ''
    btn.onclick = () => jumpToEvent(idx)
    li.appendChild(btn)
    cutsList.appendChild(li)
  })

  state.jumps.incumbents.forEach(idx => {
    const ev = state.events[idx]
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.textContent = `#${idx + 1} ${ev.port || '?'} (≤${ev.incumbent})`
    btn.onclick = () => jumpToEvent(idx)
    li.appendChild(btn)
    incList.appendChild(li)
  })
}

function jumpToEvent(index) {
  if (!state.events.length) return
  stopPlayback()
  state.currentIndex = Math.max(0, Math.min(state.events.length - 1, index))
  const ev = state.events[state.currentIndex]
  const fullTree = buildBnbTree(state.events, state.currentIndex)
  for (const anc of ancestorPath(fullTree, ev.nodeId)) {
    state.collapsed.delete(anc)
  }
  state.selectedNodeId = ev.nodeId
  rebuildAndRender()
}

function fitToView() {
  const canvas = el('treeCanvas')
  if (!state.layout || state.layout.positions.size === 0) return
  const { width, height, minX, minY } = state.layout.bounds
  const cw = canvas.clientWidth || 800
  const ch = canvas.clientHeight || 500
  const pad = 64
  const zx = (cw - pad * 2) / Math.max(120, width)
  const zy = (ch - pad * 2) / Math.max(120, height)
  state.camera.zoom = Math.max(0.2, Math.min(1.4, Math.min(zx, zy)))
  state.camera.x = cw / 2 - (minX + width / 2) * state.camera.zoom
  state.camera.y = Math.max(40, ch / 2 - (minY + height / 2) * state.camera.zoom)
  drawCanvas()
}

function colorForStatus(status, kind) {
  if (status === 'pruned') return { stroke: '#ed7474', fill: '#31171a', text: '#f6c2c2' }
  if (status === 'optimal') return { stroke: '#5ed6a0', fill: '#143326', text: '#aef3d2' }
  if (status === 'terminal') return { stroke: '#5ed6a0', fill: '#112921', text: '#b9f0d4' }
  if (status === 'incumbent') return { stroke: '#e9b96e', fill: '#332412', text: '#f8dfae' }
  if (kind === NODE_KIND.PORT) return { stroke: '#e9b96e', fill: '#22211d', text: '#f1f1ec' }
  if (kind === NODE_KIND.OUTCOME) return { stroke: '#8bb8ff', fill: '#152236', text: '#dceaff' }
  return { stroke: '#63d4d2', fill: '#14242b', text: '#f1f1ec' }
}

function drawCanvas() {
  const canvas = el('treeCanvas')
  const dpr = window.devicePixelRatio || 1
  const cw = canvas.clientWidth
  const ch = canvas.clientHeight
  if (cw === 0 || ch === 0) return
  if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
    canvas.width = cw * dpr
    canvas.height = ch * dpr
  }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cw, ch)

  if (!state.layout || state.layout.positions.size === 0) return

  ctx.save()
  ctx.translate(state.camera.x, state.camera.y)
  ctx.scale(state.camera.zoom, state.camera.zoom)

  // Draw edges
  for (const edge of state.layout.edges) {
    const a = state.layout.positions.get(edge.from)
    const b = state.layout.positions.get(edge.to)
    if (!a || !b) continue
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    const midY = (a.y + b.y) / 2
    ctx.bezierCurveTo(a.x, midY, b.x, midY, b.x, b.y)
    ctx.lineWidth = edge.childStatus === 'optimal' ? 2.8 : edge.childStatus === 'incumbent' ? 2.2 : 1.3
    ctx.strokeStyle = edge.childStatus === 'pruned'
      ? 'rgba(237,116,116,.65)'
      : edge.childStatus === 'optimal'
        ? '#5ed6a0'
        : edge.childStatus === 'incumbent'
          ? 'rgba(233,185,110,.8)'
          : '#314457'
    ctx.stroke()
  }

  // Draw nodes
  ctx.font = '600 10px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  for (const [id, pos] of state.layout.positions.entries()) {
    const { node, x, y } = pos
    const palette = colorForStatus(node.status, node.kind)
    const isSelected = id === state.selectedNodeId
    const isActive = id === state.tree.activeNodeId

    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = palette.fill
    ctx.strokeStyle = isSelected ? '#ffffff' : isActive ? '#63d4d2' : palette.stroke
    ctx.lineWidth = isSelected || isActive || node.status === 'optimal' ? 2.6 : 1.6

    if (node.kind === NODE_KIND.PORT) {
      // Square for beam port choice
      const s = 18
      ctx.beginPath()
      ctx.roundRect(-s, -s, s * 2, s * 2, 5)
      ctx.fill()
      ctx.stroke()
    } else if (node.kind === NODE_KIND.OUTCOME) {
      // Diamond for possible outcome
      const r = 20
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.lineTo(r + 4, 0)
      ctx.lineTo(0, r)
      ctx.lineTo(-(r + 4), 0)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    } else {
      // Circle for signature-class state
      ctx.beginPath()
      ctx.arc(0, 0, 17, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }

    ctx.fillStyle = palette.text
    const text = node.label.length > 8 ? node.label.replace('EXIT:', '') : node.label
    ctx.fillText(text, 0, 0)

    // Bound badge underneath
    if (node.lowerBound !== null || node.upperBound !== null) {
      const boundText = node.upperBound !== null ? `≤${node.upperBound}` : `LB ${node.lowerBound}`
      ctx.font = '500 9px ui-monospace, monospace'
      ctx.fillStyle = node.status === 'pruned' ? '#ed7474' : '#93a6b8'
      ctx.fillText(boundText, 0, 27)
      ctx.font = '600 10px system-ui, sans-serif'
    }

    // Collapsed descendant counter
    const hidden = state.layout.hiddenCounts.get(id)
    if (hidden) {
      ctx.fillStyle = '#e9b96e'
      ctx.fillText(`+${hidden}`, 0, -26)
    }

    ctx.restore()
  }

  ctx.restore()
}

function hitTestNode(clientX, clientY) {
  if (!state.layout) return null
  const rect = el('treeCanvas').getBoundingClientRect()
  const wx = (clientX - rect.left - state.camera.x) / state.camera.zoom
  const wy = (clientY - rect.top - state.camera.y) / state.camera.zoom
  let closest = null
  let bestDist = 26
  for (const [id, pos] of state.layout.positions.entries()) {
    const d = Math.hypot(wx - pos.x, wy - pos.y)
    if (d < bestDist) {
      bestDist = d
      closest = id
    }
  }
  return closest
}

function runSolver() {
  stopPlayback()
  stopWorker()
  el('errorText').textContent = ''
  el('optimalBanner').hidden = true
  el('rootPortsWrap').innerHTML = '<p class="muted">Click “Verify All Root Ports” to confirm every optimal port on the selected scenario.</p>'

  let clues
  try {
    clues = parseCluesFromUI()
  } catch (err) {
    el('errorText').textContent = err.message
    return
  }

  const budgetMs = Number(el('budgetInput').value) || 8000
  const usedPorts = clues.map(c => c.port)

  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  state.worker = worker
  state.running = true
  state.events = []
  state.collapsed.clear()
  state.selectedNodeId = null
  el('cancelBtn').disabled = false
  el('runBtn').disabled = true
  setBadge('statusBadge', 'Running…', 'info')

  worker.onmessage = message => {
    const data = message.data
    if (data.type === 'CANDIDATES') {
      state.candidateCount = data.candidateCount
      state.signatureCount = data.signatureCount
      state.detailMode = data.detailMode
      el('liveOverlay').hidden = data.detailMode
      el('playbackBar').hidden = !data.detailMode
      setBadge(
        'modeBadge',
        data.detailMode
          ? `${data.candidateCount} boards / ${data.signatureCount} classes (detailed tree)`
          : `${data.candidateCount} boards / ${data.signatureCount} classes (live counters mode)`,
        data.detailMode ? 'info' : 'warn'
      )
      if (!data.detailMode) {
        updateLivePanel({ status: 'RUNNING', elapsedMs: 0, statesEvaluated: 0 }, false)
      }
    } else if (data.type === 'PROGRESS') {
      if (!state.detailMode) updateLivePanel(data.progress, false)
      updateStatsPanel({
        statesEvaluated: data.progress.statesEvaluated,
        uniqueStates: data.progress.uniqueStates,
        repeatedStates: data.progress.repeatedStates,
        prunedByBound: data.progress.prunedByBound,
        worstCaseCutoffs: data.progress.worstCaseCutoffs,
        computeMs: data.progress.elapsedMs
      })
    } else if (data.type === 'DONE') {
      const { result, events, detailMode } = data
      state.lastResult = result
      stopWorker()
      updateStatsPanel(result.statistics)

      const isProvisional = result.status === 'INCOMPLETE'
      if (isProvisional) {
        setBadge('statusBadge', 'PROVISIONAL (incomplete)', 'warn')
      } else if (result.status === 'INCONSISTENT') {
        setBadge('statusBadge', 'INCONSISTENT CLUES', 'bad')
      } else if (result.status === 'SOLVED') {
        setBadge('statusBadge', 'SOLVED (1 class)', 'ok')
      } else {
        setBadge('statusBadge', 'OPTIMAL', 'ok')
      }

      if (result.port) {
        el('optimalBanner').hidden = false
        el('optimalBanner').textContent = isProvisional
          ? `Provisional incumbent: ${result.port} (bounds [${result.lowerBound}, ${result.upperBound}])`
          : `Proven optimal port: ${result.port} · worst-case ${result.upperBound} additional beam${result.upperBound === 1 ? '' : 's'}`
      } else if (result.status === 'INCONSISTENT') {
        el('optimalBanner').hidden = false
        el('optimalBanner').textContent = 'No arrangement matches these clues.'
      } else if (result.status === 'SOLVED') {
        el('optimalBanner').hidden = false
        el('optimalBanner').textContent = 'Already uniquely identified (0 additional beams needed).'
      }

      if (!detailMode) {
        updateLivePanel({
          status: result.status,
          elapsedMs: result.statistics.computeMs,
          lowerBound: result.lowerBound,
          upperBound: result.upperBound,
          incumbentPort: result.port,
          statesEvaluated: result.statistics.statesEvaluated,
          uniqueStates: result.statistics.uniqueStates,
          repeatedStates: result.statistics.repeatedStates,
          prunedByBound: result.statistics.prunedByBound,
          worstCaseCutoffs: result.statistics.worstCaseCutoffs
        }, isProvisional)
        return
      }

      state.events = events
      state.jumps = collectJumpTargets(events)
      el('scrubber').max = String(Math.max(0, events.length - 1))
      state.currentIndex = Math.max(0, events.length - 1)
      populateJumpLists()
      rebuildAndRender()
      fitToView()
    } else if (data.type === 'ERROR') {
      stopWorker()
      setBadge('statusBadge', 'Error', 'bad')
      el('errorText').textContent = data.message
    }
  }

  worker.onerror = err => {
    stopWorker()
    setBadge('statusBadge', 'Error', 'bad')
    el('errorText').textContent = err.message || 'Worker error'
  }

  worker.postMessage({ type: 'RUN', payload: { clues, usedPorts, budgetMs } })
}

function verifyAllRootPorts() {
  let clues
  try {
    clues = parseCluesFromUI()
  } catch (err) {
    el('errorText').textContent = err.message
    return
  }
  const usedPorts = clues.map(c => c.port)
  const budgetMs = Number(el('budgetInput').value) || 8000
  el('rootPortsWrap').innerHTML = '<p class="muted">Evaluating every informative root port…</p>'
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = msg => {
    worker.terminate()
    if (msg.data.type === 'ERROR') {
      el('rootPortsWrap').innerHTML = `<p class="prune-note">${msg.data.message}</p>`
      return
    }
    const { optimalCost, optimalPorts, portScores, incomplete } = msg.data.evaluation
    if (incomplete) {
      el('rootPortsWrap').innerHTML = '<p class="provisional-note">Verification timed out (provisional). Increase Budget (ms) or use a smaller scenario.</p>'
      return
    }
    const rows = portScores.map(p => {
      const opt = p.worstCase === optimalCost
      return `<tr class="${opt ? 'opt' : ''}"><td>${p.port}${opt ? ' ★' : ''}</td><td>${p.worstCase}</td><td>${p.partitions}</td><td>${p.maxBucket}</td></tr>`
    }).join('')
    el('rootPortsWrap').innerHTML = `
      <p style="margin:0 0 6px;font-size:12px;color:#5ed6a0"><strong>Optimal (${optimalPorts.length}):</strong> ${optimalPorts.join(', ')} (cost ${optimalCost})</p>
      <table class="root-table"><thead><tr><th>Port</th><th>Worst</th><th>Parts</th><th>Max</th></tr></thead><tbody>${rows}</tbody></table>
    `
  }
  worker.postMessage({ type: 'EVAL_ALL_ROOT', payload: { clues, usedPorts, budgetMs } })
}

// Event bindings
el('scenarioSelect').onchange = () => {
  el('customCluesBar').hidden = el('scenarioSelect').value !== 'custom'
}
el('runBtn').onclick = runSolver
el('verifyAllBtn').onclick = verifyAllRootPorts
el('cancelBtn').onclick = () => {
  if (!state.running) return
  stopWorker()
  setBadge('statusBadge', 'PROVISIONAL (cancelled)', 'warn')
  if (!state.detailMode) {
    el('liveStatus').textContent = 'CANCELLED (PROVISIONAL)'
    el('provisionalNote').hidden = false
  }
}

el('startBtn').onclick = () => jumpToEvent(0)
el('endBtn').onclick = () => jumpToEvent(state.events.length - 1)
el('prevBtn').onclick = () => jumpToEvent(state.currentIndex - 1)
el('nextBtn').onclick = () => jumpToEvent(state.currentIndex + 1)
el('scrubber').oninput = () => {
  stopPlayback()
  state.currentIndex = Number(el('scrubber').value)
  rebuildAndRender()
}
el('playBtn').onclick = () => {
  if (state.playTimer) {
    stopPlayback()
    return
  }
  if (!state.events.length) return
  if (state.currentIndex >= state.events.length - 1) state.currentIndex = -1
  el('playBtn').textContent = 'Pause'
  const delay = Number(el('speedSelect').value) || 250
  state.playTimer = setInterval(() => {
    if (state.currentIndex >= state.events.length - 1) {
      stopPlayback()
      return
    }
    state.currentIndex += 1
    rebuildAndRender()
  }, delay)
}
el('speedSelect').onchange = () => {
  if (state.playTimer) {
    stopPlayback()
    el('playBtn').click()
  }
}
el('prevCutBtn').onclick = () => {
  const prev = [...state.jumps.cuts].reverse().find(i => i < state.currentIndex)
  if (prev !== undefined) jumpToEvent(prev)
}
el('nextCutBtn').onclick = () => {
  const next = state.jumps.cuts.find(i => i > state.currentIndex)
  if (next !== undefined) jumpToEvent(next)
}
el('nextIncumbentBtn').onclick = () => {
  const next = state.jumps.incumbents.find(i => i > state.currentIndex)
  if (next !== undefined) jumpToEvent(next)
  else if (state.jumps.incumbents.length) jumpToEvent(state.jumps.incumbents[0])
}
el('jumpOptimalBtn').onclick = () => {
  if (state.jumps.optimal !== null) jumpToEvent(state.jumps.optimal)
}

el('zoomInBtn').onclick = () => { state.camera.zoom = Math.min(3, state.camera.zoom * 1.2); drawCanvas() }
el('zoomOutBtn').onclick = () => { state.camera.zoom = Math.max(0.15, state.camera.zoom / 1.2); drawCanvas() }
el('fitBtn').onclick = fitToView
el('expandAllBtn').onclick = () => { state.collapsed.clear(); rebuildAndRender(); fitToView() }
el('toggleCollapseBtn').onclick = () => {
  if (state.selectedNodeId === null) return
  if (state.collapsed.has(state.selectedNodeId)) state.collapsed.delete(state.selectedNodeId)
  else state.collapsed.add(state.selectedNodeId)
  rebuildAndRender()
}

// Pointer pan/zoom/select
const canvas = el('treeCanvas')
canvas.addEventListener('pointerdown', e => {
  state.drag = { active: true, startX: e.clientX, startY: e.clientY, camX: state.camera.x, camY: state.camera.y, moved: false }
  canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove', e => {
  if (!state.drag.active) return
  const dx = e.clientX - state.drag.startX
  const dy = e.clientY - state.drag.startY
  if (Math.hypot(dx, dy) > 4) state.drag.moved = true
  state.camera.x = state.drag.camX + dx
  state.camera.y = state.drag.camY + dy
  drawCanvas()
})
canvas.addEventListener('pointerup', e => {
  if (!state.drag.active) return
  state.drag.active = false
  if (!state.drag.moved) {
    const hit = hitTestNode(e.clientX, e.clientY)
    if (hit !== null) {
      state.selectedNodeId = hit
      rebuildAndRender()
    }
  }
})
canvas.addEventListener('wheel', e => {
  e.preventDefault()
  const rect = canvas.getBoundingClientRect()
  const mx = e.clientX - rect.left
  const my = e.clientY - rect.top
  const factor = e.deltaY < 0 ? 1.12 : 0.89
  const nextZoom = Math.max(0.15, Math.min(3, state.camera.zoom * factor))
  const scale = nextZoom / state.camera.zoom
  state.camera.x = mx - (mx - state.camera.x) * scale
  state.camera.y = my - (my - state.camera.y) * scale
  state.camera.zoom = nextZoom
  drawCanvas()
}, { passive: false })

window.addEventListener('resize', drawCanvas)
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return
  if (e.key === ' ') { e.preventDefault(); el('playBtn').click() }
  else if (e.key === 'ArrowRight') jumpToEvent(state.currentIndex + 1)
  else if (e.key === 'ArrowLeft') jumpToEvent(state.currentIndex - 1)
  else if (e.key.toLowerCase() === 'f') fitToView()
})

renderPseudocode()
runSolver()
