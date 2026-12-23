import { z } from 'zod'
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

export type Surface = { x: number; y: number; width: number; height: number; oneWay: boolean }
export function surfaces(data: number[], width: number) {
  const result: Surface[] = []
  data.forEach((id, i) => {
    if (id)
      result.push({
        x: (i % width) * 16,
        y: Math.floor(i / width) * 16,
        width: 16,
        height: 16,
        oneWay: id === 3,
      })
  })
  return result
}
