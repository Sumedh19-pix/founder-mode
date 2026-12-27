// The game's sound. Music is five CC0 chiptune tracks under public/music (see CREDITS.md), played
// with a small loop player: title, day, night, boss fight and ending. During a boss fight the music
// is a little quieter. Sound effects are still made in the browser with WebAudio, so there is
// nothing else to download. Volume and mute are kept in localStorage.
import { musicFor, TRACKS, type MusicScene, type MusicTheme } from './music'

type Sfx = 'click' | 'step' | 'dialogOpen' | 'dialogClose' | 'bag' | 'door' | 'pickup' | 'hit' | 'hurt'

const STORE_KEY = 'pixelworld.audio.v1'

function readSettings(): { muted: boolean; volume: number } {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (raw) {
      const v = JSON.parse(raw) as { muted?: boolean; volume?: number }
      return { muted: !!v.muted, volume: typeof v.volume === 'number' ? Math.max(0, Math.min(1, v.volume)) : 0.6 }
    }
  } catch {
    // A broken value just means the defaults.
  }
  return { muted: false, volume: 0.6 }
}

class GameAudio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private sfx!: GainNode
  private crowdGain: GainNode | null = null
  private crowdSource: AudioBufferSourceNode | null = null
  private el: HTMLAudioElement | null = null
  private theme: MusicTheme = 'none'
  private scene: MusicScene = { screen: 'loading', outdoor: false, hour: 12, boss: false, ending: false }
  private attached = false
  settings = readSettings()

  /** Called on the first click or key press: browsers only start audio from a gesture. */
  private boot(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return this.ctx
    }
    if (typeof window === 'undefined') return null
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    this.ctx = new Ctor()
    this.master = this.ctx.createGain()
    this.master.gain.value = this.settings.muted ? 0 : this.settings.volume
    this.master.connect(this.ctx.destination)
    this.sfx = this.ctx.createGain()
    this.sfx.gain.value = 0.5
    this.sfx.connect(this.master)
    return this.ctx
  }

  /** Hit on the first user gesture, and again whenever the settings panel is used. */
  unlock(): void {
    this.boot()
    this.playCurrent()
    window.removeEventListener('pointerdown', this.onGesture, true)
    window.removeEventListener('keydown', this.onGesture, true)
  }

  private onGesture = (): void => this.unlock()

  attach(): void {
    if (typeof window === 'undefined' || this.attached) return
    this.attached = true
    window.addEventListener('pointerdown', this.onGesture, true)
    window.addEventListener('keydown', this.onGesture, true)
    window.addEventListener('pointerdown', (e) => {
      const t = e.target as HTMLElement | null
      if (t?.closest?.('button, .choice, .fcard, .char, .chip, .sw, .list .item')) this.play('click')
    })
  }

  // ---------------------------------------------------------------- music

  /** Which screen the game is on: title, loading or in a run. */
  setScreen(screen: MusicScene['screen']): void {
    if (this.scene.screen === screen) return
    this.scene = { ...this.scene, screen, boss: screen === 'game' ? this.scene.boss : false, ending: screen === 'game' ? this.scene.ending : false }
    this.syncMusic()
  }

  /** Where the player is and what time it is: outdoor streets at night get the night track. */
  setWorld(outdoor: boolean, hour: number): void {
    if (this.scene.outdoor === outdoor && this.scene.hour === hour) return
    this.scene = { ...this.scene, outdoor, hour }
    this.syncMusic()
  }

  /** A boss fight is on screen: the boss track plays, a little quieter. */
  setBoss(on: boolean): void {
    if (this.scene.boss === on) return
    this.scene = { ...this.scene, boss: on }
    this.syncMusic()
  }

  /** The ending card is on screen: the ending track plays. */
  setEnding(on: boolean): void {
    if (this.scene.ending === on) return
    this.scene = { ...this.scene, ending: on }
    this.syncMusic()
  }

  /** Kept for old callers: the current theme name. */
  get currentTheme(): MusicTheme {
    return this.theme
  }

  private syncMusic(): void {
    const theme = musicFor(this.scene)
    if (theme === this.theme) return
    this.theme = theme
    this.setCrowd(this.scene.screen === 'game' && !this.scene.outdoor)
    this.playCurrent()
  }

  private musicVolume(theme: MusicTheme): number {
    if (theme === 'none') return 0
    return Math.max(0, Math.min(1, TRACKS[theme].volume * this.settings.volume))
  }

  private playCurrent(): void {
    if (typeof window === 'undefined') return
    if (this.el) {
      this.el.pause()
      this.el.removeAttribute('src')
      this.el = null
    }
    if (this.theme === 'none') return
    const el = new Audio(TRACKS[this.theme].file)
    el.loop = true
    el.preload = 'auto'
    el.volume = this.musicVolume(this.theme)
    el.muted = this.settings.muted
    this.el = el
    const p = el.play() as Promise<void> | undefined
    // Before the first click a browser may refuse to start. unlock() tries again.
    if (p && typeof p.catch === 'function') p.catch(() => undefined)
  }

  private applyVolume(): void {
    if (this.el) {
      this.el.muted = this.settings.muted
      this.el.volume = this.musicVolume(this.theme)
    }
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.volume, this.ctx.currentTime, 0.05)
  }

  // ---------------------------------------------------------------- crowd and effects

  /** Airport/indoor crowd: a loop of soft filtered noise. */
  private setCrowd(on: boolean): void {
    const ctx = this.ctx
    if (!ctx) return
    if (on) {
      if (this.crowdSource) return
      const len = ctx.sampleRate * 3
      const buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = buf.getChannelData(0)
      let last = 0
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1
        last = (last + 0.02 * white) / 1.02
        data[i] = last * 3.5
      }
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.loop = true
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 420
      filter.Q.value = 0.6
      const gain = ctx.createGain()
      gain.gain.value = 0
      src.connect(filter).connect(gain).connect(this.master)
      src.start()
      gain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 2)
      this.crowdSource = src
      this.crowdGain = gain
    } else if (this.crowdSource && this.crowdGain) {
      const src = this.crowdSource
      const g = this.crowdGain
      this.crowdSource = null
      this.crowdGain = null
      g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8)
      setTimeout(() => src.stop(), 1200)
    }
  }

  play(kind: Sfx): void {
    const ctx = this.ctx ?? this.boot()
    if (!ctx || this.settings.muted) return
    const now = ctx.currentTime
    const tone = (freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, at = 0) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = type
      o.frequency.setValueAtTime(freq, now + at)
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, now + at + dur)
      g.gain.setValueAtTime(vol, now + at)
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur)
      o.connect(g).connect(this.sfx)
      o.start(now + at)
      o.stop(now + at + dur + 0.02)
    }
    const noise = (dur: number, vol: number, freq: number) => {
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur))
      const buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const d = buf.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
      const src = ctx.createBufferSource()
      src.buffer = buf
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = freq
      const g = ctx.createGain()
      g.gain.value = vol
      src.connect(f).connect(g).connect(this.sfx)
      src.start(now)
    }
    switch (kind) {
      case 'click':
        tone(660, 0.06, 'square', 0.06)
        break
      case 'step':
        noise(0.08, 0.16, 700)
        break
      case 'dialogOpen':
        tone(440, 0.09, 'sine', 0.12)
        setTimeout(() => this.ctx && this.play('click'), 70)
        break
      case 'dialogClose':
        tone(392, 0.09, 'sine', 0.09, 280)
        break
      case 'bag':
        noise(0.18, 0.35, 380)
        tone(180, 0.12, 'triangle', 0.16)
        break
      case 'door':
        noise(0.16, 0.22, 300)
        tone(120, 0.18, 'sine', 0.12)
        break
      case 'pickup':
        tone(720, 0.08, 'square', 0.07, 980)
        break
      case 'hit':
        // A clean answer: two quick rising notes on the boss.
        tone(523, 0.07, 'square', 0.1)
        tone(784, 0.12, 'square', 0.1, undefined, 0.07)
        noise(0.12, 0.18, 1800)
        break
      case 'hurt':
        // A wrong answer: a low falling buzz.
        tone(196, 0.16, 'sawtooth', 0.1, 98)
        noise(0.14, 0.22, 500)
        break
    }
  }

  setVolume(v: number): void {
    this.settings = { ...this.settings, volume: Math.max(0, Math.min(1, v)) }
    this.save()
    this.applyVolume()
  }

  toggleMute(): boolean {
    this.settings = { ...this.settings, muted: !this.settings.muted }
    this.save()
    this.applyVolume()
    return this.settings.muted
  }

  private save(): void {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.settings))
    } catch {
      // Private mode: the setting just does not persist.
    }
  }
}

export const audio = new GameAudio()
