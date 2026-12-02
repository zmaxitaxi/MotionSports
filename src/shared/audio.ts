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
  | 'huh'
  | 'swish'
  | 'cheer'
  | 'rim'
  | 'lose'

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

function noiseBurst(
  when: number,
  duration: number,
  {
    freq = 800,
    q = 3,
    gain = 0.08,
    type = 'bandpass' as BiquadFilterType,
    playbackRate = 1,
  } = {},
) {
  const audio = context()
  if (!audio || muted) return
  const frames = Math.floor(audio.sampleRate * duration)
  const buffer = audio.createBuffer(1, frames, audio.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < frames; i += 1) {
    const env = Math.sin((i / frames) * Math.PI)
    data[i] = (Math.random() * 2 - 1) * env
  }
  const src = audio.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = playbackRate
  const filter = audio.createBiquadFilter()
  filter.type = type
  filter.frequency.value = freq
  filter.Q.value = q
  const amp = audio.createGain()
  amp.gain.setValueAtTime(gain, when)
  amp.gain.exponentialRampToValueAtTime(0.0001, when + duration)
  src.connect(filter)
  filter.connect(amp)
  amp.connect(audio.destination)
  src.start(when)
  src.stop(when + duration + 0.02)
}

/** Soft noise burst through a bandpass — Minecraft villager-ish “hrm”. */
function villagerHrm(when: number, pitch = 1) {
  const audio = context()
  if (!audio || muted) return
  noiseBurst(when, 0.12, {
    freq: 420 + pitch * 180,
    q: 4.5,
    gain: 0.11,
    playbackRate: 0.85 + pitch * 0.35,
  })
  tone(180 + pitch * 40, 0.07, when, 'triangle', 0.03)
}

/** Short inquisitive villager “huh?” on pitch reset. */
function villagerHuh(when: number) {
  const audio = context()
  if (!audio || muted) return
  const pitch = 0.85 + Math.random() * 0.35
  noiseBurst(when, 0.09, {
    freq: 380 + pitch * 160,
    q: 5.5,
    gain: 0.13,
    playbackRate: 1.05 + pitch * 0.25,
  })
  tone(240 + pitch * 50, 0.06, when, 'triangle', 0.035)
  tone(310 + pitch * 40, 0.05, when + 0.045, 'sine', 0.028)
}

/** Net swish through the hoop. */
function swishNet(when: number) {
  noiseBurst(when, 0.22, { freq: 2400, q: 0.8, gain: 0.07, type: 'highpass' })
  noiseBurst(when + 0.02, 0.18, { freq: 1600, q: 1.2, gain: 0.05, type: 'bandpass' })
  tone(880, 0.08, when, 'sine', 0.02)
}

/** Soft iron clang. */
function rimClang(when: number) {
  tone(620, 0.05, when, 'triangle', 0.05)
  tone(980, 0.07, when + 0.01, 'sine', 0.035)
  noiseBurst(when, 0.06, { freq: 1400, q: 2, gain: 0.04 })
}

/** Crowd cheer bed for a made basket. */
function crowdCheer(when: number) {
  const audio = context()
  if (!audio || muted) return
  // Layered roar
  for (let i = 0; i < 5; i += 1) {
    noiseBurst(when + i * 0.05, 0.55 + i * 0.08, {
      freq: 420 + i * 90,
      q: 0.9,
      gain: 0.045 - i * 0.005,
      type: 'bandpass',
      playbackRate: 0.9 + i * 0.05,
    })
  }
  // Rising “woo” hits
  tone(392, 0.18, when + 0.05, 'triangle', 0.035)
  tone(523, 0.2, when + 0.14, 'triangle', 0.04)
  tone(659, 0.24, when + 0.26, 'sine', 0.045)
  tone(784, 0.3, when + 0.4, 'sine', 0.04)
  swishNet(when)
}

function paddleHit(when: number) {
  tone(980, 0.04, when, 'triangle', 0.07)
  tone(1480, 0.05, when + 0.01, 'sine', 0.05)
  tone(220, 0.06, when, 'square', 0.025)
}

function batCrack(when: number, heavy = false) {
  // Solid wood/ball impact: low thump + sharp crack + short noise.
  tone(90, 0.1, when, 'sine', heavy ? 0.11 : 0.08)
  tone(160, 0.08, when, 'sawtooth', heavy ? 0.1 : 0.07)
  tone(520, 0.045, when + 0.008, 'square', heavy ? 0.055 : 0.04)
  tone(heavy ? 980 : 760, 0.06, when + 0.015, 'triangle', heavy ? 0.06 : 0.045)
  noiseBurst(when, 0.07, {
    freq: heavy ? 1800 : 1400,
    q: 1.4,
    gain: heavy ? 0.07 : 0.05,
    type: 'highpass',
  })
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
      break
    case 'homeRun':
      batCrack(t, true)
      crowdCheer(t + 0.05)
      tone(660, 0.12, t + 0.08, 'triangle', 0.07)
      tone(880, 0.16, t + 0.18, 'triangle', 0.08)
      tone(1175, 0.28, t + 0.3, 'sine', 0.09)
      villagerHrm(t + 0.12, 1.4)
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
      noiseBurst(t, 0.1, { freq: 600, q: 1, gain: 0.03, type: 'lowpass' })
      break
    case 'villager':
      villagerHrm(t, 0.7 + Math.random() * 0.8)
      break
    case 'huh':
      villagerHuh(t)
      break
    case 'swish':
      swishNet(t)
      break
    case 'cheer':
      crowdCheer(t)
      break
    case 'rim':
      rimClang(t)
      break
    case 'lose':
      // Sad little sigh + soft villager whimper.
      tone(392, 0.18, t, 'triangle', 0.05)
      tone(330, 0.22, t + 0.12, 'sine', 0.045)
      tone(262, 0.28, t + 0.28, 'triangle', 0.04)
      villagerHrm(t + 0.2, 0.55)
      villagerHuh(t + 0.42)
      noiseBurst(t + 0.1, 0.35, { freq: 500, q: 1.2, gain: 0.03, type: 'lowpass' })
      break
  }
}
