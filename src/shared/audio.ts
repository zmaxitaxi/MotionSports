/** Tiny Web Audio cues — no asset files required. */

export type Cue =
  | 'beep'
  | 'go'
  | 'stride'
  | 'finish'
  | 'win'
  | 'click'
  | 'paddle'
  | 'racket'
  | 'bat'
  | 'homeRun'
  | 'bowlRoll'
  | 'pins'
  | 'strike'
  | 'whoosh'
  | 'villager'

let ctx: AudioContext | null = null
let muted = false

function context(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  return ctx
}

export function isMuted(): boolean {
  return muted
}

export function setMuted(next: boolean) {
  muted = next
  try {
    localStorage.setItem('ms-mute', next ? '1' : '0')
  } catch {
    /* ignore */
  }
}

export function loadMutePreference() {
  try {
    muted = localStorage.getItem('ms-mute') === '1'
  } catch {
    muted = false
  }
  return muted
}

export async function unlockAudio() {
  const audio = context()
  if (!audio) return
  if (audio.state === 'suspended') await audio.resume()
}

function tone(
  freq: number,
  duration: number,
  when: number,
  type: OscillatorType,
  gain = 0.08,
) {
  const audio = context()
  if (!audio || muted) return
  const osc = audio.createOscillator()
  const amp = audio.createGain()
  osc.type = type
  osc.frequency.value = freq
  amp.gain.setValueAtTime(gain, when)
  amp.gain.exponentialRampToValueAtTime(0.0001, when + duration)
  osc.connect(amp)
  amp.connect(audio.destination)
  osc.start(when)
  osc.stop(when + duration + 0.02)
}

/** Soft noise burst through a bandpass — Minecraft villager-ish “hrm”. */
function villagerHrm(when: number, pitch = 1) {
  const audio = context()
  if (!audio || muted) return
  const frames = Math.floor(audio.sampleRate * 0.12)
  const buffer = audio.createBuffer(1, frames, audio.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < frames; i += 1) {
    const env = Math.sin((i / frames) * Math.PI)
    data[i] = (Math.random() * 2 - 1) * env
  }
  const src = audio.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = 0.85 + pitch * 0.35
  const filter = audio.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 420 + pitch * 180
  filter.Q.value = 4.5
  const amp = audio.createGain()
  amp.gain.setValueAtTime(0.11, when)
  amp.gain.exponentialRampToValueAtTime(0.0001, when + 0.14)
  src.connect(filter)
  filter.connect(amp)
  amp.connect(audio.destination)
  src.start(when)
  src.stop(when + 0.16)
  tone(180 + pitch * 40, 0.07, when, 'triangle', 0.03)
}

function paddleHit(when: number) {
  tone(980, 0.04, when, 'triangle', 0.07)
  tone(1480, 0.05, when + 0.01, 'sine', 0.05)
  tone(220, 0.06, when, 'square', 0.025)
}

function batCrack(when: number, heavy = false) {
  tone(140, 0.08, when, 'sawtooth', heavy ? 0.09 : 0.06)
  tone(420, 0.05, when + 0.01, 'triangle', 0.05)
  tone(heavy ? 880 : 720, 0.07, when + 0.02, 'sine', heavy ? 0.07 : 0.04)
}

function bowlRoll(when: number) {
  const audio = context()
  if (!audio || muted) return
  const frames = Math.floor(audio.sampleRate * 0.55)
  const buffer = audio.createBuffer(1, frames, audio.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < frames; i += 1) {
    const t = i / frames
    data[i] = (Math.random() * 2 - 1) * (0.35 + 0.65 * t) * (1 - t * 0.2)
  }
  const src = audio.createBufferSource()
  src.buffer = buffer
  const filter = audio.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 480
  const amp = audio.createGain()
  amp.gain.setValueAtTime(0.05, when)
  amp.gain.linearRampToValueAtTime(0.08, when + 0.25)
  amp.gain.exponentialRampToValueAtTime(0.0001, when + 0.55)
  src.connect(filter)
  filter.connect(amp)
  amp.connect(audio.destination)
  src.start(when)
  src.stop(when + 0.58)
}

function pinCrash(when: number) {
  for (let i = 0; i < 5; i += 1) {
    tone(500 + i * 90 + Math.random() * 40, 0.05, when + i * 0.03, 'triangle', 0.045)
  }
  tone(160, 0.12, when, 'square', 0.03)
}

export function playCue(cue: Cue) {
  const audio = context()
  if (!audio || muted) return
  void audio.resume()
  const t = audio.currentTime

  switch (cue) {
    case 'click':
      tone(520, 0.05, t, 'triangle', 0.05)
      break
    case 'beep':
      tone(660, 0.12, t, 'square', 0.07)
      break
    case 'go':
      tone(880, 0.18, t, 'square', 0.09)
      tone(1175, 0.22, t + 0.05, 'triangle', 0.06)
      villagerHrm(t + 0.08, 1.1)
      break
    case 'stride':
      tone(420 + Math.random() * 40, 0.04, t, 'sine', 0.04)
      break
    case 'finish':
      tone(523, 0.12, t, 'triangle', 0.08)
      tone(659, 0.12, t + 0.1, 'triangle', 0.08)
      tone(784, 0.18, t + 0.2, 'triangle', 0.09)
      break
    case 'win':
      tone(523, 0.1, t, 'square', 0.07)
      tone(659, 0.1, t + 0.1, 'square', 0.07)
      tone(784, 0.1, t + 0.2, 'square', 0.07)
      tone(1046, 0.28, t + 0.32, 'triangle', 0.09)
      villagerHrm(t + 0.2, 1.35)
      break
    case 'paddle':
      paddleHit(t)
      villagerHrm(t + 0.02, 0.9)
      break
    case 'racket':
      tone(760, 0.05, t, 'triangle', 0.06)
      tone(1120, 0.06, t + 0.015, 'sine', 0.05)
      villagerHrm(t + 0.03, 1)
      break
    case 'bat':
      batCrack(t, false)
      villagerHrm(t + 0.04, 0.95)
      break
    case 'homeRun':
      batCrack(t, true)
      tone(660, 0.12, t + 0.08, 'triangle', 0.07)
      tone(880, 0.16, t + 0.18, 'triangle', 0.08)
      tone(1175, 0.28, t + 0.3, 'sine', 0.09)
      villagerHrm(t + 0.1, 1.4)
      villagerHrm(t + 0.28, 1.55)
      break
    case 'bowlRoll':
      bowlRoll(t)
      villagerHrm(t + 0.05, 0.8)
      break
    case 'pins':
      pinCrash(t)
      villagerHrm(t + 0.08, 1.05)
      break
    case 'strike':
      pinCrash(t)
      tone(784, 0.12, t + 0.12, 'triangle', 0.07)
      tone(1046, 0.2, t + 0.22, 'sine', 0.08)
      villagerHrm(t + 0.15, 1.45)
      break
    case 'whoosh':
      tone(220, 0.08, t, 'sawtooth', 0.03)
      tone(160, 0.1, t + 0.02, 'sine', 0.025)
      break
    case 'villager':
      villagerHrm(t, 0.7 + Math.random() * 0.8)
      break
  }
}
