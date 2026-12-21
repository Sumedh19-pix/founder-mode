import { useState } from 'react'
import type { Thesis } from '../../shared/model'
import { buildCity } from '../../worlds/sf/city'
import { buildingById } from '../../worlds/sf/regions'
import { itemDef } from '../../worlds/sf/items'
import { unitDirectory } from '../../worlds/sf/units'
import { money, report } from '../game'
import { net } from '../net'
import { setUi, toast, useUi } from '../store'
import { game } from './GameView'
import { BossPanel, EndingPanel, StoryPanel } from './Story'

function Modal({ title, children, wide, onClose }: { title: string; children: React.ReactNode; wide?: boolean; onClose?: () => void }) {
  const close = onClose ?? (() => setUi({ panel: null }))
  return (
    <div className="modal-wrap" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`box modal${wide ? ' wide' : ''}`} onKeyDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="x" onClick={close}>
            ×
          </button>
        </div>
        <div className="col scroll" style={{ minHeight: 0 }}>
          {children}
        </div>
      </div>
    </div>
  )
}

export function Panels() {
  const panel = useUi((s) => s.panel)
  if (!panel) return null
  switch (panel.kind) {
    case 'intro':
      return <Intro />
    case 'sit':
      return (
        <Modal title={panel.title}>
          <div className="list">
            {panel.options.map((o) => (
              <button key={o.action} className={`btn${o.action === 'stand' ? ' ghost' : ''}`} onClick={() => game?.sitAction(o.action)}>
                {o.label}
              </button>
            ))}
          </div>
        </Modal>
      )
    case 'shop':
      return <Shop title={panel.title} items={panel.items} />
    case 'plan':
      return <PlanCompany />
    case 'thesis':
      return <ThesisCard />
    case 'meeting':
      return <Meeting />
    case 'transit':
      return <Transit line={panel.line} from={panel.from} />
    case 'elevator':
      return <Elevator building={panel.building} floors={panel.floors} current={panel.current} />
    case 'rideshare':
      return <Rideshare />
    case 'unit':
      return <Unit unit={panel.unit} />
    case 'pause':
      return <Pause />
    case 'story':
      return <StoryPanel focus={panel.focus} />
    case 'boss':
      return <BossPanel />
    case 'ending':
      return <EndingPanel />
    case 'gameover':
      return (
        <Modal title="Game over" onClose={() => {}}>
          <p>{panel.reason}</p>
          <p className="muted">Your company stays on the leaderboard forever. Start a new founder to try again.</p>
          <button
            className="btn"
            onClick={() => {
              net.forget()
              net.send({ t: 'leave' })
              setUi({ screen: 'title', panel: null, me: null, company: null })
            }}
          >
            Back to the title screen
          </button>
        </Modal>
      )
    default:
      return null
  }
}

function Pause() {
  return (
    <Modal title="Paused">
      <div className="list">
        <button className="btn" onClick={() => void game?.saveGame()}>
          Save
        </button>
        <button className="btn ghost" onClick={() => setUi({ panel: null })}>
          Resume
        </button>
      </div>
      <button className="btn ghost" onClick={() => setUi({ panel: { kind: 'story' } })}>
        Story and choices
      </button>
      <div className="small muted">Autosave is always on. Save writes it now, so you know it is kept.</div>
    </Modal>
  )
}

function Intro() {
  return (
    <Modal title="Welcome to San Francisco">
      <p>You are seventeen. You just landed at SFO with a bag, $12,000, and no company. If you play as Sumedh, Yedhu or Atharv, the other two walk with you from here. If you made your own character, you travel alone.</p>
      <p className="small" style={{ marginTop: -4 }}>
        Chapter one, <b>Touchdown</b>: grab your bags, say hi, buy something cheap, meet the person by the departure board, then get the BART into the city.
      </p>
      <ul className="small" style={{ lineHeight: 1.6, margin: 0, paddingLeft: 18 }}>
        <li>
          <b>Move</b> with WASD or the arrow keys (Shift to run), or click where you want to go.
        </li>
        <li>
          <b>E</b> is for the world: doors, seats, beds, pickups, and other people like Rhea or shop staff.
        </li>
        <li>
          Playing as a founder: your two friends walk with you. Press <b>1</b> or <b>2</b> to talk to one, by name. E never talks to them. A custom character walks alone.
        </li>
        <li>
          <b>N</b> opens or hides the side map. It shows the area and numbered mission markers. Click a marker to point the yellow arrow there.
        </li>
        <li>
          Building is a short coding mini-game: a few seconds per round. A clean round gives more progress.
        </li>
        <li>
          <b>P</b> opens your phone: goals, your company, offers, Waymore, Zillo, DoorDosh, the map.
        </li>
        <li>
          <b>T</b> chats with real players nearby. Everyone you see with a name tag is a real founder.
        </li>
        <li>Eat, sleep and don’t run out of money. Build, launch, sell, raise, hire, and ring the IPO bell.</li>
      </ul>
      <p className="small muted">Your current mission is at the top left. The yellow arrow shows the way. The game saves often: look for “Saved” under the clock.</p>
      <button className="btn" onClick={() => setUi({ panel: null })}>
        Let’s go
      </button>
    </Modal>
  )
}

function Shop({ title, items }: { title: string; items: string[] }) {
  const me = useUi((s) => s.me)
  const [busy, setBusy] = useState(false)
  const buy = async (id: string) => {
    setBusy(true)
    report(await net.act('buy', { item: id }))
    setBusy(false)
  }
  return (
    <Modal title={title}>
      <div className="small muted">You have {money(me?.cash ?? 0)}.</div>
      <div className="list">
        {items.map((id) => {
          const d = itemDef(id)
          if (!d) return null
          return (
            <div key={id} className="item">
              <div className="name">
                <div>{d.name}</div>
                {d.note && <div className="small muted">{d.note}</div>}
                {(d.energy || d.fullness || d.mood) && (
                  <div className="small muted">
                    {d.energy ? `Energy ${d.energy > 0 ? '+' : ''}${d.energy} ` : ''}
                    {d.fullness ? `Food +${d.fullness} ` : ''}
                    {d.mood ? `Mood ${d.mood > 0 ? '+' : ''}${d.mood}` : ''}
                  </div>
                )}
              </div>
              <span className="price">{money(d.price)}</span>
              <button className="btn" disabled={busy} onClick={() => buy(id)}>
                Buy
              </button>
            </div>
          )
        })}
      </div>
    </Modal>
  )
}

function PlanCompany() {
  const [name, setName] = useState('')
  const [oneLiner, setOneLiner] = useState('')
  const [idea, setIdea] = useState('')
  const [busy, setBusy] = useState(false)
  const [join, setJoin] = useState('')
  const go = async () => {
    setBusy(true)
    const r = await net.act('company_create', { name, oneLiner, idea })
    setBusy(false)
    if (!r.ok) return report(r)
    setUi({ panel: { kind: 'thesis' } })
  }
  return (
    <Modal title="Plan your company" wide>
      <p className="small muted">Write it like you’d explain it to a sharp friend. The judge reads it and decides what kind of company it is, who buys it, how hard it is and how long the first version takes. Consumer apps need marketing; enterprise needs selling door to door; weird markets (fishing, law, logistics) are welcome.</p>
      <input className="field" placeholder="Company name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      <input className="field" placeholder="One-liner: “Stripe for dog walkers”" maxLength={140} value={oneLiner} onChange={(e) => setOneLiner(e.target.value)} />
      <textarea className="field" placeholder="The plan: who has the problem, what you build, how you make money, why now." maxLength={2000} value={idea} onChange={(e) => setIdea(e.target.value)} rows={6} />
      <div className="row">
        <button className="btn" disabled={busy || name.length < 2 || oneLiner.length < 8 || idea.length < 20} onClick={go}>
          {busy ? 'The judge is reading…' : 'Found it'}
        </button>
        <span className="small muted">One company per character.</span>
      </div>
      <hr style={{ border: 0, borderTop: '2px solid var(--line)', width: '100%' }} />
      <div className="small muted">Or join a friend’s company as a cofounder with their invite code:</div>
      <div className="row">
        <input className="field" placeholder="INVITE" maxLength={8} value={join} onChange={(e) => setJoin(e.target.value.toUpperCase())} style={{ width: 140 }} />
        <button
          className="btn ghost"
          disabled={join.length < 6}
          onClick={async () => {
            const r = await net.act('company_join', { code: join })
            report(r)
            if (r.ok) setUi({ panel: null })
          }}
        >
          Join as cofounder
        </button>
      </div>
    </Modal>
  )
}

export function ThesisView({ t }: { t: Thesis }) {
  return (
    <div className="col small">
      <div className="kpis">
        <div className="kpi">
          <b>{t.score}/100</b>
          <span>Idea score</span>
        </div>
        <div className="kpi">
          <b>{t.difficulty}/10</b>
          <span>Difficulty</span>
        </div>
        <div className="kpi">
          <b>{t.buildDays} days</b>
          <span>To a first version</span>
        </div>
        <div className="kpi">
          <b>{money(t.price)}/mo</b>
          <span>Price per {t.customer === 'consumer' || t.customer === 'developer' ? 'user' : 'customer'}</span>
        </div>
      </div>
      <div>
        <span className="tag">{t.category}</span> <span className="tag">sells to {t.customer}</span> <span className="tag">{t.motion}-led</span>
      </div>
      <div>
        <b>Who to find:</b> {t.idealCustomer}
      </div>
      <div>
        <b>Opening line:</b> “{t.pitchHook}”
      </div>
      <div className="muted">“{t.critique}”</div>
      <div>
        <b>Strengths:</b> {t.strengths.join(' · ')}
      </div>
      <div>
        <b>Risks:</b> {t.risks.join(' · ')}
      </div>
      <div>
        <b>Skills that matter:</b> {t.skills.join(', ')}
      </div>
    </div>
  )
}

function ThesisCard() {
  const co = useUi((s) => s.company)
  if (!co) return null
  return (
    <Modal title={`${co.name} is born`} wide>
      <div className="muted">{co.oneLiner}</div>
      <ThesisView t={co.thesis} />
      <p className="small">Next: make it official (incorporate), then build the first version. Invite friends as cofounders with code <b style={{ color: 'var(--gold)' }}>{co.inviteCode}</b>.</p>
      <button className="btn" onClick={() => setUi({ panel: null })}>
        Get to work
      </button>
    </Modal>
  )
}

function Meeting() {
  const [focus, setFocus] = useState('product')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ headline: string; summary: string; reactions: string[]; score: number } | null>(null)
  return (
    <Modal title="Planning meeting" wide>
      <p className="small muted">Set the focus for the next few days and write the plan. A good plan, grounded in your real numbers, boosts the team’s output in that area.</p>
      <div className="chips">
        {['product', 'sales', 'marketing', 'fundraising', 'hiring'].map((f) => (
          <span key={f} className={`chip${focus === f ? ' on' : ''}`} onClick={() => setFocus(f)}>
            {f}
          </span>
        ))}
      </div>
      <textarea className="field" rows={5} maxLength={1500} placeholder="Priorities, owners, what success looks like by Friday…" value={text} onChange={(e) => setText(e.target.value)} />
      <button
        className="btn"
        disabled={busy || text.length < 15}
        onClick={async () => {
          setBusy(true)
          const r = await net.act('plan', { focus, text })
          setBusy(false)
          if (!r.ok) return report(r)
          setResult(r.data as typeof result)
        }}
      >
        {busy ? 'Meeting…' : 'Hold the meeting'}
      </button>
      {result && (
        <div className="paper" style={{ padding: 10 }}>
          <b>
            {result.headline} ({result.score}/100)
          </b>
          <p className="small">{result.summary}</p>
          {result.reactions.map((r, i) => (
            <div key={i} className="small">
              “{r}”
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}

const BART = [
  ['sfo', 'SFO Airport'],
  ['balboa', 'Balboa Park'],
  ['glenpark', 'Glen Park'],
  ['24th', '24th St Mission'],
  ['16th', '16th St Mission'],
  ['civic', 'Civic Center'],
  ['powell', 'Powell St'],
  ['montgomery', 'Montgomery St'],
  ['embarcadero', 'Embarcadero'],
] as const

function Transit({ line, from }: { line: 'bart' | 'caltrain' | 'ferry'; from: string }) {
  const stops = line === 'bart' ? BART : line === 'caltrain' ? ([['caltrain', '4th & King (SF)'], ['22nd', '22nd St (SF)'], ['paloalto', 'Palo Alto: Stanfurd, Sand Hill Rd'], ['mountainview', 'Mountain View: Gargle']] as const) : ([['ferry', 'Ferry Building'], ['pier33', 'Pier 33'], ['alcatraz_dock', 'Alcatraz ($45 tour)']] as const)
  return (
    <Modal title={line === 'bart' ? 'BART' : line === 'caltrain' ? 'Caltrain' : 'Ferry'}>
      <div className="small muted">{line === 'bart' ? 'Tap your Clipper card. Fares go up with distance; SFO costs extra.' : 'Pick your stop.'}</div>
      <div className="list">
        {stops
          .filter(([id]) => id !== from)
          .map(([id, name]) => (
            <button key={id} className="btn ghost" onClick={() => void game?.travel(line, from, id)}>
              {name}
            </button>
          ))}
      </div>
    </Modal>
  )
}

function Elevator({ building, floors, current }: { building: string; floors: number; current: number }) {
  const b = buildingById(building)
  const units = [...unitDirectory().values()].filter((u) => u.building === building)
  const n = Math.max(1, floors)
  return (
    <Modal title={`${b?.name ?? 'Elevator'} · directory`}>
      <div className="list">
        {Array.from({ length: n }, (_, f) => n - 1 - f).map((f) => {
          const here = units.filter((u) => u.floor === f && f > 0)
          const label = f === 0 ? 'Lobby' : b?.company ? `${b.company.name} · floor ${f + 1}` : here.length ? here.map((u) => (u.npc ? u.occupant : u.label)).join(', ') : `Floor ${f + 1}`
          return (
            <button key={f} className={`btn${f === current ? ' ghost' : ''}`} disabled={f === current} onClick={() => game?.goFloor(f)} style={{ textAlign: 'left' }}>
              {f + 1} · <span className="small">{label}</span>
            </button>
          )
        })}
      </div>
    </Modal>
  )
}

function Rideshare() {
  const go = async (label: string, x: number, y: number) => {
    const r = await net.act('fare', { mode: 'rideshare' })
    if (!r.ok) return report(r)
    setUi({ panel: null, fade: 'Waymore heading north on the 101…' })
    await new Promise((res) => setTimeout(res, 2600))
    setUi({ fade: null })
    game?.enter('sf', x * 32 + 16, y * 32 + 20)
    toast(`Dropped off at ${label}. $68. The fog is in.`, 'info')
  }
  const city = buildCity()
  const spot = (id: string) => city.stations.find((s) => s.id === id)?.exit ?? city.spawn
  return (
    <Modal title="Waymore to the city · $68">
      <div className="small muted">Or take BART for about $11 from the back of the terminal.</div>
      <div className="list">
        {[
          ['Union Square (Powell St)', 'powell'],
          ['The Mission (16th St)', '16th'],
          ['Financial District (Montgomery)', 'montgomery'],
          ['Embarcadero', 'embarcadero'],
        ].map(([label, id]) => {
          const s = spot(id!)
          return (
            <button key={id} className="btn ghost" onClick={() => void go(label!, s.x, s.y)}>
              {label}
            </button>
          )
        })}
      </div>
    </Modal>
  )
}

function Unit({ unit }: { unit: string }) {
  const info = unitDirectory().get(unit)
  const st = game?.units.get(unit)
  const me = useUi((s) => s.me)
  const co = useUi((s) => s.company)
  if (!info) return null
  const b = buildingById(info.building)
  const office = info.kind === 'office'
  const mine = st?.tenant && (st.tenant.id === me?.id || (st.tenant.companyId && st.tenant.companyId === co?.id))
  return (
    <Modal title={`${info.label} · ${b?.name ?? ''}`}>
      <div className="kpis">
        <div className="kpi">
          <b>{money(info.rent)}/mo</b>
          <span>Rent</span>
        </div>
        <div className="kpi">
          <b>{info.capacity}</b>
          <span>{office ? 'Desks' : info.kind === 'room' ? 'Bed (shared house)' : 'Beds'}</span>
        </div>
      </div>
      <div className="small muted">
        {b?.district} · {info.size.replace('_', ' ')}
        {office ? ' office suite' : ''}. Move-in: {money(info.rent * 2)} (first month and deposit), {office ? 'paid by the company' : 'from your savings'}.
      </div>
      {st?.tenant ? (
        <div>{mine ? 'This is yours.' : `Rented by ${st.tenant.company ?? st.tenant.name}.`}</div>
      ) : (
        <button
          className="btn"
          onClick={async () => {
            const r = await net.act('lease', { unit })
            report(r)
            if (r.ok) setUi({ panel: null })
          }}
        >
          Sign the lease
        </button>
      )}
      {mine && (
        <div className="row">
          <button className="btn" onClick={() => setUi({ panel: null, phone: 'decorate' })}>
            Decorate
          </button>
          <button
            className="btn red"
            onClick={async () => {
              if (!confirm('Move out? You lose the deposit and the furniture.')) return
              report(await net.act('unlease', { unit }))
              setUi({ panel: null })
            }}
          >
            Move out
          </button>
        </div>
      )}
    </Modal>
  )
}
