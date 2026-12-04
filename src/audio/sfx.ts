import { TIMING, tickTimes, type SpinPlan } from '../wheel/spin'

const NAMES = ['tick', 'whoosh'] as const
type SoundName = (typeof NAMES)[number]
export type SoundBank = Map<SoundName, AudioBuffer>

export interface Cue {
  name: SoundName
  at: number
  gain: number
  rate?: number
  fadeOutAt?: number
  fadeLength?: number
}

let bankPromise: Promise<SoundBank> | null = null
export function loadSounds(): Promise<SoundBank> {
  bankPromise ??= (async () => {
    const ctx = new OfflineAudioContext(2, 1, 48000)
    const entries = await Promise.all(
      NAMES.map(async (name) => {
        const data = await (await fetch(`${import.meta.env.BASE_URL}sfx/${name}.mp3`)).arrayBuffer()
        return [name, await ctx.decodeAudioData(data)] as const
      }),
    )
    return new Map(entries)
  })().catch((e) => {
    bankPromise = null
    throw e
  })
  return bankPromise
}

// Only the spin makes noise: a whoosh as it lets go, then a tick per peg.
export function buildCues(plan: SpinPlan): Cue[] {
  const cues: Cue[] = [{ name: 'whoosh', at: TIMING.windup - 0.06, gain: 0.8 }]
  tickTimes(plan, 0.045).forEach((at, i) => {
    cues.push({ name: 'tick', at, gain: 0.55, rate: 0.94 + ((i * 7919) % 13) / 100 })
  })
  return cues
}

export function scheduleCues(ctx: BaseAudioContext, bank: SoundBank, cues: Cue[], startAt: number) {
  const sources: AudioBufferSourceNode[] = []
  // Layered hits clip without a limiter on the bus.
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.knee.value = 6
  limiter.ratio.value = 12
  limiter.attack.value = 0.003
  limiter.release.value = 0.15
  const master = ctx.createGain()
  master.gain.value = 0.8
  limiter.connect(master).connect(ctx.destination)
  for (const cue of cues) {
    const buffer = bank.get(cue.name)
    if (!buffer) continue
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = cue.rate ?? 1
    const gain = ctx.createGain()
    const t = startAt + cue.at
    gain.gain.setValueAtTime(cue.gain, t)
    if (cue.fadeOutAt !== undefined) {
      gain.gain.setValueAtTime(cue.gain, startAt + cue.fadeOutAt - (cue.fadeLength ?? 0.15))
      gain.gain.linearRampToValueAtTime(0, startAt + cue.fadeOutAt)
    }
    src.connect(gain).connect(limiter)
    src.start(t)
    sources.push(src)
  }
  return () => sources.forEach((s) => s.stop())
}

export async function renderAudio(bank: SoundBank, cues: Cue[], duration: number, sampleRate = 48000) {
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate)
  scheduleCues(ctx, bank, cues, 0)
  return ctx.startRendering()
}
