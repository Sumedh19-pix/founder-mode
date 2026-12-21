// The story mode on screen: the five stat bars, the choice panel, the boss fight and the ending.
// All words and rules come from storymode.ts; this file only shows them and asks the server.
import { useState } from 'react'
import { chapterOf, currentStep, STORY } from '../../worlds/sf/story'
import { BOSSES, bossById, BOSS_HP, currentMove, decided, decisionById, ENDINGS, endingById, newStats, replyLands, STAT_LABEL, STAT_ORDER, type StoryStats } from '../../worlds/sf/storymode'
import { money, report } from '../game'
import { net } from '../net'
import { setUi, toast, useUi } from '../store'
import { game } from './GameView'

export function useStoryStats(): StoryStats {
  const me = useUi((s) => s.me)
  return me?.storyStats ?? newStats()
}

/** The five numbers, small enough for the HUD. */
export function StatsPanel() {
  const me = useUi((s) => s.me)
  const co = useUi((s) => s.company)
  if (!me) return null
  const st = me.storyStats ?? newStats()
  const cash = (co?.cash ?? 0) + me.cash
  return (
    <div className="box story-stats">
      <div className="stat-row">
        <span>Cash</span>
        <b style={{ color: cash < 0 ? 'var(--bad)' : 'var(--gold)' }}>{money(cash)}</b>
      </div>
      {STAT_ORDER.filter((k) => k !== 'team').map((k) => (
        <div key={k} className="stat-line">
          <span>{STAT_LABEL[k]}</span>
          <div className="bar">
            <i style={{ width: `${Math.max(0, Math.min(100, st[k]))}%`, background: k === 'friends' ? '#8ecbff' : k === 'quality' ? '#5fd28a' : k === 'runway' ? '#ffd34a' : '#d59bff' }} />
          </div>
          <b>{Math.round(st[k])}</b>
        </div>
      ))}
      <div className="stat-row small muted">
        <span>Team</span>
        <span>{st.team}</span>
      </div>
    </div>
  )
}

export function storyChapter(stepIndex: number) {
  return chapterOf(stepIndex)
}

/** The story panel: mission progress, and the choice for the current mission (if it has one). */
export function StoryPanel({ focus }: { focus?: string }) {
  const me = useUi((s) => s.me)
  const co = useUi((s) => s.company)
  const [busy, setBusy] = useState(false)
  if (!me) return null
  const { index, step } = currentStep(me, co)
  const chapter = chapterOf(index)
  const st = me.storyStats ?? newStats()
  const missionNo = index - chapter.from + 1
  const missionCount = chapter.to - chapter.from + 1
  const next = index < STORY.length - 1 ? STORY[index + 1] : undefined
  const id = step.decision ?? focus
  const moment = id && !decided(me.story.flags, id) ? decisionById(id) : undefined
  const boss = BOSSES.find((b) => b.chapter <= chapter.n && !me.story.flags[`boss_${b.id}`])
  const canEnd = index >= STORY.length - 2 || me.story.flags.ipo === true || me.story.flags.sold === true || me.story.flags.small === true
  const decide = async (decisionId: string, option: string) => {
    setBusy(true)
    const r = await net.act('decide', { id: decisionId, option })
    setBusy(false)
    if (!r.ok) return report(r)
    const d = r.data as { reaction?: string } | undefined
    toast('Choice made. It will be remembered.', 'good')
    if (d?.reaction) game?.reactToChoice(d.reaction)
    setUi({ panel: null })
  }
  return (
    <div className="modal-wrap" onPointerDown={(e) => e.target === e.currentTarget && setUi({ panel: null })}>
      <div className="box modal wide">
        <div className="modal-head">
          <h2>
            Chapter {chapter.n} · {chapter.title}
          </h2>
          <button className="x" onClick={() => setUi({ panel: null })}>
            ×
          </button>
        </div>
        <div className="col scroll" style={{ minHeight: 0 }}>
          <p className="small">{chapter.setup}</p>
          <div className="paper" style={{ padding: 10 }}>
            <div className="small muted">
              Mission {missionNo} of {missionCount}
            </div>
            <b>{step.title}</b>
            <div className="small muted">{step.hint}</div>
            {next && <div className="small muted">Next: {next.title}</div>}
          </div>
          <div className="story-bars">
            {STAT_ORDER.map((k) => (
              <div key={k} className="stat-line">
                <span>{STAT_LABEL[k]}</span>
                <div className="bar">
                  <i style={{ width: `${Math.max(0, Math.min(100, st[k]))}%`, background: '#ffd34a' }} />
                </div>
                <b>{Math.round(st[k])}</b>
              </div>
            ))}
          </div>
          {boss && !me.boss && (
            <button className="btn red" onClick={() => setUi({ panel: { kind: 'boss' } })}>
              Face it: {boss.name}
            </button>
          )}
          {me.boss && (
            <button className="btn red" onClick={() => setUi({ panel: { kind: 'boss' } })}>
              Return to the fight: {bossById(me.boss.id)?.name ?? 'the moment'}
            </button>
          )}
          {moment ? (
            <div className="paper" style={{ padding: 10 }}>
              <b>{moment.title}</b>
              <div className="small muted">{moment.setup}</div>
              <div className="list" style={{ marginTop: 6 }}>
                {moment.options.map((o) => (
                  <button key={o.key} className="btn ghost" disabled={busy} onClick={() => void decide(moment.id, o.key)} style={{ textAlign: 'left' }}>
                    <b>{o.label}</b>
                    {o.detail && <span className="small muted"> — {o.detail}</span>}
                  </button>
                ))}
                <button className="btn ghost small" onClick={() => setUi({ panel: null })}>
                  Not yet
                </button>
              </div>
            </div>
          ) : (
            <div className="muted small">This mission has no choice to make. Follow the hint at the top left. A choice opens only at its own place, with E.</div>
          )}
          {canEnd && (
            <button
              className="btn"
              onClick={async () => {
                const r = await net.act('ending')
                if (!r.ok) return report(r)
                game?.saveGame()
                setUi({ panel: { kind: 'ending' } })
              }}
            >
              Finish the run
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function BossPanel() {
  const me = useUi((s) => s.me)
  const co = useUi((s) => s.company)
  const [busy, setBusy] = useState(false)
  if (!me) return null
  const st = me.storyStats ?? newStats()
  const chapter = chapterOf(currentStep(me, co).index).n
  const state = me.boss
  const fight = state ? bossById(state.id) : null
  const start = async (id: string) => {
    setBusy(true)
    const r = await net.act('boss', { action: 'start', id })
    setBusy(false)
    report(r)
  }
  const reply = async (option: number) => {
    setBusy(true)
    const r = await net.act('boss', { action: 'reply', option })
    setBusy(false)
    if (!r.ok) return report(r)
    const d = r.data as { line: string; over: string | null } | undefined
    if (d?.line) toast(d.line, d.over === 'lose' ? 'bad' : d.over === 'win' ? 'good' : 'info')
  }
  const help = async () => {
    setBusy(true)
    const r = await net.act('boss', { action: 'friend' })
    setBusy(false)
    if (!r.ok) return report(r)
    const d = r.data as { line: string } | undefined
    if (d?.line) game?.reactToChoice(d.line)
  }
  if (!state || !fight) {
    const open = BOSSES.filter((b) => b.chapter <= chapter && !me.story.flags[`boss_${b.id}`])
    return (
      <div className="modal-wrap" onPointerDown={(e) => e.target === e.currentTarget && setUi({ panel: null })}>
        <div className="box modal">
          <div className="modal-head">
            <h2>Big moments</h2>
            <button className="x" onClick={() => setUi({ panel: null })}>
              ×
            </button>
          </div>
          <div className="list">
            {open.map((b) => (
              <button key={b.id} className="btn ghost" disabled={busy} onClick={() => void start(b.id)} style={{ textAlign: 'left' }}>
                <b>{b.name}</b> — <span className="small muted">{b.stake}</span>
              </button>
            ))}
            {open.length === 0 && <div className="muted small">Nothing is waiting here yet. Keep going.</div>}
          </div>
        </div>
      </div>
    )
  }
  const move = currentMove(fight, state)
  const over = state.over
  return (
    <div className="modal-wrap">
      <div className="box modal wide">
        <div className="modal-head">
          <h2>{fight.name}</h2>
          <span className="small muted">{fight.stake}</span>
        </div>
        <div className="col scroll" style={{ minHeight: 0 }}>
          <div className="story-bars">
            <div className="stat-line">
              <span>Them</span>
              <div className="bar">
                <i style={{ width: `${(state.bossHp / BOSS_HP) * 100}%`, background: '#d9536a' }} />
              </div>
              <b>{state.bossHp}</b>
            </div>
            <div className="stat-line">
              <span>You</span>
              <div className="bar">
                <i style={{ width: `${(state.stake / BOSS_HP) * 100}%`, background: '#5fd28a' }} />
              </div>
              <b>{state.stake}</b>
            </div>
          </div>
          <div className="paper" style={{ padding: 10 }}>
            <b>{over ? (over === 'win' ? 'You won.' : over === 'lose' ? 'You lost.' : 'A draw.') : move.boss}</b>
            <div className="small muted">{state.log[state.log.length - 1]}</div>
          </div>
          {!over && (
            <div className="list">
              {move.replies.map((r, i) => (
                <button key={i} className="btn ghost" disabled={busy} onClick={() => void reply(i)} style={{ textAlign: 'left' }}>
                  {r.label}
                  <span className="small muted">
                    {' '}
                    · needs {r.stat ? `${STAT_LABEL[r.stat[0]]} ${r.stat[1]}+` : r.flag ? r.flag.replaceAll('_', ' ') : 'nothing'}
                    {replyLands(r, st, me.story.flags) ? ' · you have it' : ' · risky'}
                  </span>
                </button>
              ))}
              <button className="btn" disabled={busy || state.friendUsed} onClick={() => void help()}>
                {state.friendUsed ? 'Nobody left to step in' : 'Ask a friend to step in (once)'}
              </button>
            </div>
          )}
          {over && (
            <button
              className="btn"
              onClick={async () => {
                await net.act('boss', { action: 'close' })
                if (me.story.flags.ipo || me.story.flags.sold || me.story.flags.small) setUi({ panel: { kind: 'ending' } })
                else setUi({ panel: null })
              }}
            >
              Back to the story
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function EndingPanel() {
  const me = useUi((s) => s.me)
  if (!me) return null
  const id = String(me.story.flags.ending ?? '')
  const ending = endingById(id) ?? ENDINGS[3]!
  const seen = me.endingsSeen ?? []
  return (
    <div className="ending-screen">
      <div className="box ending-card">
        <div className="kicker">{ending.kicker}</div>
        <div className="ending-title">{ending.title}</div>
        <div className="col" style={{ gap: 6 }}>
          {ending.lines.map((l, i) => (
            <p key={i} className="small">
              {l}
            </p>
          ))}
        </div>
        <div className="small muted">What decided it: {ending.decidedBy}</div>
        <button
          className="btn"
          onClick={() => {
            net.send({ t: 'newgame', name: me.name, look: me.look, founder: me.founder })
            setUi({ panel: null })
          }}
        >
          New Game
        </button>
        <div className="small muted">Endings seen: {seen.length} of 4</div>
        <div className="chips">
          {ENDINGS.map((e) => (
            <span key={e.id} className={`chip${seen.includes(e.id) ? ' on' : ''}`}>
              {seen.includes(e.id) ? e.title : '???'}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
