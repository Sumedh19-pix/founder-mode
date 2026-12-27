// Phone notifications: short, useful reminders built from the player's current state. They are
// derived (never stored), so they cannot pile up or spam: each one shows only while its condition
// is true, and the list is capped to the few that matter most right now.
import type { Company, Player } from '../shared/model'
import { LOW_CASH } from '../worlds/sf/gigs'
import { runwayMonths } from '../worlds/sf/sim'
import { currentStep } from '../worlds/sf/story'
import { nearestPois } from '../worlds/sf/minimap'
import type { Poi } from '../worlds/sf/minimap'

export interface PhoneAlert {
  id: string
  icon: string
  title: string
  body: string
  tone: 'info' | 'warn' | 'good'
}

export interface AlertInput {
  me: Player
  co: Company | null
  clock: string
  target: { label: string; meters: number; dir: string } | null
  /** Places marked on the map, for nearest hire and investor guidance. */
  pois?: Poi[]
  /** Player tile, for nearest-spot distance. */
  px?: number
  py?: number
  /** Current game day, for day-based reminders. */
  day?: number
}

/** All phone notifications that fit right now, most important first, at most five. */
export function phoneAlerts(inp: AlertInput): PhoneAlert[] {
  const out: PhoneAlert[] = []
  const { me, co, target, pois, px, py } = inp
  const near = (kind: 'hire' | 'investor') => (pois && px !== undefined && py !== undefined ? nearestPois(pois, px, py, kind, 1)[0] : undefined)
  const dirText = (dir: string) => (dir === 'here' ? 'you are here' : `head ${dir}`)

  if (me.energy < 25) {
    out.push({
      id: 'energy',
      icon: '⚡',
      title: 'Energy is low',
      body: 'Order food from Phone → DoorDosh or drink a coffee. Low energy slows your coding.',
      tone: 'warn',
    })
  } else if (me.fullness < 25) {
    out.push({
      id: 'food',
      icon: '🍔',
      title: 'You are hungry',
      body: 'Order food from Phone → DoorDosh, or find a food spot (orange FOOD dot on the full map, N).',
      tone: 'warn',
    })
  }

  if (me.cash < LOW_CASH) {
    out.push({
      id: 'cash',
      icon: '💸',
      title: 'Money is low',
      body: 'Take a job in Phone → Gigs (cafe shift, delivery, tutoring) or a quick loan in Phone → Bank.',
      tone: 'warn',
    })
  }

  if (target && target.meters > 450) {
    out.push({
      id: 'waymore',
      icon: '◉',
      title: 'Use Waymore to get there faster',
      body: `${target.label} is ${target.meters} m away. Phone → Waymore drops you at the curb.`,
      tone: 'info',
    })
  }

  if (co) {
    const { step } = currentStep(me, co)
    const where = target ? `${target.label} is ${target.meters} m ${target.dir === 'here' ? 'away' : target.dir}.` : ''
    let body = `${step.hint}${where ? ` ${where}` : ''}`
    if (['hire_first', 'scale'].includes(step.id)) {
      const n = near('hire')
      if (n) body += ` Nearest hiring spot: ${n.poi.name}, ${n.meters} m ${dirText(n.dir)}.`
    }
    if (['raise_preseed', 'raise_seed', 'series_a', 'unicorn'].includes(step.id)) {
      const n = near('investor')
      if (n) body += ` Nearest investor spot: ${n.poi.name}, ${n.meters} m ${dirText(n.dir)}.`
    }
    out.push({
      id: `mission:${step.id}`,
      icon: '★',
      title: `Mission: ${step.title}`,
      body,
      tone: 'info',
    })

    const hireSpot = near('hire')
    if (hireSpot) {
      out.push({
        id: 'nearest-hire',
        icon: '☺',
        title: 'Nearest hiring spot',
        body: `${hireSpot.poi.name} is ${hireSpot.meters} m ${dirText(hireSpot.dir)}. Open Phone → Hire to see candidates and what they need.`,
        tone: 'info',
      })
    }
    const investorSpot = near('investor')
    if (investorSpot) {
      out.push({
        id: 'nearest-investor',
        icon: '$',
        title: 'Nearest investor spot',
        body: `${investorSpot.poi.name} is ${investorSpot.meters} m ${dirText(investorSpot.dir)}. Open Phone → Raise to see investors and what they need.`,
        tone: 'info',
      })
    }

    if (runwayMonths(co) < 2 && co.cash < 50_000) {
      out.push({
        id: 'runway',
        icon: '▲',
        title: 'Cash runway is short',
        body: 'Raise money at a VC firm (white INVESTORS dot), cut costs, or close more customers.',
        tone: 'warn',
      })
    }

    if (co.product.launched && co.hype < 45) {
      out.push({
        id: 'post',
        icon: 'Y',
        title: 'Post about your company',
        body: 'Open Phone → Y and post an update. Hype brings users and investors.',
        tone: 'info',
      })
    }

    if (co.product.version >= 1 && !co.product.launched) {
      out.push({
        id: 'launch',
        icon: '⇪',
        title: 'Your product is ready to launch',
        body: 'Open Phone → Launch and post about your first version.',
        tone: 'good',
      })
    }
  }

  return out.slice(0, 7)
}
