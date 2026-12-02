import { createSprintSound } from '../core/sports/sprint/sound'

type Cue = 'beep' | 'go' | 'stride' | 'finish' | 'win' | 'click'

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

export function startSprintSound() {
  const audio = context()
  if (audio) return createSprintSound(audio, audio.destination)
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
      break
  }
}
