type Cue = 'bell' | 'glove' | 'swing' | 'bat' | 'tick' | 'go' | 'ready' | 'roll' | 'arrow' | 'impact' | 'hit' | 'win'

let context: AudioContext | undefined
let muted = false
let noise: AudioBuffer | undefined

export function unlockAudio() {
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume().catch(() => {})
    if (typeof window !== 'undefined') window.speechSynthesis?.getVoices()
  } catch {
    // Gameplay cues are also shown in the HUD.
  }
}

export function muteAudio(value: boolean) {
  muted = value
  if (muted && typeof window !== 'undefined') window.speechSynthesis?.cancel()
}

export function announceBowling(mark: 'Strike!' | 'Spare!') {
  if (muted || typeof SpeechSynthesisUtterance === 'undefined' || typeof window === 'undefined') return
  try {
    const speech = window.speechSynthesis
    const voice = speech?.getVoices().find(voice => voice.localService && /^en\b/i.test(voice.lang))
    if (!voice) return
    const message = new SpeechSynthesisUtterance(mark)
    message.voice = voice
    message.rate = 1.12
    speech.speak(message)
  } catch {
    // The scorecard also shows the callout.
  }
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
  oscillator.connect(envelope).connect(ctx.destination)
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
  sound.connect(filter).connect(gain).connect(ctx.destination)
  sound.start(at)
  sound.stop(at + duration)
}

export function playCue(cue: Cue, strength = 1) {
  const ctx = context
  if (muted || ctx?.state !== 'running') return
  const t = ctx.currentTime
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
  if (cue === 'tick') tone(ctx, t, 440, 360, 0.11, 0.09, 'sine')
  if (cue === 'go' || cue === 'ready') tone(ctx, t, 660, 792, 0.16, cue === 'go' ? 0.12 : 0.055, 'triangle')
  if (cue === 'roll') tone(ctx, t, 124, 48, 0.24, 0.13, 'sine')
  if (cue === 'arrow') {
    tone(ctx, t, 300, 110, 0.14, 0.13, 'triangle')
    crack(ctx, t, 4500, 0.075, 0.09)
  }
  if (cue === 'impact') {
    crack(ctx, t, 2700, 0.19 * strength, 0.12)
    tone(ctx, t, 179, 72, 0.1, 0.10 * strength, 'triangle')
  }
  if (cue === 'hit') {
    crack(ctx, t, 1400, 0.18, 0.12)
    tone(ctx, t + 0.06, 530, 690, 0.17, 0.09, 'sine')
  }
  if (cue === 'win') [523, 659, 784, 1047].forEach((note, index) => {
    tone(ctx, t + index * 0.068, note, note, 0.22, 0.12, 'triangle')
  })
}
