import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import { COUNTRIES } from './data/countries'
import { flagColor, loadFlag, loadStickers, makeFlag, type Sticker } from './wheel/flags'
import { drawSpinFrame } from './wheel/frame'
import { FLAG_W, FRAME_H, FRAME_W } from './wheel/layout'
import { REVEAL_FLAG_W, loadNameFont, loadWorld, mapColor, type RevealArt } from './wheel/map'
import { TIMING, planSpin, type SpinPlan } from './wheel/spin'
import { buildCues, loadSounds, renderAudio, scheduleCues } from './audio/sfx'
import { exportMp4 } from './export/video'
import { loadDone, saveDone } from './state/done'

const BACKGROUNDS = [
  { id: 'magenta', label: 'Magenta key', color: '#ff00ff' },
  { id: 'green', label: 'Green key', color: '#00b140' },
  { id: 'black', label: 'Black', color: '#000000' },
] as const

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [stickers, setStickers] = useState<Map<string, Sticker> | null>(null)
  const [globe, setGlobe] = useState<HTMLCanvasElement | null>(null)
  const [targetName, setTargetName] = useState('')
  const [nearMiss, setNearMiss] = useState(false)
  const [bgId, setBgId] = useState<(typeof BACKGROUNDS)[number]['id']>('magenta')
  const [plan, setPlan] = useState<SpinPlan | null>(null)
  const [art, setArt] = useState<RevealArt>()
  const [spinning, setSpinning] = useState(false)
  const [sound, setSound] = useState(true)
  const [exportProgress, setExportProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const frameRef = useRef(0)
  const audioRef = useRef<AudioContext | null>(null)
  const stopAudioRef = useRef<(() => void) | null>(null)
  const [done, setDone] = useState<string[]>(loadDone)

  const allCodes = useMemo(() => COUNTRIES.map((c) => c.code), [])
  const codes = useMemo(() => allCodes.filter((c) => !done.includes(c)), [allCodes, done])
  const available = COUNTRIES.filter((c) => !done.includes(c.code))
  const background = BACKGROUNDS.find((b) => b.id === bgId)!.color
  const scene = useMemo(
    () => (stickers ? { codes, stickers, background, globe } : null),
    [codes, stickers, background, globe],
  )
  const targetCode = available.find((c) => c.name.toLowerCase() === targetName.trim().toLowerCase())?.code ?? null
  const invalidTarget = targetName.trim() !== '' && !targetCode

  useEffect(() => {
    loadStickers(allCodes, FLAG_W).then(setStickers)
    loadSounds().catch(() => setError('Could not load sound effects'))
    loadWorld()
      .then((w) => setGlobe(w.globe))
      .catch(() => setError('Could not load the world map'))
  }, [allCodes])

  function updateDone(next: string[]) {
    if (!saveDone(next)) setError("Couldn't save the done list in this browser, so it resets on reload")
    // Keep the previewed spin so it can still be exported after marking its winner done.
    setDone(next)
  }

  // Idle: show the opening frame of the next spin.
  const idlePlan = useMemo(() => planSpin(codes, { targetCode: null, nearMiss: false, seed: 7 }), [codes])
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx || !scene || spinning) return
    if (plan) drawSpinFrame(ctx, scene, plan, art, TIMING.duration)
    else drawSpinFrame(ctx, scene, idlePlan, undefined, 0)
  }, [scene, plan, art, spinning, idlePlan])

  async function prepare() {
    const next = planSpin(codes, { targetCode, nearMiss })
    const code = codes[next.target]
    const [img, world] = await Promise.all([loadFlag(code), loadWorld(), loadNameFont()])
    const nextArt: RevealArt = {
      flag: makeFlag(img, REVEAL_FLAG_W),
      color: mapColor(flagColor(img)),
      name: COUNTRIES.find((c) => c.code === code)!.name,
      world,
    }
    setPlan(next)
    setArt(nextArt)
    return { next, nextArt }
  }

  async function spin() {
    if (!scene) return
    setError(null)
    const { next, nextArt } = await prepare()
    setSpinning(true)
    stopAudioRef.current?.()
    stopAudioRef.current = null
    let t0 = performance.now()
    if (sound) {
      try {
        const audio = (audioRef.current ??= new AudioContext())
        await audio.resume()
        const bank = await loadSounds()
        const startAt = audio.currentTime + 0.05
        stopAudioRef.current = scheduleCues(audio, bank, buildCues(next), startAt)
        t0 = performance.now() + 50
      } catch {
        setError('Sound effects failed to load, so this spin is silent')
        t0 = performance.now()
      }
    }
    const ctx = canvasRef.current!.getContext('2d')!
    const tick = (now: number) => {
      const t = Math.min(TIMING.duration, Math.max(0, (now - t0) / 1000))
      drawSpinFrame(ctx, scene, next, nextArt, t)
      if (t < TIMING.duration) frameRef.current = requestAnimationFrame(tick)
      else setSpinning(false)
    }
    cancelAnimationFrame(frameRef.current)
    frameRef.current = requestAnimationFrame(tick)
  }

  async function exportVideo() {
    if (!scene) return
    setError(null)
    setExportProgress(0)
    try {
      // Export replays the last spin you previewed; spin first to change it.
      const current = plan && art ? { next: plan, nextArt: art } : await prepare()
      const audio = await renderAudio(await loadSounds(), buildCues(current.next), TIMING.duration)
      const blob = await exportMp4({
        width: FRAME_W,
        height: FRAME_H,
        duration: TIMING.duration,
        audio,
        drawFrame: (ctx, t) =>
          drawSpinFrame(ctx as unknown as CanvasRenderingContext2D, scene, current.next, current.nextArt, t),
        onProgress: setExportProgress,
      })
      const name = COUNTRIES.find((c) => c.code === current.next.codes[current.next.target])!.name
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `wheel-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.mp4`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setExportProgress(null)
    }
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
        <p className="count">
          {codes.length} left · {done.length} done
        </p>
        <label>
          Land on
          <input
            list="country-names"
            placeholder="Random"
            value={targetName}
            onChange={(e) => setTargetName(e.target.value)}
          />
          <datalist id="country-names">
            {available.map((c) => (
              <option key={c.code} value={c.name} />
            ))}
          </datalist>
        </label>
        {targetName && !targetCode && (
          <p className="hint">
            {done.some((c) => COUNTRIES.find((x) => x.code === c)?.name.toLowerCase() === targetName.trim().toLowerCase())
              ? `${targetName} is already done`
              : `No country called "${targetName}"`}
          </p>
        )}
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
        <label className="row">
          <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
          Sound in preview
        </label>
        <button className="primary" disabled={!scene || spinning || exportProgress !== null || codes.length === 0 || invalidTarget} onClick={spin}>
          {spinning ? 'Spinning…' : 'Spin'}
        </button>
        <button disabled={!scene || spinning || exportProgress !== null || (invalidTarget && !plan)} onClick={exportVideo}>
          {exportProgress !== null
            ? `Exporting… ${Math.round(exportProgress * 100)}%`
            : plan
              ? `Export this spin (${TIMING.duration}s MP4)`
              : `Export ${TIMING.duration}s MP4`}
        </button>
        {landed && !spinning && <p className="result">Landed on {landed.name}</p>}
        {landed && !spinning && exportProgress === null && !done.includes(landed.code) && (
          <button onClick={() => updateDone([...done, landed.code])}>Mark {landed.name} done (removes it)</button>
        )}
        {done.length > 0 && (
          <details className="done">
            <summary>Done countries</summary>
            <ul>
              {done.map((code) => (
                <li key={code}>
                  {COUNTRIES.find((c) => c.code === code)?.name ?? code}
                  <button onClick={() => updateDone(done.filter((c) => c !== code))}>Put back</button>
                </li>
              ))}
            </ul>
            <button onClick={() => confirm('Put every country back on the wheel?') && updateDone([])}>Reset all</button>
          </details>
        )}
        {error && <p className="hint">{error}</p>}
      </aside>
    </main>
  )
}
