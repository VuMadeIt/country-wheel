import { useEffect, useRef, useState } from 'react'
import './App.css'
import { COUNTRIES } from './data/countries'
import { loadStickers, type Sticker } from './wheel/flags'
import { FLAG_W, FRAME_H, FRAME_W } from './wheel/layout'
import { clearFrame, drawWheel } from './wheel/render'

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [stickers, setStickers] = useState<Map<string, Sticker> | null>(null)
  const [zoom, setZoom] = useState(1)
  const codes = COUNTRIES.map((c) => c.code)

  useEffect(() => {
    loadStickers(
      COUNTRIES.map((c) => c.code),
      FLAG_W,
    ).then(setStickers)
  }, [])

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx || !stickers) return
    clearFrame(ctx, '#00b140')
    drawWheel(ctx, { codes, stickers, background: '#00b140' }, { angle: 0.004, zoom, pointerTilt: 0 })
  })

  return (
    <main className="app">
      <div className="stage">
        <canvas ref={canvasRef} width={FRAME_W} height={FRAME_H} />
        {!stickers && <p className="loading">Loading flags…</p>}
      </div>
      <aside className="panel">
        <label>
          Zoom
          <input type="range" min={0} max={1} step={0.01} value={zoom} onChange={(e) => setZoom(+e.target.value)} />
        </label>
      </aside>
    </main>
  )
}
