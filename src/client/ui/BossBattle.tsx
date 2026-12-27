// The boss battle on screen: a Pokemon-style fight. Your sprite stands on the left, the boss's
// sprite on the right. The boss slides in with a short line, shakes and flashes when your answer
// lands, and hits back when it does not. The boss's HP bar is tied to the questions you answer.
import { useEffect, useMemo, useRef, useState } from 'react'
import { pixToDataUrl } from '../../engine/art/canvas'
import { paintPerson } from '../../engine/art/people'
import { Pix } from '../../engine/art/pix'
import type { Player } from '../../shared/model'
import { paintBoss } from '../../worlds/sf/art/bosses'
import { BOSS_HP, currentMove, replyLands, STAT_LABEL, type BossFight, type BossState, type StoryStats } from '../../worlds/sf/storymode'
import { audio } from '../audio'

interface Props {
  fight: BossFight
  state: BossState
  me: Player
  stats: StoryStats
  busy: boolean
  onReply: (option: number) => void
  onHelp: () => void
  onClose: () => void
}

type Fx = 'idle' | 'hit' | 'hurt'

export function BossBattle({ fight, state, me, stats, busy, onReply, onHelp, onClose }: Props) {
  const over = state.over
  const [fx, setFx] = useState<Fx>('idle')
  const [intro, setIntro] = useState(true)
  const prev = useRef({ bossHp: state.bossHp, stake: state.stake, turn: state.turn })

  // Boss music while the fight is on screen; the rest of the game keeps its own track.
  useEffect(() => {
    audio.setBoss(true)
    return () => audio.setBoss(false)
  }, [])

  // The boss's opening line slides in for a moment.
  useEffect(() => {
    setIntro(true)
    const t = setTimeout(() => setIntro(false), 2300)
    return () => clearTimeout(t)
  }, [fight.id])

  // Read the change from the server: boss HP down means your answer landed, your stake down means
  // the boss hit back.
  useEffect(() => {
    const p = prev.current
    if (state.turn !== p.turn) {
      if (state.bossHp < p.bossHp) {
        setFx('hit')
        audio.play('hit')
      } else if (state.stake < p.stake) {
        setFx('hurt')
        audio.play('hurt')
      }
    }
    prev.current = { bossHp: state.bossHp, stake: state.stake, turn: state.turn }
  }, [state.bossHp, state.stake, state.turn])

  useEffect(() => {
    if (fx === 'idle') return
    const t = setTimeout(() => setFx('idle'), 700)
    return () => clearTimeout(t)
  }, [fx, state.turn])

  const bossUrl = useMemo(() => pixToDataUrl(paintBoss(fight.id, 0), 3), [fight.id])
  const playerUrl = useMemo(() => {
    const p = new Pix(32, 48)
    paintPerson(p, me.look, 2, 0)
    return pixToDataUrl(p, 3)
  }, [me.look])

  const move = currentMove(fight, state)
  const lastLine = state.log[state.log.length - 1] ?? ''
  const tag = `${fx}-${state.turn}`

  return (
    <div className="modal-wrap">
      <div className="box modal wide boss-modal">
        <div className="modal-head">
          <h2>{fight.name}</h2>
          <span className="small muted">{fight.stake}</span>
        </div>
        <div className="boss-bars">
          <div className="boss-bar-row">
            <span className="boss-name">{fight.name}</span>
            <div className="boss-hp" aria-label={`${fight.name} health ${state.bossHp} of ${BOSS_HP}`}>
              {Array.from({ length: BOSS_HP }, (_, i) => (
                <i key={i} className={i < state.bossHp ? 'on' : ''} />
              ))}
            </div>
          </div>
          <div className="boss-bar-row">
            <span className="boss-name you">You</span>
            <div className="boss-hp you" aria-label={`Your stake ${state.stake} of ${BOSS_HP}`}>
              {Array.from({ length: BOSS_HP }, (_, i) => (
                <i key={i} className={i < state.stake ? 'on' : ''} />
              ))}
            </div>
          </div>
        </div>
        <div className={`boss-arena${over ? ` over-${over}` : ''}`}>
          <div className={`boss-side player-side${fx === 'hurt' ? ' shake' : ''}`} key={`me-${tag}`}>
            <img src={playerUrl} className={`boss-player${fx === 'hurt' ? ' hurt' : ''}${over === 'lose' ? ' down' : ''}`} alt="You" width={96} height={144} />
          </div>
          <div className={`boss-side enemy-side${fx === 'hit' ? ' shake' : ''}${fx === 'hurt' ? ' lunge' : ''}`} key={`boss-${tag}`}>
            <img src={bossUrl} className={`boss-enemy${fx === 'hit' ? ' flash' : ''}${over === 'win' ? ' down' : ''}`} alt={fight.name} width={144} height={144} />
            {fx === 'hit' && (
              <span className="boss-dmg" key={`dmg-${state.turn}`}>
                -1
              </span>
            )}
          </div>
          {intro && !over && (
            <div className="boss-intro" key={`intro-${fight.id}`}>
              <b>{fight.name}</b>
              <span>{fight.taunt}</span>
            </div>
          )}
          {over && <div className={`boss-over ${over}`}>{over === 'win' ? 'You won!' : over === 'lose' ? 'You lost.' : 'A draw.'}</div>}
        </div>
        <div className="paper boss-say" style={{ padding: 10 }}>
          <b>{over ? (over === 'win' ? 'You won.' : over === 'lose' ? 'You lost.' : 'A draw.') : move.boss}</b>
          <div className="small muted">{lastLine}</div>
        </div>
        {!over ? (
          <div className="list">
            {move.replies.map((r, i) => {
              const lands = replyLands(r, stats, me.story.flags)
              return (
                <button key={i} className={`btn ghost boss-reply${lands ? ' lands' : ' risky'}`} disabled={busy} onClick={() => onReply(i)} style={{ textAlign: 'left' }}>
                  {r.label}
                  <span className="small muted">
                    {' '}
                    · needs {r.stat ? `${STAT_LABEL[r.stat[0]]} ${r.stat[1]}+` : r.flag ? r.flag.replaceAll('_', ' ') : 'nothing'}
                    {lands ? ' · you have it' : ' · risky'}
                  </span>
                </button>
              )
            })}
            <button className="btn" disabled={busy || state.friendUsed} onClick={onHelp}>
              {state.friendUsed ? 'Nobody left to step in' : 'Ask a friend to step in (once)'}
            </button>
          </div>
        ) : (
          <button className="btn" onClick={onClose}>
            Back to the story
          </button>
        )}
      </div>
    </div>
  )
}
