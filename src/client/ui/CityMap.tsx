// The full-screen map: the whole city in real pixel art, with zoom, pan, a legend and the current
// mission target. Open with N, the Map button, or by clicking the round side map. The phone hides it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { TILE, type GameMap } from '../../engine/types'
import { buildCityMapPixels, POI_INFO, POI_ORDER, type PoiKind } from '../../worlds/sf/minimap'
import { setUi, useUi } from '../store'
import { game } from './GameView'

const TILE_PX = 3

interface MapImage {
  url: string
  canvas: HTMLCanvasElement
  w: number
  h: number
}

const cache = new Map<string, MapImage>()

function cityMapImage(regionId: string): MapImage | null {
  const hit = cache.get(regionId)
  if (hit) return hit
  const g = game
  if (!g) return null
  const city = g.regionHere()
  if (!city) return null
  const map = { id: city.id, name: city.name, w: city.w, h: city.h, outdoor: true, cells: city.cells, doors: city.doors, objects: [] } as unknown as GameMap
  const { px, w, h } = buildCityMapPixels({ map, ground: city.ground, owner: city.owner, buildings: city.buildings, tilePx: TILE_PX })
  const base = document.createElement('canvas')
  base.width = w
  base.height = h
  const bctx = base.getContext('2d')!
  const img = bctx.createImageData(w, h)
  img.data.set(px)
  bctx.putImageData(img, 0, 0)
  const out: MapImage = { url: city.id, canvas: base, w, h }
  cache.set(regionId, out)
  return out
}

export function CityMap() {
  const open = useUi((s) => s.mapOpen)
  const phone = useUi((s) => s.phone)
  const mm = useUi((s) => s.minimap)
  const ref = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [hidden, setHidden] = useState<Set<PoiKind>>(() => new Set())
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const [ready, setReady] = useState(0)

  const img = useMemo(() => (open && mm ? cityMapImage(mm.region) : null), [open, mm?.region])
  useEffect(() => {
    if (!open) return
    setReady((n) => n + 1)
    // Fit the whole city on the screen when the map opens.
    const el = wrapRef.current
    if (!el || !img) return
    const fit = Math.min(el.clientWidth / img.w, el.clientHeight / img.h) * 0.96
    setZoom(Math.max(0.25, fit))
    setPan({ x: 0, y: 0 })
  }, [open, img])

  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        setUi({ mapOpen: false })
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])

  const active = mm?.pois ?? []
  const hiddenRef = useRef(hidden)
  hiddenRef.current = hidden

  useEffect(() => {
    if (!open || !mm || !img || !ready) return
    const c = ref.current
    const el = wrapRef.current
    if (!c || !el) return
    const dpr = Math.max(1, window.devicePixelRatio || 1)
    const cw = el.clientWidth
    const ch = el.clientHeight
    c.width = Math.round(cw * dpr)
    c.height = Math.round(ch * dpr)
    const ctx = c.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
    ctx.fillStyle = '#131022'
    ctx.fillRect(0, 0, cw, ch)

    // The map image, centred, panned and zoomed.
    const ox = cw / 2 + pan.x - (img.w * zoom) / 2
    const oy = ch / 2 + pan.y - (img.h * zoom) / 2
    const toScreen = (tx: number, ty: number) => ({ x: ox + tx * TILE_PX * zoom, y: oy + ty * TILE_PX * zoom })
    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(img.canvas, ox, oy, img.w * zoom, img.h * zoom)
    ctx.restore()

    // Place markers (legend categories). The mission target is the only mission marked.
    const drawPoi = (kind: PoiKind, sx: number, sy: number) => {
      const info = POI_INFO[kind]
      const r = kind === 'home' || kind === 'target' ? 6 : 4.5
      ctx.fillStyle = '#1c1626'
      ctx.beginPath()
      ctx.arc(sx, sy, r + 1.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = info.color
      ctx.beginPath()
      ctx.arc(sx, sy, r, 0, Math.PI * 2)
      ctx.fill()
      if (zoom > 0.85) {
        ctx.fillStyle = '#1c1626'
        ctx.font = `900 ${kind === 'target' ? 10 : 8}px "Pixelify Sans", monospace`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(info.icon, sx, sy + 0.5)
      }
    }
    const hid = hiddenRef.current
    for (const p of active) {
      if (hid.has(p.kind)) continue
      const s = toScreen(p.x, p.y)
      if (s.x < -20 || s.y < -20 || s.x > cw + 20 || s.y > ch + 20) continue
      drawPoi(p.kind, s.x, s.y)
    }
    if (mm.target && !hid.has('target')) {
      const s = toScreen(mm.target.x / TILE, mm.target.y / TILE)
      if (game?.map.outdoor) {
        const pulse = (Math.sin(performance.now() / 220) + 1) / 2
        ctx.strokeStyle = `rgba(255, 211, 74, ${0.35 + pulse * 0.5})`
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(s.x, s.y, 10 + pulse * 4, 0, Math.PI * 2)
        ctx.stroke()
        drawPoi('target', s.x, s.y)
        ctx.font = '600 12px "Pixelify Sans", monospace'
        ctx.textAlign = 'center'
        ctx.fillStyle = '#fff'
        ctx.strokeStyle = '#1c1626'
        ctx.lineWidth = 3
        const label = mm.target.label
        ctx.strokeText(label, s.x, s.y - 14)
        ctx.fillText(label, s.x, s.y - 14)
      }
    }

    // The player: a red arrow at their city position.
    const pos = game?.worldPos()
    if (pos) {
      const s = toScreen(pos.x, pos.y)
      const dir = mm.dir
      const angle = [Math.PI, -Math.PI / 2, Math.PI / 2, 0][dir & 3] ?? 0
      ctx.save()
      ctx.translate(s.x, s.y)
      ctx.rotate(angle)
      ctx.fillStyle = '#ff4a4a'
      ctx.strokeStyle = '#1c1626'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(0, -9)
      ctx.lineTo(6.5, 6.5)
      ctx.lineTo(0, 3)
      ctx.lineTo(-6.5, 6.5)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
  }, [open, mm, img, zoom, pan, active, hidden, ready])

  if (!open || phone || !mm) return null
  const toggle = (k: PoiKind) =>
    setHidden((h) => {
      const n = new Set(h)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })
  return (
    <div className="city-map-wrap" ref={wrapRef}>
      <div className="city-map-top">
        <div className="box city-map-title">
          <b>San Francisco · City Map</b>
          <span className="small muted">
            {mm.area} · {mm.region === 'peninsula' ? 'Peninsula' : 'San Francisco'} · pink HIRE and cyan INVESTOR dots mark hiring and investor spots
          </span>
        </div>
        <div className="row city-map-tools">
          <button className="btn ghost" title="Zoom out" onClick={() => setZoom((z) => Math.max(0.25, z / 1.25))}>
            −
          </button>
          <button className="btn ghost" title="Zoom in" onClick={() => setZoom((z) => Math.min(6, z * 1.25))}>
            +
          </button>
          <button className="btn ghost" title="Fit the whole city" onClick={() => img && (setZoom(Math.max(0.25, Math.min(wrapRef.current!.clientWidth / img.w, wrapRef.current!.clientHeight / img.h) * 0.96)), setPan({ x: 0, y: 0 }))}>
            Fit
          </button>
          <button className="btn" onClick={() => setUi({ mapOpen: false })}>
            Close ×
          </button>
        </div>
      </div>
      <canvas
        ref={ref}
        className="city-map-canvas"
        onWheel={(e) => {
          e.preventDefault()
          const f = e.deltaY < 0 ? 1.15 : 1 / 1.15
          setZoom((z) => Math.max(0.25, Math.min(6, z * f)))
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          setPan({ x: drag.current.px + (e.clientX - drag.current.x), y: drag.current.py + (e.clientY - drag.current.y) })
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      />
      <div className="box city-map-legend">
        <div className="small muted">Legend · click to hide or show</div>
        <div className="city-map-legend-row">
          {POI_ORDER.map((k) => {
            const info = POI_INFO[k]
            const on = !hidden.has(k)
            return (
              <button key={k} className={`legend-item${on ? ' on' : ''}`} onClick={() => toggle(k)} title={info.label}>
                <i style={{ background: info.color }}>{info.icon}</i>
                {info.label}
              </button>
            )
          })}
        </div>
        <div className="small muted">Drag to pan · mouse wheel or + / − to zoom · N / Esc to close</div>
      </div>
    </div>
  )
}
