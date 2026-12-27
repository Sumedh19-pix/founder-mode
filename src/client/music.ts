// The music plan, kept pure so the page and the tests agree on which track plays when.
// All five tracks are CC0 (public domain) chiptunes from OpenGameArt; see CREDITS.md.
import { darkness } from '../shared/clock'

export type MusicTheme = 'none' | 'title' | 'day' | 'night' | 'boss' | 'ending'

export interface Track {
  /** File under public/, served from the site root. */
  file: string
  name: string
  artist: string
  license: string
  /** Relative loudness of this track (0..1). Boss music is a little quieter on purpose. */
  volume: number
}

export const TRACKS: Record<Exclude<MusicTheme, 'none'>, Track> = {
  title: { file: '/music/title.ogg', name: 'Napping on a Cloud', artist: 'congusbongus', license: 'CC0', volume: 0.5 },
  day: { file: '/music/day.ogg', name: 'Hot Springs Town', artist: 'Kistol', license: 'CC0', volume: 0.42 },
  night: { file: '/music/night.ogg', name: 'Techno_Chiptale', artist: 'Centurion_of_war', license: 'CC0', volume: 0.4 },
  boss: { file: '/music/boss.ogg', name: 'Boss Fight', artist: 'Juhani Junkala', license: 'CC0', volume: 0.28 },
  ending: { file: '/music/ending.mp3', name: 'Ending', artist: 'Juhani Junkala', license: 'CC0', volume: 0.5 },
}

/** The one-line credit shown on the title screen: "Music: <track> by <artist> (CC0)". */
export function musicCredit(theme: Exclude<MusicTheme, 'none'>): string {
  const t = TRACKS[theme]
  return `Music: ${t.name} by ${t.artist} (${t.license})`
}

export interface MusicScene {
  screen: 'loading' | 'title' | 'game'
  /** True when the player is on a street or in a park (outdoors). */
  outdoor: boolean
  /** 0..24, fractional. */
  hour: number
  boss: boolean
  ending: boolean
}

/** Which track fits this moment: title, day, night, boss fight or the ending. */
export function musicFor(s: MusicScene): MusicTheme {
  if (s.screen === 'title') return 'title'
  if (s.screen !== 'game') return 'none'
  if (s.ending) return 'ending'
  if (s.boss) return 'boss'
  return darkness(s.hour) > 0.5 ? 'night' : 'day'
}
