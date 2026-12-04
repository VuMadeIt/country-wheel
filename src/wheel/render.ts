import type { Sticker } from './flags'
import {
  CAMERA_FAR,
  CAMERA_NEAR,
  FLAG_R,
  FRAME_H,
  FRAME_W,
  INK,
  WHEEL_R,
  sliceColors,
} from './layout'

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

const colorCache = new Map<number, string[]>()
function colorsFor(n: number) {
  let c = colorCache.get(n)
  if (!c) colorCache.set(n, (c = sliceColors(n)))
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
  const colors = colorsFor(n)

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
  for (let i = 0; i < n; i++) {
    if (!visible(i)) continue
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, WHEEL_R, top + i * step, top + (i + 1) * step + 0.0004)
    ctx.closePath()
    ctx.fillStyle = colors[i]
    ctx.fill()
  }

  const px = 1 / cam.scale
  const sepWidth = lerp(0.6, 5, pose.zoom) * px
  ctx.strokeStyle = INK
  ctx.lineWidth = sepWidth
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < n; i++) {
    if (!visible(i) && !visible((i + n - 1) % n)) continue
    const a = top + i * step
    ctx.moveTo(Math.cos(a) * WHEEL_R * 0.08, Math.sin(a) * WHEEL_R * 0.08)
    ctx.lineTo(Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R)
  }
  ctx.stroke()

  for (let i = 0; i < n; i++) {
    if (!visible(i)) continue
    const sticker = stickers.get(codes[i])
    if (!sticker) continue
    const a = (i + 0.5) * step
    ctx.save()
    ctx.rotate(a)
    ctx.translate(0, -FLAG_R)
    ctx.drawImage(sticker, -sticker.width / 2, -sticker.height / 2 + 6)
    ctx.restore()
  }

  // Rim and pegs
  ctx.lineWidth = lerp(4, 12, pose.zoom) * px
  ctx.beginPath()
  ctx.arc(0, 0, WHEEL_R, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  const pegR = lerp(1.6, 9, pose.zoom) * px
  for (let i = 0; i < n; i++) {
    if (!visible(i) && !visible((i + n - 1) % n)) continue
    const a = top + i * step
    const r = WHEEL_R - pegR * 2.2
    ctx.beginPath()
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, pegR, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = pegR * 0.5
    ctx.stroke()
  }

  if (focus && focus.dim > 0) {
    ctx.beginPath()
    ctx.arc(0, 0, WHEEL_R + ctx.lineWidth, 0, Math.PI * 2)
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, WHEEL_R + ctx.lineWidth, top + (focus.index + 1) * step, top + focus.index * step, true)
    ctx.closePath()
    ctx.fillStyle = `rgba(12, 12, 20, ${0.5 * focus.dim})`
    ctx.fill('evenodd')
  }

  // Hub
  ctx.rotate(-pose.angle)
  ctx.beginPath()
  ctx.arc(0, 0, WHEEL_R * 0.085, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.lineWidth = 4 * px
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 0, WHEEL_R * 0.03, 0, Math.PI * 2)
  ctx.fillStyle = INK
  ctx.fill()
  ctx.restore()

  drawPointer(ctx, cam.topX, cam.topY, lerp(0.55, 1, pose.zoom), pose.pointerTilt)
}

function drawPointer(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, tilt: number) {
  const w = 62 * size
  const h = 92 * size
  ctx.save()
  ctx.translate(x, y - h * 0.62)
  ctx.rotate(tilt)
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-w / 2, 0)
  ctx.quadraticCurveTo(0, -h * 0.22, w / 2, 0)
  ctx.lineTo(w * 0.07, h * 0.86)
  ctx.quadraticCurveTo(0, h * 0.96, -w * 0.07, h * 0.86)
  ctx.closePath()
  ctx.shadowColor = 'rgba(0,0,0,0.3)'
  ctx.shadowBlur = 10 * size
  ctx.shadowOffsetY = 5 * size
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.lineWidth = 7 * size
  ctx.strokeStyle = INK
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, h * 0.02, 9 * size, 0, Math.PI * 2)
  ctx.fillStyle = INK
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
    y: cam.cy - Math.cos(a) * FLAG_R * cam.scale + 6 * cam.scale,
    rotation: a,
    scale: cam.scale,
  }
}
