// Browser check of the real game. Serves the repository root on a free port.
// The winning squares are worked out from public clues only.
// Screenshots go to a temp folder; set SHOTS=<folder> to keep them elsewhere.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve as resolvePath, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { PORTS, allBoards, matchesClues, makeClue, areEquivalent } from '../engine/index.js'

const root = fileURLToPath(new URL('../../', import.meta.url))
const shots = resolvePath(process.env.SHOTS || join(tmpdir(), 'beam-duel-shots')) + sep
mkdirSync(shots, { recursive: true })
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (path.endsWith('/')) path += 'index.html'
  const file = normalize(join(root, path))
  try {
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) throw new Error('outside')
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const url = `http://127.0.0.1:${server.address().port}/beam-duel/`

const bundled = chromium.executablePath()
const browser = await chromium.launch({
  executablePath: existsSync(bundled) ? bundled : bundled.replace('1260', '1255'),
  args: ['--enable-unsafe-swiftshader']
})

// Seeded so that repeated runs show the same matches.
const seedRandom = (page, seed) =>
  page.addInitScript(s => { Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647 }, seed)

async function open(options, errors) {
  const page = await browser.newPage(options)
  await seedRandom(page, 20270101)
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.goto(url)
  await page.waitForSelector('#setup[open]')
  return page
}
const frames = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
const canvasImage = async page => { await frames(page); return page.evaluate(() => document.querySelector('canvas').toDataURL()) }
const text = (page, id) => page.locator('#' + id).innerText()
const clickOn = async (page, kind, id) => {
  const { x, y } = await page.evaluate(([k, i]) => window.beamDuel.project(k, i), [kind, id])
  await page.mouse.click(x, y)
}
async function start(page) {
  await page.fill('#name1', 'Asha')
  await page.fill('#name2', 'Ben')
  await page.click('#setup button')
}
async function shoot(page, port) {
  await page.click(`[data-port="${port}"]`)
  await page.click('#fire')
}
async function guess(page, cells) {
  await page.click('#startGuess')
  await page.click('#noticeOk')
  for (const cell of cells) await page.locator('#cellGrid button').nth(cell).click()
  await page.click('#submitGuess')
}

try {
  // Hidden information: different arrangements must render identical pixels.
  const pictures = []
  for (const seed of [11, 987654]) {
    const errors = []
    const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, reducedMotion: 'reduce' })
    await seedRandom(page, seed)
    await page.goto(url)
    await start(page)
    await page.mouse.move(0, 0)
    await page.waitForTimeout(300)
    pictures.push(await canvasImage(page))
    assert.equal(await page.evaluate(() => window.beamDuel.ballCount()), 0)
    assert.deepEqual(errors, [])
    await page.close()
  }
  assert.equal(pictures[0], pictures[1], 'board appearance depends on the hidden balls')
  console.log('hidden arrangement does not affect rendering')

  const errors = []
  const page = await open({ viewport: { width: 1280, height: 760 }, reducedMotion: 'reduce' }, errors)
  await page.screenshot({ path: shots + '0-setup.png' })
  await start(page)
  await page.screenshot({ path: shots + '1-new-match.png' })

  // Real canvas clicks on the 3D ports, before and after rotating the camera.
  await clickOn(page, 'port', 'T3')
  assert.match(await text(page, 'shotText'), /T3/)
  await page.click('#cancelShot')
  await page.mouse.move(420, 300)
  await page.mouse.down()
  await page.mouse.move(560, 330, { steps: 8 })
  await page.mouse.up()
  await frames(page)
  assert.ok(await page.locator('#confirmShot').isHidden(), 'a drag selected something')
  await clickOn(page, 'port', 'L4')
  assert.match(await text(page, 'shotText'), /L4/)
  await page.click('#cancelShot')

  // The rotated camera survives a resize, and the wheel zooms.
  const where = async id => { await frames(page); return page.evaluate(i => window.beamDuel.project('port', i), id) }
  const apart = async () => { const a = await where('T1'), b = await where('B5'); return Math.hypot(a.x - b.x, a.y - b.y) }
  await page.mouse.move(0, 0)
  const before = await where('T1')
  await page.setViewportSize({ width: 1440, height: 900 })
  await frames(page)
  await page.setViewportSize({ width: 1280, height: 760 })
  await page.waitForTimeout(200)
  const after = await where('T1')
  assert.ok(Math.hypot(after.x - before.x, after.y - before.y) < 1, 'resize moved the camera')
  const size = await apart()
  await page.mouse.move(420, 380)
  await page.mouse.wheel(0, -400)
  await page.waitForTimeout(200)
  assert.ok(await apart() > size * 1.05, 'wheel did not zoom')
  for (const view of ['top', 'iso', 'reset']) {
    await page.click(`[data-view="${view}"]`)
    await frames(page)
    for (const port of PORTS) {
      const p = await page.evaluate(id => window.beamDuel.project('port', id), port)
      const box = await page.locator('canvas').boundingBox()
      assert.ok(p.x > box.x && p.x < box.x + box.width && p.y > box.y && p.y < box.y + box.height, `${port} off screen in ${view}`)
    }
    if (view === 'top') await page.screenshot({ path: shots + '2-top-view.png' })
  }

  // Fire every port that still tells us something, then the rest of the available ones.
  assert.match(await text(page, 'turn'), /Asha/)
  await shoot(page, 'T1')
  assert.match(await text(page, 'turn'), /Ben/)
  assert.ok(await page.locator('[data-port="T1"]').isDisabled())
  let warned = false
  for (const port of PORTS.slice(1)) {
    await page.click(`[data-port="${port}"]`)
    if (/anyway/.test(await text(page, 'fire'))) warned = true
    await page.click('#fire')
  }
  assert.ok(warned, 'no reverse shot warning appeared')
  const lines = await page.locator('#history li').allInnerTexts()
  assert.equal(lines.length, 20)
  const clues = lines.map(line => {
    const [, port, outcome] = /^(\w\d) → (exits \w\d|HIT|REFLECTION)/.exec(line)
    return makeClue(port, outcome.replace('exits ', 'EXIT:'))
  })
  await page.screenshot({ path: shots + '3-clues.png' })

  const boards = allBoards()
  const winners = boards.filter(b => matchesClues(b, clues))
  assert.ok(winners.length >= 1 && winners.every(w => areEquivalent(w, winners[0])))
  const loser = boards.find(b => !matchesClues(b, clues))

  // Private guess screen, wrong guess, penalty.
  const current = (await text(page, 'turn')).split('’')[0]
  const other = current === 'Asha' ? 'Ben' : 'Asha'
  await page.click('#startGuess')
  assert.ok(await page.locator('#notice.private[open]').isVisible())
  await page.click('#noticeOk')
  for (const cell of loser) await clickOn(page, 'tile', cell)
  assert.match(await text(page, 'guessCount'), /3 of 3/)
  await page.screenshot({ path: shots + '4-private-guess.png' })
  await page.click('#submitGuess')
  await page.click('#noticeOk')
  assert.match(await text(page, 'scores'), /Skips next turn/)
  assert.match(await text(page, 'turn'), new RegExp(other))
  assert.equal(await page.locator('#cellGrid button[aria-pressed="true"]').count(), 0)
  assert.equal(await page.evaluate(() => window.beamDuel.ballCount()), 0)

  await guess(page, winners[0])
  assert.match(await text(page, 'turn'), new RegExp(`${other} wins`))
  assert.match(await text(page, 'resultText'), /match/)
  assert.equal(await page.evaluate(() => window.beamDuel.ballCount()), 3)
  // Replay a beam that turns, so the drawn path is worth looking at.
  const turning = clues.find(c => c.outcome.startsWith('EXIT:') && 'TB'.includes(c.port[0]) && 'LR'.includes(c.outcome[5]))?.port ?? 'T2'
  await page.click(`[data-port="${turning}"]`)
  assert.match(await text(page, 'message'), new RegExp(`Replay ${turning}`))
  await page.waitForTimeout(200)
  await page.screenshot({ path: shots + '5-victory-replay.png' })

  await page.click('#rematch')
  assert.equal(await page.evaluate(() => window.beamDuel.ballCount()), 0)
  assert.equal(await page.locator('#history li').count(), 0)
  assert.match(await text(page, 'scores'), /Wins: 1/)
  await page.click('#restart')
  await page.click('#noticeOk')
  await page.waitForSelector('#setup[open]')
  await page.click('#setup button')
  // The dialog's close event is delivered after the click returns.
  await page.waitForFunction(() => !document.querySelector('#setup').open &&
    !document.querySelector('#scores').textContent.includes('Wins: 1'))
  assert.deepEqual(errors, [])
  console.log('desktop game flow passed')
  console.log('screenshots in ' + shots)
  await page.close()

  for (const [width, height] of [[390, 780], [320, 568]]) {
    const errs = []
    const small = await open({ viewport: { width, height }, hasTouch: true, reducedMotion: 'reduce' }, errs)
    await start(small)
    await shoot(small, 'B3')
    assert.equal(await small.locator('#history li').count(), 1)
    assert.ok(await small.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal scroll')
    await small.evaluate(() => scrollTo(0, 0))
    await frames(small)
    await small.screenshot({ path: shots + `6-narrow-${width}.png` })
    assert.deepEqual(errs, [])
    console.log(`${width}x${height} passed`)
    await small.close()
  }

  // Animated path: pulses and replay must run without errors.
  const errs = []
  const moving = await open({ viewport: { width: 1000, height: 700 } }, errs)
  await start(moving)
  await shoot(moving, 'T3')
  await moving.waitForTimeout(1200)
  assert.deepEqual(errs, [])
  console.log('animated mode passed')
} finally {
  await browser.close()
  server.close()
}
