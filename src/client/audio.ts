// The game's sound, made in the browser with WebAudio: no files to download, nothing to license.
// A warm arrival theme at SFO, a quieter one indoors, a light street theme outside, plus the small
// sounds of walking, doors, menus and bags. Volume and mute are kept in localStorage.

type Theme = 'sfo' | 'city' | 'indoor' | 'none'
type Sfx = 'click' | 'step' | 'dialogOpen' | 'dialogClose' | 'bag' | 'door' | 'pickup'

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

/** Chords per theme: [root, notes] played as soft pads. */
const MUSIC: Record<Exclude<Theme, 'none'>, number[][]> = {
  // Fmaj7, Cmaj7, Am7, G — hopeful, slow.
  sfo: [
    [174.61, 220, 261.63, 329.63],
    [130.81, 196, 261.63, 329.63],
    [220, 261.63, 329.63, 392],
    [196, 246.94, 293.66, 392],
  ],
  // A quieter, sparser loop for inside.
  indoor: [
    [196, 233.08, 293.66],
    [174.61, 220, 261.63],
  ],
  // A little movement for the street.
  city: [
    [146.83, 220, 293.66],
    [164.81, 246.94, 329.63],
    [174.61, 261.63, 349.23],
    [196, 246.94, 329.63],
  ],
}

class GameAudio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private music!: GainNode
  private sfx!: GainNode
  private crowdGain: GainNode | null = null
  private crowdSource: AudioBufferSourceNode | null = null
  private timer: number | null = null
  private theme: Theme = 'none'
  private step = 0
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
    this.music = this.ctx.createGain()
    this.music.gain.value = 0.16
    this.music.connect(this.master)
    this.sfx = this.ctx.createGain()
    this.sfx.gain.value = 0.5
    this.sfx.connect(this.master)
    this.startTheme()
    return this.ctx
  }

  /** Hit on the first user gesture, and again whenever the settings panel is used. */
  unlock(): void {
    this.boot()
    window.removeEventListener('pointerdown', this.onGesture, true)
    window.removeEventListener('keydown', this.onGesture, true)
  }

  private onGesture = (): void => this.unlock()

  attach(): void {
    if (typeof window === 'undefined') return
    window.addEventListener('pointerdown', this.onGesture, true)
    window.addEventListener('keydown', this.onGesture, true)
    window.addEventListener('pointerdown', (e) => {
      const t = e.target as HTMLElement | null
      if (t?.closest?.('button, .choice, .fcard, .char, .chip, .sw, .list .item')) this.play('click')
    })
  }

  setTheme(theme: Theme): void {
    if (theme === this.theme) return
    this.theme = theme
    if (this.ctx) this.startTheme()
  }

  private startTheme(): void {
    if (this.timer !== null) {
      clearInterval(this.timer)
      this.timer = null
    }
    this.setCrowd(this.theme === 'sfo')
    if (!this.ctx || this.theme === 'none') return
    const loop = MUSIC[this.theme]
    this.step = 0
    const beat = this.theme === 'city' ? 2400 : 3200
    const playChord = () => {
      const notes = loop[this.step % loop.length]!
      this.step++
      const ctx = this.ctx!
      const now = ctx.currentTime
      const dur = beat / 1000 + 1.4
      for (const f of notes) {
        const o = ctx.createOscillator()
        const g = ctx.createGain()
        o.type = 'triangle'
        o.frequency.value = f
        g.gain.setValueAtTime(0, now)
        g.gain.linearRampToValueAtTime(this.theme === 'sfo' ? 0.16 : 0.1, now + 0.9)
        g.gain.linearRampToValueAtTime(0, now + dur)
        o.connect(g).connect(this.music)
        o.start(now)
        o.stop(now + dur + 0.1)
      }
      // A soft bell on top for the airport.
      if (this.theme === 'sfo') {
        const o = ctx.createOscillator()
        const g = ctx.createGain()
        o.type = 'sine'
        o.frequency.value = notes[notes.length - 1]! * 2
        g.gain.setValueAtTime(0.06, now)
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.8)
        o.connect(g).connect(this.music)
        o.start(now)
        o.stop(now + 1.9)
      }
    }
    playChord()
    this.timer = window.setInterval(playChord, beat)
  }

  /** Airport crowd: a loop of soft filtered noise. */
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
      gain.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 2)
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
    const tone = (freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = type
      o.frequency.setValueAtTime(freq, now)
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, now + dur)
      g.gain.setValueAtTime(vol, now)
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur)
      o.connect(g).connect(this.sfx)
      o.start(now)
      o.stop(now + dur + 0.02)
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
    }
  }

  setVolume(v: number): void {
    this.settings = { ...this.settings, volume: Math.max(0, Math.min(1, v)) }
    this.save()
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.volume, this.ctx.currentTime, 0.05)
  }

  toggleMute(): boolean {
    this.settings = { ...this.settings, muted: !this.settings.muted }
    this.save()
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.settings.muted ? 0 : this.settings.volume, this.ctx.currentTime, 0.05)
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
