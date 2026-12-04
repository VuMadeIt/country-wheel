import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { COUNTRIES } from './data/countries'
import { loadFlag, loadStickers, makeSticker, type Sticker } from './wheel/flags'
import { drawSpinFrame } from './wheel/frame'
import { FLAG_W, FRAME_H, FRAME_W } from './wheel/layout'
import { REVEAL_FLAG_W } from './wheel/reveal'
import { TIMING, planSpin, type SpinPlan } from './wheel/spin'

const BACKGROUNDS = [
  { id: 'magenta', label: 'Magenta key', color: '#ff00ff' },
  { id: 'green', label: 'Green key', color: '#00b140' },
  { id: 'black', label: 'Black', color: '#000000' },
  { id: 'none', label: 'Transparent', color: null },
] as const

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [stickers, setStickers] = useState<Map<string, Sticker> | null>(null)
  const [targetName, setTargetName] = useState('')
  const [nearMiss, setNearMiss] = useState(false)
  const [bgId, setBgId] = useState<(typeof BACKGROUNDS)[number]['id']>('magenta')
  const [plan, setPlan] = useState<SpinPlan | null>(null)
  const [big, setBig] = useState<Sticker>()
  const [spinning, setSpinning] = useState(false)
  const frameRef = useRef(0)

  const codes = useMemo(() => COUNTRIES.map((c) => c.code), [])
  const background = BACKGROUNDS.find((b) => b.id === bgId)!.color
  const scene = useMemo(() => (stickers ? { codes, stickers, background } : null), [codes, stickers, background])
  const targetCode = COUNTRIES.find((c) => c.name.toLowerCase() === targetName.trim().toLowerCase())?.code ?? null
  const invalidTarget = targetName.trim() !== '' && !targetCode

  useEffect(() => {
    loadStickers(codes, FLAG_W).then(setStickers)
  }, [codes])

  // Idle: show the opening frame of the next spin.
  const idlePlan = useMemo(() => planSpin(codes, { targetCode: null, nearMiss: false, seed: 7 }), [codes])
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx || !scene || spinning) return
    if (plan) drawSpinFrame(ctx, scene, plan, big, TIMING.duration)
    else drawSpinFrame(ctx, scene, idlePlan, undefined, 0)
  }, [scene, plan, big, spinning, idlePlan])

  async function spin() {
    if (!scene) return
    const next = planSpin(codes, { targetCode, nearMiss })
    const bigSticker = makeSticker(await loadFlag(codes[next.target]), REVEAL_FLAG_W)
    setPlan(next)
    setBig(bigSticker)
    setSpinning(true)
    const ctx = canvasRef.current!.getContext('2d')!
    const t0 = performance.now()
    const tick = (now: number) => {
      const t = Math.min(TIMING.duration, (now - t0) / 1000)
      drawSpinFrame(ctx, scene, next, bigSticker, t)
      if (t < TIMING.duration) frameRef.current = requestAnimationFrame(tick)
      else setSpinning(false)
    }
    cancelAnimationFrame(frameRef.current)
    frameRef.current = requestAnimationFrame(tick)
  }

  const landed = plan ? COUNTRIES.find((c) => c.code === plan.codes[plan.target]) : null

  return (
    <main className="app">
      <div className="stage">
        <canvas ref={canvasRef} width={FRAME_W} height={FRAME_H} />
        {!stickers && <p className="loading">Loading flags…</p>}
      </div>
      <aside className="panel">
        <h1>Country Wheel</h1>
        <label>
          Land on
          <input
            list="country-names"
            placeholder="Random"
            value={targetName}
            onChange={(e) => setTargetName(e.target.value)}
          />
          <datalist id="country-names">
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.name} />
            ))}
          </datalist>
        </label>
        {targetName && !targetCode && <p className="hint">No country called "{targetName}"</p>}
        <label className="row">
          <input type="checkbox" checked={nearMiss} onChange={(e) => setNearMiss(e.target.checked)} />
          Near miss (only just creeps in)
        </label>
        <label>
          Background
          <select value={bgId} onChange={(e) => setBgId(e.target.value as typeof bgId)}>
            {BACKGROUNDS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </label>
        <button className="primary" disabled={!scene || spinning || invalidTarget} onClick={spin}>
          {spinning ? 'Spinning…' : 'Spin'}
        </button>
        {landed && !spinning && <p className="result">Landed on {landed.name}</p>}
      </aside>
    </main>
  )
}
