import { drawMapReveal, type RevealArt } from './map'
import { clearFrame, drawWheel, type WheelScene } from './render'
import { TIMING, poseAt, type SpinPlan } from './spin'

export function drawSpinFrame(
  ctx: CanvasRenderingContext2D,
  scene: WheelScene,
  plan: SpinPlan,
  art: RevealArt | undefined,
  t: number,
) {
  if (art && t >= TIMING.land) {
    drawMapReveal(ctx, plan, art, t)
    return
  }
  // Draw the wheel as it was when the spin was planned, even if the pool changed since.
  scene = { ...scene, codes: plan.codes }
  clearFrame(ctx, scene.background)
  drawWheel(ctx, scene, poseAt(plan, t))
}
