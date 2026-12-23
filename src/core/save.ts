import { z } from 'zod'
import { slots, Bag } from '../game/bag'
import { coast, rules, quest } from '../game/data'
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
const settings = z.object({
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
const index = z
  .int()
  .min(0)
  .max(coast.objects.length - 1)
const base = z.object({
  version: z.literal(2),
  level: z.literal('coast'),
  checkpoint: z.union([z.literal(-1), index.refine((i) => coast.objects[i].type === 'flag')]),
  hp: z.int().min(1).max(rules.hp),
  score: z.int().nonnegative(),
  cells: slots,
  quest: z.enum(['new', 'active', 'ready', 'done']),
  removed: z.array(index).max(coast.objects.length),
  best: z.int().nonnegative(),
  won: z.boolean(),
})
export const schema = base.refine((s) => {
  const bag = new Bag(s.cells)
  const earned = bag.count('spark')
  return (
    bag.count('blade') === 1 &&
    bag.count('key') === Number(s.quest === 'done') &&
    new Set(s.removed).size === s.removed.length &&
    s.removed.every((i) =>
      ['spark', 'tea', 'crate', 'lever', 'wave', 'door', 'portal', 'secret'].includes(
        coast.objects[i].type,
      ),
    ) &&
    earned === s.removed.filter((i) => coast.objects[i].type === 'spark').length &&
    ((s.quest !== 'ready' && s.quest !== 'done') || earned >= quest.required) &&
    s.score < 1_000_000_000 &&
    s.best < 1_000_000_000
  )
}, 'Progress does not match inventory')
export type Save = z.infer<typeof schema>
export function fresh(): Save {
  return {
    version: 2,
    level: 'coast',
    checkpoint: -1,
    hp: rules.hp,
    score: 0,
    cells: new Bag().cells,
    quest: 'new',
    removed: [],
    best: 0,
    won: false,
  }
}
export function decode(value: unknown) {
  const old = base
    .omit({ version: true, best: true, won: true })
    .extend({ version: z.literal(1) })
    .safeParse(value)
  return schema.parse(old.success ? { ...old.data, version: 2, best: 0, won: false } : value)
}
export interface Store {
  read(key: string): Promise<string | null>
  write(key: string, value: string): Promise<void>
}
export class Local implements Store {
  async read(k: string) {
    return localStorage.getItem('ew.' + k)
  }
  async write(k: string, v: string) {
    localStorage.setItem('ew.' + k, v)
  }
}
export class Repository {
  slot = 1
  constructor(
    private db: Store,
    private warn: () => void,
  ) {}
  async get<T>(key: string, parse: (v: unknown) => T, fallback: () => T) {
    for (const k of [key, key + '.bak'])
      try {
        const s = await this.db.read(k)
        if (s) return parse(JSON.parse(s))
      } catch {
        this.warn()
      }
    return fallback()
  }
  async put(key: string, value: unknown) {
    try {
      const s = JSON.stringify(value)
      await this.db.write(key, s)
      await this.db.write(key + '.bak', s)
      return true
    } catch {
      this.warn()
      return false
    }
  }
  async select(slot?: number) {
    if (slot === undefined)
      this.slot = await this.get(
        'selected',
        (v) => z.int().min(1).max(3).parse(v),
        () => 1,
      )
    else {
      this.slot = slot
      await this.put('selected', slot)
    }
    return this.load()
  }
  load() {
    return this.get('slot' + this.slot, decode, fresh)
  }
  save(s: Save) {
    return this.put('slot' + this.slot, schema.parse(s))
  }
  settings() {
    return this.get('prefs', (v) => settings.parse(v), initial)
  }
}
