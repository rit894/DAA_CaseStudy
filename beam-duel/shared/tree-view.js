// Canvas viewport for a trace tree: zoom, pan, collapse, focus and selection.
// Only nodes inside the viewport are drawn.
import { statusAt, incumbentAt, onSolutionPath, isOptimalAt, pathTo, initialExpansion, layoutTree } from './tree-model.js'
import { cellLabel } from '../engine/board.js'

// Status is shown by colour and by symbol, so it does not rely on colour alone.
export const STATUS_STYLE = Object.freeze({
  unexplored: { color: '#657382', icon: '', label: 'Unexplored' },
  active: { color: '#e9b96e', icon: '●', label: 'Current' },
  partition: { color: '#63d4d2', icon: '●', label: 'Current partition' },
  open: { color: '#5b8def', icon: '', label: 'Exploring' },
  explored: { color: '#5b8def', icon: '', label: 'Explored' },
  pruned: { color: '#ed7474', icon: '✕', label: 'Pruned' },
  skipped: { color: '#657382', icon: '–', label: 'Skipped' },
  success: { color: '#5ed6a0', icon: '✓', label: 'Solution' },
  backtrack: { color: '#b48ce8', icon: '↩', label: 'Backtracking' },
  incumbent: { color: '#ffd24a', icon: '★', label: 'Best so far' },
  optimal: { color: '#5ed6a0', icon: '★', label: 'Optimal shot' }
})

const RADIUS = 17
const READABLE = 0.6
const START_BUDGET = 80

export function nodeLabel(node) {
  const { port, outcome, decision, coordinate, candidateCount } = node.data
  if (node.kind === 'decision') return [port ?? '?']
  if (node.kind === 'outcome') return [outcome ?? '?', candidateCount === undefined ? '' : `${candidateCount} boards`]
  if (!node.parent) return ['Start']
  return [decision ?? '', coordinate === undefined ? '' : cellLabel(coordinate)]
}

export function createTreeView(container, { onSelect } = {}) {
  const canvas = document.createElement('canvas')
  canvas.tabIndex = 0
  canvas.setAttribute('role', 'application')
  canvas.setAttribute('aria-label', 'Decision tree. Arrow keys move, Enter opens or closes a branch, F fits the tree.')
  container.append(canvas)
  const ctx = canvas.getContext('2d')

  let tree = null
  let open = new Set()
  let layout = null
  let layoutKey = ''
  let version = 0
  let filter = 'all'
  let follow = true
  let position = 0
  let active = null
  let activeEvent = null
  let selected = null
  let view = { x: 0, y: 0, scale: 1 }
  let size = { width: 1, height: 1 }
  let measured = false
  let queued = false

  // Ancestors of the current node are shown even inside a closed branch.
  function relayout() {
    const forced = new Set()
    if (follow && active) for (const node of pathTo(active).slice(0, -1)) if (!open.has(node.id)) forced.add(node.id)
    const key = `${version}|${filter}|${[...forced].join()}`
    if (key === layoutKey && layout) return
    layoutKey = key
    layout = layoutTree(tree, node => open.has(node.id) || forced.has(node.id), { filter })
  }

  const invalidate = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => { queued = false; draw() })
  }
  const toScreen = ({ x, y }) => ({ x: x * view.scale + view.x, y: y * view.scale + view.y })

  function styleFor(node) {
    const status = statusAt(node, position)
    if (isOptimalAt(node, position)) return STATUS_STYLE.optimal
    if (node === active) {
      if (activeEvent?.eventType === 'BACKTRACK') return STATUS_STYLE.backtrack
      if (status === 'open') return node.kind === 'outcome' ? STATUS_STYLE.partition : STATUS_STYLE.active
    }
    if (incumbentAt(node, position) && status !== 'pruned') return STATUS_STYLE.incumbent
    return STATUS_STYLE[status]
  }

  function shape(kind, x, y, r) {
    ctx.beginPath()
    if (kind === 'decision') ctx.roundRect(x - r, y - r, r * 2, r * 2, 5)
    else if (kind === 'outcome') {
      ctx.moveTo(x, y - r * 1.2)
      ctx.lineTo(x + r * 1.2, y)
      ctx.lineTo(x, y + r * 1.2)
      ctx.lineTo(x - r * 1.2, y)
      ctx.closePath()
    } else ctx.arc(x, y, r, 0, Math.PI * 2)
  }

  function draw() {
    const ratio = devicePixelRatio || 1
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, size.width, size.height)
    if (!tree) return
    relayout()
    const margin = 60 * view.scale
    const inside = p => p.x > -margin && p.x < size.width + margin && p.y > -margin && p.y < size.height + margin

    ctx.lineWidth = Math.max(1, 1.4 * view.scale)
    for (const item of layout.items.values()) {
      const parent = item.node.parent && layout.items.get(item.node.parent.id)
      if (!parent) continue
      const a = toScreen(parent)
      const b = toScreen(item)
      if (Math.max(a.x, b.x) < -margin || Math.min(a.x, b.x) > size.width + margin || b.y < -margin || a.y > size.height + margin) continue
      const solved = onSolutionPath(item.node, position) || isOptimalAt(item.node, position)
      ctx.strokeStyle = solved ? '#5ed6a0' : item.node.first < position ? '#46607a' : '#26323f'
      ctx.lineWidth = Math.max(1, (solved ? 3 : 1.4) * view.scale)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.bezierCurveTo(a.x, (a.y + b.y) / 2, b.x, (a.y + b.y) / 2, b.x, b.y)
      ctx.stroke()
    }

    const r = RADIUS * view.scale
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const item of layout.items.values()) {
      const p = toScreen(item)
      if (!inside(p)) continue
      const style = styleFor(item.node)
      const unexplored = style === STATUS_STYLE.unexplored
      shape(item.node.kind, p.x, p.y, r)
      ctx.fillStyle = unexplored ? '#101722' : style.color
      ctx.fill()
      ctx.strokeStyle = style.color
      ctx.lineWidth = Math.max(1, 1.5 * view.scale)
      ctx.stroke()
      if (item.node === selected) {
        shape(item.node.kind, p.x, p.y, r + 5 * view.scale)
        ctx.strokeStyle = '#f1f1ec'
        ctx.lineWidth = 2
        ctx.stroke()
      }
      if (view.scale < 0.45) continue // symbols and text would be unreadable
      ctx.font = `700 ${15 * view.scale}px system-ui, sans-serif`
      ctx.fillStyle = '#080b12'
      ctx.fillText(style.icon, p.x, p.y)
      ctx.font = `${11 * view.scale}px system-ui, sans-serif`
      ctx.fillStyle = unexplored ? '#657382' : '#f1f1ec'
      nodeLabel(item.node).forEach((line, i) => ctx.fillText(line, p.x, p.y + r + (10 + i * 12) * view.scale))
      if (item.hidden) {
        ctx.fillStyle = '#63d4d2'
        ctx.fillText(`+${item.hidden}`, p.x + r + 10 * view.scale, p.y - r)
      }
    }
  }

  // minScale keeps labels readable when a tree first appears; fit() shows everything.
  function fit(minScale = 0.05) {
    if (!tree) return
    relayout()
    let bottom = 0
    for (const item of layout.items.values()) bottom = Math.max(bottom, item.y)
    const scale = Math.min(1.2, (size.width - 80) / (layout.width + 60), (size.height - 90) / (bottom + 40))
    view.scale = Math.max(minScale, scale)
    const root = layout.items.get(tree.roots[0]?.id)
    // Centre the tree, or the root when the tree is wider than the screen.
    view.x = scale < minScale && root
      ? size.width / 2 - root.x * view.scale
      : (size.width - layout.width * view.scale) / 2
    view.y = 44
    invalidate()
  }

  function focus(id) {
    const node = tree?.nodes.get(id)
    if (!node) return false
    for (const ancestor of pathTo(node).slice(0, -1)) open.add(ancestor.id)
    version++
    relayout()
    const item = layout.items.get(id)
    if (!item) return false
    view.scale = Math.max(view.scale, 0.8)
    view.x = size.width / 2 - item.x * view.scale
    view.y = size.height / 2 - item.y * view.scale
    invalidate()
    return true
  }

  function select(id) {
    selected = tree?.nodes.get(id) ?? null
    invalidate()
    if (selected) onSelect?.(selected)
  }

  // Keeps the node under the pointer still while opening or closing it.
  function toggle(id) {
    const node = tree?.nodes.get(id)
    if (!node?.children.length) return
    const before = layout?.items.get(id)
    const screen = before && toScreen(before)
    if (open.has(id)) {
      open.delete(id)
      if (active && pathTo(active).includes(node)) follow = false
    } else open.add(id)
    version++
    relayout()
    const after = layout.items.get(id)
    if (screen && after) {
      view.x = screen.x - after.x * view.scale
      view.y = screen.y - after.y * view.scale
    }
    invalidate()
  }

  function zoom(factor, cx = size.width / 2, cy = size.height / 2) {
    const scale = Math.max(0.05, Math.min(3, view.scale * factor))
    view.x = cx - (cx - view.x) * (scale / view.scale)
    view.y = cy - (cy - view.y) * (scale / view.scale)
    view.scale = scale
    invalidate()
  }

  function nodeAtPoint(x, y) {
    if (!layout) return null
    const reach = Math.max(8, RADIUS * view.scale * 1.25)
    for (const item of layout.items.values()) {
      const p = toScreen(item)
      if (Math.abs(p.x - x) <= reach && Math.abs(p.y - y) <= reach) return item.node
    }
    return null
  }

  let drag = null
  const local = event => {
    const box = canvas.getBoundingClientRect()
    return [event.clientX - box.left, event.clientY - box.top]
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return
    drag = { x: e.clientX, y: e.clientY, startX: view.x, startY: view.y, moved: false }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', e => {
    if (!drag) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    drag.moved ||= Math.hypot(dx, dy) > 5
    if (!drag.moved) return
    view.x = drag.startX + dx
    view.y = drag.startY + dy
    invalidate()
  })
  canvas.addEventListener('pointerup', e => {
    const clicked = drag && !drag.moved
    drag = null
    const node = clicked && nodeAtPoint(...local(e))
    if (node) select(node.id)
  })
  canvas.addEventListener('dblclick', e => {
    const node = nodeAtPoint(...local(e))
    if (node) toggle(node.id)
  })
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    zoom(Math.exp(-e.deltaY * 0.0015), ...local(e))
  }, { passive: false })
  canvas.addEventListener('keydown', e => {
    if (!tree) return
    if (e.key === 'f' || e.key === 'F') return fit()
    if (e.key === '+' || e.key === '=') return zoom(1.25)
    if (e.key === '-') return zoom(0.8)
    const node = selected ?? tree.roots[0]
    const siblings = node.parent?.children ?? tree.roots
    const index = siblings.indexOf(node)
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return selected && toggle(node.id) }
    const next = {
      ArrowUp: node.parent, ArrowDown: node.children[0],
      ArrowLeft: siblings[index - 1], ArrowRight: siblings[index + 1]
    }[e.key]
    if (next === undefined && !e.key.startsWith('Arrow')) return
    e.preventDefault()
    if (next) { focus(next.id); select(next.id) }
    else if (!selected) select(node.id)
  })

  new ResizeObserver(() => {
    const ratio = devicePixelRatio || 1
    const width = container.clientWidth || 1
    const height = container.clientHeight || 1
    view.x += (width - size.width) / 2
    size = { width, height }
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    canvas.style.width = width + 'px'
    canvas.style.height = height + 'px'
    // A tree set before the first measurement could not be fitted yet.
    if (!measured && container.clientWidth) { measured = true; fit(READABLE) }
    draw()
  }).observe(container)

  return Object.freeze({
    setTree(next) {
      tree = next
      open = next ? initialExpansion(next, START_BUDGET) : new Set()
      version++
      layout = null
      selected = active = activeEvent = null
      position = 0
      follow = true
      fit(READABLE)
      invalidate()
    },
    // Shows the tree as it was after "at" events.
    update(at, event) {
      position = at
      activeEvent = event
      active = event ? tree?.nodes.get(event.nodeId) ?? null : null
      if (tree && follow && active) {
        relayout()
        const item = layout.items.get(active.id)
        if (item) {
          const p = toScreen(item)
          if (p.x < 24 || p.x > size.width - 24 || p.y < 24 || p.y > size.height - 24) {
            view.x = size.width / 2 - item.x * view.scale
            view.y = size.height / 2 - item.y * view.scale
          }
        }
      }
      invalidate()
    },
    setFilter(value) { filter = value; version++; fit(READABLE) },
    setFollow(value) { follow = value; invalidate() },
    expandAll() { if (tree) { for (const n of tree.nodes.values()) if (n.children.length) open.add(n.id); version++; fit(READABLE) } },
    collapseAll() { if (tree) { open = new Set(tree.roots.map(r => r.id)); version++; fit(READABLE) } },
    fit: () => fit(), focus, select, toggle, zoom,
    visibleCount: () => { if (!tree) return 0; relayout(); return layout.items.size },
    // Screen position of a node, for automated checks.
    pointOf(id) {
      const item = layout?.items.get(id)
      if (!item) return null
      const p = toScreen(item)
      const box = canvas.getBoundingClientRect()
      return { x: box.left + p.x, y: box.top + p.y }
    }
  })
}
