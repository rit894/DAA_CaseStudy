// Browser check of the tree viewport, using synthetic test data.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { startSite, launch } from './serve.mjs'

const shots = resolve(process.env.SHOTS || join(tmpdir(), 'beam-duel-shots')) + sep
mkdirSync(shots, { recursive: true })
const site = await startSite()
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 640 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(site.url + 'beam-duel/tests/tree-harness.html')
  await page.waitForFunction(() => window.harness)
  const frames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
  const point = async id => { await frames(); return page.evaluate(i => window.harness.view.pointOf(i), id) }
  const count = () => page.evaluate(() => window.harness.view.visibleCount())
  const image = async () => { await frames(); return page.evaluate(() => document.querySelector('canvas').toDataURL()) }

  assert.equal(await count(), 15)
  const blank = await image()
  await page.evaluate(() => window.harness.player.finish())
  assert.notEqual(await image(), blank, 'playback did not change the drawing')
  await page.screenshot({ path: shots + 'tree-finished.png' })

  // Select, then collapse and reopen by double click.
  const p = await point(1)
  await page.mouse.click(p.x, p.y)
  assert.deepEqual(await page.evaluate(() => window.harness.selected), [1])
  await page.waitForTimeout(600) // so the next two clicks count as one double click
  await page.mouse.dblclick(p.x, p.y)
  assert.equal(await count(), 9)
  const again = await point(1)
  assert.ok(Math.hypot(again.x - p.x, again.y - p.y) < 2, 'the toggled node moved')
  await page.waitForTimeout(600)
  await page.mouse.dblclick(again.x, again.y)
  assert.equal(await count(), 15)

  // Keyboard: down to the first child.
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.evaluate(() => window.harness.selected.at(-1)), 2)

  // Wheel zoom and drag pan.
  const apart = async () => { const a = await point(0), b = await point(1); return Math.hypot(a.x - b.x, a.y - b.y) }
  const size = await apart()
  await page.mouse.move(550, 320)
  await page.mouse.wheel(0, -300)
  assert.ok(await apart() > size * 1.2, 'wheel did not zoom')
  const before = await point(0)
  const picked = await page.evaluate(() => window.harness.selected.length)
  await page.mouse.move(40, 600)
  await page.mouse.down()
  await page.mouse.move(140, 560, { steps: 5 })
  await page.mouse.up()
  const moved = await point(0)
  assert.ok(Math.abs(moved.x - before.x - 100) < 2 && Math.abs(moved.y - before.y + 40) < 2, 'drag did not pan')
  assert.equal(await page.evaluate(() => window.harness.selected.length), picked, 'a drag selected a node')
  await page.evaluate(() => window.harness.view.fit())

  // A large tree starts collapsed, follows the active node and stays quick.
  const big = await page.evaluate(() => window.load(14))
  assert.equal(big.nodes, 32767)
  assert.ok(await count() <= 250)
  const ms = await page.evaluate(() => {
    const { player } = window.harness
    const started = performance.now()
    for (let i = 1; i <= 60; i++) { player.seek(Math.floor(player.length * i / 61)); window.harness.view.visibleCount() }
    return (performance.now() - started) / 60
  })
  console.log(`large tree: ${big.nodes} nodes, ${ms.toFixed(1)} ms per jump`)
  assert.ok(ms < 100)
  const deep = await page.evaluate(() => {
    const { player, tree } = window.harness
    const node = [...tree.nodes.values()].at(-1)
    player.seek(node.first + 1)
    return node.id
  })
  const where = await point(deep)
  assert.ok(where && where.x > 0 && where.x < 1100 && where.y > 0 && where.y < 640, 'the active node is not on screen')
  await page.screenshot({ path: shots + 'tree-large.png' })
  assert.deepEqual(errors, [])
  console.log('tree viewport passed')
} finally {
  await browser.close()
  site.close()
}
