// The side map: a small panel on the right of the screen. It shows the area, the player and a
// marker for each place the current mission wants. Click a marker to point the arrow there.
// It never blocks play: keys still move the player. Toggle with N or the Map button.
import { useEffect, useRef } from 'react'
import { setUi, useUi } from '../store'
import { game } from './GameView'

const SIZE = 176

export function SideMap() {
  const mm = useUi((s) => s.minimap)
  const open = useUi((s) => s.minimapOpen)
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const c = ref.current
    if (!c || !mm || !open) return
    const dpr = Math.max(1, window.devicePixelRatio || 1)
    c.width = SIZE * dpr
    c.height = SIZE * dpr
    const ctx = c.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, SIZE, SIZE)
    const scale = Math.min(SIZE / mm.w, SIZE / mm.h)
    const ox = (SIZE - mm.w * scale) / 2
    const oy = (SIZE - mm.h * scale) / 2
    // Map cells.
    for (let gy = 0; gy < mm.h; gy++) {
      for (let gx = 0; gx < mm.w; gx++) {
        const v = mm.cells[gy * mm.w + gx]
        ctx.fillStyle = v ? '#3a3556' : '#1b1930'
        ctx.fillRect(ox + gx * scale, oy + gy * scale, Math.ceil(scale), Math.ceil(scale))
      }
    }
    // Player.
    const sx = ox + ((mm.px + 0.5) / mm.step) * scale
    const sy = oy + ((mm.py + 0.5) / mm.step) * scale
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#1c1626'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(sx, sy, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    // Mission markers.
    mm.markers.forEach((m, i) => {
      const mx = ox + ((m.x / 32 + 0.5) / mm.step) * scale
      const my = oy + ((m.y / 32 + 0.5) / mm.step) * scale
      const pulse = 5 + Math.sin(performance.now() / 220) * 1.5
      ctx.fillStyle = m.color
      ctx.strokeStyle = '#1c1626'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(mx, my, pulse, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#fff'
      ctx.font = '700 10px "Pixelify Sans", monospace'
      ctx.textAlign = 'center'
      ctx.strokeStyle = '#1c1626'
      ctx.lineWidth = 3
      ctx.strokeText(String(i + 1), mx, my + 3.5)
      ctx.fillText(String(i + 1), mx, my + 3.5)
    })
  }, [mm, open])

  if (!mm || !open) return null
  const labels = mm.markers.slice(0, 2)

  const click = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!mm) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * SIZE
    const y = ((e.clientY - r.top) / r.height) * SIZE
    const scale = Math.min(SIZE / mm.w, SIZE / mm.h)
    const ox = (SIZE - mm.w * scale) / 2
    const oy = (SIZE - mm.h * scale) / 2
    let best = -1
    let bestD = 20
    mm.markers.forEach((m, i) => {
      const mx = ox + ((m.x / 32 + 0.5) / mm.step) * scale
      const my = oy + ((m.y / 32 + 0.5) / mm.step) * scale
      const d = Math.hypot(mx - x, my - y)
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    if (best >= 0) game?.pinMarker(best)
  }

  return (
    <div className="box side-map">
      <div className="side-map-head">
        <span>{mm.area}</span>
        <button className="x small" title="Hide map (N)" onClick={() => setUi({ minimapOpen: false })}>
          ×
        </button>
      </div>
      <canvas ref={ref} style={{ width: SIZE, height: SIZE }} onClick={click} title="Click a numbered marker to walk there" />
      <div className="side-map-legend small">
        {labels.length === 0 && <span className="muted">No marker for this mission.</span>}
        {labels.map((m, i) => (
          <button key={i} className="side-map-mark" onClick={() => game?.pinMarker(i)} title="Point the arrow here">
            <i style={{ background: m.color }} />
            {i + 1}. {m.label}
          </button>
        ))}
      </div>
    </div>
  )
}

