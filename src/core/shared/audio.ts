import { createSprintSound } from '../sports/sprint/sound'

const recordings = {
  strike: 'strike-call', spare: 'spare-call', rack: 'pin-rack', pin: 'pin-knock',
  arrow: 'bowstring', target: 'target-impact', cheer: 'grandstand',
} as const
type Sample = keyof typeof recordings
type Cue = Sample | 'tick' | 'go' | 'ready' | 'roll' | 'impact' | 'hit' | 'win' | 'stride' | 'accelerate'
  | 'bell' | 'glove' | 'swing' | 'bat' | 'paddle' | 'weak' | 'slam' | 'bounce' | 'finish'

let context: AudioContext | undefined
let output: GainNode | undefined
let muted = false
let noise: AudioBuffer | undefined
const buffers = new Map<Sample, AudioBuffer>()
const loading = new Set<Sample>()

function preload(ctx: AudioContext, key: Sample) {
  if (buffers.has(key) || loading.has(key)) return
  loading.add(key)
  void fetch(import.meta.env.BASE_URL + 'art/audio/' + recordings[key] + '.mp3')
    .then(response => {
      if (!response.ok) throw new Error('Audio unavailable')
      return response.arrayBuffer()
    })
    .then(bytes => ctx.decodeAudioData(bytes))
    .then(buffer => { buffers.set(key, buffer) })
    .catch(() => { /* A later user interaction retries the clip. */ })
    .finally(() => loading.delete(key))
}

export function unlockAudio() {
  try {
    context ??= new AudioContext()
    if (!output) {
      output = context.createGain()
      output.gain.value = muted ? 0 : 1
      output.connect(context.destination)
    }
    if (context.state === 'suspended') void context.resume().catch(() => {})
    for (const key of Object.keys(recordings) as Sample[]) preload(context, key)
  } catch {
    // The HUD also presents gameplay and scoring feedback.
  }
}

export function startSprintSound() {
  if (context && output) return createSprintSound(context, output)
}

export function muteAudio(value: boolean) {
  muted = value
  if (output && context) output.gain.setTargetAtTime(value ? 0 : 1, context.currentTime, .005)
}

export function announceBowling(mark: 'Strike!' | 'Spare!') {
  playCue(mark === 'Strike!' ? 'strike' : 'spare')
}

function tone(ctx: AudioContext, at: number, frequency: number, endFrequency: number, duration: number, volume: number, type: OscillatorType) {
  const oscillator = ctx.createOscillator()
  const envelope = ctx.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, at)
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, at + duration)
  envelope.gain.setValueAtTime(0.001, at)
  envelope.gain.exponentialRampToValueAtTime(volume, at + 0.008)
  envelope.gain.exponentialRampToValueAtTime(0.001, at + duration)
  oscillator.connect(envelope).connect(output!)
  oscillator.start(at)
  oscillator.stop(at + duration + 0.01)
}

function crack(ctx: AudioContext, at: number, color: number, volume: number, duration: number) {
  if (!noise) {
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.24), ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const sound = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  sound.buffer = noise
  filter.type = 'lowpass'
  filter.frequency.value = color
  gain.gain.setValueAtTime(volume, at)
  gain.gain.exponentialRampToValueAtTime(0.001, at + duration)
  sound.connect(filter).connect(gain).connect(output!)
  sound.start(at)
  sound.stop(at + duration)
}

export function playCue(cue: Cue, strength = 1) {
  const ctx = context
  if (muted || ctx?.state !== 'running') return
  const t = ctx.currentTime
  if (cue in recordings) {
    const buffer = buffers.get(cue as Sample)
    if (buffer) {
      const source = ctx.createBufferSource()
      const gain = ctx.createGain()
      source.buffer = buffer
      const levels: Record<Sample, number> = {strike:.86, spare:.86, rack:.68, pin:.49, arrow:.72, target:.79, cheer:.45}
      gain.gain.value = levels[cue as Sample] * strength
      source.connect(gain).connect(output!)
      source.start(t)
      return
    }
  }
  if (cue === 'stride') {
    tone(ctx, t, 116 * strength, 44, .094, .19 * strength, 'sine')
    crack(ctx, t, 2050, .13 * strength, .07)
  }
  if (cue === 'bell') {
    for (const [frequency, volume] of [[686,.16],[1490,.07],[2070,.045]]) {
      tone(ctx, t, frequency, frequency * .993, .78, volume, 'sine')
    }
  }
  if (cue === 'glove') {
    tone(ctx, t, 144, 52, .14, .24 * strength, 'sine')
    crack(ctx, t, 1250, .21 * strength, .075)
  }
  if (cue === 'swing') crack(ctx, t, 1600, .10, .115)
  if (cue === 'bat') {
    crack(ctx, t, 4500, .34, .053)
    tone(ctx, t, 710, 297, .081, .23, 'triangle')
  }
  if (cue === 'accelerate') {
    tone(ctx, t, 190, 655, .22, .074, 'triangle')
    tone(ctx, t + .08, 285, 980, .19, .045, 'sine')
    crack(ctx, t, 2200, .07, .20)
  }
  if (cue === 'paddle' || cue === 'weak' || cue === 'bounce') {
    const pitch = cue === 'bounce' ? 820 : cue === 'weak' ? 440 : 660
    tone(ctx, t, pitch, pitch * .55, .069, cue === 'weak' ? .10 : .16, 'sine')
    crack(ctx, t, 2800, cue === 'weak' ? .065 : .105, .035)
  }
  if (cue === 'slam') {
    crack(ctx, t, 6500, .30, .11)
    tone(ctx, t, 285, 54, .15, .25, 'triangle')
    tone(ctx, t + .018, 1100, 380, .075, .09, 'sine')
  }
  if (cue === 'finish') tone(ctx, t, 510, 340, .21, .14, 'triangle')
  if (cue === 'tick') tone(ctx, t, 440, 360, 0.11, 0.09, 'sine')
  if (cue === 'go' || cue === 'ready') tone(ctx, t, 660, 792, 0.16, cue === 'go' ? 0.12 : 0.055, 'triangle')
  if (cue === 'roll') tone(ctx, t, 124, 48, 0.24, 0.13, 'sine')
  if (cue === 'arrow') {
    tone(ctx, t, 300, 110, 0.14, 0.13, 'triangle')
    crack(ctx, t, 4500, 0.075, 0.09)
  }
  if (cue === 'impact' || cue === 'rack' || cue === 'pin') {
    crack(ctx, t, 2700, 0.19 * strength, 0.12)
    tone(ctx, t, 179, 72, 0.1, 0.10 * strength, 'triangle')
  }
  if (cue === 'hit' || cue === 'target') {
    crack(ctx, t, 1400, 0.18, 0.12)
    tone(ctx, t + 0.06, 530, 690, 0.17, 0.09, 'sine')
  }
  if (cue === 'win' || cue === 'strike' || cue === 'spare' || cue === 'cheer') [523, 659, 784, 1047].forEach((note, index) => {
    tone(ctx, t + index * 0.068, note, note, 0.22, 0.12, 'triangle')
  })
}
