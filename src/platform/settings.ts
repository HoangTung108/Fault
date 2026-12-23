import { z } from 'zod'
export const defaults = {
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  run: 'ShiftLeft',
  dash: 'KeyK',
  attack: 'KeyJ',
  shoot: 'KeyL',
  talk: 'KeyE',
  bag: 'KeyI',
  pause: 'Escape',
}
export type Action = keyof typeof defaults
export const actions = Object.keys(defaults) as Action[]
const percent = z.int().min(0).max(100)
export const settings = z.object({
  lang: z.enum(['en', 'vi']),
  volume: percent,
  music: percent,
  effects: percent,
  mute: z.boolean(),
  contrast: z.boolean(),
  safe: z.boolean(),
  motion: z.boolean(),
  shake: z.boolean(),
  flash: percent,
  scale: z.int().min(75).max(150),
  text: z.int().min(75).max(150),
  touch: z.int().min(75).max(150),
  subs: z.boolean(),
  rotate: z.boolean(),
  difficulty: z.int().min(0).max(2),
  keys: z
    .record(z.enum(actions), z.string().regex(/^[A-Za-z0-9]{1,32}$/))
    .refine((k) => new Set(Object.values(k)).size === actions.length),
})
export type Settings = z.infer<typeof settings>
export function initial(): Settings {
  return {
    lang: 'en',
    volume: 60,
    music: 45,
    effects: 75,
    mute: false,
    contrast: false,
    safe: false,
    motion: false,
    shake: true,
    flash: 15,
    scale: 100,
    text: 100,
    touch: 100,
    subs: true,
    rotate: true,
    difficulty: 1,
    keys: { ...defaults },
  }
}
