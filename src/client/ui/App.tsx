import { useEffect, useMemo, useState } from 'react'
import { pixToDataUrl } from '../../engine/art/canvas'
import { BOTTOMS, GLASSES, HAIR_COLORS, HAIR_STYLES, HATS, type Look, paintPerson, randomLook, SHOES, SKIN, TOPS } from '../../engine/art/people'
import { Pix } from '../../engine/art/pix'
import { FOUNDERS } from '../../worlds/sf/npcs'
import { audio } from '../audio'
import { musicCredit } from '../music'
import { net } from '../net'
import { setUi, useUi } from '../store'
import { GameView } from './GameView'

export function App() {
  const screen = useUi((s) => s.screen)
  if (screen === 'game') return <GameView />
  if (screen === 'title') return <Title />
  return (
    <div className="title">
      <div className="box title-card">
        <div className="logo-wrap">
          <div className="logo">Founder Mode</div>
          <div className="splash">Created by Sumedh</div>
        </div>
        <div className="muted">Connecting to San Francisco…</div>
      </div>
    </div>
  )
}

export function Sprite({ look, size = 64, dir = 0, frame = 0 }: { look: Look; size?: number; dir?: number; frame?: number }) {
  const url = useMemo(() => {
    const p = new Pix(32, 48)
    paintPerson(p, look, dir, frame)
    return pixToDataUrl(p, 2)
  }, [look, dir, frame])
  return <img src={url} width={size} height={(size * 48) / 32} className="pix" alt="" />
}

function Title() {
  const chars = useUi((s) => s.chars)
  const online = useUi((s) => s.online)
  const ai = useUi((s) => s.ai)
  const connected = useUi((s) => s.connected)
  const alive = chars.filter((c) => !c.dead)
  const last = alive[0]
  const [creating, setCreating] = useState(false)
  const [fresh, setFresh] = useState(false)
  const seen = [...new Set(alive.flatMap((c) => c.endingsSeen ?? []))]
  useEffect(() => {
    audio.attach()
    audio.setScreen('title')
    return () => audio.setScreen('loading')
  }, [])
  const newGame = () => {
    if (last && !confirm(`Start a new run? Your current save (${last.name}, chapter ${last.chapter}) stays until the new run is created.`)) return
    setFresh(true)
    setCreating(true)
  }
  return (
    <div className="title">
      <Skyline />
      <div className="box title-card scroll">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div>
            <div className="logo-wrap">
              <div className="logo">
                Founder
                <br />
                Mode
              </div>
              <div className="splash">Created by Sumedh</div>
            </div>
            <div className="muted" style={{ marginTop: 6 }}>
              San Francisco · {online} founder{online === 1 ? '' : 's'} online{ai ? '' : ' · characters on rules (no model connected)'}
              {!connected && ' · reconnecting…'}
            </div>
          </div>
          {creating && alive.length > 0 && (
            <button className="btn ghost" onClick={() => setCreating(false)}>
              Back
            </button>
          )}
        </div>
        {creating ? (
          <Creator fresh={fresh} onCancel={alive.length ? () => setCreating(false) : undefined} />
        ) : (
          <>
            <div className="row">
              <button className="btn" onClick={newGame}>
                New Game
              </button>
              <button className="btn" disabled={!last} onClick={() => last && net.send({ t: 'select', id: last.id })} style={{ opacity: last ? 1 : 0.45 }}>
                Continue
              </button>
              {!last && <span className="small muted">No save yet. Start a new game.</span>}
            </div>
            {last && (
              <div className="continue-row small muted">
                {last.name} · Chapter {last.chapter}: {last.chapterTitle} · {last.stepTitle} · {last.clock}
                {last.savedAt ? ` · saved ${new Date(last.savedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}
              </div>
            )}
            <div className="chars">
              {alive.map((c) => (
                <div key={c.id} className="box char" onClick={() => net.send({ t: 'select', id: c.id })}>
                  <Sprite look={c.look} size={40} />
                  <div className="col grow" style={{ gap: 2 }}>
                    <b>{c.name}</b>
                    <span className="small muted">{c.dead ? 'Moved back to Ohio' : (c.company ?? 'No company yet')}</span>
                  </div>
                  <button
                    className="x small"
                    title="Delete this character"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (confirm(`Delete ${c.name}? Their home is given up${c.company ? `, and ${c.company} closes if nobody else runs it` : ''}. This can't be undone.`)) net.send({ t: 'delete', id: c.id })
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div className="col" style={{ gap: 4 }}>
              <div className="small muted">Endings seen: {seen.length} of 4</div>
              <div className="chips">
                {['good', 'rich', 'burnt', 'quiet'].map((id) => (
                  <span key={id} className={`chip${seen.includes(id) ? ' on' : ''}`}>
                    {seen.includes(id) ? ({ good: 'Founder Mode', rich: 'The Exit', burnt: 'Burn Out', quiet: 'Small And Honest' } as Record<string, string>)[id] : '???'}
                  </span>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
      <div className="title-music">{musicCredit('title')}</div>
    </div>
  )
}

const CLOTHES = ['#2f3b52', '#1f2228', '#f2f0ea', '#8c1f2b', '#d9833c', '#e7c34b', '#4f7d4a', '#2f6b5e', '#3e6fb0', '#7aa6d6', '#6b4b8a', '#d47aa0', '#7a5a3c', '#a88a62']

function Creator({ onCancel, fresh }: { onCancel?: () => void; fresh?: boolean }) {
  const [look, setLook] = useState<Look>(() => ({ ...randomLook(String(Math.random()), { tech: 0.8 }), hat: 'none', extras: [] }))
  const [name, setName] = useState('')
  const [dir, setDir] = useState(0)
  const [founderId, setFounderId] = useState<string | null>(null)
  const chosen = FOUNDERS.find((f) => f.id === founderId) ?? null
  const shown = chosen ? chosen.look : look
  const error = useUi((s) => s.error)
  const set = (patch: Partial<Look>) => setLook((l) => ({ ...l, ...patch }))
  useEffect(() => {
    const t = setInterval(() => setDir((d) => (d + 1) % 4), 1400)
    return () => clearInterval(t)
  }, [])
  const create = () => {
    setUi({ error: null })
    const kind = fresh ? 'newgame' : 'create'
    if (chosen) net.send({ t: kind, name: chosen.name, look: chosen.look, founder: chosen.id })
    else net.send({ t: kind, name, look })
  }
  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="founders">
        {FOUNDERS.map((f) => (
          <div key={f.id} className={`fcard${founderId === f.id ? ' on' : ''}`} onClick={() => setFounderId(founderId === f.id ? null : f.id)}>
            <Sprite look={f.look} size={44} />
            <div className="col" style={{ gap: 2 }}>
              <b>
                {f.name}, {f.age}
              </b>
              <span className="small muted">{f.title}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="small muted">
        {chosen ? `You play as ${chosen.name}. You land at SFO with the other two. No company, no plan.` : 'Play as one of the three, or make your own character below.'}
      </div>
      {chosen && (
        <div>
          <button className="btn ghost small" onClick={() => setFounderId(null)}>
            Make my own character
          </button>
        </div>
      )}
      <div className={`creator${chosen ? ' founder' : ''}`}>
      <div className="creator-preview">
        <Sprite look={shown} size={96} dir={dir} />
        {!chosen && (
          <button className="btn ghost small" onClick={() => setLook({ ...randomLook(String(Math.random()), { tech: 0.8 }), extras: [] })}>
            Randomize
          </button>
        )}
      </div>
      <div className="col">
        <input className="field" placeholder="Gamertag (everyone sees this)" maxLength={18} value={chosen ? chosen.name : name} disabled={!!chosen} onChange={(e) => setName(e.target.value)} />
        <div className="opt">
          <span>Skin</span>
          <div className="swatches">
            {SKIN.map((c, i) => (
              <div key={c} className={`sw${look.skin === i ? ' on' : ''}`} style={{ background: c }} onClick={() => set({ skin: i })} />
            ))}
          </div>
        </div>
        <div className="opt">
          <span>Hair</span>
          <div className="chips">
            {HAIR_STYLES.map((h) => (
              <span key={h} className={`chip${look.hair === h ? ' on' : ''}`} onClick={() => set({ hair: h })}>
                {h}
              </span>
            ))}
          </div>
        </div>
        <div className="opt">
          <span>Hair color</span>
          <div className="swatches">
            {HAIR_COLORS.map((c, i) => (
              <div key={c} className={`sw${look.hairColor === i ? ' on' : ''}`} style={{ background: c }} onClick={() => set({ hairColor: i })} />
            ))}
          </div>
        </div>
        <div className="opt">
          <span>Top</span>
          <div className="chips">
            {TOPS.filter((t) => t !== 'apron').map((t) => (
              <span key={t} className={`chip${look.top === t ? ' on' : ''}`} onClick={() => set({ top: t })}>
                {t}
              </span>
            ))}
          </div>
        </div>
        <div className="opt">
          <span>Colors</span>
          <div className="swatches">
            {CLOTHES.map((c) => (
              <div key={c} className={`sw${look.topColor === c ? ' on' : ''}`} style={{ background: c }} onClick={() => set({ topColor: c })} />
            ))}
          </div>
        </div>
        <div className="opt">
          <span>Bottom</span>
          <div className="chips">
            {BOTTOMS.map((t) => (
              <span key={t} className={`chip${look.bottom === t ? ' on' : ''}`} onClick={() => set({ bottom: t })}>
                {t}
              </span>
            ))}
          </div>
        </div>
        <div className="opt">
          <span>Shoes</span>
          <div className="chips">
            {SHOES.map((t) => (
              <span key={t} className={`chip${look.shoes === t ? ' on' : ''}`} onClick={() => set({ shoes: t })}>
                {t}
              </span>
            ))}
          </div>
        </div>
        <div className="opt">
          <span>Extras</span>
          <div className="chips">
            {GLASSES.map((g) => (
              <span key={g} className={`chip${(look.glasses ?? 'none') === g ? ' on' : ''}`} onClick={() => set({ glasses: g })}>
                {g === 'none' ? 'no glasses' : `${g} glasses`}
              </span>
            ))}
            {HATS.filter((h) => h !== 'helmet').map((h) => (
              <span key={h} className={`chip${(look.hat ?? 'none') === h ? ' on' : ''}`} onClick={() => set({ hat: h })}>
                {h === 'none' ? 'no hat' : h}
              </span>
            ))}
            {(['airpods', 'backpack', 'beard', 'lanyard'] as const).map((x) => (
              <span key={x} className={`chip${look.extras?.includes(x) ? ' on' : ''}`} onClick={() => set({ extras: look.extras?.includes(x) ? look.extras.filter((e) => e !== x) : [...(look.extras ?? []), x] })}>
                {x}
              </span>
            ))}
          </div>
        </div>
        {error && <div style={{ color: 'var(--bad)' }}>{error}</div>}
        <div className="row">
          <button className="btn" disabled={!chosen && name.trim().length < 2} onClick={create}>
            {chosen ? `Start as ${chosen.name}` : 'Land at SFO'}
          </button>
          {onCancel && (
            <button className="btn ghost" onClick={onCancel}>
              Back
            </button>
          )}
          <span className="small muted">{chosen ? 'You start at SFO arrivals with the other two.' : 'You arrive at SFO with $12,000 and no plan.'}</span>
        </div>
      </div>
      </div>
    </div>
  )
}

/** A painted skyline behind the title: the bridge, the tower, the fog. */
function Skyline() {
  const url = useMemo(() => {
    const p = new Pix(320, 180)
    const hill = (y: number, c: number, seed: number) => {
      for (let x = 0; x < 320; x++) {
        const h = y + Math.round(Math.sin(x / 23 + seed) * 6 + Math.sin(x / 7 + seed * 2) * 2)
        p.rect(x, h, 1, 180 - h, c)
      }
    }
    hill(120, 0xff6a4a5a, 1)
    // The bridge.
    const red = 0xff2c36c0
    p.rect(40, 60, 6, 90, red)
    p.rect(110, 60, 6, 90, red)
    for (let x = 0; x < 160; x++) {
      const y = 62 + Math.round(((x - 78) / 36) ** 2 * 3)
      p.set(x, Math.min(118, y), red)
    }
    p.rect(0, 118, 170, 3, red)
    // The tower and the city.
    p.rect(240, 40, 14, 100, 0xffb8c0c8)
    p.ellipse(247, 42, 7, 6, 0xffb8c0c8)
    for (let i = 0; i < 18; i++) p.rect(180 + i * 8, 100 + ((i * 37) % 30), 7, 80, i % 2 ? 0xff5a4e6a : 0xff4a405a)
    hill(140, 0xff3a3050, 3)
    p.rect(0, 150, 320, 30, 0xff5a4a3a)
    return pixToDataUrl(p, 1)
  }, [])
  return <img className="title-sky" src={url} alt="" />
}
