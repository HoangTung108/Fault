import type { Settings } from './save'
import { clamp } from './primitives'
export class Sound {
  private ctx?: AudioContext
  private channels: GainNode[] = []
  private voices: { osc: OscillatorNode; gain: GainNode; pan: StereoPannerNode }[] = []
  private index = 0
  private beat = 0
  private next = 0
  private game = false
  private paused = false
  constructor(private prefs: Settings) {}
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
        // Filtered noise follows a slow swell, independently of the note clock.
        const noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)
        const samples = noise.getChannelData(0)
        let smooth = 0
        for (let i = 0; i < samples.length; i++) {
          smooth = 0.92 * smooth + 0.08 * (Math.random() * 2 - 1)
          samples[i] = smooth * (0.13 - 0.12 * Math.cos((2 * Math.PI * i) / samples.length))
        }
        const surf = c.createBufferSource()
        surf.buffer = noise
        surf.loop = true
        surf.connect(this.channels[1])
        surf.start()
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
    this.next = this.ctx.currentTime + (this.game ? 0.32 : 0.48)
    const n = this.beat++ % 16
    for (const offset of [8, 12]) {
      const root = offset === 8 ? 220 : 196
      this.tone(
        offset + (n % 3),
        root * [1, 1.5, 2, 2.25, 3, 2, 1.5, 2.25, 1.33, 2, 2.66, 2, 1.5, 1.125, 1, 1.5][n],
        1.45,
        0.08,
      )
      if (n % 4 === 0) this.tone(offset + 3, root * (n < 8 ? 0.5 : 0.375), 2.8, 0.115)
    }
  }
  destroy() {
    void this.ctx?.close()
  }
}
