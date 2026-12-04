import { mulberry32 } from './random'

const cache = new Map<string, HTMLCanvasElement>()

// A tileable-enough square of kraft cardboard: grain noise plus short fibres.
export function kraft(base: string, seed: number, size = 512): HTMLCanvasElement {
  const key = `${base}:${seed}:${size}`
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = base
  g.fillRect(0, 0, size, size)
  const rand = mulberry32(seed)
  const img = g.getImageData(0, 0, size, size)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * 22
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n * 0.8
  }
  g.putImageData(img, 0, 0)
  g.globalAlpha = 0.18
  for (let i = 0; i < (size * size) / 900; i++) {
    const a = rand() * Math.PI
    const len = 6 + rand() * 22
    const x = rand() * size
    const y = rand() * size
    g.strokeStyle = rand() < 0.5 ? '#6b4a26' : '#f3d7ac'
    g.lineWidth = 0.6 + rand() * 1.2
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
    g.stroke()
  }
  cache.set(key, c)
  return c
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
const patterns = new WeakMap<Ctx, Map<string, CanvasPattern>>()

// Patterns belong to a context, so the preview and the export canvas each get their own.
export function kraftPattern(ctx: Ctx, base: string, seed: number, size = 512): CanvasPattern {
  let byKey = patterns.get(ctx)
  if (!byKey) patterns.set(ctx, (byKey = new Map()))
  const key = `${base}:${seed}:${size}`
  let p = byKey.get(key)
  if (!p) byKey.set(key, (p = ctx.createPattern(kraft(base, seed, size), 'repeat')!))
  return p
}
