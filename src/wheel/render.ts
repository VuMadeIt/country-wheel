import type { Sticker } from './flags'
import {
  CAMERA_FAR,
  CAMERA_NEAR,
  EDGE,
  FLAG_R,
  FRAME_H,
  FRAME_W,
  POINTER_TONE,
  RIM_TONE,
  SLICE_TONES,
  WHEEL_R,
  sliceTones,
} from './layout'
import { kraftPattern } from './textures'

export interface WheelScene {
  codes: string[]
  stickers: Map<string, Sticker>
  background: string | null
}

export interface WheelPose {
  // Clockwise rotation of the wheel, radians.
  angle: number
  // 0 = whole wheel in view, 1 = zoomed in on the pointer.
  zoom: number
  // Pointer deflection, radians.
  pointerTilt: number
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function cameraAt(zoom: number) {
  const scale = Math.exp(lerp(Math.log(CAMERA_FAR.scale), Math.log(CAMERA_NEAR.scale), zoom))
  const z = (scale - CAMERA_FAR.scale) / (CAMERA_NEAR.scale - CAMERA_FAR.scale)
  const topX = lerp(CAMERA_FAR.topX, CAMERA_NEAR.topX, z)
  const topY = lerp(CAMERA_FAR.topY, CAMERA_NEAR.topY, z)
  return { scale, topX, topY, cx: topX, cy: topY + WHEEL_R * scale }
}

const toneCache = new Map<number, number[]>()
function tonesFor(n: number) {
  let c = toneCache.get(n)
  if (!c) toneCache.set(n, (c = sliceTones(n)))
  return c
}

export interface WheelFocus {
  index: number
  // 0..1, how much the other slices are darkened.
  dim: number
}

export function drawWheel(
  ctx: CanvasRenderingContext2D,
  scene: WheelScene,
  pose: WheelPose,
  focus?: WheelFocus,
) {
  const { codes, stickers } = scene
  const n = codes.length
  const step = (Math.PI * 2) / n
  const cam = cameraAt(pose.zoom)
  const tones = tonesFor(n)
  const slicePatterns = SLICE_TONES.map((tone, i) => kraftPattern(ctx, tone, i + 3))
  const px = 1 / cam.scale

  ctx.save()
  ctx.translate(cam.cx, cam.cy)
  ctx.scale(cam.scale, cam.scale)
  ctx.rotate(pose.angle)

  // Only draw slices near the top of the wheel once the camera is close.
  const drawAll = WHEEL_R * cam.scale < FRAME_H * 1.5
  const halfView = (FRAME_W * 0.75) / (WHEEL_R * cam.scale) + step * 2
  const visible = (i: number) => {
    if (drawAll) return true
    let a = (i + 0.5) * step + pose.angle
    a = Math.atan2(Math.sin(a), Math.cos(a))
    return Math.abs(a) <= halfView
  }

  const top = -Math.PI / 2
  const rimW = lerp(22, 40, pose.zoom) * px
  ctx.beginPath()
  ctx.arc(0, 0, WHEEL_R + rimW, 0, Math.PI * 2)
  ctx.fillStyle = kraftPattern(ctx, RIM_TONE, 9)
  ctx.fill()

  for (let i = 0; i < n; i++) {
    if (!visible(i)) continue
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, WHEEL_R, top + i * step, top + (i + 1) * step + 0.0004)
    ctx.closePath()
    ctx.fillStyle = slicePatterns[tones[i]]
    ctx.fill()
  }

  for (let i = 0; i < n; i++) {
    if (!visible(i)) continue
    const sticker = stickers.get(codes[i])
    if (!sticker) continue
    const a = (i + 0.5) * step
    ctx.save()
    ctx.rotate(a)
    ctx.translate(0, -FLAG_R)
    ctx.drawImage(sticker, -sticker.width / 2, -sticker.height / 2)
    ctx.restore()
  }

  if (focus && focus.dim > 0) {
    ctx.beginPath()
    ctx.arc(0, 0, WHEEL_R + rimW, 0, Math.PI * 2)
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, WHEEL_R + rimW, top + (focus.index + 1) * step, top + focus.index * step, true)
    ctx.closePath()
    ctx.fillStyle = `rgba(12, 12, 20, ${0.5 * focus.dim})`
    ctx.fill('evenodd')
  }

  // Hub: a cardboard button on a white sticker backing.
  ctx.rotate(-pose.angle)
  ctx.beginPath()
  ctx.arc(0, 0, WHEEL_R * 0.128, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, 0, WHEEL_R * 0.106, 0, Math.PI * 2)
  ctx.fillStyle = kraftPattern(ctx, RIM_TONE, 2, 128)
  ctx.fill()
  ctx.restore()

  drawPointer(ctx, cam.topX, cam.topY, lerp(0.55, 1, pose.zoom), pose.pointerTilt)
}

// A cardboard cut-out with a white sticker edge. No soft shadow, so keying stays clean.
function drawPointer(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, tilt: number) {
  ctx.save()
  ctx.translate(x, y - 110 * size)
  ctx.rotate(tilt)
  ctx.scale(size, size)
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-58, 0)
  ctx.lineTo(58, 0)
  ctx.lineTo(0, 140)
  ctx.closePath()
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = EDGE
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-44, 10)
  ctx.lineTo(44, 10)
  ctx.lineTo(0, 122)
  ctx.closePath()
  ctx.fillStyle = kraftPattern(ctx, POINTER_TONE, 5, 128)
  ctx.fill()
  ctx.restore()
}

export function clearFrame(ctx: CanvasRenderingContext2D, background: string | null) {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, FRAME_W, FRAME_H)
  } else {
    ctx.clearRect(0, 0, FRAME_W, FRAME_H)
  }
}

export function flagScreenPosition(scene: WheelScene, pose: WheelPose, index: number) {
  const cam = cameraAt(pose.zoom)
  const a = ((index + 0.5) * Math.PI * 2) / scene.codes.length + pose.angle
  return {
    x: cam.cx + Math.sin(a) * FLAG_R * cam.scale,
    y: cam.cy - Math.cos(a) * FLAG_R * cam.scale,
    rotation: a,
    scale: cam.scale,
  }
}
