// The faculty demonstration, step by step, in one application: game, then Algorithm Lab, then back.
// Run with: node tests/demo.check.mjs   (SHOTS=<folder> keeps the screenshots there)
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { allBoards, makeClue, matchesClues } from '../engine/index.js'
import { startSite, launch } from './serve.mjs'

const shots = resolve(process.env.SHOTS || join(tmpdir(), 'beam-duel-demo')) + sep
mkdirSync(shots, { recursive: true })
const site = await startSite()
const browser = await launch()
const errors = []
const watch = page => {
  page.setDefaultTimeout(30000)
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  return page
}
let number = 0
const step = async (page, name, note = '') => {
  number++
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.screenshot({ path: `${shots}${String(number).padStart(2, '0')}-${name}.png` })
  console.log(`${String(number).padStart(2)} ${name}${note && ': ' + note}`)
}

try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' })
  const game = watch(await context.newPage())
  // Fixed seed so the captures can be reproduced.
  await game.addInitScript(() => { let s = 20270101; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647 })
  const text = (page, id) => page.locator('#' + id).innerText()
  const publicClues = async () => (await game.locator('#history li').allInnerTexts()).map(line => {
    const [, port, outcome] = /^(\w\d) → (exits \w\d|HIT|REFLECTION)/.exec(line)
    return makeClue(port, outcome.replace('exits ', 'EXIT:'))
  })
  const shoot = async port => {
    await game.click(`[data-port="${port}"]`)
    await game.click('#fire')
  }

  await game.goto(site.url + 'beam-duel/')
  await game.waitForSelector('#setup[open]')
  await step(game, 'launch')

  await game.fill('#name1', 'Asha')
  await game.fill('#name2', 'Ben')
  await game.check('#demoAssist')
  await game.click('#setup button')
  await step(game, 'new-match', 'demonstration option ticked')

  await shoot('T2')
  await shoot('L3')
  await step(game, 'beam-behaviour', (await game.locator('#history li').allInnerTexts()).join(' | '))

  await game.click('#startGuess')
  assert.ok(await game.locator('#notice.private[open]').isVisible())
  await step(game, 'private-guess')
  await game.click('#noticeOk')
  const clues = await publicClues()
  const wrong = allBoards().find(board => !matchesClues(board, clues))
  for (const cell of wrong) await game.locator('#cellGrid button').nth(cell).click()
  await game.click('#submitGuess')
  await game.click('#noticeOk')
  assert.match(await text(game, 'scores'), /Skips next turn/)
  await step(game, 'wrong-guess-penalty', await text(game, 'message'))

  const [lab] = await Promise.all([context.waitForEvent('page'), game.click('#labLink')])
  watch(lab)
  await lab.waitForSelector('#pseudocode li')
  await step(lab, 'open-lab', 'with the match clues')

  const done = () => lab.waitForFunction(() => document.querySelector('#statistics').textContent.includes('Computation'), null, { timeout: 60000 })
  const jumpTo = async kind => {
    await lab.click('#restart')
    await lab.selectOption('#jumpKind', kind)
    await lab.click('#jumpNext')
  }
  await lab.selectOption('#scenario', 'demo')
  await step(lab, 'demo-scenario')
  assert.deepEqual(await lab.locator('#clues li button').count(), 2)
  await step(lab, 'clues', (await lab.locator('#clues li').allInnerTexts()).join(' | ').replace(/\s+/g, ' '))

  await lab.click('#run')
  await done()
  await step(lab, 'backtracking-run')
  await lab.click('#finish')
  await lab.click('[data-tree="fit"]')
  assert.match(await text(lab, 'result'), /45 candidate arrangements/)
  await step(lab, 'forty-five-candidates', await text(lab, 'statistics').then(s => s.replace(/\s+/g, ' ')))

  await jumpTo('prune')
  assert.match(await text(lab, 'details'), /Pruning reason/)
  await step(lab, 'pruned-branch', await text(lab, 'explanation'))
  await jumpTo('solution')
  assert.equal(await lab.locator('#miniBoard div.ball').count(), 3)
  await step(lab, 'successful-arrangement', await text(lab, 'explanation'))
  const here = await lab.locator('#timeline').inputValue()
  await lab.click('#back')
  await lab.click('#back')
  await lab.click('#forward')
  await step(lab, 'back-and-forward', `step ${here} to ${await lab.locator('#timeline').inputValue()}`)
  assert.equal(Number(await lab.locator('#timeline').inputValue()), Number(here) - 1)

  await lab.click('#solve-branch-and-bound')
  await lab.click('#run')
  await done()
  await step(lab, 'branch-and-bound-run')
  assert.match(await text(lab, 'result'), /45 candidates from Backtracking/)
  await step(lab, 'candidates-from-backtracking')
  assert.match(await text(lab, 'result'), /exact worst case 4 · OPTIMAL/)
  await step(lab, 'optimal-cost-four', (await text(lab, 'result')).replace(/\s+/g, ' '))

  await jumpTo('partition')
  assert.match(await text(lab, 'constraints'), /Partitioned 45 classes/)
  await step(lab, 'outcome-partitions')
  await jumpTo('incumbent')
  await step(lab, 'bounds', (await text(lab, 'details')).replace(/\s+/g, ' '))
  await jumpTo('prune')
  await step(lab, 'optimisation-pruning', await text(lab, 'explanation'))
  await lab.click('#finish')
  await lab.click('#compare')
  await lab.waitForFunction(() => /T4, R1, R2, R3, R4, B3, B5/.test(document.querySelector('#result').textContent))
  await lab.click('[data-tree="fit"]')
  await step(lab, 'recommended-beam', 'optimal first beams T4 R1 R2 R3 R4 B3 B5')
  await lab.close()

  // Back in the match: a recommendation for its own public clues, fired only after confirmation.
  const [advisor] = await Promise.all([context.waitForEvent('page'), game.click('#labLink')])
  watch(advisor)
  await advisor.waitForSelector('#pseudocode li')
  await advisor.click('#solve-branch-and-bound')
  await advisor.waitForSelector('#fireRecommended:not([disabled])', { timeout: 60000 })
  const advice = (await text(advisor, 'result')).replace(/\s+/g, ' ')
  const port = (await advisor.locator('#fireRecommended').innerText()).split(' ').pop()
  await advisor.screenshot({ path: shots + '21a-recommendation-for-match.png' })
  const closed = advisor.waitForEvent('close')
  await advisor.click('#fireRecommended')
  await closed
  await game.bringToFront()
  await game.waitForSelector('#confirmShot:not([hidden])')
  await game.screenshot({ path: shots + '21b-confirm-in-game.png' })
  await game.click('#fire')
  assert.equal(await game.locator('#history li').count(), 3)
  assert.equal(await game.evaluate(() => window.beamDuel.ballCount()), 0)
  await step(game, 'recommended-beam-fired', `${advice} Fired ${port}.`)

  const [again] = await Promise.all([context.waitForEvent('page'), game.click('#labLink')])
  watch(again)
  await again.waitForSelector('#pseudocode li')
  await again.click('#solve-branch-and-bound')
  await again.waitForFunction(() => document.querySelector('#statistics').textContent.includes('Computation'), null, { timeout: 60000 })
  await step(again, 'statistics', (await text(again, 'statistics')).replace(/\s+/g, ' '))

  await again.click('#resetClues')
  assert.equal(await again.locator('#history li').count(), 0)
  await again.selectOption('#scenario', 'demo')
  await again.click('#solve-backtracking')
  await again.click('#run')
  await again.waitForFunction(() => document.querySelector('#result').textContent.includes('45 candidate arrangements'))
  await game.click('#restart')
  await game.click('#noticeOk')
  await game.waitForSelector('#setup[open]')
  await game.click('#setup button')
  await game.waitForFunction(() => !document.querySelector('#setup').open && !document.querySelector('#history li'))
  await step(again, 'reset-and-repeat', 'Lab rerun gave 45 again; game started a new match')

  assert.equal(number, 23)
  assert.deepEqual(errors, [])
  console.log('faculty demonstration passed\nscreenshots in ' + shots)
} finally {
  await browser.close()
  site.close()
}
