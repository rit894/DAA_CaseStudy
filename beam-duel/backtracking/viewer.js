// Interactive Backtracking recursion tree & synchronized playback viewer (Phases 4–5, Yash).
// Works with clearly labelled sample traces today and any Phase 3 JSON trace once implemented.

import { cellLabel } from '../engine/index.js'
import { BACKTRACKING_EVENT } from '../shared/contracts.js'
import {
  BACKTRACKING_PSEUDOCODE,
  CELL_STATE,
  PRUNE_TYPES,
  createBacktrackingPlayer,
  validateBacktrackingTrace
} from './playback.js'
import {
  ancestorPath,
  buildBacktrackingTree,
  layoutBacktrackingTree
} from './tree-model.js'
import { buildSampleAllPrunesTrace, buildSampleDemoTrace } from './sample-traces.js'
import { solveBacktracking } from './solver.js'
import { SCENARIOS } from '../lab/registry.js'

// A real run of the solver on the demonstration clues.
function buildRealTrace() {
  const { clues } = SCENARIOS.find(s => s.id === 'demo')
  const events = []
  solveBacktracking(clues, { onEvent: event => events.push(event) })
  return { title: 'Real solver: demonstration clues', isSampleData: false, isRealRun: true, clues, events }
}
const TRACES = { real_demo: buildRealTrace, sample_all_prunes: buildSampleAllPrunesTrace, sample_demo: buildSampleDemoTrace }

const el = id => document.getElementById(id)

const state = {
  trace: null,
  player: null,
  fullTree: null,
  tree: null,
  layout: null,
  collapsed: new Set(),
  selectedNodeId: null,
  playTimer: null,
  camera: { x: 0, y: 0, zoom: 1 },
  drag: { active: false, startX: 0, startY: 0, camX: 0, camY: 0, moved: false }
}

function buildMiniBoardDOM() {
  const container = el('miniBoard')
  container.innerHTML = ''
  for (let i = 0; i < 25; i++) {
    const cell = document.createElement('div')
    cell.className = 'mini-cell'
    cell.dataset.cell = String(i)
    cell.title = cellLabel(i)
    cell.textContent = '?'
    container.appendChild(cell)
  }
}

function buildPseudocodeDOM() {
  const list = el('pseudocodeList')
  list.innerHTML = ''
  for (const line of BACKTRACKING_PSEUDOCODE) {
    const li = document.createElement('li')
    li.textContent = line
    list.appendChild(li)
  }
}

function stopPlayback() {
  if (state.playTimer) {
    clearInterval(state.playTimer)
    state.playTimer = null
  }
  el('playBtn').textContent = 'Play'
}

function loadTrace(trace) {
  stopPlayback()
  state.trace = trace
  state.collapsed.clear()
  state.selectedNodeId = null
  el('errorText').textContent = ''

  const problems = validateBacktrackingTrace(trace.events || [])
  const vBadge = el('validationBadge')
  if (problems.length === 0) {
    vBadge.textContent = `Contract valid (${trace.events.length} events)`
    vBadge.className = 'badge ok'
  } else {
    vBadge.textContent = `${problems.length} trace problem(s)`
    vBadge.className = 'badge bad'
    el('errorText').textContent = problems[0]
  }

  const sBadge = el('sourceBadge')
  if (trace.isSampleData) {
    sBadge.textContent = 'DEVELOPMENT FIXTURE — hand-written events, not algorithm output'
    sBadge.className = 'badge warn'
  } else {
    sBadge.textContent = trace.isRealRun ? 'Real Backtracking run' : `Loaded JSON trace: ${trace.title || 'external trace'}`
    sBadge.className = 'badge ok'
  }

  const clues = trace.clues || []
  el('cluesBadge').textContent = clues.length
    ? `Clues: ${clues.map(c => `${c.port}→${c.outcome}`).join(', ')}`
    : 'Clues: none'

  state.player = createBacktrackingPlayer(trace.events, clues)
  state.fullTree = buildBacktrackingTree(trace.events)
  el('scrubber').max = String(Math.max(0, trace.events.length - 1))

  populateCutsAndSolutions()
  state.player.seekTo(trace.events.length - 1)
  syncUI()
  fitToView()
}

function populateCutsAndSolutions() {
  const cutsList = el('cutsList')
  const solsList = el('solutionsList')
  cutsList.innerHTML = ''
  solsList.innerHTML = ''
  el('cutsCount').textContent = String(state.fullTree.cuts.length)
  el('solutionsCount').textContent = String(state.fullTree.solutions.length)

  for (const cut of state.fullTree.cuts) {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    const shortType = cut.pruneType.replace('PRUNE_', '')
    btn.textContent = `${cut.coordinate || '#' + cut.nodeId} · ${shortType}`
    btn.title = cut.reason
    btn.onclick = () => jumpAndReveal(cut.eventIndex, cut.nodeId)
    li.appendChild(btn)
    cutsList.appendChild(li)
  }

  for (const sol of state.fullTree.solutions) {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.textContent = `Node #${sol.nodeId} (event #${sol.eventIndex + 1})`
    btn.title = sol.explanation
    btn.onclick = () => jumpAndReveal(sol.eventIndex, sol.nodeId)
    li.appendChild(btn)
    solsList.appendChild(li)
  }
}

function jumpAndReveal(eventIndex, nodeId) {
  stopPlayback()
  state.player.seekTo(eventIndex)
  const targetNode = nodeId ?? state.trace.events[eventIndex]?.nodeId
  if (targetNode !== undefined && targetNode !== null) {
    for (const anc of ancestorPath(state.fullTree, targetNode)) {
      state.collapsed.delete(anc)
    }
    state.selectedNodeId = targetNode
  }
  syncUI()
}

function syncUI() {
  if (!state.player) return
  const snap = state.player.snapshot()
  const ev = snap.event

  // Sync tree to the exact current event.
  state.tree = snap.index >= 0
    ? buildBacktrackingTree(state.trace.events, snap.index)
    : { nodes: new Map(), roots: [], cuts: [], solutions: [], activeNodeId: null, activeEvent: null }
  state.layout = layoutBacktrackingTree(state.tree, state.collapsed)
  drawCanvas()

  el('scrubber').value = String(Math.max(0, snap.index))
  el('eventCounter').textContent = `${snap.index + 1} / ${snap.total}`

  // Sync event badge & explanation.
  const pill = el('eventTypePill')
  const kind = el('kindBadge')
  pill.className = 'event-pill'
  if (!ev) {
    pill.textContent = 'START'
    kind.textContent = 'READY'
    el('eventExplanation').textContent = 'At start state (all 25 cells UNKNOWN). Step forward or press Play.'
  } else {
    pill.textContent = ev.eventType
    if (PRUNE_TYPES.has(ev.eventType)) pill.classList.add('pruned')
    else if (ev.eventType === BACKTRACKING_EVENT.VALID_SOLUTION) pill.classList.add('solution')
    else if (ev.eventType === BACKTRACKING_EVENT.BACKTRACK) pill.classList.add('backtrack')
    else if (ev.eventType === BACKTRACKING_EVENT.EXIT_NODE) pill.classList.add('exit')
    kind.textContent = snap.kindBadge === 'BOARD_RESTORE'
      ? 'BOARD RESTORE (≠ return)'
      : snap.kindBadge === 'CALL_RETURN'
        ? 'CALL FRAME RETURN (≠ restore)'
        : snap.kindBadge
    el('eventExplanation').textContent = ev.explanation || ''
  }

  const inspected = state.selectedNodeId !== null
    ? state.tree.nodes.get(state.selectedNodeId) || null
    : (ev ? state.tree.nodes.get(ev.nodeId) || null : null)

  el('detailNodeDepth').textContent = inspected ? `#${inspected.id} / depth ${inspected.depth}` : '—'
  el('detailDecision').textContent = inspected && (inspected.decision || inspected.coordinate)
    ? `${inspected.decision || '—'} ${inspected.coordinate || ''}`.trim()
    : '—'
  el('detailUnknown').textContent = String(snap.boardCounts.unknowns)
  el('detailConstraints').textContent = String(snap.clues.length)

  const pruneNote = el('detailPrune')
  const pruneMsg = inspected?.pruningReason || (ev && PRUNE_TYPES.has(ev.eventType) ? ev.pruningReason : null)
  pruneNote.hidden = !pruneMsg
  pruneNote.textContent = pruneMsg ? `Pruned: ${pruneMsg}` : ''

  // Sync 5x5 partial board.
  const cells = el('miniBoard').children
  const changed = new Set(snap.lastChangedCells)
  for (let i = 0; i < 25; i++) {
    const cellEl = cells[i]
    const val = snap.board[i]
    cellEl.className = 'mini-cell'
    if (val === CELL_STATE.BALL) {
      cellEl.classList.add('ball')
      cellEl.textContent = '●'
    } else if (val === CELL_STATE.EMPTY) {
      cellEl.classList.add('empty')
      cellEl.textContent = '·'
    } else {
      cellEl.textContent = '?'
    }
    if (changed.has(i)) cellEl.classList.add('changed')
  }
  el('boardCounts').textContent = `● ${snap.boardCounts.balls} · ○ ${snap.boardCounts.empties} · ? ${snap.boardCounts.unknowns}`

  // Sync call stack.
  el('stackDepth').textContent = String(snap.callStack.length)
  const stackEl = el('callStackList')
  stackEl.innerHTML = ''
  for (const frame of snap.callStack) {
    const li = document.createElement('li')
    li.textContent = `#${frame.nodeId} d=${frame.depth}${frame.decision ? ' ' + frame.decision : ''}${frame.coordinate ? ' ' + frame.coordinate : ''}`
    stackEl.appendChild(li)
  }

  // Sync counters (backtracks and returns strictly separate!).
  const c = snap.counters
  el('statVisited').textContent = String(c.visitedNodes)
  el('statMaxDepth').textContent = String(c.maxDepth)
  el('statDecisions').textContent = `${c.ballDecisions} / ${c.emptyDecisions}`
  el('statSolutions').textContent = String(c.validCandidates)
  el('statBacktracks').textContent = String(c.backtracks)
  el('statReturns').textContent = String(c.recursiveReturns)
  el('statTooMany').textContent = String(c.prunedTooMany)
  el('statInsuff').textContent = String(c.prunedInsufficient)
  el('statContra').textContent = String(c.prunedContradiction)
  el('statClueChecks').textContent = String(c.clueChecks)

  // Sync pseudocode highlight.
  const lines = el('pseudocodeList').children
  for (let i = 0; i < lines.length; i++) {
    lines[i].classList.toggle('active', i + 1 === snap.pseudocodeLine)
  }

  const selNode = state.selectedNodeId !== null ? state.tree.nodes.get(state.selectedNodeId) : null
  el('toggleCollapseBtn').disabled = !(selNode && selNode.children.length > 0)
  el('toggleCollapseBtn').textContent = selNode && state.collapsed.has(selNode.id) ? 'Expand Node' : 'Collapse Node'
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
  state.camera.zoom = Math.max(0.25, Math.min(1.4, Math.min(zx, zy)))
  state.camera.x = cw / 2 - (minX + width / 2) * state.camera.zoom
  state.camera.y = Math.max(46, ch / 2 - (minY + height / 2) * state.camera.zoom)
  drawCanvas()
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

  // Edges with BALL / EMPTY labels and green solution-path highlighting.
  for (const edge of state.layout.edges) {
    const a = state.layout.positions.get(edge.from)
    const b = state.layout.positions.get(edge.to)
    if (!a || !b) continue
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    const midY = (a.y + b.y) / 2
    ctx.bezierCurveTo(a.x, midY, b.x, midY, b.x, b.y)
    ctx.lineWidth = edge.onSolutionPath ? 3 : 1.5
    ctx.strokeStyle = edge.onSolutionPath
      ? '#5ed6a0'
      : edge.status === 'pruned'
        ? 'rgba(237,116,116,.65)'
        : '#35495c'
    ctx.stroke()

    if (edge.decision) {
      const lx = (a.x + b.x) / 2
      const ly = midY - 6
      ctx.font = '600 9px ui-monospace, monospace'
      ctx.textAlign = 'center'
      ctx.fillStyle = edge.onSolutionPath ? '#aef3d2' : edge.decision === 'BALL' ? '#e9b96e' : '#63d4d2'
      ctx.fillText(edge.decision, lx, ly)
    }
  }

  // Nodes
  ctx.font = '600 10px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  for (const [id, pos] of state.layout.positions.entries()) {
    const { node, x, y } = pos
    const isSelected = id === state.selectedNodeId
    const isActive = id === state.tree.activeNodeId

    let fill = '#18232d'
    let stroke = '#e9b96e'
    let text = '#f1f1ec'
    let dashed = false

    if (node.status === 'pruned') {
      fill = '#31171a'
      stroke = '#ed7474'
      text = '#f6c2c2'
    } else if (node.status === 'solution') {
      fill = '#133627'
      stroke = '#5ed6a0'
      text = '#b5f5d6'
    } else if (node.onSolutionPath) {
      fill = '#162b26'
      stroke = '#5ed6a0'
    } else if (node.status === 'returned') {
      fill = '#141c24'
      stroke = '#8fa0b3'
      dashed = true
    }

    ctx.save()
    ctx.translate(x, y)

    // Outer purple halo if a BACKTRACK board restoration occurred at this node.
    if (node.backtracked) {
      ctx.beginPath()
      ctx.arc(0, 0, 26, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(179,146,240,.6)'
      ctx.lineWidth = 2
      ctx.stroke()
    }

    if (dashed) ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.arc(0, 0, 21, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.strokeStyle = isSelected ? '#ffffff' : isActive ? '#63d4d2' : stroke
    ctx.lineWidth = isSelected || isActive || node.status === 'solution' ? 2.8 : 1.7
    ctx.fill()
    ctx.stroke()
    ctx.setLineDash([])

    ctx.fillStyle = text
    ctx.fillText(node.label, 0, 0)

    if (node.status === 'pruned' && node.pruneType) {
      ctx.font = '600 8px ui-monospace, monospace'
      ctx.fillStyle = '#ed7474'
      ctx.fillText(node.pruneType.replace('PRUNE_', ''), 0, 31)
      ctx.font = '600 10px system-ui, sans-serif'
    }

    const hidden = state.layout.hiddenCounts.get(id)
    if (hidden) {
      ctx.fillStyle = '#e9b96e'
      ctx.fillText(`+${hidden}`, 0, -32)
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
  let bestDist = 28
  for (const [id, pos] of state.layout.positions.entries()) {
    const d = Math.hypot(wx - pos.x, wy - pos.y)
    if (d < bestDist) {
      bestDist = d
      closest = id
    }
  }
  return closest
}

// UI event bindings
el('traceSelect').onchange = () => {
  loadTrace(TRACES[el('traceSelect').value]())
}

el('fileInput').onchange = async e => {
  const file = e.target.files?.[0]
  if (!file) return
  try {
    const parsed = JSON.parse(await file.text())
    const events = Array.isArray(parsed) ? parsed : parsed.events
    if (!Array.isArray(events)) throw new Error('JSON must be an events array or { events, clues } object.')
    loadTrace({
      id: file.name,
      title: file.name,
      isSampleData: false,
      clues: parsed.clues || [],
      events
    })
  } catch (err) {
    el('errorText').textContent = err.message
  }
  e.target.value = ''
}

el('replayBtn').onclick = () => { stopPlayback(); state.player.reset(); syncUI() }
el('endBtn').onclick = () => { stopPlayback(); state.player.seekTo(state.trace.events.length - 1); syncUI() }
el('prevBtn').onclick = () => { stopPlayback(); state.player.stepBackward(); syncUI() }
el('nextBtn').onclick = () => { stopPlayback(); state.player.stepForward(); syncUI() }
el('scrubber').oninput = () => { stopPlayback(); state.player.seekTo(Number(el('scrubber').value)); syncUI() }

el('playBtn').onclick = () => {
  if (state.playTimer) {
    stopPlayback()
    return
  }
  const snap = state.player.snapshot()
  if (snap.index >= snap.total - 1) state.player.reset()
  el('playBtn').textContent = 'Pause'
  const delay = Number(el('speedSelect').value) || 350
  state.playTimer = setInterval(() => {
    const s = state.player.stepForward()
    syncUI()
    if (s.index >= s.total - 1) stopPlayback()
  }, delay)
}
el('speedSelect').onchange = () => {
  if (state.playTimer) {
    stopPlayback()
    el('playBtn').click()
  }
}

el('prevPruneBtn').onclick = () => { stopPlayback(); state.player.jumpPrev('prunes'); syncUI() }
el('nextPruneBtn').onclick = () => { stopPlayback(); state.player.jumpNext('prunes'); syncUI() }
el('nextSolBtn').onclick = () => { stopPlayback(); state.player.jumpNext('solutions'); syncUI() }
el('nextExitBtn').onclick = () => { stopPlayback(); state.player.jumpNext('returns'); syncUI() }
el('nextBacktrackBtn').onclick = () => { stopPlayback(); state.player.jumpNext('backtracks'); syncUI() }

el('zoomInBtn').onclick = () => { state.camera.zoom = Math.min(3, state.camera.zoom * 1.2); drawCanvas() }
el('zoomOutBtn').onclick = () => { state.camera.zoom = Math.max(0.15, state.camera.zoom / 1.2); drawCanvas() }
el('fitBtn').onclick = fitToView
el('expandAllBtn').onclick = () => { state.collapsed.clear(); syncUI(); fitToView() }
el('toggleCollapseBtn').onclick = () => {
  if (state.selectedNodeId === null) return
  if (state.collapsed.has(state.selectedNodeId)) state.collapsed.delete(state.selectedNodeId)
  else state.collapsed.add(state.selectedNodeId)
  syncUI()
}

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
      syncUI()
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
  else if (e.key === 'ArrowRight') { stopPlayback(); state.player.stepForward(); syncUI() }
  else if (e.key === 'ArrowLeft') { stopPlayback(); state.player.stepBackward(); syncUI() }
  else if (e.key.toLowerCase() === 'f') fitToView()
})

buildMiniBoardDOM()
buildPseudocodeDOM()
loadTrace(buildRealTrace())
