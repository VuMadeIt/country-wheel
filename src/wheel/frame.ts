import type { Sticker } from './flags'
import { clearFrame, drawWheel, type WheelScene } from './render'
import { drawReveal, revealDim } from './reveal'
import { poseAt, type SpinPlan } from './spin'

export function drawSpinFrame(
  ctx: CanvasRenderingContext2D,
  scene: WheelScene,
  plan: SpinPlan,
  big: Sticker | undefined,
  t: number,
) {
  // Draw the wheel as it was when the spin was planned, even if the pool changed since.
  scene = { ...scene, codes: plan.codes }
  clearFrame(ctx, scene.background)
  drawWheel(ctx, scene, poseAt(plan, t), { index: plan.target, dim: revealDim(t) })
  drawReveal(ctx, plan, scene, big, t)
}
