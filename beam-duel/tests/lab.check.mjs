// Browser check of the Algorithm Lab, using the labelled sample traces.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { startSite, launch } from './serve.mjs'

const shots = resolve(process.env.SHOTS || join(tmpdir(), 'beam-duel-shots')) + sep
mkdirSync(shots, { recursive: true })
const site = await startSite()
const browser = await launch()
const errors = []
async function open(options, hash = '') {
  const page = await browser.newPage(options)
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.goto(site.url + 'beam-duel/lab/' + hash)
  await page.waitForSelector('#pseudocode li')
  return page
}
try {
  const page = await open({ viewport: { width: 1366, height: 768 } })
  const text = id => page.locator('#' + id).innerText()
  const value = () => page.locator('#timeline').inputValue().then(Number)
  const clueCount = () => page.locator('#clues li button').count()
  const board = () => page.locator('#miniBoard div').evaluateAll(cells => cells.map(c => c.className).join())
  const frames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))

  // Run real Backtracking in the worker before loading any sample.
  await page.selectOption('#scenario', 'demo')
  assert.equal(await clueCount(), 2)
  await page.screenshot({ path: shots + 'lab-empty.png' })
  await page.click('#run')
  await page.waitForFunction(() => document.querySelector('#result').textContent.includes('45 candidate arrangements'))
  assert.ok(await page.locator('#banner').isHidden())
  assert.ok(await page.locator('#play').isEnabled())
  await page.selectOption('#jumpKind', 'prune')
  await page.click('#jumpNext')
  assert.match(await text('details'), /Pruning reason/)
  await page.click('#finish')
  assert.match(await text('statistics'), /VALID_SOLUTION\s*45/)
  await page.screenshot({ path: shots + 'lab-backtracking-real.png' })

  // The inspector must not show the search's answer before playback reaches it.
  await page.click('#restart')
  await page.click('#forward')
  assert.doesNotMatch(await text('details'), /Solutions found/)
  await page.click('#finish')
  assert.match(await text('details'), /Solutions found\s*45/)

  // A search cancelled while its events are arriving leaves nothing behind.
  await page.selectOption('#scenario', 'none')
  await page.evaluate(() => { document.querySelector('#run').click(); document.querySelector('#cancel').click() })
  assert.equal(await text('banner'), 'Search cancelled.')
  await page.waitForTimeout(500)
  assert.equal(await value(), 0)
  await page.selectOption('#scenario', 'demo')
  await page.click('#run')
  await page.waitForFunction(() => document.querySelector('#result').textContent.includes('45 candidate arrangements'))
  assert.equal(await page.locator('#timeline').getAttribute('max'), '13897')

  // Clues can be added, replaced and removed.
  await page.selectOption('#cluePort', 'B3')
  await page.selectOption('#clueOutcome', 'HIT')
  await page.click('#clueForm button')
  assert.equal(await clueCount(), 3)
  await page.selectOption('#clueOutcome', 'REFLECTION')
  await page.click('#clueForm button')
  assert.equal(await clueCount(), 3)
  await page.click('#clues button[title="Remove B3"]')
  assert.equal(await clueCount(), 2)

  // Sample trace, recorded through the real worker.
  await page.click('#sample')
  await page.waitForFunction(() => Number(document.querySelector('#timeline').max) > 0)
  assert.match(await text('banner'), /TEST DATA/)
  assert.equal(await value(), 0)
  await page.click('#forward')
  assert.equal(await value(), 1)
  assert.match(await text('explanation'), /Sample: entering/)
  assert.equal(await page.locator('#pseudocode li.current').count(), 1)

  // The mini board follows playback in both directions.
  const blank = await board()
  await page.selectOption('#jumpKind', 'decision')
  await page.click('#jumpNext')
  const placed = await board()
  assert.notEqual(placed, blank)
  await page.click('#back')
  assert.equal(await board(), blank)
  await page.click('#forward')
  assert.equal(await board(), placed)

  await page.selectOption('#jumpKind', 'prune')
  await page.click('#jumpNext')
  assert.match(await text('details'), /Pruned/)
  assert.match(await text('details'), /Pruning reason/)
  await page.selectOption('#jumpKind', 'incumbent')
  await page.click('#jumpNext')
  assert.match(await text('banner'), /No later best-so-far/)
  assert.match(await text('banner'), /TEST DATA/, 'a status message removed the sample label')

  // A contradicted clue is highlighted.
  await page.click('#restart')
  await page.evaluate(() => { const s = document.querySelector('#jumpKind'); s.value = 'prune' })
  let highlighted = false
  for (let i = 0; i < 80 && !highlighted; i++) {
    await page.click('#forward')
    highlighted = await page.locator('#clues li.conflict').count() === 1
  }
  assert.ok(highlighted, 'the conflicting clue was never highlighted')

  // Timeline, play, pause and speed.
  await page.locator('#timeline').fill('20')
  assert.equal(await value(), 20)
  await page.click('#play')
  assert.equal(await text('play'), 'Pause')
  await page.waitForFunction(() => Number(document.querySelector('#timeline').value) > 22)
  await page.click('#play')
  assert.equal(await text('play'), 'Resume')
  const held = await value()
  await page.waitForTimeout(300)
  assert.equal(await value(), held)
  await page.selectOption('#speed', 'Infinity')
  await page.click('#play')
  assert.equal(await value(), Number(await page.locator('#timeline').getAttribute('max')))
  assert.match(await text('statistics'), /VALID_SOLUTION\s*4/)

  // History jumps back; the inspector follows a clicked node without moving playback.
  await page.locator('#history button').nth(5).click()
  assert.equal(await value(), held > 0 ? Number(await page.locator('#timeline').getAttribute('max')) - 5 : 0)
  await page.click('#finish')
  await frames()
  const end = await value()
  await page.click('[data-tree="fit"]')
  await frames()
  const canvas = await page.locator('#tree canvas').boundingBox()
  await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + 44)
  assert.match(await text('inspecting'), /Selected node/)
  assert.match(await text('details'), /ID\s*0/)
  assert.equal(await value(), end)
  assert.match(await text('banner'), /TEST DATA/)
  await page.screenshot({ path: shots + 'lab-backtracking-sample.png' })

  // Changing a clue discards the trace: old results must not linger.
  await page.click('#resetClues')
  assert.equal(await value(), 0)
  assert.equal(await page.locator('#history li').count(), 0)
  assert.ok(await page.locator('#banner').isHidden())

  // Branch and Bound sample: outcome nodes carry hypothetical boards.
  await page.click('#solve-branch-and-bound')
  await page.click('#sample')
  await page.waitForFunction(() => Number(document.querySelector('#timeline').max) > 0)
  await page.selectOption('#jumpKind', 'partition')
  await page.click('#jumpNext')
  await page.click('#jumpNext')
  assert.match(await text('details'), /outcome/)
  await page.selectOption('#jumpKind', 'incumbent')
  await page.click('#jumpNext')
  assert.match(await text('explanation'), /best so far/)
  await page.click('#restart')
  await page.click('#forward')
  assert.match(await text('boardIndex'), /1 of 3/)
  const first = await board()
  await page.click('#boardNext')
  assert.notEqual(await board(), first)
  await page.click('#finish')
  await page.click('[data-tree="fit"]')
  await frames()
  await page.screenshot({ path: shots + 'lab-bnb-sample.png' })

  await page.click('#fullscreen')
  await page.waitForFunction(() => document.fullscreenElement !== null)
  await page.click('#fullscreen')
  await page.waitForFunction(() => document.fullscreenElement === null)
  await page.close()

  // Public clues arrive from the game through the address; a narrow screen does not scroll sideways.
  const narrow = await open({ viewport: { width: 390, height: 780 } }, '#clues=T2:EXIT:L1,L3:HIT')
  assert.equal(await narrow.locator('#clues li button').count(), 2)
  await narrow.click('#sample')
  await narrow.waitForFunction(() => Number(document.querySelector('#timeline').max) > 0)
  assert.ok(await narrow.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'horizontal scroll')
  await narrow.screenshot({ path: shots + 'lab-narrow.png' })
  await narrow.close()

  // The game hands over its clues.
  const game = await browser.newPage({ reducedMotion: 'reduce' })
  await game.goto(site.url + 'beam-duel/')
  await game.click('#setup button')
  await game.click('[data-port="T3"]')
  await game.click('#fire')
  assert.match(await game.locator('#labLink').getAttribute('href'), /^lab\/#clues=T3:/)
  await game.close()

  // The real Branch and Bound route: candidates come from Backtracking.
  const lab = await open({ viewport: { width: 1366, height: 768 } })
  const done = () => lab.waitForFunction(() => document.querySelector('#statistics').textContent.includes('Computation'))
  const result = () => lab.locator('#result').innerText()
  const jumpTo = async kind => {
    await lab.click('#restart')
    await lab.selectOption('#jumpKind', kind)
    await lab.click('#jumpNext')
  }
  await lab.selectOption('#scenario', 'demo')
  await lab.click('#solve-branch-and-bound')
  await done()
  assert.match(await result(), /45 candidates from Backtracking/)
  assert.match(await result(), /45 signature classes/)
  assert.match(await result(), /exact worst case 4 · OPTIMAL/)
  assert.match(await result(), /Recommended shot (T4|R1|R2|R3|R4|B3|B5) /)
  assert.match(await result(), /No match is linked/)
  assert.equal(await lab.locator('#fireRecommended').count(), 0)
  await jumpTo('partition')
  assert.match(await lab.locator('#constraints').innerText(), /Partitioned 45 classes/)
  assert.match(await lab.locator('#boardTitle').textContent(), /Candidate arrangement/)
  assert.match(await lab.locator('#boardIndex').innerText(), /of 45/)
  assert.equal(await lab.locator('#miniBoard div.ball').count(), 3)
  await jumpTo('prune')
  assert.match(await lab.locator('#details').innerText(), /Pruned[\s\S]*Lower bound/)
  assert.doesNotMatch(await lab.locator('#details').innerText(), /Upper bound/)
  await jumpTo('solution')
  await lab.click('#finish')
  await lab.click('#compare')
  await lab.waitForFunction(() => /Optimal first beams \(worst case 4\): T4, R1, R2, R3, R4, B3, B5\./.test(document.querySelector('#result').textContent))
  await lab.click('[data-tree="fit"]')
  await lab.screenshot({ path: shots + 'lab-bnb-real.png' })
  // The real result and its controls fit narrower screens.
  for (const width of [1024, 390, 320]) {
    await lab.setViewportSize({ width, height: 780 })
    assert.ok(await lab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `horizontal scroll at ${width}`)
  }
  await lab.setViewportSize({ width: 1366, height: 768 })

  await lab.selectOption('#scenario', 'impossible')
  await lab.click('#run')
  await done()
  assert.match(await result(), /Inconsistent clues/)
  assert.doesNotMatch(await result(), /SOLVED|Recommended/)

  await lab.selectOption('#scenario', 'none')
  await lab.click('#run')
  await lab.waitForFunction(() => /statesEvaluated/.test(document.querySelector('#banner').textContent))
  await lab.click('#cancel')
  assert.equal(await lab.locator('#banner').innerText(), 'Search cancelled.')

  await lab.selectOption('#scenario', 'demo')
  await lab.click('#solve-backtracking')
  await done()
  assert.match(await result(), /45 candidate arrangements/)
  // Both recursive calls are highlighted, and computation is timed apart from recording.
  for (const line of [13, 16]) {
    let found = false
    await lab.click('#restart')
    for (let i = 0; i < 400 && !found; i++) {
      await lab.click('#forward')
      found = await lab.evaluate(n => [...document.querySelectorAll('#pseudocode li')].findIndex(li => li.className === 'current') === n - 1, line)
    }
    assert.ok(found, `pseudocode line ${line} never highlighted`)
  }
  assert.match(await lab.locator('#statistics').innerText(), /Computation \+ recording/)
  await lab.close()

  // A demonstration match: the recommendation is offered in the game and fired only on confirmation.
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  const match = await context.newPage()
  match.on('pageerror', e => errors.push(String(e)))
  await match.goto(site.url + 'beam-duel/')
  await match.check('#demoAssist')
  await match.click('#setup button')
  for (const port of ['T2', 'L3']) {
    await match.click(`[data-port="${port}"]`)
    await match.click('#fire')
  }
  const openLab = async () => {
    const [tab] = await Promise.all([context.waitForEvent('page'), match.click('#labLink')])
    tab.on('pageerror', e => errors.push(String(e)))
    await tab.waitForSelector('#pseudocode li')
    await tab.click('#solve-branch-and-bound')
    await tab.waitForSelector('#fireRecommended:not([disabled])', { timeout: 60000 })
    return tab
  }
  let tab = await openLab()
  const port = (await tab.locator('#fireRecommended').innerText()).split(' ').pop()
  assert.equal(await match.locator('#history li').count(), 2)
  const closed = tab.waitForEvent('close')
  await tab.click('#fireRecommended')
  await closed
  await match.waitForSelector('#confirmShot:not([hidden])')
  assert.match(await match.locator('#shotText').innerText(), new RegExp(`recommends ${port}\\.`))
  assert.equal(await match.locator('#history li').count(), 2, 'fired without confirmation')
  assert.equal(await match.evaluate(() => window.beamDuel.ballCount()), 0)
  await match.click('#fire')
  assert.equal(await match.locator('#history li').count(), 3)
  assert.match(await match.locator('#history li').nth(2).innerText(), new RegExp(`^${port} `))

  // Once the match moves on, an open recommendation is no longer accepted.
  tab = await openLab()
  await match.click('#portGrid button:not([disabled])')
  await match.click('#fire')
  await tab.waitForSelector('#fireRecommended[disabled]')
  assert.match(await tab.locator('#assistNote').innerText(), /not for the current position/)
  await context.close()

  // Without the demonstration option the game offers the Lab no way back in.
  const plain = await browser.newPage({ reducedMotion: 'reduce' })
  await plain.goto(site.url + 'beam-duel/')
  await plain.click('#setup button')
  assert.doesNotMatch(await plain.locator('#labLink').getAttribute('href'), /match=/)
  await plain.close()

  assert.deepEqual(errors, [])
  console.log('algorithm lab passed')
} finally {
  await browser.close()
  site.close()
}
