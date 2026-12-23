import { z } from 'zod'
const positive = z.number().positive()
const foe = z.object({
  hp: positive,
  speed: positive,
  reach: positive,
  aggro: positive,
  cooldown: positive,
  damage: positive,
})
export const enemyTypes = ['crab', 'mage', 'bat'] as const
export type Enemy = (typeof enemyTypes)[number]
export const enemies = z.record(z.enum(enemyTypes), foe).parse({
  crab: { hp: 3, speed: 38, reach: 21, aggro: 116, cooldown: 1, damage: 1 },
  mage: { hp: 3, speed: 27, reach: 155, aggro: 211, cooldown: 1.8, damage: 1 },
  bat: { hp: 2, speed: 54, reach: 21, aggro: 148, cooldown: 1.3, damage: 1 },
})
export const rules = z
  .object({
    step: positive,
    gravity: positive,
    walk: positive,
    run: positive,
    accel: positive,
    friction: positive,
    jump: positive,
    coyote: positive,
    buffer: positive,
    cut: positive.max(1),
    double: z.boolean(),
    hp: z.int().positive(),
    energy: positive,
    regen: positive,
    iframes: positive,
    knock: positive,
    weapons: z.object({
      blade: z.object({ power: z.int().positive(), range: positive, cooldown: positive }),
      bolt: z.object({
        power: z.int().positive(),
        speed: positive,
        cost: positive,
        cooldown: positive,
      }),
    }),
    dash: z.object({ speed: positive, duration: positive, cost: positive, cooldown: positive }),
    crit: z.number().min(0).max(1),
    comboWindow: positive,
    stun: positive,
    hitStop: positive,
    points: z.object({ spark: z.int(), enemy: z.int(), exit: z.int() }),
    difficulty: z.array(positive).length(3),
    heal: z.int().positive(),
    enemyShot: positive,
    camera: z.object({
      width: positive,
      height: positive,
      dead: positive,
      lead: positive,
      zoom: positive,
      room: z.boolean(),
      pixel: z.boolean(),
      fit: z.boolean(),
    }),
    limits: z.object({
      shots: z.int().positive(),
      numbers: z.int().positive(),
      particles: z.int().positive(),
      sleep: positive,
    }),
  })
  .parse({
    step: 1 / 60,
    gravity: 720,
    walk: 91,
    run: 146,
    accel: 980,
    friction: 820,
    jump: 292,
    coyote: 0.11,
    buffer: 0.14,
    cut: 0.45,
    double: true,
    hp: 6,
    energy: 100,
    regen: 22,
    iframes: 1.15,
    knock: 126,
    weapons: {
      blade: { power: 2, range: 36, cooldown: 0.29 },
      bolt: { power: 1, speed: 245, cost: 12, cooldown: 0.33 },
    },
    dash: { speed: 300, duration: 0.145, cost: 23, cooldown: 0.48 },
    crit: 0.14,
    comboWindow: 0.85,
    stun: 0.24,
    hitStop: 0.055,
    points: { spark: 100, enemy: 150, exit: 500 },
    difficulty: [0.72, 1, 1.5],
    heal: 3,
    enemyShot: 104,
    camera: {
      width: 480,
      height: 270,
      dead: 48,
      lead: 32,
      zoom: 1,
      room: false,
      pixel: true,
      fit: true,
    },
    limits: { shots: 32, numbers: 16, particles: 36, sleep: 500 },
  })
export const quest = { id: 'light', required: 3, reward: 'key', score: 350 } as const
export const items = {
  tea: { max: 5, kind: 'use' },
  key: { max: 1, kind: 'quest' },
  blade: { max: 1, kind: 'weapon' },
  spark: { max: 99, kind: 'loot' },
} as const
export type Item = keyof typeof items
export const objectTypes = [
  'sage',
  'spark',
  'tea',
  'flag',
  'crate',
  'lever',
  'door',
  'spikes',
  'lift',
  'wave',
  'portal',
  'secret',
] as const
const point = { x: z.number().nonnegative(), y: z.number().positive() }
export const levelSchema = z.object({
  id: z.string().regex(/^[a-z]+$/),
  spawn: z.object(point),
  objects: z.array(z.object({ ...point, type: z.enum(objectTypes) })),
  foes: z.array(z.object({ ...point, type: z.enum(enemyTypes) })),
})
export const coast = levelSchema.parse({
  id: 'coast',
  spawn: { x: 54, y: 208 },
  objects: [
    { type: 'sage', x: 117, y: 208 },
    { type: 'spark', x: 196, y: 198 },
    { type: 'tea', x: 276, y: 154 },
    { type: 'secret', x: 316, y: 160 },
    { type: 'crate', x: 366, y: 208 },
    { type: 'spikes', x: 477, y: 208 },
    { type: 'lift', x: 475, y: 159 },
    { type: 'flag', x: 605, y: 208 },
    { type: 'spark', x: 688, y: 154 },
    { type: 'tea', x: 834, y: 208 },
    { type: 'wave', x: 915, y: 208 },
    { type: 'spark', x: 995, y: 198 },
    { type: 'lever', x: 1080, y: 208 },
    { type: 'sage', x: 1190, y: 208 },
    { type: 'door', x: 1320, y: 208 },
    { type: 'portal', x: 1375, y: 208 },
  ],
  foes: [
    { type: 'crab', x: 411, y: 208 },
    { type: 'mage', x: 782, y: 208 },
    { type: 'bat', x: 885, y: 117 },
  ],
})
export type Level = z.infer<typeof levelSchema>
export const tileSchema = z
  .object({
    width: z.int().positive().max(2048),
    height: z.int().positive().max(256),
    tilewidth: z.literal(16),
    tileheight: z.literal(16),
    layers: z.array(
      z.object({ name: z.string(), data: z.array(z.int().min(0).max(3)) }).passthrough(),
    ),
    tilesets: z.array(z.object({ name: z.string() })).min(1),
  })
  .passthrough()
  .refine(
    (m) => m.layers.some((l) => l.name === 'Ground' && l.data.length === m.width * m.height),
    'Invalid Ground tiles',
  )
