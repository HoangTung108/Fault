import type { Settings } from './settings'
import { clamp } from '../engine/primitives'
export class Sound {
  private ctx?: AudioContext
  private channels: GainNode[] = []
  private voices: { osc: OscillatorNode; gain: GainNode; pan: StereoPannerNode }[] = []
  private index = 0
  private beat = 0
  private next = 0
  private game = false
  private paused = false
  constructor(
    private prefs: Settings,
    private tracks: readonly [readonly number[], readonly number[]] = [[], []],
    private interval = 0.4,
  ) {}
  unlock() {
    try {
      if (!window.AudioContext) return
      if (!this.ctx) {
        const c = (this.ctx = new AudioContext())
        for (let i = 0; i < 3; i++) {
          const g = c.createGain()
          g.gain.value = 0
          g.connect(c.destination)
          this.channels.push(g)
        }
        for (let i = 0; i < 16; i++) {
          const osc = c.createOscillator(),
            gain = c.createGain(),
            pan = c.createStereoPanner()
          gain.gain.value = 0
          osc
            .connect(gain)
            .connect(pan)
            .connect(this.channels[i < 8 ? 2 : i < 12 ? 0 : 1])
          osc.start()
          this.voices.push({ osc, gain, pan })
        }
        this.mix()
      }
      if (!this.paused && this.ctx.state === 'suspended') void this.ctx.resume()
    } catch {
      this.ctx = undefined
    }
  }
  mix(game = this.game, paused = this.paused) {
    this.game = game
    this.paused = paused
    const c = this.ctx
    if (!c) return
    const v = this.prefs,
      master = v.mute ? 0 : v.volume / 100
    this.channels.forEach((g, i) =>
      g.gain.setTargetAtTime(
        (master * (i === 2 ? v.effects : i === Number(game) ? v.music : 0)) / 100,
        c.currentTime,
        i === 2 ? 0.01 : 0.35,
      ),
    )
    if (paused) void c.suspend()
    else if (c.state === 'suspended') void c.resume()
  }
  private tone(i: number, hz: number, seconds: number, volume: number, x = 0) {
    if (!this.ctx) return
    const { osc, gain, pan } = this.voices[i],
      t = this.ctx.currentTime
    osc.frequency.value = hz
    pan.pan.value = clamp(x, -1, 1)
    gain.gain.cancelScheduledValues(t)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(volume, t + 0.014)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
  }
  fx(hz = 610, x = 0) {
    this.tone(this.index++ % 8, hz, 0.23, 0.15, x)
  }
  tick() {
    if (!this.ctx || this.ctx.currentTime < this.next) return
    this.next = this.ctx.currentTime + this.interval
    const n = this.beat++
    this.tracks.forEach((track, index) => {
      const frequency = track[n % track.length]
      if (frequency > 0) this.tone(8 + 4 * index + (n % 4), frequency, this.interval * 3, 0.08)
    })
  }
  destroy() {
    void this.ctx?.close()
    this.ctx = undefined
    this.voices = []
    this.channels = []
    this.next = 0
    this.beat = 0
  }
}
