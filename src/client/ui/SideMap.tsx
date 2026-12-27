// The side map: a round, GBA-style pixel-art town map zoomed in on the city around the player.
// It shows the ground, roads, water, buildings, trees and rocks, a compass, a red player arrow
// and one yellow "!" blip for the current mission target (with a rim arrow when it is off the map).
// It never blocks play: keys still move the player. Toggle with N or the Map button.
import { useEffect, useRef } from 'react'
import { buildMinimapPixels, MINIMAP_RADIUS, MINIMAP_SIZE, MINIMAP_TILE_PX, minimapOverlay, POI_INFO, nearestPois } from '../../worlds/sf/minimap'
import { setUi, useUi } from '../store'
import { game } from './GameView'

const SIZE = MINIMAP_SIZE
/** The arrow art points up: 0 down, 1 left, 2 right, 3 up. */
const DIR_ANGLE = [Math.PI, -Math.PI / 2, Math.PI / 2, 0]

export function SideMap() {
  const mm = useUi((s) => s.minimap)
  const open = useUi((s) => s.minimapOpen)
  const phone = useUi((s) => s.phone)
  const ref = useRef<HTMLCanvasElement>(null)
  const mmRef = useRef(mm)
  mmRef.current = mm

  useEffect(() => {
    if (!open || !mm) return
    const c = ref.current
    const g = game
    if (!c || !g?.map) return
    const dpr = Math.max(1, window.devicePixelRatio || 1)
    c.width = SIZE * dpr
    c.height = SIZE * dpr
    const ctx = c.getContext('2d')!
    const city = g.regionHere()
    const pixels = buildMinimapPixels({
      map: g.map,
      ground: g.map.outdoor ? city?.ground : undefined,
      owner: g.map.outdoor ? city?.owner : undefined,
      buildings: city?.buildings,
      ptx: mm.px,
      pty: mm.py,
      radius: MINIMAP_RADIUS,
      tilePx: MINIMAP_TILE_PX,
    })
    // The pixel slice is the same for every frame until the player moves: keep it in a canvas.
    const base = document.createElement('canvas')
    base.width = SIZE
    base.height = SIZE
    const bctx = base.getContext('2d')!
    const img = bctx.createImageData(SIZE, SIZE)
    img.data.set(pixels)
    bctx.putImageData(img, 0, 0)

    const draw = () => {
      const cur = mmRef.current
      if (!cur) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, SIZE, SIZE)
      const cx = SIZE / 2
      const cy = SIZE / 2
      const R = SIZE / 2 - 2
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.clip()
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(base, 0, 0, SIZE, SIZE)
      // A soft dark rim, so the map reads as a round screen.
      const rimShade = ctx.createRadialGradient(cx, cy, R * 0.7, cx, cy, R)
      rimShade.addColorStop(0, 'rgba(20, 16, 36, 0)')
      rimShade.addColorStop(1, 'rgba(20, 16, 36, 0.4)')
      ctx.fillStyle = rimShade
      ctx.fillRect(0, 0, SIZE, SIZE)

      // Nearby places: home, coworking, hire spots, marketing, food, jobs, banks and investors.
      if (cur.pois?.length) {
        const R = MINIMAP_RADIUS
        for (const p of cur.pois) {
          const sx = (p.x - cur.px + R) * MINIMAP_TILE_PX + MINIMAP_TILE_PX / 2
          const sy = (p.y - cur.py + R) * MINIMAP_TILE_PX + MINIMAP_TILE_PX / 2
          if (sx < 6 || sy < 6 || sx > SIZE - 6 || sy > SIZE - 6) continue
          const info = POI_INFO[p.kind]
          ctx.fillStyle = '#1c1626'
          ctx.fillRect(Math.round(sx) - 3, Math.round(sy) - 3, 6, 6)
          ctx.fillStyle = info.color
          ctx.fillRect(Math.round(sx) - 2, Math.round(sy) - 2, 4, 4)
        }
      }
      const ov = minimapOverlay({
        ptx: cur.px,
        pty: cur.py,
        dir: cur.dir,
        target: cur.target ? { x: cur.target.x, y: cur.target.y } : null,
      })
      // Dotted route between the player and the target.
      ctx.fillStyle = '#fffdf0'
      ctx.strokeStyle = 'rgba(28, 22, 38, 0.7)'
      ctx.lineWidth = 1
      for (const p of ov.route) {
        ctx.beginPath()
        ctx.arc(p.x, p.y, 1.3, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
      // Mission target: a yellow "!" blip on the map, or a rim arrow when it is off the slice.
      if (ov.target) {
        const t = ov.target
        const pulse = (Math.sin(performance.now() / 220) + 1) / 2
        if (t.onMap) {
          ctx.strokeStyle = `rgba(255, 211, 74, ${0.35 + pulse * 0.5})`
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(t.x, t.y, 7.5 + pulse * 3, 0, Math.PI * 2)
          ctx.stroke()
          ctx.fillStyle = '#ffd34a'
          ctx.strokeStyle = '#1c1626'
          ctx.lineWidth = 1.6
          ctx.beginPath()
          ctx.arc(t.x, t.y, 6.2, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
          ctx.fillStyle = '#1c1626'
          ctx.font = '900 9px "Pixelify Sans", monospace'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText('!', t.x, t.y + 0.5)
        } else {
          ctx.save()
          ctx.translate(t.x, t.y)
          ctx.rotate(t.angle)
          ctx.fillStyle = '#ffd34a'
          ctx.strokeStyle = '#1c1626'
          ctx.lineWidth = 1.6
          ctx.beginPath()
          ctx.moveTo(8, 0)
          ctx.lineTo(-5, -6)
          ctx.lineTo(-5, 6)
          ctx.closePath()
          ctx.fill()
          ctx.stroke()
          ctx.restore()
        }
      }
      // Compass "N" at the top of the ring.
      ctx.font = '900 10px "Pixelify Sans", monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 3
      ctx.strokeStyle = '#1c1626'
      ctx.fillStyle = '#fff'
      ctx.strokeText('N', cx, 11)
      ctx.fillText('N', cx, 11)
      // The player: a red arrow that turns with the way they face.
      ctx.save()
      ctx.translate(ov.player.x, ov.player.y)
      ctx.rotate(DIR_ANGLE[ov.player.dir & 3] ?? 0)
      ctx.fillStyle = '#ff4a4a'
      ctx.strokeStyle = '#1c1626'
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.moveTo(0, -7.5)
      ctx.lineTo(5.5, 5.5)
      ctx.lineTo(0, 2.6)
      ctx.lineTo(-5.5, 5.5)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#ffd7d7'
      ctx.fillRect(-1, -3.5, 2, 3)
      ctx.restore()
      ctx.restore()
      // Round frame.
      ctx.strokeStyle = '#1c1626'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = '#6b5f9a'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(cx, cy, R - 2, 0, Math.PI * 2)
      ctx.stroke()
    }

    draw()
    let raf = 0
    const loop = () => {
      draw()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [mm, open])

  // The phone hides the map so it never gets in the way.
  if (!mm || !open || phone) return null
  const t = mm.target
  return (
    <div className="box side-map">
      <div className="side-map-head">
        <span>{mm.area}</span>
        <button
          className="x small"
          title="Hide map (N opens the full map)"
          onClick={(e) => {
            e.stopPropagation()
            setUi({ minimapOpen: false })
          }}
        >
          ×
        </button>
      </div>
      <div className="side-map-frame" title="Click for the full city map (N)" onClick={() => setUi({ mapOpen: true, phone: null })} style={{ cursor: 'pointer' }}>
        <canvas ref={ref} style={{ width: SIZE, height: SIZE }} />
        {!t && (
          <span className="side-map-q" title="No mission target">
            ?
          </span>
        )}
      </div>
      <div className="side-map-foot small">
        {t ? (
          <>
            <b>! {t.label}</b>
            <span>
              {t.meters} m · {t.dir === 'here' ? 'you are here' : `head ${t.dir}`}
            </span>
          </>
        ) : (
          <span className="muted">No mission target on this map.</span>
        )}
        {mm?.pois && mm.pois.length > 0 && (
          <>
            {nearestPois(mm.pois, mm!.px, mm!.py, 'hire', 1).map((n) => (
              <div key={`hire-${n.poi.id}`} style={{ color: POI_INFO.hire.color }}>
                ☺ Nearest hire: {n.poi.name} · {n.meters} m · {n.dir === 'here' ? 'you are here' : `head ${n.dir}`}
              </div>
            ))}
            {nearestPois(mm.pois, mm!.px, mm!.py, 'investor', 1).map((n) => (
              <div key={`inv-${n.poi.id}`} style={{ color: POI_INFO.investor.color }}>
                $ Nearest investor: {n.poi.name} · {n.meters} m · {n.dir === 'here' ? 'you are here' : `head ${n.dir}`}
              </div>
            ))}
          </>
        )}
        <button className="btn ghost small" style={{ marginTop: 3 }} onClick={() => setUi({ mapOpen: true, phone: null })}>
          Full map (N)
        </button>
      </div>
    </div>
  )
}
