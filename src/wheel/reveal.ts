import type { Sticker } from './flags'
import { FLAG_W, FRAME_W, INK } from './layout'
import { mulberry32 } from './random'
import { TIMING, poseAt, type SpinPlan } from './spin'
import { flagScreenPosition, type WheelScene } from './render'

export const REVEAL_FLAG_W = 560
const END = { x: FRAME_W / 2, y: 820 }
const POP_AT = 0.08
const POP_DUR = 0.5
const CONFETTI_AT = 0.16
const CONFETTI_COLORS = ['#e8402f', '#2c6de0', '#ffc531', '#2fa75a', '#ffffff', '#ff7eb6', '#8b5cf6']
// Rays and confetti stay fully opaque so chroma keying leaves no tinted halo.
const RAY_COLORS = ['#ffe58a', '#fff6d6']

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const easeOutBack = (x: number) => {
  const c1 = 1.9
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)
}
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function revealDim(t: number) {
  return easeOutCubic(clamp01((t - TIMING.land) / 0.3))
}

interface Particle {
  vx: number
  vy: number
  size: number
  rot: number
  spin: number
  flip: number
  round: boolean
  color: string
}

const particleCache = new Map<number, Particle[]>()
function particles(seed: number): Particle[] {
  let list = particleCache.get(seed)
  if (list) return list
  const rand = mulberry32(seed ^ 0x5eed)
  list = Array.from({ length: 120 }, () => {
    const a = -Math.PI / 2 + (rand() - 0.5) * 2.8
    const v = 900 + rand() * 1700
    return {
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      size: 12 + rand() * 14,
      rot: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 16,
      flip: 4 + rand() * 10,
      round: rand() < 0.3,
      color: CONFETTI_COLORS[Math.floor(rand() * CONFETTI_COLORS.length)],
    }
  })
  particleCache.set(seed, list)
  return list
}

export function drawReveal(
  ctx: CanvasRenderingContext2D,
  plan: SpinPlan,
  scene: WheelScene,
  big: Sticker | undefined,
  t: number,
) {
  const p = t - TIMING.land
  if (p < POP_AT || !big) return
  const q = clamp01((p - POP_AT) / POP_DUR)
  const e = easeOutBack(q)
  const from = flagScreenPosition(scene, poseAt(plan, TIMING.land), plan.target)
  const x = lerp(from.x, END.x, easeOutCubic(q))
  const y = lerp(from.y, END.y, e)
  const startScale = (FLAG_W / REVEAL_FLAG_W) * from.scale
  const scale = lerp(startScale, 1, e)
  const wobble = Math.sin(p * 9) * 0.06 * Math.exp(-p * 2.5)
  const rotation = lerp(from.rotation, 0, easeOutCubic(q)) + wobble

  // Sunburst
  const rays = clamp01((p - POP_AT - 0.05) / 0.45)
  if (rays > 0) {
    const r = 470 * easeOutBack(rays)
    const count = 14
    ctx.save()
    ctx.translate(END.x, END.y)
    ctx.rotate(p * 0.5)
    for (let i = 0; i < count; i++) {
      const a0 = (i / count) * Math.PI * 2
      const a1 = a0 + (Math.PI * 2) / count / 2
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, r, a0, a1)
      ctx.closePath()
      ctx.fillStyle = RAY_COLORS[i % 2]
      ctx.fill()
      ctx.lineWidth = 5
      ctx.strokeStyle = INK
      ctx.stroke()
    }
    ctx.restore()
  }

  // Shockwave ring
  const ring = clamp01((p - POP_AT) / 0.45)
  if (ring > 0 && ring < 1) {
    ctx.beginPath()
    ctx.arc(END.x, END.y, 120 + 560 * easeOutCubic(ring), 0, Math.PI * 2)
    ctx.lineWidth = 26 * (1 - ring)
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
  }

  drawConfetti(ctx, plan.seed, p - CONFETTI_AT)

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)
  ctx.scale(scale, scale)
  ctx.drawImage(big, -big.width / 2, -big.height / 2)
  ctx.restore()
}

function drawConfetti(ctx: CanvasRenderingContext2D, seed: number, tau: number) {
  if (tau <= 0) return
  const k = 1.8
  const g = 2600
  const f = (1 - Math.exp(-k * tau)) / k
  for (const pt of particles(seed)) {
    const px = END.x + pt.vx * f
    const py = END.y + pt.vy * f + (g * (tau - f)) / k
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(pt.rot + pt.spin * tau)
    ctx.scale(1, Math.cos(pt.flip * tau))
    ctx.fillStyle = pt.color
    ctx.strokeStyle = INK
    ctx.lineWidth = 2.5
    ctx.beginPath()
    if (pt.round) ctx.arc(0, 0, pt.size * 0.45, 0, Math.PI * 2)
    else ctx.rect(-pt.size * 0.35, -pt.size * 0.6, pt.size * 0.7, pt.size * 1.2)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
}
