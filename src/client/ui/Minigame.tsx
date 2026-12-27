// The coding mini-game: a few seconds of work at the keyboard, then a short timelapse.
// Five small kinds, picked at random. A clean round gives full progress; mistakes give less.
import { useEffect, useMemo, useState } from 'react'
import { game } from './GameView'
import { useUi } from '../store'

const KINDS = ['wires', 'code', 'modules', 'simon', 'timing'] as const

function shuffle<T>(a: T[]): T[] {
  const out = [...a]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

function scoreFor(mistakes: number): number {
  return Math.max(0.15, 1 - mistakes * 0.25)
}

export function Minigame() {
  const mg = useUi((s) => s.minigame)
  if (!mg) return null
  const kind = KINDS[mg.kind % KINDS.length]!
  return (
    <div className="minigame-wrap">
      <div className="box minigame">
        <div className="mg-head">
          <b>Build v{mg.version}</b>
          <span className="small muted">Finish this round to code</span>
          <button className="x" title="Stop (Esc)" onClick={() => game?.cancelMinigame()}>
            ×
          </button>
        </div>
        <div className="mg-progress">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="small">
              Progress: {Math.round((mg.progress / Math.max(0.01, mg.needed)) * 100)}%
            </span>
            <span className="small muted">
              {Math.floor(mg.progress)} / {mg.needed} dev-days
            </span>
          </div>
          <div className="bar">
            <i style={{ width: `${Math.max(0, Math.min(100, (mg.progress / Math.max(0.01, mg.needed)) * 100))}%`, background: '#5fd28a' }} />
          </div>
          <div className="small muted">A clean round adds the most progress. The bar updates after this round.</div>
        </div>
        <Board key={`${mg.version}-${mg.kind}`} kind={kind} />
      </div>
    </div>
  )
}

function Board({ kind }: { kind: (typeof KINDS)[number] }) {
  const [mistakes, setMistakes] = useState(0)
  const [done, setDone] = useState(false)
  const finish = (extra = 0) => {
    if (done) return
    setDone(true)
    setTimeout(() => void game?.submitMinigame(scoreFor(mistakes + extra)), 450)
  }
  if (kind === 'wires') return <Wires onMiss={() => setMistakes((m) => m + 1)} onDone={finish} done={done} />
  if (kind === 'code') return <CodeLine onMiss={() => setMistakes((m) => m + 1)} onDone={finish} done={done} />
  if (kind === 'modules') return <Modules onMiss={() => setMistakes((m) => m + 1)} onDone={finish} done={done} />
  if (kind === 'simon') return <Simon onMiss={() => setMistakes((m) => m + 1)} onDone={finish} done={done} />
  return <Timing onDone={finish} done={done} />
}

function Wires({ onMiss, onDone, done }: { onMiss: () => void; onDone: () => void; done: boolean }) {
  const pairs = useMemo(() => shuffle(['auth', 'db', 'api']), [])
  const right = useMemo(() => shuffle(pairs), [pairs])
  const [left, setLeft] = useState<string | null>(null)
  const [matched, setMatched] = useState<string[]>([])
  useEffect(() => {
    if (matched.length === pairs.length) onDone()
  }, [matched.length, pairs.length, onDone])
  const pickRight = (id: string) => {
    if (!left || matched.includes(id)) return
    if (left === id) setMatched((m) => [...m, id])
    else onMiss()
    setLeft(null)
  }
  return (
    <div className={done ? 'mg-body ok' : 'mg-body'}>
      <div className="small muted">Connect each wire to its pair.</div>
      <div className="mg-wires">
        <div className="col">
          {pairs.map((p) => (
            <button key={p} className={`btn ghost${left === p ? ' on' : ''}${matched.includes(p) ? ' good' : ''}`} disabled={matched.includes(p)} onClick={() => setLeft(p)}>
              {p}
            </button>
          ))}
        </div>
        <div className="col">
          {right.map((p) => (
            <button key={p} className={`btn ghost${matched.includes(p) ? ' good' : ''}`} disabled={matched.includes(p)} onClick={() => pickRight(p)}>
              {p}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function CodeLine({ onMiss, onDone, done }: { onMiss: () => void; onDone: () => void; done: boolean }) {
  const target = useMemo(() => shuffle(['fn', 'build', '(', 'v1', ')', '{ }']), [])
  const buttons = useMemo(() => shuffle(target), [target])
  const [typed, setTyped] = useState<string[]>([])
  useEffect(() => {
    if (typed.length === target.length) onDone()
  }, [typed.length, target.length, onDone])
  const click = (t: string) => {
    if (t === target[typed.length]) setTyped((x) => [...x, t])
    else onMiss()
  }
  return (
    <div className={done ? 'mg-body ok' : 'mg-body'}>
      <div className="small muted">Tap the tokens in order.</div>
      <div className="mg-code">{target.join(' ')}</div>
      <div className="chips">
        {buttons.map((t, i) => (
          <button key={i} className="chip" onClick={() => click(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="small">Typed: {typed.join(' ') || '…'}</div>
    </div>
  )
}

function Modules({ onMiss, onDone, done }: { onMiss: () => void; onDone: () => void; done: boolean }) {
  const mods = useMemo(() => shuffle(['ui', 'ui', 'api', 'api', 'tests', 'tests']), [])
  const [open, setOpen] = useState<number[]>([])
  const [matched, setMatched] = useState<number[]>([])
  useEffect(() => {
    if (matched.length === mods.length) onDone()
  }, [matched.length, mods.length, onDone])
  const pick = (i: number) => {
    if (matched.includes(i) || open.includes(i) || open.length >= 2) return
    const next = [...open, i]
    if (next.length < 2) return setOpen(next)
    if (mods[next[0]!] === mods[next[1]!]) setMatched((m) => [...m, next[0]!, next[1]!])
    else onMiss()
    setOpen([])
  }
  return (
    <div className={done ? 'mg-body ok' : 'mg-body'}>
      <div className="small muted">Match the same modules.</div>
      <div className="mg-grid">
        {mods.map((m, i) => {
          const show = matched.includes(i) || open.includes(i)
          return (
            <button key={i} className={`btn ghost${show ? '' : ' hidden'}${matched.includes(i) ? ' good' : ''}`} onClick={() => pick(i)}>
              {show ? m : '?'}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Simon({ onMiss, onDone, done }: { onMiss: () => void; onDone: () => void; done: boolean }) {
  const seq = useMemo(() => Array.from({ length: 3 }, () => Math.floor(Math.random() * 4)), [])
  const [lit, setLit] = useState<number | null>(null)
  const [pos, setPos] = useState(0)
  const [show, setShow] = useState(true)
  useEffect(() => {
    let i = 0
    const t = setInterval(() => {
      if (i >= seq.length) {
        clearInterval(t)
        setLit(null)
        setShow(false)
        return
      }
      setLit(seq[i]!)
      setTimeout(() => setLit(null), 360)
      i++
    }, 600)
    return () => clearInterval(t)
  }, [seq])
  useEffect(() => {
    if (pos >= seq.length) onDone()
  }, [pos, seq.length, onDone])
  const tap = (i: number) => {
    if (show) return
    if (seq[pos] === i) setPos((p) => p + 1)
    else onMiss()
  }
  return (
    <div className={done ? 'mg-body ok' : 'mg-body'}>
      <div className="small muted">{show ? 'Watch the lights…' : 'Tap the same lights in order.'}</div>
      <div className="mg-pads">
        {[0, 1, 2, 3].map((i) => (
          <button key={i} className={`mg-pad p${i}${lit === i ? ' on' : ''}`} onClick={() => tap(i)} />
        ))}
      </div>
    </div>
  )
}

function Timing({ onDone, done }: { onDone: (extra?: number) => void; done: boolean }) {
  const [x, setX] = useState(0)
  const [hit, setHit] = useState<number | null>(null)
  useEffect(() => {
    if (hit !== null) return
    let raf = 0
    let dir = 1
    const step = () => {
      setX((v) => {
        let n = v + dir * 2.2
        if (n > 100) {
          n = 100
          dir = -1
        }
        if (n < 0) {
          n = 0
          dir = 1
        }
        return n
      })
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [hit])
  const stop = () => {
    if (hit !== null) return
    const d = Math.abs(x - 50)
    setHit(d)
    const miss = d < 14 ? 0 : d < 28 ? 0.5 : 1
    onDone(miss)
  }
  return (
    <div className={done ? 'mg-body ok' : 'mg-body'}>
      <div className="small muted">Stop the marker in the green zone.</div>
      <div className="mg-track" onClick={stop}>
        <i className="mg-zone" />
        <b style={{ left: `${x}%` }} />
      </div>
      <button className="btn" disabled={hit !== null} onClick={stop}>
        {hit === null ? 'Ship it' : hit < 14 ? 'Clean!' : 'Sloppy.'}
      </button>
    </div>
  )
}
