const DT = 1 / 60
const PITCHES = 8

export type HitQuality = 'miss' | 'foul' | 'weak' | 'solid' | 'perfect'

export type BaseballSnapshot = {
  phase: 'wait' | 'pitch' | 'result' | 'over'
  /** Ball flight 0 at pitcher … 1 at plate */
  ballT: number
  ball: { x: number; y: number; z: number }
  swing: number
  timing: number | null
  quality: HitQuality | null
  distanceFt: number
  score: number
  pitchesLeft: number
  homeRuns: number
  message: string
  over: boolean
  /** Ideal contact marker 0..1 for UI */
  sweetSpot: number
}

/**
 * Timing baseball: swing when the ball reaches the plate.
 * Perfect timing → home run; worse timing → shorter hits / miss.
 */
export function createBaseballMatch() {
  const sweetSpot = 0.88
  let phase: BaseballSnapshot['phase'] = 'wait'
  let ballT = 0
  let ball = { x: 0, y: 1.1, z: 18 }
  let swing = 0
  let timing: number | null = null
  let quality: HitQuality | null = null
  let distanceFt = 0
  let score = 0
  let pitchesLeft = PITCHES
  let homeRuns = 0
  let message = 'You are the BATTER — time your swing!'
  let over = false
  let waitTimer = 0.55
  let resultTimer = 0
  let pitchLane = 0
  let swung = false
  /** If the player swings just before the pitch, fire at first frame of pitch. */
  let queuedSwing: number | null = null

  function ballAt(t: number) {
    const z = 18 - t * 18.4
    const y = 1.15 + Math.sin(t * Math.PI) * 0.12 - t * 0.15
    const x = pitchLane * t
    return { x, y, z }
  }

  function grade(offset: number): {
    quality: HitQuality
    distanceFt: number
    points: number
  } {
    const abs = Math.abs(offset)
    // Wider windows so webcam latency still feels fair.
    if (abs > 0.28) return { quality: 'miss', distanceFt: 0, points: 0 }
    if (abs > 0.18) return { quality: 'foul', distanceFt: 15 + Math.random() * 12, points: 5 }
    if (abs > 0.1) return { quality: 'weak', distanceFt: 100 + (0.18 - abs) * 500, points: 25 }
    if (abs > 0.045) return { quality: 'solid', distanceFt: 240 + (0.1 - abs) * 1200, points: 60 }
    return { quality: 'perfect', distanceFt: 420 + Math.random() * 40, points: 100 }
  }

  function startPitch() {
    if (pitchesLeft <= 0) {
      finish()
      return
    }
    phase = 'pitch'
    ballT = 0
    pitchLane = Math.random() * 0.7 - 0.35
    ball = ballAt(0)
    swing = 0
    timing = null
    quality = null
    distanceFt = 0
    swung = false
    message = 'Pitch on the way — swing at the plate!'
    if (queuedSwing != null) {
      const power = queuedSwing
      queuedSwing = null
      // Early queue counts as slightly early contact.
      swingBat(power, -0.12)
    }
  }

  function finish() {
    over = true
    phase = 'over'
    message =
      homeRuns > 0
        ? `Game over — ${homeRuns} home run${homeRuns === 1 ? '' : 's'}!`
        : 'Game over — keep practicing your timing!'
  }

  function resolveSwing(offset: number) {
    timing = offset
    const graded = grade(offset)
    quality = graded.quality
    distanceFt = graded.distanceFt
    score += graded.points
    if (quality === 'perfect') homeRuns += 1
    pitchesLeft = Math.max(0, pitchesLeft - 1)
    phase = 'result'
    resultTimer = quality === 'perfect' ? 1.6 : 1.15
    message =
      quality === 'perfect'
        ? 'HOME RUN!'
        : quality === 'solid'
          ? `Solid contact — ${Math.round(distanceFt)} ft!`
          : quality === 'weak'
            ? `Weak hit — ${Math.round(distanceFt)} ft`
            : quality === 'foul'
              ? 'Foul tip!'
              : 'Swing and a miss!'
  }

  function swingBat(power = 1, forcedOffset?: number) {
    if (over) return false

    // Queue during the short wait so early Space / arm pumps still count.
    if (phase === 'wait') {
      queuedSwing = Math.max(0.85, Math.min(1.2, power))
      swing = 1
      message = 'Swing loaded — pitch incoming!'
      return true
    }

    if (phase !== 'pitch' || swung) return false
    swung = true
    swing = 1
    const offset = forcedOffset ?? ballT - sweetSpot
    resolveSwing(offset)
    return true
  }

  function step() {
    if (over) return
    // Hold the big slash long enough to read, then ease out.
    swing = Math.max(0, swing - DT * 0.85)

    if (phase === 'wait') {
      waitTimer -= DT
      if (waitTimer <= 0) startPitch()
      return
    }

    if (phase === 'result') {
      resultTimer -= DT
      if (resultTimer <= 0) {
        if (pitchesLeft <= 0) finish()
        else {
          phase = 'wait'
          waitTimer = 0.45
          queuedSwing = null
          message = 'Get ready — next pitch!'
          ball = { x: 0, y: 1.1, z: 18 }
        }
      }
      return
    }

    if (phase !== 'pitch') return

    // ~1.25s pitch so humans can react.
    ballT = Math.min(1.2, ballT + DT / 1.25)
    ball = ballAt(Math.min(1, ballT))
    if (ballT >= 1.12 && !swung) {
      resolveSwing(0.4)
    }
  }

  function reset() {
    phase = 'wait'
    ballT = 0
    ball = { x: 0, y: 1.1, z: 18 }
    swing = 0
    timing = null
    quality = null
    distanceFt = 0
    score = 0
    pitchesLeft = PITCHES
    homeRuns = 0
    message = 'You are the BATTER — time your swing!'
    over = false
    waitTimer = 0.55
    resultTimer = 0
    pitchLane = 0
    swung = false
    queuedSwing = null
  }

  function snapshot(): BaseballSnapshot {
    return {
      phase,
      ballT,
      ball: { ...ball },
      swing,
      timing,
      quality,
      distanceFt,
      score,
      pitchesLeft,
      homeRuns,
      message,
      over,
      sweetSpot,
    }
  }

  return { swingBat, step, reset, snapshot }
}

export type BaseballMatch = ReturnType<typeof createBaseballMatch>
