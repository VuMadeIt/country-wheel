import { ArrayBufferTarget, Muxer } from 'mp4-muxer'

const FPS = 30
const VIDEO_CODECS = ['avc1.640033', 'avc1.640028', 'avc1.4d0033', 'avc1.42003e']

async function pickVideoConfig(width: number, height: number): Promise<VideoEncoderConfig> {
  for (const codec of VIDEO_CODECS) {
    const config: VideoEncoderConfig = { codec, width, height, bitrate: 14_000_000, framerate: FPS }
    if ((await VideoEncoder.isConfigSupported(config)).supported) return config
  }
  throw new Error('This browser cannot encode H.264 video')
}

async function pickAudioConfig(audio: AudioBuffer) {
  for (const [codec, muxCodec] of [['mp4a.40.2', 'aac'], ['opus', 'opus']] as const) {
    const config: AudioEncoderConfig = {
      codec,
      sampleRate: audio.sampleRate,
      numberOfChannels: audio.numberOfChannels,
      bitrate: 192_000,
    }
    if ((await AudioEncoder.isConfigSupported(config)).supported) return { config, muxCodec }
  }
  return null
}

export async function exportMp4(opts: {
  width: number
  height: number
  duration: number
  audio: AudioBuffer
  drawFrame: (ctx: OffscreenCanvasRenderingContext2D, t: number) => void
  onProgress?: (fraction: number) => void
}): Promise<Blob> {
  const { width, height, duration, audio } = opts
  const videoConfig = await pickVideoConfig(width, height)
  const audioSetup = await pickAudioConfig(audio)

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width, height, frameRate: FPS },
    audio: audioSetup
      ? { codec: audioSetup.muxCodec, numberOfChannels: audio.numberOfChannels, sampleRate: audio.sampleRate }
      : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  })

  let failure: unknown = null
  const onError = (e: unknown) => (failure ??= e)
  const videoEncoder = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: onError })
  videoEncoder.configure(videoConfig)

  if (audioSetup) {
    const audioEncoder = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: onError })
    audioEncoder.configure(audioSetup.config)
    const block = 1024
    const channels = audio.numberOfChannels
    for (let start = 0; start < audio.length; start += block) {
      const frames = Math.min(block, audio.length - start)
      const data = new Float32Array(frames * channels)
      for (let ch = 0; ch < channels; ch++) data.set(audio.getChannelData(ch).subarray(start, start + frames), ch * frames)
      const chunk = new AudioData({
        format: 'f32-planar',
        sampleRate: audio.sampleRate,
        numberOfFrames: frames,
        numberOfChannels: channels,
        timestamp: Math.round((start / audio.sampleRate) * 1e6),
        data,
      })
      audioEncoder.encode(chunk)
      chunk.close()
    }
    await audioEncoder.flush()
  }

  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d')!
  const total = Math.round(duration * FPS)
  for (let i = 0; i < total; i++) {
    if (failure) throw failure
    opts.drawFrame(ctx, i / FPS)
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) })
    videoEncoder.encode(frame, { keyFrame: i % FPS === 0 })
    frame.close()
    while (videoEncoder.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 1))
    if (i % 5 === 0) {
      opts.onProgress?.(i / total)
      await new Promise((r) => setTimeout(r, 0))
    }
  }
  await videoEncoder.flush()
  if (failure) throw failure
  muxer.finalize()
  opts.onProgress?.(1)
  return new Blob([muxer.target.buffer], { type: 'video/mp4' })
}
