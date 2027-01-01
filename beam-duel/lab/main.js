// Algorithm Lab screen. Solvers run in a worker; this file only shows what they recorded.
import { PORTS, CELL_COUNT, allBoards, cellLabel } from '../engine/board.js'
import { makeClue, matchesClues } from '../engine/signature.js'
import { ALGORITHM } from '../shared/contracts.js'
import { runInWorker, CancelledError } from '../shared/runner.js'
import { createPlayer, SPEEDS, CATEGORIES } from '../shared/player.js'
import { buildTree, statusAt, dataAt, pathTo, FILTERS } from '../shared/tree-model.js'
import { createTreeView, nodeLabel, STATUS_STYLE } from '../shared/tree-view.js'
import { ALGORITHMS, SCENARIOS, DETAIL_LIMIT } from './registry.js'

const $ = id => document.getElementById(id)
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}
const option = (value, text) => el('option', { value, textContent: text })

let algorithm = ALGORITHMS[ALGORITHM.BACKTRACKING]
let clues = []
let player = null
let tree = null
let run = null
let summary = null
let inspected = null
let boardIndex = 0
let playedMs = 0
let playingSince = null

const view = createTreeView($('tree'), {
  onSelect(node) {
    inspected = node
    boardIndex = 0
    render()
  }
})

const describe = outcome => outcome.startsWith('EXIT:') ? `exits ${outcome.slice(5)}` : outcome

// While sample data is loaded its label stays, whatever else the banner has to say.
const SAMPLE_LABEL = 'TEST DATA — hand-written sample events, not algorithm output.'

function banner(text) {
  const message = [summary?.sample && SAMPLE_LABEL, text].filter(Boolean).join(' ')
  $('banner').textContent = message
  $('banner').hidden = !message
}

// ---- Clues ----
function fillOutcomes() {
  const port = $('cluePort').value
  $('clueOutcome').replaceChildren(option('HIT', 'HIT'), option('REFLECTION', 'REFLECTION'),
    ...PORTS.filter(p => p !== port).map(p => option(`EXIT:${p}`, `exits ${p}`)))
}

function setClues(next) {
  clues = [...next]
  clearTrace()
  renderClues()
}

function renderClues() {
  const conflict = player?.current()
  const bad = /CONTRADICTION/.test(conflict?.eventType ?? '') ? conflict.port : null
  $('clues').replaceChildren(...clues.map(clue => {
    const remove = el('button', { type: 'button', textContent: '×', title: `Remove ${clue.port}` })
    remove.onclick = () => setClues(clues.filter(c => c !== clue))
    return el('li', { className: clue.port === bad ? 'conflict' : '' }, `${clue.port} → ${describe(clue.outcome)}`, remove)
  }))
  if (!clues.length) $('clues').append(el('li', { textContent: 'No clues: every arrangement is possible.' }))
}

// ---- Running ----
function clearTrace() {
  run?.cancel()
  player?.pause()
  player = tree = summary = inspected = null
  view.setTree(null)
  playedMs = 0
  playingSince = null
  banner('')
  render()
}

function candidatesFor(list) {
  // Until the Backtracking solver is ready, a reference filter supplies the candidates.
  return allBoards().filter(board => matchesClues(board, list))
}

async function start({ sample = false } = {}) {
  clearTrace()
  const chosen = algorithm
  if (!sample && !chosen.ready) {
    banner(`The ${chosen.title} solver is not integrated yet (${chosen.owner}). "Load sample trace" shows the viewer with test data.`)
    return
  }
  const isBnb = chosen.id === ALGORITHM.BRANCH_AND_BOUND
  const target = sample ? chosen.sample : chosen
  let args = [clues]
  let detail = true
  let options = {}
  if (isBnb) {
    const candidates = sample ? [] : candidatesFor(clues)
    detail = candidates.length <= DETAIL_LIMIT
    args = [candidates]
    options = { usedPorts: clues.map(c => c.port) }
  }

  const job = runInWorker(
    { moduleUrl: target.moduleUrl, exportName: target.exportName, args, options, collectEvents: detail },
    {
      algorithm: chosen.id,
      onProgress: p => banner('Searching… ' + Object.entries(p).map(([k, v]) => `${k}: ${v}`).join(' · '))
    })
  run = job
  render()
  banner(detail ? 'Searching…' : `More than ${DETAIL_LIMIT} candidates: performance mode, no tree.`)
  try {
    const { trace, result, computeMs } = await job.done
    if (run !== job) return
    run = null
    summary = { result, computeMs, sample, trace }
    load(trace)
    banner(sample ? ''
      : !detail ? `More than ${DETAIL_LIMIT} candidates: performance mode, no tree.`
      : trace.truncated ? `Trace truncated: ${trace.dropped} later events were not recorded.` : '')
  } catch (error) {
    if (run !== job) return
    run = null
    banner(error instanceof CancelledError ? 'Search cancelled.' : `The solver failed: ${error.message}`)
  }
  render()
}

function load(trace) {
  if (!trace.events.length) return
  player = createPlayer(trace.events)
  player.setSpeed(Number($('speed').value))
  tree = buildTree(trace.events)
  view.setTree(tree)
  view.setFilter($('filter').value)
  view.setFollow($('follow').checked)
  player.subscribe(onStep)
  onStep()
}

function onStep() {
  // Time spent playing, for the statistics panel.
  if (player.playing && playingSince === null) playingSince = performance.now()
  if (!player.playing && playingSince !== null) {
    playedMs += performance.now() - playingSince
    playingSince = null
  }
  inspected = null
  boardIndex = 0
  view.update(player.position, player.current())
  render()
}

// ---- Panels ----
const rows = (list, entries) => list.replaceChildren(...entries
  .filter(([, v]) => v !== undefined && v !== null && v !== '')
  .flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: String(v) })]))

function focusNode() {
  if (inspected) return inspected
  const event = player?.current()
  return event ? tree.nodes.get(event.nodeId) : null
}

function renderBoard(data, vars) {
  const boards = data?.boards
  const board = boards?.[boardIndex]
  $('boardPager').hidden = !boards || boards.length < 2
  $('boardIndex').textContent = boards ? `Arrangement ${boardIndex + 1} of ${boards.length}` : ''
  $('miniBoard').replaceChildren(...Array.from({ length: CELL_COUNT }, (_, cell) => {
    const value = board ? (board.includes(cell) ? 'BALL' : 'EMPTY') : vars.get(`cell:${cell}`) ?? 'UNKNOWN'
    const box = el('div', { textContent: value === 'BALL' ? '●' : value === 'EMPTY' ? '×' : '·', title: `${cellLabel(cell)} ${value}` })
    box.className = value.toLowerCase()
    return box
  }))
}

function renderInspector() {
  const node = focusNode()
  // A clicked node shows the state it was created with, without moving playback.
  const vars = !player ? new Map() : inspected ? player.snapshot(inspected.first + 1).vars : player.vars
  const d = node && dataAt(node, summary.trace.events, player.position)
  renderBoard(d, vars)
  $('inspecting').textContent = !node ? 'Nothing selected.' : inspected ? 'Selected node' : 'Current node'
  if (!node) {
    $('details').replaceChildren()
    $('constraints').replaceChildren()
    return
  }
  const status = statusAt(node, player.position)
  const values = [...Array(CELL_COUNT).keys()].map(cell => vars.get(`cell:${cell}`) ?? 'UNKNOWN')
  const tally = v => values.filter(x => x === v).length
  const isBt = algorithm.id === ALGORITHM.BACKTRACKING
  rows($('details'), [
    ['ID', node.id],
    ['Type', node.kind],
    ['Status', STATUS_STYLE[status].label],
    ['Depth', node.depth],
    ['Path', pathTo(node).slice(1).map(n => nodeLabel(n).filter(Boolean).join(' ')).join(' › ')],
    ['Decision', d.decision],
    ['Square', d.coordinate === undefined ? undefined : cellLabel(d.coordinate)],
    ['Port', d.port],
    ['Outcome', d.outcome],
    [isBt ? 'Solutions found' : 'Candidates', d.candidateCount],
    ['Classes', d.signatureCount],
    ['Lower bound', d.lowerBound],
    ['Upper bound', d.upperBound],
    ['Incumbent', d.incumbent],
    ['Balls placed', isBt ? tally('BALL') : undefined],
    ['Unknown squares', isBt ? tally('UNKNOWN') : undefined],
    ['Pruning reason', status === 'pruned' ? d.pruningReason : undefined]
  ])

  const checks = new Map()
  for (const index of node.events) {
    const event = tree && index < player.position && summary.trace.events[index]
    if (event && /CLUE|CONTRADICTION/.test(event.eventType) && event.port)
      checks.set(event.port, event.eventType.includes('CONTRADICTION') ? 'contradicted'
        : event.eventType === 'CLUE_MATCH' ? 'matches' : event.eventType === 'CHECK_CLUE' ? 'being checked' : 'unresolved')
  }
  $('constraints').replaceChildren(...[...checks].map(([port, state]) => el('li', { textContent: `${port}: ${state}` })))
  if (!checks.size) $('constraints').append(el('li', { textContent: 'No clue checks recorded here.' }))
}

function renderFooter() {
  const event = player?.current()
  $('pseudocode').replaceChildren(...algorithm.pseudocode.map((line, i) =>
    el('li', { textContent: line, className: event?.pseudocodeLine === i + 1 ? 'current' : '' })))
  // Scroll only this panel: scrollIntoView would also move the page on narrow screens.
  const line = $('pseudocode').querySelector('.current')
  const panel = $('pseudocode').parentElement
  if (line) {
    const top = line.getBoundingClientRect().top - panel.getBoundingClientRect().top
    if (top < 0 || top > panel.clientHeight - line.offsetHeight) panel.scrollTop += top - panel.clientHeight / 2
  }
  $('explanation').textContent = event
    ? event.explanation ?? event.pruningReason ?? event.eventType
    : algorithm.question

  const result = summary?.result
  $('result').replaceChildren(...(result && !summary.sample ? [el('p', {
    textContent: 'Final result: ' + [
      result.candidates && `${result.candidates.length} candidate arrangements`,
      result.port && `Recommended shot ${result.port}`,
      result.upperBound !== undefined && `bounds ${result.lowerBound}–${result.upperBound}`,
      result.status === 'INCOMPLETE' ? 'BEST STRATEGY FOUND SO FAR' : result.status
    ].filter(Boolean).join(' · ')
  })] : []))

  const counts = Object.entries(player?.counts ?? {}).filter(([, n]) => n)
  const playing = playedMs + (playingSince === null ? 0 : performance.now() - playingSince)
  rows($('statistics'), summary ? [
    ...counts,
    ['Events applied', player?.position],
    ...(summary.sample ? [] : Object.entries(result?.statistics ?? {}).map(([k, v]) => [`final ${k}`, v])),
    // The worker times the solver with event recording switched on.
    [summary.trace.events.length ? 'Computation + recording' : 'Computation', `${summary.computeMs.toFixed(1)} ms`],
    ['Playback', `${(playing / 1000).toFixed(1)} s`]
  ] : [])

  const from = Math.max(0, (player?.position ?? 0) - 40)
  const recent = summary ? summary.trace.events.slice(from, player?.position ?? 0) : []
  $('history').replaceChildren(...recent.map((e, i) => {
    const button = el('button', { type: 'button', textContent: `${from + i + 1}. ${e.eventType}${e.port ? ' ' + e.port : ''}` })
    button.onclick = () => { player.pause(); player.seek(from + i + 1) }
    return el('li', {}, button)
  }).reverse())
}

function render() {
  const has = !!player
  for (const id of ['restart', 'back', 'play', 'forward', 'finish', 'jumpBack', 'jumpNext', 'timeline']) $(id).disabled = !has
  $('play').textContent = player?.playing ? 'Pause' : has && player.position > 0 && player.position < player.length ? 'Resume' : 'Play'
  $('timeline').max = player?.length ?? 0
  $('timeline').value = player?.position ?? 0
  $('stepText').textContent = `${player?.position ?? 0} / ${player?.length ?? 0}`
  $('cancel').hidden = !run
  $('run').disabled = !!run
  $('empty').hidden = has
  $('empty').textContent = run ? 'Searching…'
    : summary && !has ? 'No tree was recorded for this search. See the results below.'
    : 'Choose an algorithm and press Run.'
  for (const button of document.querySelectorAll('[data-algorithm]'))
    button.setAttribute('aria-pressed', button.dataset.algorithm === algorithm.id)
  renderClues()
  renderInspector()
  renderFooter()
}

// ---- Wiring ----
for (const button of document.querySelectorAll('[data-algorithm]'))
  button.onclick = () => {
    algorithm = ALGORITHMS[button.dataset.algorithm]
    clearTrace()
    start()
  }
$('scenario').append(option('', 'Custom'), ...SCENARIOS.map(s => option(s.id, s.title)))
$('scenario').onchange = () => {
  const scenario = SCENARIOS.find(s => s.id === $('scenario').value)
  if (scenario) setClues(scenario.clues)
}
$('cluePort').append(...PORTS.map(p => option(p, p)))
$('cluePort').onchange = fillOutcomes
fillOutcomes()
$('clueForm').onsubmit = e => {
  e.preventDefault()
  const port = $('cluePort').value
  $('scenario').value = ''
  setClues([...clues.filter(c => c.port !== port), makeClue(port, $('clueOutcome').value)])
}
$('resetClues').onclick = () => { $('scenario').value = ''; setClues([]) }

$('run').onclick = () => start()
$('sample').onclick = () => start({ sample: true })
$('cancel').onclick = () => run?.cancel()
$('restart').onclick = () => player.restart()
$('back').onclick = () => player.stepBackward()
$('forward').onclick = () => player.stepForward()
$('finish').onclick = () => player.finish()
$('play').onclick = () => player.playing ? player.pause() : player.play()
$('speed').append(...SPEEDS.map(s => option(s, s === Infinity ? 'Instant' : `${s}×`)))
$('speed').value = '1'
$('speed').onchange = () => player?.setSpeed(Number($('speed').value))
const JUMP_NAMES = { decision: 'decision', partition: 'partition', bound: 'bound', prune: 'pruning', backtrack: 'backtrack', incumbent: 'best-so-far', solution: 'solution' }
$('jumpKind').append(...CATEGORIES.map(c => option(c, JUMP_NAMES[c])))
$('jumpKind').value = 'prune'
const jump = direction => {
  if (!player.jump($('jumpKind').value, direction)) banner(`No ${direction > 0 ? 'later' : 'earlier'} ${JUMP_NAMES[$('jumpKind').value]}.`)
  else banner('')
}
$('jumpBack').onclick = () => jump(-1)
$('jumpNext').onclick = () => jump(1)
$('timeline').oninput = () => { player.pause(); player.seek(Number($('timeline').value)) }

for (const button of document.querySelectorAll('[data-tree]'))
  button.onclick = () => ({
    fit: view.fit, in: () => view.zoom(1.25), out: () => view.zoom(0.8), expand: view.expandAll, collapse: view.collapseAll
  })[button.dataset.tree]()
$('filter').onchange = () => view.setFilter(FILTERS.includes($('filter').value) ? $('filter').value : 'all')
$('follow').onchange = () => view.setFollow($('follow').checked)
$('boardPrev').onclick = () => { const n = focusNode().data.boards.length; boardIndex = (boardIndex + n - 1) % n; renderInspector() }
$('boardNext').onclick = () => { const n = focusNode().data.boards.length; boardIndex = (boardIndex + 1) % n; renderInspector() }
$('fullscreen').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
document.onfullscreenchange = () => { $('fullscreen').textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen' }
document.onkeydown = e => {
  if (!player || e.target !== document.body) return
  if (e.key === ' ') $('play').click()
  else if (e.key === 'ArrowRight') player.stepForward()
  else if (e.key === 'ArrowLeft') player.stepBackward()
  else return
  e.preventDefault()
}

for (const key of ['unexplored', 'active', 'open', 'backtrack', 'pruned', 'success', 'incumbent']) {
  const { color, icon, label } = STATUS_STYLE[key]
  const swatch = el('span', { textContent: icon })
  swatch.style.background = color
  $('legend').append(el('li', {}, swatch, label === 'Exploring' ? 'Explored' : label))
}

// The game passes its public clues in the address, e.g. #clues=T2:EXIT:L1,L3:HIT
function cluesFromAddress() {
  const text = new URLSearchParams(location.hash.slice(1)).get('clues')
  if (!text) return []
  try {
    return text.split(',').map(item => {
      const colon = item.indexOf(':')
      return makeClue(item.slice(0, colon), item.slice(colon + 1))
    })
  } catch {
    banner('The clues in the address could not be read.')
    return []
  }
}
setClues(cluesFromAddress())
