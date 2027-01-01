// The 3D board. It is told only what may be shown: it never receives the hidden
// arrangement until reveal() is called after a win.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { PORTS, cellCoord, portEntry } from '../engine/board.js'

export const PALETTE = Object.freeze({
  background: 0x080b12, secondary: 0x101722, board: 0x18232d, tile: 0x243341, amber: 0xe9b96e,
  cyan: 0x63d4d2, success: 0x5ed6a0, rejected: 0xed7474, inactive: 0x657382, text: 0xf1f1ec
})

const STEP = 1.2
const PULSE_MS = 900
const MARK_COLOR = { HIT: PALETTE.rejected, REFLECTION: PALETTE.cyan, EXIT: PALETTE.amber }
const VIEWS = { reset: [0, 10.2, 8.4], iso: [7.4, 9, 7.4], top: [0, 16, 0.01] }

// Row grows toward the viewer, column to the right. Rows/columns 0 and 6 are the ports.
const place = (row, col, y = 0) => new THREE.Vector3((col - 3) * STEP, y, (row - 3) * STEP)
const css = hex => '#' + hex.toString(16).padStart(6, '0')

// Fixed seed: the scenery is identical every match, so it cannot hint at anything.
function seeded(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

// With a disc colour the text is drawn dark on a filled circle.
function label(text, color, size = 0.72, disc = null) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  // Software text rasterisation: identical labels on every load.
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.font = '600 56px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (disc !== null) {
    ctx.fillStyle = css(disc)
    ctx.beginPath()
    ctx.arc(64, 64, 58, 0, Math.PI * 2)
    ctx.fill()
    ctx.font = '700 72px system-ui, sans-serif'
  }
  ctx.fillStyle = css(color)
  ctx.fillText(text, 64, 68)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }))
  sprite.scale.set(size, size, 1)
  return sprite
}

function floorTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')
  const glow = ctx.createRadialGradient(512, 512, 40, 512, 512, 512)
  glow.addColorStop(0, '#1a2636')
  glow.addColorStop(0.55, '#101722')
  glow.addColorStop(1, '#080b12')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 1024, 1024)
  ctx.strokeStyle = 'rgba(233,185,110,0.09)'
  for (let r = 180; r < 500; r += 64) {
    ctx.beginPath()
    ctx.arc(512, 512, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(512 + Math.cos(a) * 372, 512 + Math.sin(a) * 372)
    ctx.lineTo(512 + Math.cos(a) * 436, 512 + Math.sin(a) * 436)
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function createBoardScene(container, { onPort, onTile, reducedMotion = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.domElement.setAttribute('aria-label', '3D board. Ports and squares are also available as buttons.')
  container.append(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(PALETTE.background)
  scene.fog = new THREE.Fog(PALETTE.background, 20, 42)
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enablePan = false
  controls.enableDamping = !reducedMotion
  controls.minDistance = 7
  controls.maxDistance = 30
  controls.maxPolarAngle = 1.32

  const add = (object, x = 0, y = 0, z = 0, parent = scene) => {
    object.position.set(x, y, z)
    parent.add(object)
    return object
  }
  const metal = (color, extra) => new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.45, ...extra })
  const mesh = (geometry, material) => {
    const m = new THREE.Mesh(geometry, material)
    m.castShadow = m.receiveShadow = true
    return m
  }

  scene.add(new THREE.HemisphereLight(0xbcd0ea, 0x1a1f2b, 2.6))
  const key = add(new THREE.DirectionalLight(0xfff1dc, 2.8), -5, 11, 6)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 4
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 })

  // Floor, plinth and frame.
  const floor = add(new THREE.Mesh(new THREE.CircleGeometry(22, 64), new THREE.MeshBasicMaterial({ map: floorTexture() })), 0, -0.9, 0)
  floor.rotation.x = -Math.PI / 2
  add(mesh(new RoundedBoxGeometry(9.4, 0.6, 9.4, 4, 0.16), metal(PALETTE.board)), 0, -0.48, 0)
  for (const [w, d, x, z] of [[6.5, 0.22, 0, -3.12], [6.5, 0.22, 0, 3.12], [0.22, 6.5, -3.12, 0], [0.22, 6.5, 3.12, 0]])
    add(mesh(new RoundedBoxGeometry(w, 0.3, d, 3, 0.07), metal(0x8a6d42)), x, -0.08, z)

  // Four lanterns.
  for (const [x, z] of [[-4.3, -4.3], [4.3, -4.3], [-4.3, 4.3], [4.3, 4.3]]) {
    add(mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.7, 12), metal(0x6b5636)), x, 0.15, z)
    add(new THREE.Mesh(new THREE.OctahedronGeometry(0.2),
      new THREE.MeshBasicMaterial({ color: PALETTE.amber })), x, 0.68, z)
    add(new THREE.PointLight(PALETTE.amber, 4, 7, 2), x, 0.9, z)
  }

  // Dust for depth.
  const random = seeded(20270101)
  const points = new Float32Array(240 * 3)
  for (let i = 0; i < 240; i++) {
    points[i * 3] = (random() - 0.5) * 30
    points[i * 3 + 1] = random() * 7
    points[i * 3 + 2] = (random() - 0.5) * 30
  }
  const dustGeometry = new THREE.BufferGeometry()
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(points, 3))
  const dust = add(new THREE.Points(dustGeometry, new THREE.PointsMaterial({
    color: PALETTE.amber, size: 0.045, transparent: true, opacity: 0.5
  })))

  const tileGeometry = new RoundedBoxGeometry(1.06, 0.26, 1.06, 4, 0.08)
  const tiles = Array.from({ length: 25 }, (_, cell) => {
    const { row, col } = cellCoord(cell)
    const tile = mesh(tileGeometry, metal(PALETTE.tile))
    tile.userData = { kind: 'tile', id: cell }
    return add(tile, ...place(row, col, -0.03).toArray())
  })

  const ports = new Map(PORTS.map(port => {
    const { row, col, dir } = portEntry(port)
    const group = add(new THREE.Group(), ...place(row, col).toArray())
    const body = mesh(new THREE.CylinderGeometry(0.27, 0.34, 0.34, 20), metal(PALETTE.tile))
    body.userData = { kind: 'port', id: port }
    add(body, 0, -0.01, 0, group)
    const lens = add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 12),
      new THREE.MeshBasicMaterial({ color: PALETTE.cyan })), 0, 0.2, 0, group)
    // The name sits just outside the emitter. The far side needs more room,
    // because the tilted camera foreshortens it under the clue mark.
    const gap = port[0] === 'T' ? 1.1 : 0.62
    add(label(port, PALETTE.text), -dir[1] * gap, 0.12, -dir[0] * gap, group)
    return [port, { group, body, lens, mark: null }]
  }))

  const roundObjects = new THREE.Group()
  scene.add(roundObjects)
  let balls = 0
  let photon = null
  let pulses = []
  let selectedPort = null
  let selectedCells = []
  let tilesActive = false
  let hovered = null

  function disposeTree(object) {
    object.traverse(o => {
      o.geometry?.dispose()
      for (const m of [o.material].flat()) {
        m?.map?.dispose()
        m?.dispose()
      }
    })
    object.removeFromParent()
  }

  function paint() {
    tiles.forEach((tile, cell) => {
      const chosen = selectedCells.includes(cell)
      const over = tilesActive && hovered?.kind === 'tile' && hovered.id === cell
      tile.material.emissive.setHex(chosen ? PALETTE.amber : over ? PALETTE.cyan : 0)
      tile.material.emissiveIntensity = chosen ? 0.55 : 0.18
      tile.position.y = chosen ? 0.08 : -0.03
    })
    for (const [port, p] of ports) {
      const chosen = port === selectedPort
      const over = hovered?.kind === 'port' && hovered.id === port
      p.body.material.emissive.setHex(chosen ? PALETTE.amber : over ? PALETTE.cyan : 0)
      p.body.material.emissiveIntensity = chosen ? 0.9 : 0.3
    }
  }

  // status: 'open' or 'used'. mark: { type: 'HIT'|'REFLECTION'|'EXIT', text } or null.
  function setPort(port, { status, mark }) {
    const p = ports.get(port)
    p.lens.material.color.setHex(mark ? MARK_COLOR[mark.type] : status === 'open' ? PALETTE.cyan : PALETTE.inactive)
    if (p.mark) disposeTree(p.mark)
    p.mark = null
    if (mark) p.mark = add(label(mark.text, PALETTE.background, 0.5, MARK_COLOR[mark.type]), 0, 0.5, 0, p.group)
  }

  // Same duration for every shot, so timing says nothing about the path.
  function pulse(ids) {
    if (reducedMotion) return
    const start = performance.now()
    pulses = ids.map(id => ({ lens: ports.get(id).lens, start }))
  }

  function clearPath() {
    for (const child of [...roundObjects.children]) if (child.userData.path) disposeTree(child)
    photon = null
  }

  function reveal(cells) {
    for (const cell of cells) {
      const { row, col } = cellCoord(cell)
      const ball = mesh(new THREE.SphereGeometry(0.36, 32, 20), new THREE.MeshStandardMaterial({
        color: PALETTE.amber, emissive: PALETTE.amber, emissiveIntensity: 0.75, roughness: 0.25
      }))
      add(ball, ...place(row, col, 0.46).toArray(), roundObjects)
      add(new THREE.PointLight(PALETTE.amber, 2.2, 3, 2), ...place(row, col, 1).toArray(), roundObjects)
      balls++
    }
  }

  // Draws a finished beam. Only called after a win.
  function showPath({ path, absorbedAt }) {
    clearPath()
    const line = path.map(({ row, col }) => place(row, col, 0.46))
    if (absorbedAt !== null) {
      const { row, col } = cellCoord(absorbedAt)
      line.push(place(row, col, 0.46))
    }
    const glow = new THREE.MeshBasicMaterial({ color: PALETTE.cyan })
    const marker = add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10),
      new THREE.MeshBasicMaterial({ color: PALETTE.text })), ...line[0].toArray(), roundObjects)
    marker.userData.path = true
    if (line.length < 2) return
    const curve = new THREE.CurvePath()
    for (let i = 1; i < line.length; i++) curve.add(new THREE.LineCurve3(line[i - 1], line[i]))
    const tube = add(new THREE.Mesh(new THREE.TubeGeometry(curve, line.length * 16, 0.055, 8), glow), 0, 0, 0, roundObjects)
    tube.userData.path = true
    photon = { marker, curve, start: performance.now(), duration: line.length * 260 }
  }

  function clearRound() {
    for (const child of [...roundObjects.children]) disposeTree(child)
    balls = 0
    photon = null
    pulses = []
    selectedPort = null
    selectedCells = []
    for (const port of PORTS) setPort(port, { status: 'open', mark: null })
    paint()
  }

  // Pull back on narrow screens so all ports stay in frame.
  let fit = 1
  const fitFor = aspect => Math.max(1, 1.15 / aspect)

  function setView(name) {
    fit = fitFor(camera.aspect)
    camera.position.set(...VIEWS[name]).multiplyScalar(fit)
    controls.target.set(0, 0, 0)
    controls.update()
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = container
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }

  const raycaster = new THREE.Raycaster()
  const pickables = [...tiles, ...[...ports.values()].flatMap(p => [p.body, p.lens])]
  for (const [port, p] of ports) p.lens.userData = { kind: 'port', id: port }

  function pick(event) {
    const box = renderer.domElement.getBoundingClientRect()
    raycaster.setFromCamera({
      x: ((event.clientX - box.left) / box.width) * 2 - 1,
      y: -((event.clientY - box.top) / box.height) * 2 + 1
    }, camera)
    return raycaster.intersectObjects(pickables, false)[0]?.object.userData ?? null
  }

  let down = null
  const canvas = renderer.domElement
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY] })
  canvas.addEventListener('pointerup', e => {
    // A drag rotates the camera and must not select anything.
    const dragged = e.button !== 0 || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6
    down = null
    if (dragged) return
    const hit = pick(e)
    if (hit?.kind === 'port') onPort?.(hit.id)
    if (hit?.kind === 'tile' && tilesActive) onTile?.(hit.id)
  })
  canvas.addEventListener('pointermove', e => {
    hovered = pick(e)
    canvas.style.cursor = hovered && (hovered.kind === 'port' || tilesActive) ? 'pointer' : 'grab'
    paint()
  })

  // Resizing keeps the player's rotation and zoom, adjusting only for the new shape.
  const observer = new ResizeObserver(() => {
    resize()
    const next = fitFor(camera.aspect)
    camera.position.multiplyScalar(next / fit)
    fit = next
  })
  resize()
  setView('reset')
  observer.observe(container)

  renderer.setAnimationLoop(now => {
    controls.update()
    if (!reducedMotion) dust.rotation.y = now * 0.000012
    pulses = pulses.filter(({ lens, start }) => {
      const t = Math.min(1, Math.max(0, (now - start) / PULSE_MS))
      lens.scale.setScalar(1 + Math.sin(t * Math.PI) * 1.4)
      return t < 1
    })
    if (photon) {
      const t = reducedMotion ? 1 : (Math.max(0, now - photon.start) % photon.duration) / photon.duration
      photon.marker.position.copy(photon.curve.getPointAt(t))
    }
    renderer.render(scene, camera)
  })

  // Screen position of a port or square, for automated UI checks.
  function project(kind, id) {
    const object = kind === 'port' ? ports.get(id).lens : tiles[id]
    const v = object.getWorldPosition(new THREE.Vector3())
    if (kind === 'tile') v.y += 0.13
    camera.updateMatrixWorld()
    v.project(camera)
    const box = canvas.getBoundingClientRect()
    return { x: box.left + ((v.x + 1) / 2) * box.width, y: box.top + ((1 - v.y) / 2) * box.height }
  }

  paint()
  return Object.freeze({
    setPort, pulse, reveal, showPath, clearPath, clearRound, setView, project,
    setSelectedPort(port) { selectedPort = port; paint() },
    setSelectedCells(cells) { selectedCells = [...cells]; paint() },
    setTilesActive(active) { tilesActive = active; paint() },
    ballCount: () => balls
  })
}
