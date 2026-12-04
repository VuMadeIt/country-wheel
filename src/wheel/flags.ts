const flagUrls = import.meta.glob('/node_modules/flag-icons/flags/4x3/*.svg', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>

const urlByCode = new Map<string, string>()
for (const [path, url] of Object.entries(flagUrls)) {
  const code = path.split('/').pop()!.replace('.svg', '')
  urlByCode.set(code, url)
}

const FLAG_W = 640
const FLAG_H = 480
const imageCache = new Map<string, Promise<HTMLImageElement>>()

// The flag SVGs only carry a viewBox, so give them an explicit size before
// rasterising; otherwise browsers fall back to a 300x150 intrinsic box.
export function loadFlag(code: string): Promise<HTMLImageElement> {
  let cached = imageCache.get(code)
  if (cached) return cached
  cached = (async () => {
    const url = urlByCode.get(code)
    if (!url) throw new Error(`No flag for ${code}`)
    const svg = await (await fetch(url)).text()
    const sized = svg.replace('<svg ', `<svg width="${FLAG_W}" height="${FLAG_H}" `)
    const blob = new Blob([sized], { type: 'image/svg+xml' })
    const img = new Image()
    img.decoding = 'async'
    img.src = URL.createObjectURL(blob)
    await img.decode()
    return img
  })()
  imageCache.set(code, cached)
  return cached
}

export type Sticker = HTMLCanvasElement


// Bend a flat image into a gentle wave by shifting 2px columns, then shade the folds.
function wave(
  flat: HTMLCanvasElement,
  amp: number,
  light: number,
  dark: number,
  shadow: { color: string; blur: number; y: number },
): HTMLCanvasElement {
  const sp = Math.ceil(shadow.blur + shadow.y)
  const out = document.createElement('canvas')
  out.width = flat.width + sp * 2
  out.height = Math.ceil(flat.height + amp * 2 + sp * 2)
  const o = out.getContext('2d')!
  const strips = Math.ceil(flat.width / 2)
  const phase = (sx: number) => (sx / flat.width) * Math.PI * 1.6
  o.save()
  o.shadowColor = shadow.color
  o.shadowBlur = shadow.blur
  o.shadowOffsetY = shadow.y
  for (let i = 0; i < strips; i++) {
    const sx = i * 2
    o.drawImage(flat, sx, 0, 2, flat.height, sp + sx, sp + amp + Math.sin(phase(sx)) * amp, 2.4, flat.height)
  }
  o.restore()
  o.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < strips; i++) {
    const sx = i * 2
    const d = Math.cos(phase(sx))
    o.fillStyle = d > 0 ? `rgba(255,255,255,${light * d})` : `rgba(0,0,0,${-dark * d})`
    o.fillRect(sp + sx, 0, 2.4, out.height)
  }
  return out
}

// A real-looking flag: a light wave and a soft shadow, no sticker gloss.
export function makeFlag(img: HTMLImageElement, flagWidth: number): Sticker {
  const w = flagWidth
  const h = (w * FLAG_H) / FLAG_W
  const pad = 2
  const flat = document.createElement('canvas')
  flat.width = Math.ceil(w + pad * 2)
  flat.height = Math.ceil(h + pad * 2)
  const g = flat.getContext('2d')!
  g.beginPath()
  g.roundRect(pad, pad, w, h, w * 0.015)
  g.save()
  g.clip()
  g.drawImage(img, pad, pad, w, h)
  g.restore()
  g.lineWidth = 1.5
  g.strokeStyle = 'rgba(0, 0, 0, 0.15)'
  g.stroke()
  return wave(flat, h * 0.04, 0.1, 0.08, { color: 'rgba(0, 0, 0, 0.25)', blur: w * 0.06, y: w * 0.03 })
}

// The flag's main colour: the most common saturated shade, ignoring white, black and grey.
export function flagColor(img: HTMLImageElement): string {
  const c = document.createElement('canvas')
  c.width = 80
  c.height = 60
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0, c.width, c.height)
  const { data } = g.getImageData(0, 0, c.width, c.height)
  const buckets = new Map<number, [number, number, number, number]>()
  for (let i = 0; i < data.length; i += 4) {
    const [r, gr, b] = [data[i], data[i + 1], data[i + 2]]
    if (Math.max(r, gr, b) - Math.min(r, gr, b) < 60) continue
    const key = ((r >> 5) << 6) | ((gr >> 5) << 3) | (b >> 5)
    const acc = buckets.get(key) ?? [0, 0, 0, 0]
    acc[0]++
    acc[1] += r
    acc[2] += gr
    acc[3] += b
    buckets.set(key, acc)
  }
  let best: [number, number, number, number] | null = null
  for (const acc of buckets.values()) if (!best || acc[0] > best[0]) best = acc
  if (!best) return '#d23a2e'
  const hex = (v: number) => Math.round(v / best[0]).toString(16).padStart(2, '0')
  return `#${hex(best[1])}${hex(best[2])}${hex(best[3])}`
}

export async function loadStickers(codes: string[], flagWidth: number) {
  const entries = await Promise.all(
    codes.map(async (code) => [code, makeFlag(await loadFlag(code), flagWidth)] as const),
  )
  return new Map(entries)
}
