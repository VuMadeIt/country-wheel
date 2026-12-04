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

// A flag as a rounded sticker: white border, thin dark outline, soft shadow.
export function makeSticker(img: HTMLImageElement, flagWidth: number): Sticker {
  const fw = flagWidth
  const fh = (fw * FLAG_H) / FLAG_W
  const border = Math.round(fw * 0.07)
  const shadow = Math.round(fw * 0.06)
  const radius = fh * 0.14
  const w = fw + border * 2
  const h = fh + border * 2
  const c = document.createElement('canvas')
  c.width = Math.ceil(w + shadow * 2)
  c.height = Math.ceil(h + shadow * 3)
  const ctx = c.getContext('2d')!
  const x = shadow
  const y = shadow

  ctx.save()
  ctx.shadowColor = 'rgba(20, 20, 30, 0.28)'
  ctx.shadowBlur = shadow
  ctx.shadowOffsetY = shadow * 0.5
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius + border)
  ctx.fill()
  ctx.restore()

  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x + border, y + border, fw, fh, radius)
  ctx.clip()
  ctx.drawImage(img, x + border, y + border, fw, fh)
  ctx.restore()

  ctx.lineWidth = Math.max(1.5, fw * 0.012)
  ctx.strokeStyle = 'rgba(20, 20, 30, 0.35)'
  ctx.beginPath()
  ctx.roundRect(x + border, y + border, fw, fh, radius)
  ctx.stroke()

  ctx.lineWidth = Math.max(2, fw * 0.018)
  ctx.strokeStyle = '#1d1d22'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius + border)
  ctx.stroke()
  return c
}

export async function loadStickers(codes: string[], flagWidth: number) {
  const entries = await Promise.all(
    codes.map(async (code) => [code, makeSticker(await loadFlag(code), flagWidth)] as const),
  )
  return new Map(entries)
}
