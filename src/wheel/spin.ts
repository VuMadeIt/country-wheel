import { mulberry32 } from './random'
import type { WheelPose } from './render'

export const TIMING = {
  windup: 0.18,
  zoomStart: 0.3,
  zoomEnd: 1.5,
  land: 4.5,
  duration: 6,
}

const TURNS = 2
const WINDUP = 0.6 // slices pulled back before the spin
const MAX_TILT = 0.42

export interface SpinPlan {
  codes: string[]
  target: number
  seed: number
  startAngle: number
  endAngle: number
}

export interface SpinOptions {
  targetCode: string | null
  nearMiss: boolean
  seed?: number
}

export function planSpin(codes: string[], opts: SpinOptions): SpinPlan {
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31)
  const rand = mulberry32(seed)
  const n = codes.length
  const step = (Math.PI * 2) / n
  let target = opts.targetCode ? codes.indexOf(opts.targetCode) : -1
  if (target < 0) target = Math.floor(rand() * n)

  // frac is where the pointer rests inside the slice; it counts down as the
  // wheel turns, so ~0.93 means it only just crept in.
  const frac = opts.nearMiss ? 0.9 + rand() * 0.06 : 0.28 + rand() * 0.44
  const startAngle = rand() * Math.PI * 2
  const restPhi = (target + frac) * step
  const spinFrom = startAngle - WINDUP * step
  const m = Math.ceil((spinFrom + TURNS * Math.PI * 2 + restPhi) / (Math.PI * 2))
  const endAngle = m * Math.PI * 2 - restPhi
  return { codes, target, seed, startAngle, endAngle }
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smoothstep = (x: number) => x * x * (3 - 2 * x)
const spinEase = (u: number) => 1 - Math.pow(1 - u, 4)

export function angleAt(plan: SpinPlan, t: number): number {
  const step = (Math.PI * 2) / plan.codes.length
  const pulled = plan.startAngle - WINDUP * step
  if (t < TIMING.windup) {
    const u = clamp01(t / TIMING.windup)
    return plan.startAngle - WINDUP * step * Math.sin((u * Math.PI) / 2)
  }
  const u = clamp01((t - TIMING.windup) / (TIMING.land - TIMING.windup))
  return pulled + (plan.endAngle - pulled) * spinEase(u)
}

export function zoomAt(t: number): number {
  return smoothstep(clamp01((t - TIMING.zoomStart) / (TIMING.zoomEnd - TIMING.zoomStart)))
}

function slicePhase(plan: SpinPlan, angle: number) {
  const step = (Math.PI * 2) / plan.codes.length
  const x = -angle / step
  return x - Math.floor(x)
}

export function poseAt(plan: SpinPlan, t: number): WheelPose {
  const angle = angleAt(plan, t)
  const step = (Math.PI * 2) / plan.codes.length
  const speed = Math.abs(angleAt(plan, t + 1 / 120) - angle) * 120 / step
  let pointerTilt: number
  if (speed > 14) {
    pointerTilt = -MAX_TILT * (0.55 + 0.12 * Math.sin(t * 90))
  } else {
    // A peg pushes the pointer tip over as it arrives, then lets it snap back.
    const frac = slicePhase(plan, angle)
    const push = frac < 0.2 ? 1 - frac / 0.2 : 0
    const settle = frac > 0.8 ? Math.sin(((frac - 0.8) / 0.2) * Math.PI) * 0.18 : 0
    pointerTilt = -MAX_TILT * push + MAX_TILT * settle * Math.min(1, speed / 3)
  }
  return { angle, zoom: zoomAt(t), pointerTilt }
}

// Peg crossings, spaced out so the fast part sounds like a ratchet, not a buzz.
export function tickTimes(plan: SpinPlan, minGap = 0.032): number[] {
  const step = (Math.PI * 2) / plan.codes.length
  const out: number[] = []
  let prev = Math.floor(-angleAt(plan, 0) / step)
  let last = -1
  for (let t = 0.0005; t <= TIMING.land + 0.05; t += 0.0005) {
    const idx = Math.floor(-angleAt(plan, t) / step)
    if (idx !== prev) {
      if (t - last >= minGap) {
        out.push(t)
        last = t
      }
      prev = idx
    }
  }
  return out
}
