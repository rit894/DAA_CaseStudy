// Screen flow. Rules live in game/match.js; this file only presents them.
import { PORTS, cellCoord, cellLabel, parseOutcome } from '../engine/index.js'
import { createSeries } from '../game/match.js'
import { createBoardScene } from '../scene/board-scene.js'
import { ASSIST_CHANNEL, clueKey, refusal } from '../game/assist.js'

const $ = id => document.getElementById(id)
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

const scene = createBoardScene($('canvasHost'), { reducedMotion, onPort: choosePort, onTile: toggleCell })
// Read-only view helpers for tests. Neither reveals anything hidden.
window.beamDuel = Object.freeze({ project: scene.project, ballCount: scene.ballCount })

let series = null
let mode = 'idle' // idle | play | guess | won
let selectedPort = null
let cells = []

// Algorithm assistance is off unless the players chose a demonstration match.
const channel = new BroadcastChannel(ASSIST_CHANNEL)
let demo = false
let matchId = null
const newMatchId = () => { matchId = demo ? crypto.randomUUID() : null }

const publicState = () => {
  const state = series.match.state()
  return { demo, match: matchId, mode, clues: clueKey(state.clues), availablePorts: state.availablePorts }
}
const announce = () => {
  if (!matchId || !series) return
  const { mode: current, ...state } = publicState()
  channel.postMessage({ type: 'state', ...state, playing: current !== 'won' })
}

channel.onmessage = ({ data }) => {
  if (!matchId || data.match !== matchId) return
  if (data.type === 'hello') return announce()
  if (data.type !== 'propose') return
  const reason = $('notice').open || $('setup').open ? 'The game is showing a dialog.' : refusal(data, publicState())
  if (reason) return channel.postMessage({ type: 'rejected', match: matchId, reason })
  choosePort(data.port)
  const { players, current } = series.match.state()
  $('shotText').textContent = `The Algorithm Lab recommends ${data.port}. ${$('shotText').textContent} It uses ${players[current]}’s turn.`
  channel.postMessage({ type: 'offered', match: matchId })
  $('fire').focus()
}

const SIDES = { T: 'Top', R: 'Right', B: 'Bottom', L: 'Left' }
const portButtons = new Map()
for (const side of Object.keys(SIDES)) {
  const row = document.createElement('div')
  row.className = 'side'
  row.append(Object.assign(document.createElement('span'), { textContent: SIDES[side] }))
  for (const port of PORTS.filter(p => p[0] === side)) {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.port = port
    button.onclick = () => choosePort(port)
    portButtons.set(port, button)
    row.append(button)
  }
  $('portGrid').append(row)
}

const cellButtons = Array.from({ length: 25 }, (_, cell) => {
  const { row, col } = cellCoord(cell)
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = `${row},${col}`
  button.setAttribute('aria-label', `Row ${row}, column ${col}`)
  button.onclick = () => toggleCell(cell)
  $('cellGrid').append(button)
  return button
})

// Marks for each clue: H, R, or a number shared by the two ends of an exit.
function marks(clues) {
  const result = new Map()
  let pair = 0
  for (const { port, outcome } of clues) {
    const { type, port: exit } = parseOutcome(outcome)
    if (type !== 'EXIT') result.set(port, { type, text: type === 'HIT' ? 'H' : 'R' })
    else if (result.get(port)?.type !== 'EXIT') {
      const mark = { type, text: String(++pair) }
      result.set(port, mark)
      result.set(exit, mark)
    }
  }
  return result
}

const describe = outcome => {
  const { type, port } = parseOutcome(outcome)
  return type === 'EXIT' ? `exits ${port}` : type === 'HIT' ? 'HIT' : 'REFLECTION'
}

const say = text => { $('message').textContent = text }

function notice({ title, text, ok, cancel = false, hideBoard = false }) {
  return new Promise(resolve => {
    const dialog = $('notice')
    $('noticeTitle').textContent = title
    $('noticeText').textContent = text
    $('noticeOk').textContent = ok
    $('noticeCancel').hidden = !cancel
    dialog.classList.toggle('private', hideBoard)
    const done = value => {
      dialog.oncancel = null
      dialog.close()
      resolve(value)
    }
    $('noticeOk').onclick = () => done(true)
    $('noticeCancel').onclick = () => done(false)
    dialog.oncancel = e => {
      e.preventDefault()
      if (cancel) done(false)
    }
    dialog.showModal()
  })
}

function render() {
  const match = series.match
  const state = match.state()
  const score = series.score()
  const won = state.winner !== null
  const clueMarks = marks(state.clues)

  $('scores').replaceChildren(...state.players.map((name, i) => {
    const card = document.createElement('div')
    card.className = 'player' + (!won && state.current === i ? ' active' : '')
    card.append(
      Object.assign(document.createElement('strong'), { textContent: name }),
      Object.assign(document.createElement('small'), { textContent: `Wins: ${score[i]}` }))
    if (!won && state.penalties[i] > 0)
      card.append(Object.assign(document.createElement('em'), { textContent: 'Skips next turn' }))
    return card
  }))

  // The Lab receives only what both players can already see.
  const hash = [state.clues.length && `clues=${clueKey(state.clues)}`, matchId && `match=${matchId}`].filter(Boolean).join('&')
  $('labLink').href = 'lab/' + (hash ? `#${hash}` : '')

  $('turn').textContent = won ? `${state.players[state.winner]} wins!` : `${state.players[state.current]}’s turn`

  for (const port of PORTS) {
    const mark = clueMarks.get(port) ?? null
    const open = state.availablePorts.includes(port)
    scene.setPort(port, { status: open ? 'open' : 'used', mark })
    const button = portButtons.get(port)
    button.replaceChildren(port, Object.assign(document.createElement('b'), { textContent: mark?.text ?? '' }))
    button.disabled = mode === 'guess' || (!won && !open)
    button.classList.toggle('selected', port === selectedPort)
    button.setAttribute('aria-label', `Port ${port}${mark ? `, marked ${mark.text}` : ''}${open ? '' : ', already fired'}`)
  }

  const shooters = state.log.filter(e => e.type === 'SHOT')
  $('history').replaceChildren(...shooters.map(shot => {
    const item = document.createElement('li')
    const who = Object.assign(document.createElement('span'), { className: 'who', textContent: ` · ${state.players[shot.player]}` })
    item.append(`${shot.port} → ${describe(shot.outcome)}`, who)
    return item
  }))

  $('portSection').hidden = mode === 'guess'
  $('portHeading').textContent = won ? 'Replay a beam' : state.availablePorts.length ? 'Fire a beam' : 'All ports used: guess now'
  $('historySection').hidden = !shooters.length
  $('startGuess').hidden = mode !== 'play'
  $('guessBox').hidden = mode !== 'guess'
  $('confirmShot').hidden = !(mode === 'play' && selectedPort)
  $('resultBox').hidden = mode !== 'won'
  $('restart').hidden = false

  $('guessCount').textContent = `Select exactly three squares: ${cells.length} of 3 chosen.`
  $('submitGuess').disabled = cells.length !== 3
  cellButtons.forEach((button, cell) => button.setAttribute('aria-pressed', cells.includes(cell)))
  scene.setSelectedCells(cells)
  scene.setTilesActive(mode === 'guess')
  scene.setSelectedPort(selectedPort)
  announce()
}

function choosePort(port) {
  if (!series || $('notice').open || $('setup').open) return
  const match = series.match
  if (mode === 'won') {
    selectedPort = port
    const beam = match.replay(port)
    scene.showPath(beam)
    say(`Replay ${port}: ${describe(beam.key)}.`)
    return render()
  }
  if (mode !== 'play' || !match.state().availablePorts.includes(port)) return
  selectedPort = port
  const redundant = match.reverseOf(port)
  $('shotText').textContent = redundant
    ? `${port} is where the ${redundant} beam left, so firing it adds no new information.`
    : `Fire a beam into ${port}?`
  $('fire').textContent = redundant ? `Fire ${port} anyway` : `Fire ${port}`
  say('')
  render()
}

const skipsAfter = from => series.match.state().log.slice(from).filter(e => e.type === 'SKIP')
const skipText = skips => {
  const { players } = series.match.state()
  return skips.map(s => ` ${players[s.player]}’s turn was skipped.`).join('')
}

function fireSelected() {
  if (mode !== 'play' || !selectedPort) return
  const port = selectedPort
  const before = series.match.state().log.length
  const clue = series.match.fire(port)
  const { type, port: exit } = parseOutcome(clue.outcome)
  selectedPort = null
  scene.pulse(type === 'EXIT' ? [port, exit] : [port])
  say(`${port} → ${describe(clue.outcome)}.` + skipText(skipsAfter(before)))
  render()
  $('turn').focus({ preventScroll: true })
}

async function startGuess() {
  if (mode !== 'play') return
  const { players, current } = series.match.state()
  const go = await notice({
    title: `${players[current]}, guess in private`,
    text: `${players[1 - current]}, please look away.`,
    ok: 'Choose squares', cancel: true, hideBoard: true
  })
  if (!go) return
  mode = 'guess'
  selectedPort = null
  cells = []
  say('Click squares on the board or in the grid.')
  render()
}

function toggleCell(cell) {
  if (mode !== 'guess' || $('notice').open) return
  if (cells.includes(cell)) cells = cells.filter(c => c !== cell)
  else if (cells.length < 3) cells = [...cells, cell]
  render()
}

function cancelGuess() {
  mode = 'play'
  cells = []
  say('Guess cancelled. It is still your turn.')
  render()
}

async function submitGuess() {
  if (mode !== 'guess' || cells.length !== 3) return
  const before = series.match.state().log.length
  const outcome = series.match.guess(cells)
  cells = []
  if (outcome.correct) return showWin(outcome)
  mode = 'play'
  const state = series.match.state()
  const loser = state.players[outcome.player]
  say(`${loser}’s guess did not match.` + skipText(skipsAfter(before)))
  render()
  await notice({
    title: 'Not a match',
    text: `${loser} loses their next turn. Pass the device to ${state.players[state.current]}.`,
    ok: 'Continue', hideBoard: true
  })
}

function showWin({ match, guess, hidden }) {
  mode = 'won'
  selectedPort = null
  scene.reveal(hidden)
  const list = board => board.map(cellLabel).join(' ')
  $('resultText').textContent = match === 'EXACT'
    ? `Exact match: ${list(hidden)}.`
    : `Equivalent match. You named ${list(guess)}; the balls were at ${list(hidden)}. All 20 ports give identical results.`
  say('Pick any port to replay its beam.')
  render()
}

function resetRound() {
  mode = 'play'
  selectedPort = null
  cells = []
  scene.clearRound()
  render()
}

function openSetup() {
  $('setup').showModal()
}

$('setup').addEventListener('cancel', e => { if (!series) e.preventDefault() })
$('setup').addEventListener('close', () => {
  if ($('setup').returnValue !== 'start') return
  series = createSeries({ names: [$('name1').value, $('name2').value] })
  demo = $('demoAssist').checked
  newMatchId()
  say('Choose a port, or guess straight away.')
  resetRound()
})

$('fire').onclick = fireSelected
$('cancelShot').onclick = () => { selectedPort = null; render() }
$('startGuess').onclick = startGuess
$('cancelGuess').onclick = cancelGuess
$('submitGuess').onclick = submitGuess
$('rematch').onclick = () => {
  series.rematch()
  newMatchId() // a new hidden board: earlier recommendations no longer apply
  say('New arrangement. The other player starts.')
  resetRound()
}
$('restart').onclick = async () => {
  const sure = series.match.state().winner !== null || await notice({
    title: 'Abandon this match?', text: 'Scores and clues will be cleared.', ok: 'New match', cancel: true
  })
  if (!sure) return
  $('setup').returnValue = ''
  openSetup()
}
for (const button of document.querySelectorAll('[data-view]')) button.onclick = () => scene.setView(button.dataset.view)

openSetup()
