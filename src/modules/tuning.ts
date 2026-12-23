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
export const enemyTypes = ['melee', 'ranged', 'flying'] as const
export type Enemy = (typeof enemyTypes)[number]
export const enemies = z.record(z.enum(enemyTypes), foe).parse({
  melee: { hp: 3, speed: 38, reach: 21, aggro: 116, cooldown: 1, damage: 1 },
  ranged: { hp: 3, speed: 27, reach: 155, aggro: 211, cooldown: 1.8, damage: 1 },
  flying: { hp: 2, speed: 54, reach: 21, aggro: 148, cooldown: 1.3, damage: 1 },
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
