import { useEffect, useMemo, useRef, useState } from 'react'
import { pixToDataUrl } from '../../engine/art/canvas'
import { paintPortrait } from '../../engine/art/people'
import { levelOf } from '../../shared/model'
import { chapterOf, currentStep } from '../../worlds/sf/story'
import { BOSSES } from '../../worlds/sf/storymode'
import { LOW_CASH, LOW_CASH_HINT } from '../../worlds/sf/gigs'
import { audio } from '../audio'
import { Game, money, report, wornLook } from '../game'
import { net } from '../net'
import { getUi, setUi, useUi } from '../store'
import { Panels } from './Panels'
import { Phone } from './Phone'
import { StatsPanel } from './Story'
import { SideMap } from './SideMap'
import { CityMap } from './CityMap'
import { Minigame } from './Minigame'
import { phoneAlerts } from '../notifications'
import { opportunityGuide } from '../guide'

export let game: Game | null = null

export function GameView() {
  const ref = useRef<HTMLCanvasElement>(null)
  const me = useUi((s) => s.me)
  const touch = useUi((s) => s.touch)
  useEffect(() => {
    if (!ref.current) return
    const g = new Game(ref.current)
    game = g
    // For scripted play-testing and debugging from the console.
    ;(window as unknown as { pixelworld: unknown }).pixelworld = { game: g, net, getUi, setUi }
    const st = getUi()
    if (st.me) {
      g.start(st.me, st.company)
      g.me.look = wornLook(st.me)
      if (st.me.story.step === 0 && st.me.pos.map === 'sfo') setUi({ panel: { kind: 'intro' } })
    }
    return () => {
      g.stop()
      game = null
    }
  }, [me?.id])
  return (
    <div className={touch ? 'game touch' : 'game'}>
      <canvas ref={ref} className="world" />
      <Hud />
      <Toasts />
      <Panels />
      <Dialog />
      <Phone />
      <SideMap />
      <CityMap />
      <Minigame />
      <ChapterCard />
      <Sound />
      <Fade />
    </div>
  )
}

function Bar({ v, color }: { v: number; color: string }) {
  return (
    <div className="bar">
      <i style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: color }} />
    </div>
  )
}

function Hud() {
  const me = useUi((s) => s.me)
  const co = useUi((s) => s.company)
  const clock = useUi((s) => s.clock)
  const area = useUi((s) => s.area)
  const prompt = useUi((s) => s.prompt)
  const party = useUi((s) => s.party)
  const work = useUi((s) => s.work)
  const timelapse = useUi((s) => s.timelapse)
  const ride = useUi((s) => s.ride)
  const touch = useUi((s) => s.touch)
  const online = useUi((s) => s.online)
  const mm = useUi((s) => s.minimap)
  if (!me) return null
  const alerts = phoneAlerts({ me, co, clock, target: mm?.target ?? null, pois: mm?.pois, px: mm?.px, py: mm?.py })
  const { index, step } = currentStep(me, co)
  const chapter = chapterOf(index)
  const missionNo = index - chapter.from + 1
  const missionCount = chapter.to - chapter.from + 1
  const offers = me.offers.length
  const bossReady = BOSSES.some((b) => b.chapter <= chapter.n && !me.story.flags[`boss_${b.id}`]) || !!me.boss
  return (
    <>
      <div className="hud-top">
        <div className="box goal">
          <div className="step">
            Chapter {chapter.n} · {chapter.title} · Mission {missionNo} of {missionCount}
          </div>
          <div className="what">{step.title}</div>
          <div className="hint">{step.text}</div>
          <div className="hint" style={{ marginTop: 4, color: '#c8c3e6' }}>
            💡 {step.hint}
          </div>
          {step.guide?.length > 0 && (
            <ol className="guide-list small">
              {step.guide.map((g, i) => (
                <li key={i}>{g}</li>
              ))}
              {opportunityGuide(step.id, mm).map((g, i) => (
                <li key={`opp-${i}`}>{g}</li>
              ))}
            </ol>
          )}
          {step.guide?.length === 0 && opportunityGuide(step.id, mm).map((g, i) => (
            <div key={`opp-${i}`} className="hint small" style={{ marginTop: 4, color: '#c8c3e6' }}>
              💡 {g}
            </div>
          ))}
          {mm?.target && (
            <div className="hint goal-target">
              ! {mm.target.label} · {mm.target.meters} m · {mm.target.dir === 'here' ? 'you are here' : `head ${mm.target.dir}`}
            </div>
          )}
          {me.cash < LOW_CASH && <div className="hint low-cash">💸 {LOW_CASH_HINT}</div>}
        </div>
        <div className="box stats">
          <div className="stat-row">
            <span>{clock}</span>
            <span className="muted small">{online} online</span>
          </div>
          <div className="stat-row small saved-row">
            <span className="muted">{me.savedAt ? `Saved ${new Date(me.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Saving…'}</span>
          </div>
          <div className="stat-row">
            <span>You</span>
            <b style={{ color: me.cash < 0 ? 'var(--bad)' : 'var(--gold)' }}>{money(me.cash)}</b>
          </div>
          {co && (
            <div className="stat-row">
              <span>{co.name}</span>
              <b style={{ color: co.cash < 0 ? 'var(--bad)' : 'var(--good)' }}>{money(co.cash)}</b>
            </div>
          )}
          {co && co.mrr > 0 && (
            <div className="stat-row small muted">
              <span>MRR {money(co.mrr)}</span>
              <span>{co.users.toLocaleString()} users</span>
            </div>
          )}
          <div className="bars">
            <span>Energy</span>
            <Bar v={me.energy} color="#ffd34a" />
            <span>Food</span>
            <Bar v={me.fullness} color="#ff9a5a" />
            <span>Mood</span>
            <Bar v={me.mood} color="#8ecbff" />
          </div>
        </div>
      </div>
      <div className="box area">{area}</div>
      <StatsPanel />
      {prompt && (
        <div className="box prompt">
          <kbd>{touch ? 'Tap' : 'E'}</kbd>
          {prompt}
        </div>
      )}
      {party.length > 0 && (
        <div className="box party-keys">
          {party.map((p) => (
            <span key={p.n}>
              <kbd>{p.n}</kbd> {p.name}
            </span>
          ))}
        </div>
      )}
      <Timelapse />
      {work && (
        <div className={`box work${timelapse ? ' over-timelapse' : ''}`}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span>
              {work.progress === 0 && work.version > 1 ? `v${work.version - 1} shipped! Building v${work.version}` : `Building v${work.version}`} · {Math.round((work.progress / Math.max(0.01, work.needed)) * 100)}%
            </span>
            <span className="muted small">Eng lv {levelOf(me.xp.engineering)}</span>
          </div>
          <Bar v={(work.progress / Math.max(0.01, work.needed)) * 100} color="#5fd28a" />
          <div className="small muted">
            {Math.floor(work.progress)} / {work.needed} dev-days
          </div>
        </div>
      )}
      <Chat />
      {!touch && <div className="dock">
        {ride && (
          <button className="btn ghost" onClick={() => game?.endRide()}>
            Park the {ride}
          </button>
        )}
        <button className="btn ghost" onClick={() => setUi({ panel: { kind: 'story' } })} style={{ position: 'relative' }}>
          Story
          {bossReady && <span className="badge">!</span>}
        </button>
        <button className="btn ghost" onClick={() => setUi((s) => ({ mapOpen: !s.mapOpen, phone: null }))} title="Open the full city map (N)">
          Map
        </button>
        <button className="btn ghost" onClick={() => void game?.saveGame()}>
          Save
        </button>
        <button className="btn" onClick={() => setUi({ phone: 'home', mapOpen: false })} style={{ position: 'relative' }}>
          📱 Phone
          {offers + alerts.length > 0 && <span className="badge">{offers + alerts.length}</span>}
        </button>
      </div>}
      {touch && <Touch />}
    </>
  )
}

function Timelapse() {
  const tl = useUi((s) => s.timelapse)
  const work = useUi((s) => s.work)
  if (!tl) return null
  const dark = Math.sin(Math.PI * tl.t) * (tl.kind === 'sleep' ? 1 : 0.8)
  const ticks =
    tl.kind === 'work'
      ? ['typing…', 'first commit', 'another hour', 'still building…']
      : ['lights out', 'the fog rolls in', 'still night', 'sunrise']
  const idx = Math.min(ticks.length - 1, Math.floor(tl.t * ticks.length))
  const hours = Math.max(1, Math.round(tl.hours * Math.min(1, tl.t * 1.2)))
  return (
    <div className="timelapse" style={{ background: `rgba(7,6,18,${0.1 + dark * 0.55})` }}>
      <div className="tl-sky" style={{ opacity: 0.25 + dark * 0.75 }} />
      <div
        className="tl-orb"
        style={{
          left: `${10 + tl.t * 80}%`,
          top: `${42 - Math.sin(Math.PI * tl.t) * 28}%`,
          background: dark > 0.55 ? '#dfe8ff' : '#ffd34a',
        }}
      >
        {dark > 0.55 ? '☾' : '☀'}
      </div>
      <div className="tl-card">
        <div className="tl-note">{tl.note}</div>
        <div className="tl-hours">{tl.kind === 'sleep' && tl.t >= 1 ? 'A new morning' : `${hours} hours later`}</div>
        <div className="tl-tick" key={idx}>
          {ticks[idx]}
        </div>
        {tl.kind === 'work' && work && (
          <div className="tl-progress">
            <span className="small">
              Building v{work.version} · {Math.round((work.progress / Math.max(0.01, work.needed)) * 100)}%
            </span>
            <div className="bar">
              <i style={{ width: `${Math.max(0, Math.min(100, (work.progress / Math.max(0.01, work.needed)) * 100))}%`, background: '#5fd28a' }} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Touch() {
  const ref = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current!
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      const x = (e.clientX - r.left - r.width / 2) / (r.width / 2)
      const y = (e.clientY - r.top - r.height / 2) / (r.height / 2)
      const len = Math.max(1, Math.hypot(x, y))
      if (game) game.input.stick = { x: x / len, y: y / len }
      if (knob.current) knob.current.style.transform = `translate(${(x / len) * r.width * 0.28}px, ${(y / len) * r.width * 0.28}px)`
    }
    const up = () => {
      if (game) game.input.stick = { x: 0, y: 0 }
      if (knob.current) knob.current.style.transform = ''
    }
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId)
      move(e)
    })
    el.addEventListener('pointermove', (e) => e.buttons && move(e))
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }, [])
  const hidden = useUi((s) => !!(s.dialog || s.phone || s.panel || s.mapOpen || s.minigame || s.fade))
  return (
    <div className={hidden ? 'touch-ui off' : 'touch-ui'}>
      <div className="joystick" ref={ref}>
        <i ref={knob} />
      </div>
      <div className="touch-menu">
        <button className="touch-btn small" onClick={() => setUi({ panel: { kind: 'story' } })}>
          Story
        </button>
        <button className="touch-btn small" onClick={() => setUi({ mapOpen: true, phone: null })}>
          Map
        </button>
        <button className="touch-btn small" onClick={() => setUi({ phone: 'home', mapOpen: false })}>
          Phone
        </button>
        <button className="touch-btn small" onClick={() => void game?.saveGame()}>
          Save
        </button>
      </div>
      <div className="touch-right">
        <button className="touch-btn talk t2" title="Talk to friend 2" onClick={() => game?.input.press('Digit2')}>
          <b>2</b>
          <span>Talk</span>
        </button>
        <button className="touch-btn talk t1" title="Talk to friend 1" onClick={() => game?.input.press('Digit1')}>
          <b>1</b>
          <span>Talk</span>
        </button>
        <button className="touch-btn use" title="Use" onClick={() => game?.interact()}>
          <b>E</b>
          <span>Use</span>
        </button>
      </div>
    </div>
  )
}

/** The card that opens a chapter and closes the one before it. */
function ChapterCard() {
  const me = useUi((s) => s.me)
  const co = useUi((s) => s.company)
  const [shown, setShown] = useState<number | null>(null)
  const last = useRef(-1)
  // Runs on every render: a chapter can change without the stored step number moving.
  useEffect(() => {
    if (!me) return
    const { index } = currentStep(me, co)
    const c = chapterOf(index)
    if (last.current === c.n) return
    last.current = c.n
    // Each chapter card is shown once per character, not again on every relaunch.
    const key = `pixelworld.chapter.${me.id}`
    let seen = 0
    try {
      seen = Number(localStorage.getItem(key) ?? 0) || 0
    } catch {
      // No memory: show it once this session.
    }
    if (seen >= c.n) return
    try {
      localStorage.setItem(key, String(c.n))
    } catch {
      // Storage blocked: the card just shows again next time.
    }
    setShown(c.n)
    const t = setTimeout(() => setShown(null), 4200)
    return () => clearTimeout(t)
  })
  if (shown === null) return null
  const c = chapterOf(currentStep(me!, getUi().company).index)
  return (
    <div className="chapter-card" onClick={() => setShown(null)} title="Click to close">
      <div className="kicker">Chapter {c.n}</div>
      <div className="ctitle">{c.title}</div>
      <div className="csub">{c.subtitle}</div>
      <div className="csetup">{c.setup}</div>
    </div>
  )
}

/** Music and sound: mute, volume, remembered between visits. */
function Sound() {
  const [muted, setMuted] = useState(audio.settings.muted)
  const [vol, setVol] = useState(audio.settings.volume)
  const [open, setOpen] = useState(false)
  return (
    <div className={`box sound${open ? ' open' : ''}`}>
      <button
        className="x"
        title={muted ? 'Unmute' : 'Mute'}
        onClick={() => {
          setMuted(audio.toggleMute())
          setOpen(true)
        }}
      >
        {muted ? '🔇' : '🔊'}
      </button>
      {open && (
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(vol * 100)}
          aria-label="Volume"
          onChange={(e) => {
            const v = Number(e.target.value) / 100
            setVol(v)
            audio.setVolume(v)
            if (muted) setMuted(audio.toggleMute())
          }}
        />
      )}
    </div>
  )
}

function Toasts() {
  const toasts = useUi((s) => s.toasts)
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`box toast ${t.kind}`}>
          {t.text}
        </div>
      ))}
    </div>
  )
}

function Fade() {
  const fade = useUi((s) => s.fade)
  if (fade === null) return null
  return <div className={`fade${fade ? '' : ' bare'}`}>{fade}</div>
}

function Chat() {
  const chat = useUi((s) => s.chat)
  const open = useUi((s) => s.chatOpen)
  const [ch, setCh] = useState<'local' | 'global' | 'team'>('local')
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])
  useEffect(() => {
    log.current?.scrollTo(0, 1e6)
  }, [chat.length])
  const send = () => {
    if (text.trim()) net.send({ t: 'chat', ch, text })
    setText('')
    setUi({ chatOpen: false })
    input.current?.blur()
  }
  return (
    <div className="chat">
      <div className="box chat-log scroll" ref={log}>
        {chat.length === 0 && <span className="muted">Press T to chat. Everyone nearby hears local chat.</span>}
        {chat.slice(-30).map((c, i) => (
          <div key={i} className={`ch-${c.ch}`}>
            <b>{c.name}</b> {c.ch !== 'local' && <span className="muted">[{c.ch}]</span>} {c.text}
          </div>
        ))}
      </div>
      <div className="row">
        <div className="chat-tabs">
          {(['local', 'global', 'team'] as const).map((c) => (
            <button key={c} className={`chip${ch === c ? ' on' : ''}`} onClick={() => setCh(c)}>
              {c}
            </button>
          ))}
        </div>
        <input
          ref={input}
          className="field grow"
          placeholder={`Say something (${ch})…`}
          maxLength={240}
          value={text}
          onFocus={() => setUi({ chatOpen: true })}
          onBlur={() => setUi({ chatOpen: false })}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') send()
            if (e.key === 'Escape') {
              setText('')
              input.current?.blur()
            }
          }}
        />
      </div>
    </div>
  )
}

function Dialog() {
  const d = useUi((s) => s.dialog)
  const [text, setText] = useState('')
  const turnsRef = useRef<HTMLDivElement>(null)
  const portrait = useMemo(() => (d ? pixToDataUrl(paintPortrait(d.npc.look), 4) : ''), [d?.key])
  useEffect(() => {
    turnsRef.current?.scrollTo(0, 1e6)
  }, [d?.turns.length])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && game?.closeDialog()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])
  if (!d) return null
  const send = (t: string) => {
    if (!t.trim()) return
    void game?.say(t)
    setText('')
  }
  const n = d.npc
  return (
    <div className="box dialog">
      <img className="portrait" src={portrait} alt="" />
      <div className="col" style={{ minWidth: 0 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="who">
            <span className="nm">{d.known ? n.name : 'Stranger'}</span>
            <span className="small muted">{d.known ? `${n.title} · ${n.age}` : 'Ask who they are'}</span>
          </div>
          <button className="x" onClick={() => game?.closeDialog()}>
            ×
          </button>
        </div>
        {d.known && (
          <div className="meters muted">
            {d.mood && <span>Mood: {d.mood}</span>}
            {d.trust !== undefined && <span>Trust {d.trust}</span>}
            {d.interest !== undefined && <span>Interest {d.interest}</span>}
            {n.investor && <span className="tag">Investor</span>}
            {n.hire?.open && <span className="tag">Open to work</span>}
            {n.buyer?.decider && n.seniority >= 2 && <span className="tag">Decision maker</span>}
          </div>
        )}
        <div className="turns scroll" ref={turnsRef}>
          {d.turns.map((t, i) => (
            <div key={i} className={`turn ${t.who}`}>
              {t.who !== 'system' && <b className="say" style={{ color: t.color ?? '#ffe9a8' }}>{(t.name ?? d.npc.name.split(' ')[0])}: </b>}
              {t.text}
            </div>
          ))}
          {d.busy && <div className="turn muted typing">{d.known ? `${n.name.split(' ')[0]} is thinking` : 'They’re thinking'}</div>}
        </div>
        <div className="choices">
          {d.known && n.investor && (
            <button
              className="choice"
              style={{ background: '#5a3a2a' }}
              disabled={d.busy}
              onClick={async () => {
                setUi({ fade: 'Dinner at Menu: eleven courses, two bottles, one long talk…' })
                await new Promise((r) => setTimeout(r, 2200))
                const r = await net.act('dinner', { npc: d.key })
                setUi({ fade: null })
                report(r)
                const cur = getUi().dialog
                if (r.ok && cur) setUi({ dialog: { ...cur, trust: (r.data as { trust: number }).trust, turns: [...cur.turns, { who: 'system', text: 'You took them to dinner. They trust you more.' }] } })
              }}
            >
              🍷 Take them to dinner ($760)
            </button>
          )}
          {d.choices.map((c) => (
            <button key={c} className="choice" disabled={d.busy} onClick={() => send(c)}>
              {c}
            </button>
          ))}
        </div>
        <div className="row">
          <input
            className="field grow"
            placeholder="Say anything: pitch, ask, joke, negotiate…"
            value={text}
            maxLength={600}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Enter') send(text)
            }}
            autoFocus
          />
          <button className="btn" disabled={d.busy} onClick={() => send(text)}>
            Say
          </button>
        </div>
      </div>
    </div>
  )
}
