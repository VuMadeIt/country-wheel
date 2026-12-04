import worldUrl from '../data/world.json?url'
import type { Sticker } from './flags'
import { FRAME_H, FRAME_W } from './layout'
import { TIMING, type SpinPlan } from './spin'

export const REVEAL_FLAG_W = 300

const OCEAN = '#a9dcf3'
const LAND = '#e4e4e8'
const DONE = '#7a7a80'
const BORDER = '#ffffff'
const GLOBE_OCEAN = '#5fb4e6'
const GLOBE_LAND = '#86c97a'
const NAME_INK = '#3a2410'
// Comic Neue is bundled for machines without Comic Sans (Linux, Android).
const NAME_FONT = '"Comic Sans MS", "Comic Sans", "Comic Neue", cursive'

// Where the picked country ends up, and how much of the frame it may fill.
const FOCUS = { x: FRAME_W / 2, y: 1060, w: FRAME_W * 0.6, h: FRAME_H * 0.35 }
const FLAG_Y = 330
const NAME_Y = 540
// Miller units; stops tiny countries (Vatican, Monaco) zooming in absurdly far.
const MIN_BOX = 0.12
const WORLD_VIEW = { scale: FRAME_W / (Math.PI * 2), x: 0, y: 0.125 }

interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface World {
  shapes: Map<string, Path2D>
  others: Path2D
  boxes: Map<string, Box>
  globe: HTMLCanvasElement
}

export interface RevealArt {
  flag: Sticker
  color: string
  name: string
  world: World
}

// Miller cylindrical, y pointing down. Clamped so the poles don't run off to infinity.
function project(lon: number, lat: number): [number, number] {
  const phi = (Math.max(-80, Math.min(84, lat)) * Math.PI) / 180
  return [(lon * Math.PI) / 180, -1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * phi))]
}

type Polygon = number[][]

function ringArea(ring: number[]): number {
  let a = 0
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length
    a += ring[i] * ring[j + 1] - ring[j] * ring[i + 1]
  }
  return Math.abs(a) / 2
}

function meanLon(ring: number[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i += 2) sum += ring[i]
  return sum / (ring.length / 2)
}

// The zoom frames the biggest landmass and any large islands next to it. With `unwrap`, islands across the date
// line (Fiji, New Zealand's Chathams) are shifted next to it instead of drawn
// at the far edge of the map.
function buildPath(polygons: Polygon[], unwrap = false): { path: Path2D; box: Box } {
  const main = polygons.reduce<Polygon | null>((m, p) => (!m || ringArea(p[0]) > ringArea(m[0]) ? p : m), null)
  const ref = main && unwrap ? meanLon(main[0]) : 0
  const path = new Path2D()
  const outer: { box: Box; area: number; main: boolean }[] = []
  for (const rings of polygons) {
    const lon = unwrap ? meanLon(rings[0]) : ref
    const shift = lon - ref > 1800 ? -3600 : ref - lon > 1800 ? 3600 : 0
    rings.forEach((ring, r) => {
      const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
      for (let i = 0; i < ring.length; i += 2) {
        const [x, y] = project((ring[i] + shift) / 10, ring[i + 1] / 10)
        if (i === 0) path.moveTo(x, y)
        else path.lineTo(x, y)
        b.x0 = Math.min(b.x0, x)
        b.y0 = Math.min(b.y0, y)
        b.x1 = Math.max(b.x1, x)
        b.y1 = Math.max(b.y1, y)
      }
      path.closePath()
      if (r === 0) outer.push({ box: b, area: ringArea(ring), main: rings === main })
    })
  }
  // Also frame big neighbouring islands, e.g. both of New Zealand's main islands.
  const m = outer.find((o) => o.main)
  if (!m) return { path, box: { x0: 0, y0: 0, x1: 0, y1: 0 } }
  const reach = Math.max(m.box.x1 - m.box.x0, m.box.y1 - m.box.y0)
  const box = { ...m.box }
  for (const o of outer) {
    const gap = Math.max(o.box.x0 - m.box.x1, m.box.x0 - o.box.x1, o.box.y0 - m.box.y1, m.box.y0 - o.box.y1)
    if (o.area < m.area * 0.2 || gap > reach) continue
    box.x0 = Math.min(box.x0, o.box.x0)
    box.y0 = Math.min(box.y0, o.box.y0)
    box.x1 = Math.max(box.x1, o.box.x1)
    box.y1 = Math.max(box.y1, o.box.y1)
  }
  return { path, box }
}

// A little globe for the wheel hub, centred on the Atlantic.
function makeGlobe(polygons: Polygon[], size: number): HTMLCanvasElement {
  const lon0 = (-30 * Math.PI) / 180
  const lat0 = (20 * Math.PI) / 180
  const r = size / 2 - size * 0.06
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.translate(size / 2, size / 2)
  g.beginPath()
  g.arc(0, 0, r + size * 0.05, 0, Math.PI * 2)
  g.fillStyle = BORDER
  g.fill()
  g.beginPath()
  g.arc(0, 0, r, 0, Math.PI * 2)
  g.fillStyle = GLOBE_OCEAN
  g.fill()
  g.save()
  g.clip()
  const land = new Path2D()
  for (const rings of polygons) {
    const ring = rings[0]
    for (let i = 0; i < ring.length; i += 2) {
      const lon = (ring[i] / 10) * (Math.PI / 180) - lon0
      const lat = (ring[i + 1] / 10) * (Math.PI / 180)
      let x = Math.cos(lat) * Math.sin(lon)
      let y = -(Math.cos(lat0) * Math.sin(lat) - Math.sin(lat0) * Math.cos(lat) * Math.cos(lon))
      // Points on the far side get pinned to the horizon.
      if (Math.sin(lat0) * Math.sin(lat) + Math.cos(lat0) * Math.cos(lat) * Math.cos(lon) < 0) {
        const d = Math.hypot(x, y) || 1
        x /= d
        y /= d
      }
      if (i === 0) land.moveTo(x * r, y * r)
      else land.lineTo(x * r, y * r)
    }
    land.closePath()
  }
  g.fillStyle = GLOBE_LAND
  g.fill(land)
  g.lineWidth = size * 0.006
  g.strokeStyle = BORDER
  g.stroke(land)
  const shade = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r)
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.35)')
  shade.addColorStop(0.6, 'rgba(255, 255, 255, 0)')
  shade.addColorStop(1, 'rgba(20, 60, 90, 0.18)')
  g.fillStyle = shade
  g.fillRect(-r, -r, r * 2, r * 2)
  g.restore()
  return c
}

// Canvas text falls back silently while a font is still loading, so load it up front.
export async function loadNameFont() {
  await Promise.all(['Comic Sans MS', 'Comic Neue'].map((f) => document.fonts.load(`bold 100px "${f}"`)))
}

// Keep the picked country readable when its flag colour is close to the ocean.
export function mapColor(flagHex: string): string {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const c = rgb(flagHex)
  const o = rgb(OCEAN)
  if (Math.hypot(c[0] - o[0], c[1] - o[1], c[2] - o[2]) >= 80) return flagHex
  return `#${c.map((v) => Math.round(v * 0.62).toString(16).padStart(2, '0')).join('')}`
}

let worldPromise: Promise<World> | null = null
export function loadWorld(): Promise<World> {
  worldPromise ??= (async () => {
    const data: { countries: Record<string, Polygon[]>; others: Polygon[] } = await (await fetch(worldUrl)).json()
    const shapes = new Map<string, Path2D>()
    const boxes = new Map<string, Box>()
    for (const [code, polygons] of Object.entries(data.countries)) {
      const { path, box } = buildPath(polygons, true)
      shapes.set(code, path)
      boxes.set(code, box)
    }
    const globe = makeGlobe([...Object.values(data.countries).flat(), ...data.others], 1024)
    return { shapes, boxes, others: buildPath(data.others).path, globe }
  })().catch((e) => {
    worldPromise = null
    throw e
  })
  return worldPromise
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const easeOutBack = (x: number) => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2)

type Ctx = CanvasRenderingContext2D

// The wheel cuts to a full-screen map: not-done countries light grey, done ones
// dark grey, the pick in its flag colour. The camera then flies in on it.
export function drawMapReveal(ctx: Ctx, plan: SpinPlan, art: RevealArt, t: number) {
  const p = t - TIMING.land
  const target = plan.codes[plan.target]
  const pool = new Set(plan.codes)
  const box = art.world.boxes.get(target)!
  const bw = Math.max(box.x1 - box.x0, MIN_BOX)
  const bh = Math.max(box.y1 - box.y0, MIN_BOX)
  const near = {
    scale: Math.min(FOCUS.w / bw, FOCUS.h / bh),
    x: (box.x0 + box.x1) / 2,
    y: (box.y0 + box.y1) / 2,
  }
  const e = easeInOutCubic(clamp01((p - 0.1) / 0.75))
  const scale = Math.exp(lerp(Math.log(WORLD_VIEW.scale), Math.log(near.scale), e))
  // Glide the country's on-screen position to FOCUS, so it never leaves the
  // frame while the zoom outpaces the pan.
  const sx = lerp((near.x - WORLD_VIEW.x) * WORLD_VIEW.scale, 0, e)
  const sy = lerp((near.y - WORLD_VIEW.y) * WORLD_VIEW.scale, 0, e)
  const cx = near.x - sx / scale
  const cy = near.y - sy / scale

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = OCEAN
  ctx.fillRect(0, 0, FRAME_W, FRAME_H)

  ctx.save()
  ctx.translate(FOCUS.x, FOCUS.y)
  ctx.scale(scale, scale)
  ctx.translate(-cx, -cy)
  ctx.lineWidth = 1.6 / scale
  ctx.lineJoin = 'round'
  ctx.strokeStyle = BORDER
  ctx.fillStyle = LAND
  ctx.fill(art.world.others, 'evenodd')
  ctx.stroke(art.world.others)
  for (const [code, path] of art.world.shapes) {
    if (code === target) continue
    ctx.fillStyle = pool.has(code) ? LAND : DONE
    ctx.fill(path, 'evenodd')
    ctx.stroke(path)
  }
  const shape = art.world.shapes.get(target)!
  ctx.fillStyle = art.color
  ctx.fill(shape, 'evenodd')
  ctx.stroke(shape)
  ctx.restore()

  // Small countries get a ring so they can be found before the zoom lands.
  const size = Math.max(box.x1 - box.x0, box.y1 - box.y0) * scale
  if (size < 40) {
    const rx = FOCUS.x + ((box.x0 + box.x1) / 2 - cx) * scale
    const ry = FOCUS.y + ((box.y0 + box.y1) / 2 - cy) * scale
    ctx.beginPath()
    ctx.arc(rx, ry, 30, 0, Math.PI * 2)
    ctx.lineWidth = 11
    ctx.strokeStyle = BORDER
    ctx.stroke()
    ctx.lineWidth = 6
    ctx.strokeStyle = art.color
    ctx.stroke()
  }

  const flagIn = easeOutBack(clamp01((p - 0.05) / 0.3))
  if (flagIn > 0) {
    ctx.save()
    ctx.translate(FRAME_W / 2, FLAG_Y)
    ctx.scale(flagIn, flagIn)
    ctx.drawImage(art.flag, -art.flag.width / 2, -art.flag.height / 2)
    ctx.restore()
  }
  const nameIn = easeOutBack(clamp01((p - 0.12) / 0.3))
  if (nameIn > 0) {
    ctx.save()
    ctx.translate(FRAME_W / 2, NAME_Y)
    ctx.scale(nameIn, nameIn)
    drawName(ctx, art.name)
    ctx.restore()
  }
}

// Comic Sans, white with a dark outline. Long names shrink, then wrap onto two lines.
function drawName(ctx: Ctx, name: string) {
  const maxW = 960
  const fit = (lines: string[], max: number) => {
    ctx.font = `bold 100px ${NAME_FONT}`
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width))
    return Math.min(max, (100 * maxW) / widest)
  }
  let lines = [name]
  let size = fit(lines, 110)
  const words = name.split(' ')
  if (size < 80 && words.length > 1) {
    let best = 1
    let bestDiff = Infinity
    for (let i = 1; i < words.length; i++) {
      const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length)
      if (diff < bestDiff) {
        bestDiff = diff
        best = i
      }
    }
    lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')]
    size = fit(lines, 96)
  }
  ctx.font = `bold ${size}px ${NAME_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = size * 0.16
  ctx.strokeStyle = NAME_INK
  ctx.fillStyle = '#ffffff'
  const lh = size * 1.05
  lines.forEach((line, i) => {
    const y = (i - (lines.length - 1) / 2) * lh
    ctx.strokeText(line, 0, y)
    ctx.fillText(line, 0, y)
  })
}
