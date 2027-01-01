// Browser checks for the two standalone viewers, which are kept for reference.
import assert from 'node:assert/strict'
import { join, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdirSync } from 'node:fs'
import { startSite, launch } from './serve.mjs'

const shots = (process.env.SHOTS || join(tmpdir(), 'beam-duel-shots')) + sep
mkdirSync(shots, { recursive: true })
const site = await startSite()
const browser = await launch()
const errors = []
const open = async path => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  await page.goto(site.url + path)
  return page
}
const visiblyHidden = page => page.evaluate(() => [...document.querySelectorAll('[hidden]')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.id))

try {
  const bnb = await open('beam-duel/bnb/viewer.html')
  await bnb.waitForFunction(() => /OPTIMAL/.test(document.querySelector('#statusBadge').textContent))
  assert.deepEqual(await visiblyHidden(bnb), [])
  // The tree itself must be what is under the middle of the viewport.
  const box = await bnb.locator('#treeCanvas').boundingBox()
  assert.equal(await bnb.evaluate(([x, y]) => document.elementFromPoint(x, y).id, [box.x + box.width / 2, box.y + box.height / 2]), 'treeCanvas')
  await bnb.screenshot({ path: shots + 'viewer-bnb.png' })
  await bnb.selectOption('#scenarioSelect', 'custom')
  await bnb.fill('#customCluesInput', 'T1=EXIT:L1, L1=HIT')
  await bnb.click('#runBtn')
  await bnb.waitForFunction(() => /INCONSISTENT/.test(document.querySelector('#statusBadge').textContent))
  assert.doesNotMatch(await bnb.locator('#optimalBanner').innerText(), /identified|optimal/i)

  const bt = await open('beam-duel/backtracking/viewer.html')
  await bt.waitForFunction(() => /13897 \/ 13897/.test(document.querySelector('#eventCounter').textContent))
  assert.match(await bt.locator('#sourceBadge').innerText(), /real backtracking run/i)
  assert.match(await bt.locator('#statSolutions').innerText(), /^45$/)
  assert.deepEqual(await visiblyHidden(bt), [])
  await bt.screenshot({ path: shots + 'viewer-backtracking.png' })
  await bt.selectOption('#traceSelect', 'sample_all_prunes')
  assert.match(await bt.locator('#sourceBadge').innerText(), /development fixture/i)
  assert.match(await bt.locator('#validationBadge').innerText(), /valid/i)

  assert.deepEqual(errors, [])
  console.log('standalone viewers passed')
} finally {
  await browser.close()
  site.close()
}
