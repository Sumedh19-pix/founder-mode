// The world's clock, shared by everyone: a game hour is 40 real seconds, a day sixteen minutes.
// That leaves time to walk, do a mission and play a coding mini-game in one day.
// Days are counted from a fixed epoch, so every page and the server agree without talking.

export const GAME_HOUR_MS = 40_000
export const GAME_DAY_MS = GAME_HOUR_MS * 24
/** 2026-12-01, a Tuesday in the game's calendar. */
export const EPOCH = Date.UTC(2026, 11, 1)
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

export interface WorldTime {
  /** Whole game days since the epoch. */
  day: number
  /** 0..24, fractional. */
  hour: number
  weekday: (typeof WEEKDAYS)[number]
  weekend: boolean
  /** "Tue 9:40 AM" */
  label: string
}

export function worldTime(now: number): WorldTime {
  const t = now - EPOCH
  const day = Math.floor(t / GAME_DAY_MS)
  const hour = ((t % GAME_DAY_MS) + GAME_DAY_MS) % GAME_DAY_MS / GAME_HOUR_MS
  const wd = WEEKDAYS[((day % 7) + 8) % 7]!
  const h = Math.floor(hour)
  const m = Math.floor((hour - h) * 60 / 10) * 10
  const h12 = h % 12 === 0 ? 12 : h % 12
  return { day, hour, weekday: wd, weekend: wd === 'Sat' || wd === 'Sun', label: `${wd} ${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
}

/** How dark it is outdoors (0 day .. 1 night), with dawn around 6 and dusk around 19. */
export function darkness(hour: number): number {
  if (hour >= 7.5 && hour <= 17.5) return 0
  if (hour > 17.5 && hour < 20.5) return (hour - 17.5) / 3
  if (hour >= 20.5 || hour < 5) return 1
  return 1 - (hour - 5) / 2.5
}

/** San Francisco fog: thick in the morning and evening, worse out west, worst in summer-ish days. */
export function fogLevel(day: number, hour: number, x: number): number {
  const seasonal = 0.5 + 0.5 * Math.sin((day / 30) * Math.PI)
  const daily = hour < 11 ? 1 - (hour - 5) / 6 : hour > 17 ? (hour - 17) / 5 : 0.05
  const west = Math.max(0, 1 - x / 260)
  return Math.max(0, Math.min(0.75, seasonal * Math.max(0, daily) * (0.25 + west * 0.75)))
}

/** Whether a place with these hours is open now. Hours past 24 run past midnight. */
export function isOpen(hours: readonly [number, number] | undefined, hour: number): boolean {
  if (!hours) return true
  const [a, b] = hours
  return b > 24 ? hour >= a || hour < b - 24 : hour >= a && hour < b
}
