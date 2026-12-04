import type { Region } from '../data/countries'
import { TIMING, tickTimes, type SpinPlan } from '../wheel/spin'

const NAMES = [
  'tick', 'whoosh', 'drumroll', 'cymbal', 'pop', 'cheer',
  'gong', 'djembe', 'djembe2', 'mbira_2286', 'castanets', 'maraca', 'didgeridoo',
  'jingle_pizzi00', 'jingle_pizzi04', 'jingle_sax00', 'jingle_steel03',
] as const
type SoundName = (typeof NAMES)[number]
export type SoundBank = Map<SoundName, AudioBuffer>

// A short instrument hit per region, layered on the landing.
const STINGS: Record<Region, SoundName[]> = {
  'east-asia': ['gong'],
  'southeast-asia': ['gong'],
  'south-asia': ['gong'],
  'central-asia': ['gong'],
  'middle-east': ['djembe2'],
  'north-africa': ['djembe2'],
  'west-africa': ['djembe'],
  'east-africa': ['djembe', 'mbira_2286'],
  'southern-africa': ['mbira_2286'],
  'europe-west': ['jingle_pizzi00'],
  'europe-east': ['jingle_pizzi04'],
  nordic: ['jingle_pizzi04'],
  'north-america': ['jingle_sax00'],
  'latin-america': ['maraca', 'castanets'],
  caribbean: ['jingle_steel03'],
  oceania: ['didgeridoo'],
}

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

export function buildCues(plan: SpinPlan, region: Region): Cue[] {
  const land = TIMING.land
  const cues: Cue[] = [{ name: 'whoosh', at: TIMING.windup - 0.06, gain: 0.8 }]
  tickTimes(plan, 0.045).forEach((at, i) => {
    cues.push({ name: 'tick', at, gain: 0.55, rate: 0.94 + ((i * 7919) % 13) / 100 })
  })
  cues.push({ name: 'drumroll', at: land - 2.3, gain: 0.5, fadeOutAt: land })
  // Landing sounds run past the end of the clip; fade them so preview and export end the same way.
  const tail = { fadeOutAt: TIMING.duration, fadeLength: 0.6 }
  cues.push({ name: 'cymbal', at: land, gain: 0.55, ...tail })
  cues.push({ name: 'pop', at: land + 0.08, gain: 0.8 })
  STINGS[region].forEach((name, i) => cues.push({ name, at: land + 0.12 + i * 0.18, gain: 0.85, ...tail }))
  cues.push({ name: 'cheer', at: land + 0.25, gain: 0.45, ...tail })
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
