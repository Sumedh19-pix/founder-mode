import { useEffect, useMemo, useRef, useState } from 'react'
import { pixToCanvas } from '../../engine/art/canvas'
import { Pix } from '../../engine/art/pix'
import { TILE } from '../../engine/types'
import { worldTime } from '../../shared/clock'
import { levelOf, SKILLS } from '../../shared/model'
import { buildCity, type City } from '../../worlds/sf/city'
import { buildingById } from '../../worlds/sf/regions'
import { cityPois, nearestPois } from '../../worlds/sf/minimap'
import { candidatesAt, investorsAt } from '../../worlds/sf/opportunities'
import { evaluateHire, evaluateInvest } from '../../worlds/sf/spots'
import { eventsOn } from '../../worlds/sf/events'
import { AMAZIN_CATALOG, DELIVERY_MENU, itemDef } from '../../worlds/sf/items'
import { allObjectKinds } from '../../worlds/sf/objects'
import { burnOf, ipoGaps, runwayMonths, valuationOf } from '../../worlds/sf/sim'
import { currentStep, STORY } from '../../worlds/sf/story'
import { GIGS, LOW_CASH, LOW_CASH_HINT, QUICK_LOAN } from '../../worlds/sf/gigs'
import { audio } from '../audio'
import { phoneAlerts, type PhoneAlert } from '../notifications'
import { money, report } from '../game'
import { net } from '../net'
import { setUi, toast, useUi } from '../store'
import { game } from './GameView'
import { ThesisView } from './Panels'

const APPS: { id: string; name: string; icon: string; bg: string }[] = [
  { id: 'alerts', name: 'Alerts', icon: '!', bg: '#ffb35a' },
  { id: 'goals', name: 'Goals', icon: '★', bg: '#ffd34a' },
  { id: 'company', name: 'Company', icon: '▲', bg: '#5fd28a' },
  { id: 'offers', name: 'Offers', icon: '$', bg: '#7ee0a0' },
  { id: 'hire', name: 'Hire', icon: '☺', bg: '#ff6ec7' },
  { id: 'raise', name: 'Raise', icon: '$', bg: '#4be3ff' },
  { id: 'contacts', name: 'Contacts', icon: '☺', bg: '#8ecbff' },
  { id: 'map', name: 'Map', icon: '⌖', bg: '#7aa6d6' },
  { id: 'waymore', name: 'Waymore', icon: '◉', bg: '#e8eef2' },
  { id: 'zillo', name: 'Zillo', icon: '⌂', bg: '#3e6fb0' },
  { id: 'doordosh', name: 'DoorDosh', icon: '♨', bg: '#ff6b5a' },
  { id: 'amazin', name: 'Amazin', icon: '▣', bg: '#f2a63a' },
  { id: 'launch', name: 'Launch', icon: '⇪', bg: '#d47aa0' },
  { id: 'ads', name: 'Ads', icon: '✦', bg: '#b87adf' },
  { id: 'y', name: 'Y', icon: 'Y', bg: '#1f2228' },
  { id: 'calendar', name: 'Events', icon: '▦', bg: '#e8c4c4' },
  { id: 'news', name: 'TechScrunch', icon: '▤', bg: '#5fb072' },
  { id: 'board', name: 'Leaders', icon: '♛', bg: '#c49a3a' },
  { id: 'gigs', name: 'Gigs', icon: '✎', bg: '#e0a84f' },
  { id: 'bank', name: 'Bank', icon: '¤', bg: '#2f6b5e' },
  { id: 'legal', name: 'Legal', icon: '§', bg: '#8a6448' },
  { id: 'atlas', name: 'Atlas', icon: '⚑', bg: '#6b4b8a' },
  { id: 'decorate', name: 'Decorate', icon: '✿', bg: '#c8e0c8' },
  { id: 'settings', name: 'Settings', icon: '⚙', bg: '#8a8f99' },
]

export function Phone() {
  const app = useUi((s) => s.phone)
  const clock = useUi((s) => s.clock)
  const me = useUi((s) => s.me)
  useEffect(() => {
    if (!app) return
    // The phone hides the city map overlay while it is open.
    setUi({ mapOpen: false })
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setUi({ phone: app === 'home' ? null : 'home' })
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [app])
  if (!app || !me) return null
  const meta = APPS.find((a) => a.id === app)
  return (
    <div className="phone" onKeyDown={(e) => e.stopPropagation()}>
      <div className="phone-bar">
        <span>{clock}</span>
        <span>
          {meta ? (
            <button className="x small" style={{ fontSize: 13 }} onClick={() => setUi({ phone: 'home' })}>
              ‹ Apps
            </button>
          ) : (
            'FogNet 5G'
          )}
        </span>
        <button className="x" style={{ fontSize: 16 }} onClick={() => setUi({ phone: null })}>
          ×
        </button>
      </div>
      <div className="phone-screen">
        {meta && <h3>{meta.name}</h3>}
        <AppBody app={app} />
      </div>
    </div>
  )
}

function AppBody({ app }: { app: string }) {
  switch (app) {
    case 'home':
      return <Home />
    case 'alerts':
      return <Alerts />
    case 'goals':
      return <Goals />
    case 'company':
      return <CompanyApp />
    case 'offers':
      return <Offers />
    case 'hire':
      return <HireApp />
    case 'raise':
      return <RaiseApp />
    case 'contacts':
      return <Contacts />
    case 'map':
      return <MapApp />
    case 'waymore':
      return <Waymore />
    case 'zillo':
      return <Zillo />
    case 'doordosh':
      return <Buy items={[...DELIVERY_MENU]} note="Delivered wherever you are. $9 delivery fee." />
    case 'amazin':
      return <Buy items={[...AMAZIN_CATALOG]} note="Prime-ish delivery. Clothes and gear go to your inventory." />
    case 'launch':
      return <Launch />
    case 'ads':
      return <Ads />
    case 'y':
      return <Social />
    case 'calendar':
      return <Calendar />
    case 'news':
      return <News />
    case 'board':
      return <Board />
    case 'gigs':
      return <Gigs />
    case 'bank':
      return <Bank />
    case 'legal':
      return <Legal />
    case 'atlas':
      return <Atlas />
    case 'decorate':
      return <Decorate />
    case 'settings':
      return <Settings />
    default:
      return null
  }
}

function useAlerts(): PhoneAlert[] {
  const me = useUi((s) => s.me)
  const co = useUi((s) => s.company)
  const clock = useUi((s) => s.clock)
  const mm = useUi((s) => s.minimap)
  const target = mm?.target ?? null
  if (!me) return []
  return phoneAlerts({ me, co, clock, target, pois: mm?.pois, px: mm?.px, py: mm?.py })
}

function Alerts() {
  const alerts = useAlerts()
  return (
    <div className="col">
      {alerts.length === 0 ? (
        <div className="muted small">No alerts right now. Notifications appear here when something needs your attention.</div>
      ) : (
        alerts.map((a) => (
          <div key={a.id} className={`alert-item ${a.tone}`}>
            <b>
              {a.icon} {a.title}
            </b>
            <span className="small muted">{a.body}</span>
          </div>
        ))
      )}
    </div>
  )
}

function Home() {
  const me = useUi((s) => s.me)!
  const alerts = useAlerts()
  return (
    <>
      {alerts.length > 0 && (
        <button className="alert-preview" onClick={() => setUi({ phone: 'alerts' })} title="Open alerts">
          <b>
            {alerts[0]!.icon} {alerts[0]!.title}
          </b>
          <span className="small muted">{alerts[0]!.body}</span>
        </button>
      )}
      <div className="apps">
        {APPS.map((a) => (
          <button key={a.id} className="app" onClick={() => setUi({ phone: a.id })}>
            <span className="ic" style={{ background: a.bg, color: a.bg === '#1f2228' ? '#fff' : '#1c1a2b' }}>
              {a.icon}
            </span>
            {a.name}
            {a.id === 'offers' && me.offers.length > 0 && <span className="badge">{me.offers.length}</span>}
            {a.id === 'alerts' && alerts.length > 0 && <span className="badge">{alerts.length}</span>}
          </button>
        ))}
      </div>
    </>
  )
}

function Goals() {
  const me = useUi((s) => s.me)!
  const co = useUi((s) => s.company)
  const { index } = currentStep(me, co)
  return (
    <div className="col">
      {STORY.map((s, i) => (
        <div key={i} className="item" style={{ opacity: i > index ? 0.45 : 1 }}>
          <span>{i < index ? '✓' : i === index ? '▶' : '·'}</span>
          <div className="name">
            <div>{s.title}</div>
            {i === index && <div className="small muted">{s.hint}</div>}
          </div>
        </div>
      ))}
      <h3>Your skills</h3>
      <div className="kpis">
        {SKILLS.map((k) => (
          <div key={k} className="kpi">
            <b>Lv {levelOf(me.xp[k])}</b>
            <span>{k}</span>
          </div>
        ))}
      </div>
      <div className="small muted">Skills grow by doing: coding builds engineering, pitching builds sales and fundraising, reading builds a bit of everything.</div>
    </div>
  )
}

function Spark({ values, color }: { values: number[]; color: string }) {
  const url = useMemo(() => {
    const w = 120
    const h = 30
    const p = new Pix(w, h)
    const max = Math.max(1, ...values)
    const min = Math.min(0, ...values)
    values.slice(-w).forEach((v, i, arr) => {
      const x = Math.round((i / Math.max(1, arr.length - 1)) * (w - 1))
      const y = h - 1 - Math.round(((v - min) / (max - min || 1)) * (h - 2))
      p.rect(x, y, 2, h - y, 0x40ffffff & 0xffffffff)
      p.rect(x, y, 2, 2, parseInt(color.slice(5, 7) + color.slice(3, 5) + color.slice(1, 3), 16) | 0xff000000)
    })
    const c = pixToCanvas(p)
    if (c instanceof HTMLCanvasElement) return c.toDataURL()
    const tmp = document.createElement('canvas')
    tmp.width = w
    tmp.height = h
    tmp.getContext('2d')!.drawImage(c as CanvasImageSource, 0, 0)
    return tmp.toDataURL()
  }, [values, color])
  return <img src={url} className="spark" alt="" />
}

function CompanyApp() {
  const co = useUi((s) => s.company)
  const me = useUi((s) => s.me)!
  const [tab, setTab] = useState('overview')
  if (!co) return <div className="muted">No company yet. Sit at a coffee shop table and plan one, or join a friend’s with their invite code.</div>
  const burn = burnOf(co)
  const runway = runwayMonths(co)
  const v = valuationOf(co)
  return (
    <div className="col">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <b style={{ fontSize: 18 }}>{co.name}</b>
          <div className="small muted">{co.oneLiner}</div>
        </div>
        <span className="tag">{co.stage}</span>
      </div>
      <div className="chips">
        {['overview', 'team', 'product', 'rivals', 'idea', 'log'].map((t) => (
          <span key={t} className={`chip${tab === t ? ' on' : ''}`} onClick={() => setTab(t)}>
            {t}
          </span>
        ))}
      </div>
      {tab === 'overview' && (
        <>
          <div className="kpis">
            <div className="kpi">
              <b>{money(co.cash)}</b>
              <span>Cash in bank</span>
            </div>
            <div className="kpi">
              <b>{money(burn.total)}/mo</b>
              <span>Burn</span>
            </div>
            <div className="kpi">
              <b>{money(co.mrr)}</b>
              <span>Monthly revenue</span>
            </div>
            <div className="kpi">
              <b>{runway === Infinity ? '∞' : `${runway.toFixed(1)} mo`}</b>
              <span>Runway</span>
            </div>
            <div className="kpi">
              <b>{co.users.toLocaleString()}</b>
              <span>Users ({co.paying} paying)</span>
            </div>
            <div className="kpi">
              <b>{co.customers}</b>
              <span>Business customers</span>
            </div>
            <div className="kpi">
              <b>{money(v)}</b>
              <span>Valuation</span>
            </div>
            <div className="kpi">
              <b>{co.founderPct.toFixed(1)}%</b>
              <span>Founders own</span>
            </div>
            <div className="kpi">
              <b>{money(co.raised)}</b>
              <span>Raised</span>
            </div>
            <div className="kpi">
              <b>{Math.round(co.morale)} / {Math.round(co.hype)}</b>
              <span>Morale / hype</span>
            </div>
          </div>
          {co.history.length > 1 && (
            <>
              <div className="small muted">Cash</div>
              <Spark values={co.history.map((h) => h.cash)} color="#5fd28a" />
              <div className="small muted">Revenue</div>
              <Spark values={co.history.map((h) => h.mrr)} color="#ffd34a" />
            </>
          )}
          <div className="small muted">
            Burn: salaries {money(burn.salaries)}, rent {money(burn.rent)}, cloud {money(burn.cloud)}, tools {money(burn.tools)}
            {burn.debt ? `, loan ${money(burn.debt)}` : ''}.
          </div>
          <div className="small">
            Invite cofounders with code <b style={{ color: 'var(--gold)' }}>{co.inviteCode}</b> (founders: {co.founderNames.join(', ')}).
          </div>
          <SalaryEditor salary={me.salary} />
          {co.rounds.length > 0 && (
            <div className="col small">
              <b>Rounds</b>
              {co.rounds.map((r, i) => (
                <div key={i}>
                  {r.name}: {money(r.amount)} at {money(r.postMoney)} post · {r.investors.join(', ')}
                </div>
              ))}
            </div>
          )}
          {co.mrr > 0 && (
            <div className="small muted">
              IPO checklist: {ipoGaps(co).length ? ipoGaps(co).join(', ') : 'ready! Visit the Longterm Exchange in FiDi.'}
            </div>
          )}
        </>
      )}
      {tab === 'team' && (
        <div className="list">
          <div className="small muted">
            {co.employees.length} employees · {co.seats} desks {co.office ? '' : '(no office: everyone works remote, slower)'}
          </div>
          {co.employees.map((e) => (
            <div key={e.key} className="item">
              <div className="name">
                <div>
                  {e.name} <span className="small muted">· {e.title}</span>
                </div>
                <div className="small muted">
                  {money(e.salary)}/yr · {e.equity}% · morale {e.morale} · perf {e.performance.toFixed(2)}
                </div>
                <div className="small muted">
                  Shipped {e.contribution.eng.toFixed(1)} dev-days, sales {e.contribution.sales.toFixed(1)}, marketing {e.contribution.marketing.toFixed(1)}
                </div>
              </div>
              <div className="col" style={{ gap: 4 }}>
                <button className="btn ghost small" onClick={async () => report(await net.act('raise_pay', { key: e.key, pct: 10 }))}>
                  +10%
                </button>
                <button
                  className="btn red small"
                  onClick={async () => {
                    if (confirm(`Fire ${e.name}? One month of severance.`)) report(await net.act('fire', { key: e.key }))
                  }}
                >
                  Fire
                </button>
              </div>
            </div>
          ))}
          {co.employees.length === 0 && <div className="small muted">Nobody yet. Ask people you meet: “Want to join us?”</div>}
        </div>
      )}
      {tab === 'product' && (
        <div className="col small">
          <div className="kpis">
            <div className="kpi">
              <b>v{co.product.version}</b>
              <span>{co.product.launched ? 'Launched' : 'Not launched'}</span>
            </div>
            <div className="kpi">
              <b>{Math.round(co.product.quality)}/100</b>
              <span>Quality</span>
            </div>
          </div>
          <div>
            Next version: {Math.round((co.product.progress / Math.max(0.01, co.product.needed)) * 100)}% of {co.product.needed} dev-days.
          </div>
          <div className="muted">Each version raises quality, which lifts conversion and cuts churn. Engineers build while you’re away from the desk; you build faster with a better laptop, coffee and a good spot.</div>
        </div>
      )}
      {tab === 'rivals' && (
        <div className="list">
          {co.competitors.length === 0 && <div className="small muted">No rivals yet. They show up once you launch and get noticed.</div>}
          {co.competitors.map((r) => (
            <div key={r.name} className="item">
              <div className="name">
                <div>{r.name}</div>
                <div className="small muted">
                  {r.blurb} · {Math.round(r.share * 100)}% of your market · {money(r.cash)} in the bank
                </div>
              </div>
              <div className="col" style={{ gap: 4 }}>
                <button className="btn red small" onClick={async () => report(await net.act('sue', { rival: r.name, claim: prompt('What are you suing them for?') ?? 'unfair competition' }))}>
                  Sue ($15K)
                </button>
                <button className="btn ghost small" onClick={async () => report(await net.act('acquire', { rival: r.name }))}>
                  Acquire
                </button>
              </div>
            </div>
          ))}
          {co.lawsuits.map((l) => (
            <div key={l.id} className="small">
              ⚖ {l.plaintiff} v. {l.defendant}: {l.claim} ({money(l.damages)}) · {l.status}
              {l.status === 'filed' ? ` · hearing day ${l.hearing} at the Hall of Justice` : ''}
            </div>
          ))}
        </div>
      )}
      {tab === 'idea' && <ThesisView t={co.thesis} />}
      {tab === 'log' && (
        <div className="col small">
          {co.log
            .filter((l) => !l.text.startsWith('DEBT:'))
            .slice(-40)
            .reverse()
            .map((l, i) => (
              <div key={i}>
                <span className="muted">Day {l.day}:</span> {l.text}
              </div>
            ))}
        </div>
      )}
    </div>
  )
}

function SalaryEditor({ salary }: { salary: number }) {
  const [v, setV] = useState(String(salary))
  return (
    <div className="row small">
      <span>Your salary</span>
      <input className="field" style={{ width: 110 }} value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} />
      <button className="btn ghost" onClick={async () => report(await net.act('salary', { amount: Number(v) }))}>
        Set
      </button>
    </div>
  )
}

function HireApp() {
  const me = useUi((s) => s.me)!
  const co = useUi((s) => s.company)
  const mm = useUi((s) => s.minimap)
  const city = game?.regionHere() ?? buildCity()
  const ctx = game?.ctx ?? { unit: () => undefined, day: worldTime(net.now()).day }
  const bias = game?.bias ?? { owner: me.id, industries: co?.thesis.industries ?? [] }
  const pois = mm?.pois ?? cityPois(city, { homeBuilding: null })
  const px = mm?.px ?? Math.floor(city.spawn.x)
  const py = mm?.py ?? Math.floor(city.spawn.y)
  const spots = nearestPois(pois, px, py, 'hire', 6)
  if (!co) return <div className="muted small">Plan a company first, then come back. Hiring needs a company and a budget.</div>
  if (spots.length === 0) return <div className="muted small">No hiring spots on this map. Open the full map (N) for pink HIRE dots.</div>
  return (
    <div className="col">
      <div className="small muted">Nearest hiring spots first. Each spot has 3 candidates today. Tap Go to walk there.</div>
      {spots.map(({ poi }) => {
        const b = city.byId.get(poi.id)
        if (!b) return null
        const cands = candidatesAt(b, ctx, bias)
        return (
          <div key={poi.id} className="paper col" style={{ gap: 6 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div>
                <b>{b.name}</b>
                <span className="tag" style={{ marginLeft: 6 }}>
                  {b.district}
                </span>
                <div className="small muted">
                  {poi.x}, {poi.y} · {poi.name}
                </div>
              </div>
              <button className="btn ghost small" onClick={() => goTo(`b:${b.id}:0`, b.door?.x ?? b.x, b.door?.y ?? b.y, b.name)}>
                Go
              </button>
            </div>
            {cands.length === 0 ? (
              <div className="small muted">No candidates here today. Try another pink HIRE spot.</div>
            ) : (
              cands.slice(0, 3).map((n) => {
                const ev = evaluateHire(n, me, co)
                return (
                  <div key={n.key} className="item" style={{ alignItems: 'flex-start' }}>
                    <div className="name" style={{ minWidth: 0 }}>
                      <div>
                        <b>{n.name}</b> <span className="small muted">{n.title}</span>
                      </div>
                      <div className="small" style={{ color: 'var(--gold)' }}>
                        {n.hire ? `${money(n.hire.salary)}/yr as ${n.hire.as}` : 'Not looking for work'}
                      </div>
                      {ev.requirements.map((r) => (
                        <div key={r.key} className="small" style={{ color: r.ok ? 'var(--good)' : 'var(--bad)' }}>
                          {r.ok ? '✓' : '✗'} {r.line}
                          {!r.ok && r.fix ? ` Fix: ${r.fix}` : ''}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )
      })}
    </div>
  )
}

function RaiseApp() {
  const me = useUi((s) => s.me)!
  const co = useUi((s) => s.company)
  const mm = useUi((s) => s.minimap)
  const city = game?.regionHere() ?? buildCity()
  const ctx = game?.ctx ?? { unit: () => undefined, day: worldTime(net.now()).day }
  const bias = game?.bias ?? { owner: me.id, industries: co?.thesis.industries ?? [] }
  const pois = mm?.pois ?? cityPois(city, { homeBuilding: null })
  const px = mm?.px ?? Math.floor(city.spawn.x)
  const py = mm?.py ?? Math.floor(city.spawn.y)
  const spots = nearestPois(pois, px, py, 'investor', 6)
  if (!co) return <div className="muted small">Plan a company first, then come back. Fundraising needs a company.</div>
  if (spots.length === 0) return <div className="muted small">No investor spots on this map. Open the full map (N) for cyan INVESTOR dots, or take Caltrain to Sand Hill Road.</div>
  return (
    <div className="col">
      <div className="small muted">Nearest investor spots first. Each spot has investors available today. Tap Go to walk there.</div>
      {spots.map(({ poi }) => {
        const b = city.byId.get(poi.id)
        if (!b) return null
        const invs = investorsAt(b, ctx, bias)
        return (
          <div key={poi.id} className="paper col" style={{ gap: 6 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div>
                <b>{b.name}</b>
                <span className="tag" style={{ marginLeft: 6 }}>
                  {b.district}
                </span>
              </div>
              <button className="btn ghost small" onClick={() => goTo(`b:${b.id}:0`, b.door?.x ?? b.x, b.door?.y ?? b.y, b.name)}>
                Go
              </button>
            </div>
            {invs.length === 0 ? (
              <div className="small muted">No investor here today. Try another cyan INVESTOR spot.</div>
            ) : (
              invs.slice(0, 4).map((n) => {
                const ev = evaluateInvest(n, me, co)
                return (
                  <div key={n.key} className="item" style={{ alignItems: 'flex-start' }}>
                    <div className="name" style={{ minWidth: 0 }}>
                      <div>
                        <b>{n.name}</b> <span className="small muted">{n.title}</span>
                      </div>
                      <div className="small" style={{ color: 'var(--gold)' }}>
                        {n.investor ? `${money(n.investor.check[0])}–${money(n.investor.check[1])} · ${n.investor.style}` : 'Not an investor'}
                      </div>
                      {ev.requirements.map((r) => (
                        <div key={r.key} className="small" style={{ color: r.ok ? 'var(--good)' : 'var(--bad)' }}>
                          {r.ok ? '✓' : '✗'} {r.line}
                          {!r.ok && r.fix ? ` Fix: ${r.fix}` : ''}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        )
      })}
    </div>
  )
}

function Offers() {
  const me = useUi((s) => s.me)!
  if (!me.offers.length) return <div className="muted small">No offers. Talk to people: investors, customers and hires make offers when they’re convinced.</div>
  const label = (k: string, amount: number, terms: number) =>
    k === 'invest' ? `Invests ${money(amount)} at ${money(terms)} post-money` : k === 'buy' ? `Buys for ${money(amount)}/month` : k === 'hire' ? `Joins for ${money(amount)}/yr + ${terms}% equity` : k === 'loan' ? `Lends ${money(amount)} at ${terms}%` : money(amount)
  return (
    <div className="list">
      {me.offers.map((o) => (
        <div key={o.id} className="item">
          <div className="name">
            <div>{o.from.name}</div>
            <div className="small muted">{o.from.role}</div>
            <div className="small" style={{ color: 'var(--gold)' }}>
              {label(o.kind, o.amount, o.terms)}
            </div>
            {o.kind === 'invest' && <div className="small muted">Dilution: {((o.amount / o.terms) * 100).toFixed(1)}%</div>}
          </div>
          <div className="col" style={{ gap: 4 }}>
            <button className="btn green small" onClick={async () => report(await net.act('offer', { id: o.id, answer: 'accept' }))}>
              Accept
            </button>
            <button className="btn ghost small" onClick={async () => report(await net.act('offer', { id: o.id, answer: 'decline' }))}>
              Decline
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

function Contacts() {
  const me = useUi((s) => s.me)!
  const [desc, setDesc] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div className="col">
      <div className="small">
        <b>LinkedOut Premium</b>: describe anyone you want to meet and the city finds them ($30).
      </div>
      <div className="row">
        <input className="field" placeholder="e.g. a VP of procurement at a shipping company" value={desc} onChange={(e) => setDesc(e.target.value)} />
        <button
          className="btn"
          disabled={busy || desc.length < 6}
          onClick={async () => {
            setBusy(true)
            const r = await net.act('find_person', { desc })
            setBusy(false)
            report(r)
            if (r.ok) setDesc('')
          }}
        >
          Find
        </button>
      </div>
      {me.scouting.length > 0 && (
        <div className="list">
          {me.scouting.map((s) => (
            <div key={s.key} className="item small">
              <div className="name">
                <div>{s.desc.split('|')[0]}</div>
                <div className="muted">{s.map === 'sf' ? 'Outdoors' : buildingById(s.map.split(':')[1]!)?.name}</div>
              </div>
              <button className="btn ghost small" onClick={() => goTo(s.map, s.x, s.y, s.desc.split('|')[0]!)}>
                Waymore
              </button>
            </div>
          ))}
        </div>
      )}
      <h3>People you’ve met ({me.contacts.length})</h3>
      <div className="list">
        {me.contacts
          .slice()
          .reverse()
          .map((c) => (
            <div key={c.key} className="item small">
              <div className="name">
                <div>{c.name}</div>
                <div className="muted">
                  {c.role} · met at {c.where}
                </div>
              </div>
            </div>
          ))}
      </div>
    </div>
  )
}

/** Sends the player to a place: by Waymore if it's in the city. */
function goTo(map: string, x: number, y: number, label: string): void {
  const here = game?.regionHere()?.id
  if (map === 'sf' || map === 'peninsula') {
    if (map !== here) return toast(`That’s in ${map === 'sf' ? 'the city' : 'the Peninsula'}: take Caltrain, or a $95 Waymore from the Waymore app.`, 'info')
    void game?.waymore(Math.floor(x / TILE), Math.floor(y / TILE), label)
    return
  }
  const b = buildingById(map.split(':')[1]!)
  if (!b?.door) return
  if (b.map !== here) return toast(`${b.name} is in ${b.map === 'sf' ? 'the city' : 'the Peninsula'}: take Caltrain, or a $95 Waymore from the Waymore app.`, 'info')
  void game?.waymore(b.door.x, b.door.y + 1, label)
}

const overviews = new Map<string, string>()
function cityOverview(city: City): string {
  const hit = overviews.get(city.id)
  if (hit) return hit
  const g = city.ground
  const p = new Pix(city.w, city.h)
  for (let y = 0; y < city.h; y++) for (let x = 0; x < city.w; x++) p.data[y * city.w + x] = g.colorAt(x * TILE + 16, y * TILE + 16)
  for (const b of city.buildings) p.rect(b.x, b.y, b.w, b.d, b.landmark ? 0xff4a5ae0 : 0xff6a6e84)
  const c = pixToCanvas(p)
  const tmp = document.createElement('canvas')
  tmp.width = city.w
  tmp.height = city.h
  tmp.getContext('2d')!.drawImage(c as CanvasImageSource, 0, 0)
  const url = tmp.toDataURL()
  overviews.set(city.id, url)
  return url
}

function MapApp() {
  const ref = useRef<HTMLCanvasElement>(null)
  const me = useUi((s) => s.me)!
  const co = useUi((s) => s.company)
  const board = useUi((s) => s.board)
  const [pick, setPick] = useState<{ x: number; y: number } | null>(null)
  useEffect(() => {
    const c = ref.current
    if (!c || !game) return
    const city = game.regionHere() ?? buildCity()
    c.width = city.w * 2
    c.height = city.h * 2
    const ctx = c.getContext('2d')!
    const img = new Image()
    img.onload = () => {
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img, 0, 0, c.width, c.height)
      const dot = (x: number, y: number, color: string, r = 4) => {
        ctx.fillStyle = '#1c1a2b'
        ctx.fillRect(x * 2 - r - 1, y * 2 - r - 1, r * 2 + 2, r * 2 + 2)
        ctx.fillStyle = color
        ctx.fillRect(x * 2 - r, y * 2 - r, r * 2, r * 2)
      }
      for (const s of city.stations) if (s.line === 'bart') dot(s.x, s.y, '#3e9fdf', 3)
      const day = worldTime(net.now()).day
      if (city.id === 'sf')
        for (const e of eventsOn(city, day)) {
          const b = city.byId.get(e.building)
          if (b) dot(b.x, b.y, '#d47aa0', 4)
        }
      for (const s of city.stations) if (s.line === 'caltrain') dot(s.x, s.y, '#e6c26a', 4)
      for (const row of board.slice(0, 10)) {
        if (!row.office) continue
        const b = city.byId.get(row.office.split(':')[1]!)
        if (b) dot(b.x, b.y, '#c49a3a', 4)
      }
      const unitB = (id: string | null) => (id ? city.byId.get(id.split(':')[1]!) : undefined)
      const home = unitB(me.home)
      if (home) dot(home.x, home.y, '#5fd28a', 5)
      const office = unitB(co?.office ?? null)
      if (office) dot(office.x, office.y, '#ffffff', 5)
      const t = game!.target
      if (t && game!.map.outdoor) dot(t.x / TILE, t.y / TILE, '#ffd34a', 5)
      const pos = game!.worldPos()
      dot(pos.x, pos.y, '#ff5a5a', 5)
      if (pick) dot(pick.x, pick.y, '#ffffff', 3)
    }
    img.src = cityOverview(city)
  }, [me, co, board, pick])
  return (
    <div className="col">
      <canvas
        ref={ref}
        className="mapview"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const city = game?.regionHere() ?? buildCity()
          setPick({ x: Math.floor(((e.clientX - r.left) / r.width) * city.w), y: Math.floor(((e.clientY - r.top) / r.height) * city.h) })
        }}
      />
      <div className="small muted">
        <span style={{ color: '#ff5a5a' }}>■</span> you <span style={{ color: '#ffd34a' }}>■</span> goal <span style={{ color: '#5fd28a' }}>■</span> home <span style={{ color: '#fff' }}>■</span> office <span style={{ color: '#3e9fdf' }}>■</span> BART <span style={{ color: '#d47aa0' }}>■</span> events <span style={{ color: '#c49a3a' }}>■</span> top companies
      </div>
      {pick && (
        <button className="btn" onClick={() => void game?.waymore(pick.x, pick.y, 'your pin')}>
          Waymore to the pin
        </button>
      )}
    </div>
  )
}

const PLACES_TO_GO: [string, string][] = [
  ['Why Combinator (Dogpatch)', 'why_combinator'],
  ['Ferry Building', 'ferry_building'],
  ['City Hall', 'city_hall'],
  ['Hall of Justice', 'hall_of_justice'],
  ['Moscone Center', 'moscone'],
  ['Sellforce Tower', 'sellforce_tower'],
  ['Longterm Exchange (FiDi)', 'ltse'],
  ['Coit Tower', 'coit_tower'],
  ['Mission Bay Hospital', 'hospital'],
  ['4th & King Caltrain', 'caltrain'],
  ['Pier 39', 'pier39'],
  ['Cliff House', 'cliff_house'],
]
const SPOTS: [string, number, number][] = [
  ['Dolores Park', 219, 256],
  ['Golden Gate Park', 110, 222],
  ['Ocean Beach', 18, 240],
  ['Golden Gate Bridge', 98, 70],
  ['Twin Peaks', 168, 275],
  ['Crissy Field', 140, 92],
  ['Lombard St', 240, 106],
  ['Alamo Square', 201, 197],
]

const PENINSULA_PLACES: [string, string][] = [
  ['Redwood Capital (Sand Hill Rd)', 'sh_redwoodcapital'],
  ['a17z (Sand Hill Rd)', 'sh_a17z'],
  ['Kleiner Perks (Sand Hill Rd)', 'sh_kleinerperks'],
  ['The Rosebud (VC bar)', 'rosebud'],
  ['Stanfurd Main Quad', 'stanfurd_quad'],
  ['Stanfurd Computer Science', 'stanfurd_cs'],
  ['Stanfurd GSB', 'stanfurd_gsb'],
  ['Cuppa Café (University Ave)', 'cuppa'],
  ['Gargle HQ (Mountain View)', 'hq_gargle'],
  ['Facespace HQ (Menlo Park)', 'hq_facespace'],
  ['Palo Alto Caltrain', 'caltrain_pa'],
]

function Waymore() {
  const me = useUi((s) => s.me)!
  const co = useUi((s) => s.company)
  const city = game?.regionHere() ?? buildCity()
  const b = (unit: string | null) => (unit ? city.byId.get(unit.split(':')[1]!) : undefined)
  const go = (label: string, x: number, y: number) => void game?.waymore(x, y, label)
  const home = b(me.home)
  const office = b(co?.office ?? null)
  const intercity = async (to: 'sf' | 'peninsula') => {
    const r = await net.act('fare', { mode: 'intercity' })
    if (!r.ok) return report(r)
    setUi({ phone: null, fade: to === 'peninsula' ? 'Waymore south on the 280, past the fog line…' : 'Waymore north on the 101, into the fog…' })
    await new Promise((res) => setTimeout(res, 2600))
    setUi({ fade: null })
    const dest = to === 'peninsula' ? { x: 98, y: 50 } : { x: 268, y: 170 }
    game?.enter(to, dest.x * TILE + 16, dest.y * TILE + 20)
    toast(to === 'peninsula' ? 'Dropped off on University Ave, Palo Alto. $95.' : 'Dropped off at Union Square. $95.', 'info')
  }
  if (city.id === 'peninsula')
    return (
      <div className="col">
        <div className="small muted">The Peninsula: venture firms on Sand Hill Road, Stanfurd, Gargle. $6 + about 9¢ a block.</div>
        <div className="list">
          <button className="btn" onClick={() => void intercity('sf')}>
            Back to San Francisco · $95
          </button>
          {PENINSULA_PLACES.map(([label, id]) => {
            const x = city.byId.get(id)
            if (!x?.door) return null
            return (
              <button key={id} className="btn ghost" onClick={() => go(label, x.door!.x, x.door!.y + 1)}>
                {label}
              </button>
            )
          })}
        </div>
      </div>
    )
  return (
    <div className="col">
      <div className="small muted">$6 + about 9¢ a block. No driver, no small talk. Pickup at the curb.</div>
      <div className="list">
        <button className="btn" onClick={() => void intercity('peninsula')}>
          To the Peninsula (Sand Hill Rd, Stanfurd) · $95
        </button>
        {home?.door && (
          <button className="btn" onClick={() => go('home', home.door!.x, home.door!.y + 1)}>
            Home · {home.name}
          </button>
        )}
        {office?.door && (
          <button className="btn" onClick={() => go('the office', office.door!.x, office.door!.y + 1)}>
            Office · {office.name}
          </button>
        )}
        {game?.target && (
          <button className="btn green" onClick={() => go(game!.target!.label, Math.floor(game!.target!.x / TILE), Math.floor(game!.target!.y / TILE) + 1)}>
            Your goal · {game.target.label}
          </button>
        )}
        {PLACES_TO_GO.map(([label, id]) => {
          const x = city.byId.get(id)
          if (!x?.door) return null
          return (
            <button key={id} className="btn ghost" onClick={() => go(label, x.door!.x, x.door!.y + 1)}>
              {label}
            </button>
          )
        })}
        {SPOTS.map(([label, x, y]) => (
          <button key={label} className="btn ghost" onClick={() => go(label, x, y)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

interface Listing {
  id: string
  label: string
  building: string
  buildingId: string
  district: string
  rent: number
  size: string
  capacity: number
  dist: number
  x: number
  y: number
}

function Zillo() {
  const [kind, setKind] = useState<'home' | 'office'>('home')
  const [rows, setRows] = useState<Listing[] | null>(null)
  useEffect(() => {
    setRows(null)
    void net.act('listings', { kind }).then((r) => setRows(r.ok ? (r.data as Listing[]) : []))
  }, [kind])
  return (
    <div className="col">
      <div className="chips">
        <span className={`chip${kind === 'home' ? ' on' : ''}`} onClick={() => setKind('home')}>
          Homes
        </span>
        <span className={`chip${kind === 'office' ? ' on' : ''}`} onClick={() => setKind('office')}>
          Offices
        </span>
      </div>
      <div className="small muted">{kind === 'home' ? 'Rooms in hacker houses are cheapest. Rent is billed daily from your savings.' : 'Leased by your company. More desks, more people, faster everything.'} Nearest first.</div>
      {!rows && <div className="muted">Loading listings…</div>}
      <div className="list">
        {rows?.map((u) => (
          <div key={u.id} className="item small">
            <div className="name">
              <div>
                {u.building} · {u.label}
              </div>
              <div className="muted">
                {u.district} · {u.size.replace('_', ' ')} · {u.capacity} {kind === 'home' ? 'beds' : 'desks'}
              </div>
            </div>
            <span className="price">{money(u.rent)}</span>
            <button className="btn ghost small" onClick={() => void game?.waymore(u.x, u.y + 1, u.building)}>
              Go
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

function Buy({ items, note }: { items: string[]; note: string }) {
  const me = useUi((s) => s.me)!
  return (
    <div className="col">
      <div className="small muted">
        {note} You have {money(me.cash)}.
      </div>
      <div className="list">
        {items.map((id) => {
          const d = itemDef(id)
          if (!d) return null
          return (
            <div key={id} className="item small">
              <div className="name">
                <div>{d.name}</div>
                {d.note && <div className="muted">{d.note}</div>}
              </div>
              <span className="price">{money(d.price + (d.kind === 'food' || d.kind === 'drink' ? 9 : 0))}</span>
              <button className="btn small" onClick={async () => report(await net.act('buy', { item: id, via: 'phone' }))}>
                Buy
              </button>
            </div>
          )
        })}
      </div>
      {me.items.length > 0 && (
        <>
          <h3>Your stuff</h3>
          <div className="list">
            {me.items.map((it) => {
              const d = itemDef(it.id)
              return (
                <div key={it.id} className="item small">
                  <div className="name">
                    {d?.name ?? it.id} {it.qty > 1 && `×${it.qty}`} {me.wearing.includes(it.id) && <span className="tag">wearing</span>}
                  </div>
                  <button className="btn ghost small" onClick={async () => report(await net.act('use', { item: it.id }))}>
                    {d?.kind === 'wear' ? (me.wearing.includes(it.id) ? 'Take off' : 'Wear') : 'Use'}
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

function Launch() {
  const co = useUi((s) => s.company)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<{ headline: string; summary: string; reactions: string[]; score: number; burst: number } | null>(null)
  if (!co) return <div className="muted small">No company yet.</div>
  if (co.product.launched && !res) return <div className="small muted">Launched on day {co.product.launchDay}. Use Ads and Y to keep the momentum, and ship new versions.</div>
  return (
    <div className="col">
      <div className="small muted">Post to Product Hunted and Hacker Gnus. The crowd judges it: be specific about who it’s for and what it does. {co.product.version < 1 ? `Your first version is ${Math.round((co.product.progress / co.product.needed) * 100)}% built: finish it first.` : ''}</div>
      <textarea className="field" rows={6} maxLength={1500} placeholder={`Show HN: ${co.name} – ${co.oneLiner}`} value={text} onChange={(e) => setText(e.target.value)} />
      <button
        className="btn"
        disabled={busy || text.length < 20 || co.product.version < 1}
        onClick={async () => {
          setBusy(true)
          const r = await net.act('launch', { text })
          setBusy(false)
          if (!r.ok) return report(r)
          setRes(r.data as typeof res)
        }}
      >
        {busy ? 'Posting…' : 'Launch'}
      </button>
      {res && <Judged {...res} extra={`+${res.burst} users`} />}
    </div>
  )
}

function Judged({ headline, summary, reactions, score, extra }: { headline: string; summary: string; reactions: string[]; score: number; extra?: string }) {
  return (
    <div className="paper" style={{ padding: 10 }}>
      <b>
        {headline} · {score}/100 {extra && `· ${extra}`}
      </b>
      <p className="small" style={{ margin: '6px 0' }}>
        {summary}
      </p>
      {reactions.map((r, i) => (
        <div key={i} className="small">
          💬 {r}
        </div>
      ))}
    </div>
  )
}

function Ads() {
  const co = useUi((s) => s.company)
  const [channel, setChannel] = useState('campaign_social')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<{ headline: string; summary: string; reactions: string[]; score: number } | null>(null)
  if (!co) return <div className="muted small">No company yet.</div>
  return (
    <div className="col">
      <div className="small muted">Paid from {co.name}’s account ({money(co.cash)}). The message matters: a good one goes further.</div>
      <div className="list">
        {['campaign_social', 'campaign_influencer', 'campaign_pr', 'campaign_billboard'].map((id) => {
          const d = itemDef(id)!
          return (
            <label key={id} className="item small" style={{ cursor: 'pointer' }}>
              <input type="radio" checked={channel === id} onChange={() => setChannel(id)} />
              <div className="name">
                <div>{d.name}</div>
                <div className="muted">{d.note}</div>
              </div>
              <span className="price">{money(d.price)}</span>
            </label>
          )
        })}
      </div>
      <textarea className="field" rows={3} maxLength={600} placeholder={channel === 'campaign_billboard' ? 'SIX WORDS FOR THE 101' : 'Your ad copy'} value={text} onChange={(e) => setText(e.target.value)} />
      <button
        className="btn"
        disabled={busy || text.length < 8}
        onClick={async () => {
          setBusy(true)
          const r = await net.act('campaign', { channel, text })
          setBusy(false)
          if (!r.ok) return report(r)
          setRes(r.data as typeof res)
        }}
      >
        {busy ? 'Running…' : 'Run the campaign'}
      </button>
      {res && <Judged {...res} />}
    </div>
  )
}

function Social() {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<{ headline: string; summary: string; reactions: string[]; score: number } | null>(null)
  const co = useUi((s) => s.company)
  return (
    <div className="col">
      <div className="small muted">Post on Y. Good posts build hype; dunking on a rival by name can take their share (or start a fight). Don’t lie about numbers.</div>
      <textarea className="field" rows={3} maxLength={280} placeholder={co ? `${co.name} just shipped…` : 'just moved to SF, building something new'} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row">
        <span className="small muted">{280 - text.length}</span>
        <button
          className="btn"
          disabled={busy || text.length < 3}
          onClick={async () => {
            setBusy(true)
            const r = await net.act('post', { text })
            setBusy(false)
            if (!r.ok) return report(r)
            setRes(r.data as typeof res)
            setText('')
          }}
        >
          Post
        </button>
      </div>
      {res && <Judged {...res} />}
    </div>
  )
}

function Calendar() {
  const city = buildCity()
  const t = worldTime(net.now())
  const days = [t.day, t.day + 1]
  return (
    <div className="col">
      {days.map((d) => (
        <div key={d} className="col">
          <b>{d === t.day ? 'Today' : 'Tomorrow'}</b>
          {eventsOn(city, d).map((e) => {
            const b = city.byId.get(e.building)
            const live = d === t.day && t.hour >= e.start && t.hour < e.end
            return (
              <div key={e.id} className="item small">
                <div className="name">
                  <div>
                    {e.name} {live && <span className="tag" style={{ background: '#d47aa0', color: '#1c1a2b' }}>live</span>}
                  </div>
                  <div className="muted">
                    {e.where} · {fmt(e.start)}–{fmt(e.end)}
                  </div>
                  <div className="muted">{e.blurb}</div>
                </div>
                {b?.door && d === t.day && game?.regionHere()?.id === 'sf' && (
                  <button className="btn ghost small" onClick={() => void game?.waymore(b.door!.x, b.door!.y + 1, e.name)}>
                    Go
                  </button>
                )}
              </div>
            )
          })}
        </div>
      ))}
      <div className="small muted">Run club: Marina Green, every morning. Free, and the investors there are suspiciously fit.</div>
    </div>
  )
}

const fmt = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h % 24 < 12 ? 'am' : 'pm'}`

function News() {
  const news = useUi((s) => s.news)
  return (
    <div className="col">
      {news.length === 0 && <div className="muted small">Quiet day in tech. Make some news.</div>}
      {news
        .slice()
        .reverse()
        .map((n, i) => (
          <div key={i} className="news-item">
            <span className="muted small">Day {n.day} · </span>
            {n.text}
          </div>
        ))}
    </div>
  )
}

function Board() {
  const rows = useUi((s) => s.board)
  return (
    <div className="col">
      <div className="small muted">The most valuable companies ever started in this world. Their offices show on the map.</div>
      <div className="list">
        {rows.map((r, i) => (
          <div key={r.id} className="item small">
            <b style={{ width: 22 }}>{i + 1}</b>
            <div className="name">
              <div>
                {r.name} <span className="tag">{r.stage}</span>
              </div>
              <div className="muted">
                {r.founders.join(', ')} · {r.employees} people · MRR {money(r.mrr)}
                {r.office ? ` · ${buildingById(r.office.split(':')[1]!)?.name ?? ''}` : ''}
              </div>
            </div>
            <span className="price">{money(r.valuation)}</span>
          </div>
        ))}
        {rows.length === 0 && <div className="muted">Nobody yet. Be first.</div>}
      </div>
    </div>
  )
}

function Bank() {
  const me = useUi((s) => s.me)!
  return (
    <div className="col small">
      <div className="kpis">
        <div className="kpi">
          <b>{money(me.cash)}</b>
          <span>Savings</span>
        </div>
        <div className="kpi">
          <b>{money(me.salary)}</b>
          <span>Salary / yr</span>
        </div>
      </div>
      <div className="muted">Rent is billed daily from your savings. If savings stay negative for three days and your company can’t pay you, you lose: back to Ohio.</div>
      {me.jail && (
        <div className="paper" style={{ padding: 8 }}>
          <b>In custody: {me.jail.charge}</b>
          <div>Bail: {money(me.jail.bail)}</div>
          <button className="btn" onClick={async () => report(await net.act('bail'))}>
            Pay bail
          </button>
        </div>
      )}
      <div className="paper col" style={{ padding: 8 }}>
        <b>Quick loan</b>
        <div className="muted">
          {money(QUICK_LOAN.amount)} now. Costs {Math.abs(QUICK_LOAN.reputation)} reputation and a favour. One per game day.
        </div>
        <button className="btn ghost" onClick={async () => report(await net.act('quick_loan'))}>
          Quick loan: +{money(QUICK_LOAN.amount)}
        </button>
      </div>
      <FundCompany />
      <div className="muted">Need more? Visit a bank branch for a small business loan or venture debt, or raise from investors.</div>
    </div>
  )
}

function Gigs() {
  const me = useUi((s) => s.me)!
  const [busy, setBusy] = useState<string | null>(null)
  const work = async (id: string) => {
    setBusy(id)
    const r = await net.act('gig', { job: id })
    setBusy(null)
    report(r)
  }
  return (
    <div className="col small">
      <div className="muted">
        Small jobs that pay a little, take game time and cost energy. Your personal cash: {money(me.cash)}.
      </div>
      {me.cash < LOW_CASH && <div className="paper" style={{ padding: 8 }}>{LOW_CASH_HINT}</div>}
      <div className="list">
        {GIGS.map((g) => (
          <div key={g.id} className="paper col" style={{ padding: 8 }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <b>{g.name}</b>
              <span style={{ color: 'var(--gold)' }}>+{money(g.pay)}</span>
            </div>
            <div className="muted">{g.blurb}</div>
            <div className="row small muted" style={{ alignItems: 'center' }}>
              <span>{g.hours}h game time</span>
              <span>Energy {g.energy}</span>
              <button className="btn small" disabled={busy !== null} onClick={() => void work(g.id)}>
                {busy === g.id ? 'Working…' : 'Work'}
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="muted">Short on cash right away? Open Bank for a quick loan: {money(QUICK_LOAN.amount)}, paid for with reputation and a favour.</div>
    </div>
  )
}

function FundCompany() {
  const co = useUi((s) => s.company)
  const [v, setV] = useState('1000')
  if (!co) return null
  return (
    <div className="row">
      <span>Put savings into {co.name}</span>
      <input className="field" style={{ width: 100 }} value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} />
      <button className="btn ghost" onClick={async () => report(await net.act('fund', { amount: Number(v) }))}>
        Move
      </button>
    </div>
  )
}

function Legal() {
  const me = useUi((s) => s.me)!
  const co = useUi((s) => s.company)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const day = worldTime(net.now()).day
  const hearing = me.jail?.court || co?.lawsuits.some((l) => l.status === 'filed' && l.hearing <= day)
  return (
    <div className="col small">
      {co?.lawsuits.map((l) => (
        <div key={l.id}>
          ⚖ {l.plaintiff} v. {l.defendant}: {l.claim} · {l.status} {l.status === 'filed' && `(hearing day ${l.hearing}, today is ${day})`}
        </div>
      ))}
      {hearing ? (
        <>
          <div>You have a hearing. Go to the Hall of Justice (850 Bryant) and make your argument to the judge.</div>
          <textarea className="field" rows={5} placeholder="Your honor…" value={text} onChange={(e) => setText(e.target.value)} />
          <button
            className="btn"
            disabled={busy || text.length < 20}
            onClick={async () => {
              setBusy(true)
              report(await net.act('court', { text }))
              setBusy(false)
            }}
          >
            Present your case
          </button>
        </>
      ) : (
        <div className="muted">No hearings. Sue a rival from Company → rivals. Lying to investors to close a round raises your fraud risk; the SEC notices eventually.</div>
      )}
      {co && <div className="muted">Fraud risk: {Math.round(co.fraud)}/100</div>}
      {co && <SueCompany own={co.id} />}
    </div>
  )
}

function SueCompany({ own }: { own: string }) {
  const board = useUi((s) => s.board)
  const [target, setTarget] = useState('')
  const [claim, setClaim] = useState('')
  const others = board.filter((r) => r.id !== own && r.stage !== 'dead')
  if (!others.length) return null
  return (
    <div className="col">
      <b>Sue another founder’s company ($15K)</b>
      <select className="field" value={target} onChange={(e) => setTarget(e.target.value)}>
        <option value="">Choose a company…</option>
        {others.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name} ({r.founders.join(', ')})
          </option>
        ))}
      </select>
      <input className="field" placeholder="For what? (they copied our product…)" value={claim} maxLength={200} onChange={(e) => setClaim(e.target.value)} />
      <button className="btn red" disabled={!target || claim.length < 5} onClick={async () => report(await net.act('sue', { company: target, claim }))}>
        File the lawsuit
      </button>
      <div className="muted">Both sides argue at the Hall of Justice on the hearing day; the judge weighs both. Win up to a quarter of their cash.</div>
    </div>
  )
}

function Atlas() {
  const co = useUi((s) => s.company)
  const incorporated = co?.log.some((l) => l.text.includes('incorporated'))
  return (
    <div className="col small">
      <div>Stripr Atlas: a Delaware C-corp in one click. $500 from your savings.</div>
      {!co && <div className="muted">Plan a company first.</div>}
      {co && incorporated && <div style={{ color: 'var(--good)' }}>{co.name} is incorporated. Investors can wire money.</div>}
      {co && !incorporated && (
        <button className="btn" onClick={async () => report(await net.act('buy', { item: 'incorporate', via: 'phone' }))}>
          Incorporate {co.name}
        </button>
      )}
    </div>
  )
}

function Decorate() {
  const me = useUi((s) => s.me)!
  const co = useUi((s) => s.company)
  const [cat, setCat] = useState('bed')
  const kinds = useMemo(() => allObjectKinds().filter((k) => k.price !== undefined), [])
  const cats = [...new Set(kinds.map((k) => k.category ?? 'decor'))]
  const mapId = game?.map.id ?? ''
  const unit = game?.units.get(mapId)
  const mine = unit?.tenant && (unit.tenant.id === me.id || (unit.tenant.companyId && unit.tenant.companyId === co?.id))
  if (!mine) return <div className="small muted">Stand inside your own apartment or office to decorate it. Everything is delivered by Fjord the moment you buy it.</div>
  const place = async (kind: string) => {
    if (!game) return
    const k = kinds.find((x) => x.id === kind)!
    const [fx, fy] = facingTile()
    const wall = k.tags?.includes('wall')
    const r = await net.act('furnish', { unit: mapId, kind, x: wall ? fx : fx - Math.floor((k.foot[0] - 1) / 2), y: wall ? 1 : fy - (k.foot[1] - 1), variant: Math.floor(Math.random() * (k.variants ?? 1)) })
    report(r)
  }
  return (
    <div className="col">
      <div className="small muted">Face an empty spot (or a wall, for wall things) and buy: it appears where you’re facing. Decor lifts your mood and your team’s morale.</div>
      <div className="chips">
        {cats.map((c) => (
          <span key={c} className={`chip${c === cat ? ' on' : ''}`} onClick={() => setCat(c)}>
            {c}
          </span>
        ))}
      </div>
      <div className="list">
        {kinds
          .filter((k) => (k.category ?? 'decor') === cat)
          .map((k) => (
            <div key={k.id} className="item small">
              <div className="name">
                {k.name} <span className="muted">· comfort {k.comfort ?? 0}</span>
              </div>
              <span className="price">{money(k.price!)}</span>
              <button className="btn small" onClick={() => void place(k.id)}>
                Place
              </button>
            </div>
          ))}
      </div>
      <button
        className="btn red"
        onClick={async () => {
          const [fx, fy] = facingTile()
          const i = unit!.furniture.findIndex((f) => f.x <= fx && fy >= f.y && fx < f.x + 3 && fy < f.y + 3)
          if (i < 0) return toast('Face the thing you want to sell.', 'info')
          report(await net.act('unfurnish', { unit: mapId, index: i }))
        }}
      >
        Sell what I’m facing
      </button>
    </div>
  )
}

function facingTile(): [number, number] {
  const me = game!.me
  const tx = Math.floor(me.x / TILE)
  const ty = Math.floor(me.y / TILE)
  const d = [[0, 1], [-1, 0], [1, 0], [0, -1]][me.dir]!
  return [tx + d[0]!, ty + d[1]!]
}

function Settings() {
  const [muted, setMuted] = useState(audio.settings.muted)
  return (
    <div className="col">
      <button
        className="btn ghost"
        onClick={() => {
          audio.unlock()
          setMuted(audio.toggleMute())
        }}
      >
        {muted ? 'Music: off (click to unmute)' : 'Music: on (click to mute)'}
      </button>
      <div className="row">
        <button className="btn ghost" onClick={() => game?.zoom(-3)}>
          Zoom in
        </button>
        <button className="btn ghost" onClick={() => game?.zoom(3)}>
          Zoom out
        </button>
      </div>
      <button
        className="btn"
        onClick={() => {
          net.forget()
          net.send({ t: 'leave' })
          setUi({ screen: 'title', phone: null, me: null, company: null, dialog: null, panel: null })
        }}
      >
        Switch character
      </button>
      <div className="small muted">
        Keys: WASD/arrows move · Shift runs · E uses · P phone · M map · T chat · V your own car or bike · +/- zoom. Your characters live on this device: they come back as long as this browser keeps its storage.
      </div>
    </div>
  )
}
