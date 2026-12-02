const DT = 1 / 60
const PITCHES = 8
const MOUND_Z = 18
const PLATE_Z = 0.15
const FENCE_Z = 34
const FENCE_Y = 4.2

export type HitQuality = 'miss' | 'foul' | 'weak' | 'solid' | 'perfect'

export type BaseballSnapshot = {
  phase: 'wait' | 'pitch' | 'swinging' | 'flight' | 'celebrate' | 'over'
  ballT: number
  ball: { x: number; y: number; z: number }
  ballVel: { x: number; y: number; z: number }
  swing: number
  swingProgress: number
  timing: number | null
  quality: HitQuality | null
  distanceFt: number
  score: number
  pitchesLeft: number
  homeRuns: number
  message: string
  over: boolean
  sweetSpot: number
  followBall: boolean
  contacted: boolean
}

/**
 * Timing baseball: right-handed batter, real bat contact, ball flight camera.
 * Misses sail past the plate; hits arc out; HRs tracked over the fence.
 */
export function createBaseballMatch() {
  const sweetSpot = 0.86
  let phase: BaseballSnapshot['phase'] = 'wait'
  let ballT = 0
  let ball = { x: 0, y: 1.15, z: MOUND_Z }
  let ballVel = { x: 0, y: 0, z: 0 }
  let swing = 0
  let swingProgress = 0
  let swinging = false
  let timing: number | null = null
  let quality: HitQuality | null = null
  let distanceFt = 0
  let score = 0
  let pitchesLeft = PITCHES
  let homeRuns = 0
  let message = 'You are the BATTER — righty stance, time your swing!'
  let over = false
  let waitTimer = 0.55
  let celebrateTimer = 0
  let pitchLane = 0
  let swung = false
  let contacted = false
  let queuedSwing: number | null = null
  let followBall = false
  let flightAge = 0
  let hrCounted = false

  function pitchPos(t: number) {
    const z = MOUND_Z + (PLATE_Z - MOUND_Z) * t
    const y = 1.2 + Math.sin(t * Math.PI) * 0.08 - t * 0.12
    const x = pitchLane * t * 0.85
    return { x, y, z }
  }

  function grade(offset: number): {
    quality: HitQuality
    distanceFt: number
    points: number
  } {
    const abs = Math.abs(offset)
    if (abs > 0.26) return { quality: 'miss', distanceFt: 0, points: 0 }
    if (abs > 0.16) return { quality: 'foul', distanceFt: 45 + Math.random() * 25, points: 5 }
    if (abs > 0.09) return { quality: 'weak', distanceFt: 130 + (0.16 - abs) * 550, points: 25 }
    if (abs > 0.04) return { quality: 'solid', distanceFt: 270 + (0.09 - abs) * 1300, points: 60 }
    return { quality: 'perfect', distanceFt: 435 + Math.random() * 30, points: 100 }
  }

  function launchFromQuality(q: HitQuality, offset: number) {
    // Righty facing +Z pulls to their left (−X).
    const pull = -0.4 - offset * 0.7 + (Math.random() * 0.25 - 0.1)
    if (q === 'foul') {
      ballVel = {
        x: pull * 7 + (Math.random() < 0.5 ? -7 : 7),
        y: 7 + Math.random() * 2,
        z: 5 + Math.random() * 4,
      }
      return
    }
    if (q === 'weak') {
      ballVel = { x: pull * 5, y: 5.8, z: 15 }
      return
    }
    if (q === 'solid') {
      ballVel = { x: pull * 4.2, y: 9, z: 25 }
      return
    }
    // Perfect — towering shot to the seats.
    ballVel = { x: pull * 2.8, y: 13.2, z: 33 }
  }

  function startPitch() {
    if (pitchesLeft <= 0) {
      finish()
      return
    }
    phase = 'pitch'
    ballT = 0
    pitchLane = Math.random() * 0.55 - 0.27
    ball = pitchPos(0)
    ballVel = { x: 0, y: 0, z: 0 }
    swing = 0
    swingProgress = 0
    swinging = false
    timing = null
    quality = null
    distanceFt = 0
    swung = false
    contacted = false
    followBall = false
    flightAge = 0
    hrCounted = false
    message = 'Pitch on the way — swing through the ball!'
    // Do not auto-swing on release from a queued gesture — that felt like
    // the bat firing when the pitch left the hand. Wait for a real swing.
    queuedSwing = null
  }

  function finish() {
    over = true
    phase = 'over'
    followBall = false
    message =
      homeRuns > 0
        ? `Game over — ${homeRuns} home run${homeRuns === 1 ? '' : 's'}!`
        : 'Game over — keep practicing your timing!'
  }

  function afterPlay() {
    if (pitchesLeft <= 0) {
      finish()
      return
    }
    phase = 'wait'
    waitTimer = 0.6
    queuedSwing = null
    swinging = false
    swingProgress = 0
    followBall = false
    contacted = false
    quality = null
    message = 'Get ready — next pitch!'
    ball = { x: 0, y: 1.15, z: MOUND_Z }
    ballVel = { x: 0, y: 0, z: 0 }
  }

  function beginSwing(power = 1) {
    if (over || swung) return false
    // Ignore swings during wait — only once the pitch is traveling.
    if (phase === 'wait') return false
    if (phase !== 'pitch' && phase !== 'swinging') return false
    // Too early (ball just left the hand) — ignore twitchy false positives.
    if (phase === 'pitch' && ballT < 0.38) return false
    // Too late — ball already past.
    if (phase === 'pitch' && ballT > 1.08) return false
    swung = true
    swinging = true
    swing = 1
    swingProgress = 0
    phase = 'swinging'
    message = 'Swing!'
    return true
  }

  function applyContact(offset: number) {
    timing = offset
    const graded = grade(offset)
    quality = graded.quality
    distanceFt = graded.distanceFt
    score += graded.points
    pitchesLeft = Math.max(0, pitchesLeft - 1)

    if (graded.quality === 'miss') {
      contacted = false
      followBall = true
      message = 'Swing and a miss!'
      // Ball keeps on pitch path / sails past — no bounce off bat.
      return
    }

    contacted = true
    // Pin ball on the bat at contact, then launch.
    ball = { x: -0.05 + pitchLane * 0.1, y: 1.18, z: PLATE_Z + 0.4 }
    launchFromQuality(graded.quality, offset)
    phase = 'flight'
    followBall = true
    flightAge = 0
    message =
      graded.quality === 'perfect'
        ? 'Get out of here…!'
        : graded.quality === 'solid'
          ? 'Crushed — tracking it…'
          : graded.quality === 'weak'
            ? 'Soft contact…'
            : 'Foul!'
  }

  function swingBat(power = 1) {
    return beginSwing(power)
  }

  function stepPitchBall() {
    ballT = Math.min(1.4, ballT + DT / 1.3)
    if (ballT <= 1) {
      ball = pitchPos(ballT)
      return
    }
    // Past the plate — continue behind the catcher / batter.
    const past = ballT - 1
    ball = {
      x: pitchLane * 0.85 + pitchLane * past * 0.35,
      y: Math.max(0.22, 1.05 - past * 1.05),
      z: PLATE_Z - past * 7.2,
    }
    followBall = true
  }

  function step() {
    if (over) return
    swing = Math.max(0, swing - DT * 0.65)

    if (phase === 'wait') {
      waitTimer -= DT
      if (waitTimer <= 0) startPitch()
      return
    }

    if (phase === 'celebrate') {
      celebrateTimer -= DT
      // Keep HR ball drifting slowly while we cheer.
      ball.x += ballVel.x * DT * 0.35
      ball.y = Math.max(3.5, ball.y + ballVel.y * DT * 0.25)
      ball.z += ballVel.z * DT * 0.35
      if (celebrateTimer <= 0) afterPlay()
      return
    }

    if (swinging && !contacted && quality !== 'miss') {
      swingProgress = Math.min(1, swingProgress + DT / 0.26)
      swing = Math.max(swing, 0.92)
      // Contact frame — bat meets ball if timing is right.
      if (swingProgress >= 0.4 && swingProgress <= 0.52) {
        applyContact(ballT - sweetSpot)
      } else if (swingProgress >= 1) {
        applyContact(ballT - sweetSpot)
      }
    } else if (swinging) {
      swingProgress = Math.min(1, swingProgress + DT / 0.26)
      swing = Math.max(swing, 0.75)
    }

    if (phase === 'pitch' || phase === 'swinging') {
      stepPitchBall()

      // No swing — called strike once ball is long past.
      if (!swung && ballT >= 1.2) {
        swung = true
        timing = 0.4
        quality = 'miss'
        pitchesLeft = Math.max(0, pitchesLeft - 1)
        message = 'Strike — looking!'
        phase = 'flight'
        followBall = true
        flightAge = 0
        ballVel = { x: pitchLane * 2, y: -1.8, z: -9 }
      }

      // Whiff: once the ball is well past, move to short flight settle.
      if (quality === 'miss' && !contacted && swung && ballT >= 1.28) {
        phase = 'flight'
        flightAge = 0
        ballVel = { x: pitchLane * 1.2, y: -2.2, z: -8 }
      }
      return
    }

    if (phase === 'flight') {
      flightAge += DT
      ballVel.y -= 17.5 * DT
      ball.x += ballVel.x * DT
      ball.y += ballVel.y * DT
      ball.z += ballVel.z * DT

      const ground = 0.22
      if (ball.y < ground) {
        ball.y = ground
        ballVel.y *= -0.32
        ballVel.x *= 0.82
        ballVel.z *= 0.78
        if (Math.abs(ballVel.y) < 1) ballVel.y = 0
      }

      const speed = Math.hypot(ballVel.x, ballVel.y, ballVel.z)

      // Track HR until it clears the stadium wall.
      if (
        quality === 'perfect' &&
        contacted &&
        ball.z >= FENCE_Z &&
        ball.y >= FENCE_Y * 0.5
      ) {
        if (!hrCounted) {
          hrCounted = true
          homeRuns += 1
        }
        phase = 'celebrate'
        celebrateTimer = 2.4
        message = 'HOME RUN!'
        followBall = true
        return
      }

      const missDone = quality === 'miss' && (ball.z < -5 || flightAge > 1.5)
      const hitDone =
        contacted &&
        quality !== 'perfect' &&
        (flightAge > 2.5 ||
          (ball.y <= ground + 0.04 && speed < 2.2) ||
          ball.z > FENCE_Z + 10)
      const hrTimeout =
        quality === 'perfect' && contacted && flightAge > 4

      if (missDone || hitDone || hrTimeout) {
        if (hrTimeout && !hrCounted) {
          hrCounted = true
          homeRuns += 1
          phase = 'celebrate'
          celebrateTimer = 2
          message = 'HOME RUN!'
          return
        }
        afterPlay()
      }
    }
  }

  function reset() {
    phase = 'wait'
    ballT = 0
    ball = { x: 0, y: 1.15, z: MOUND_Z }
    ballVel = { x: 0, y: 0, z: 0 }
    swing = 0
    swingProgress = 0
    swinging = false
    timing = null
    quality = null
    distanceFt = 0
    score = 0
    pitchesLeft = PITCHES
    homeRuns = 0
    message = 'You are the BATTER — righty stance, time your swing!'
    over = false
    waitTimer = 0.55
    celebrateTimer = 0
    pitchLane = 0
    swung = false
    contacted = false
    queuedSwing = null
    followBall = false
    flightAge = 0
    hrCounted = false
  }

  function snapshot(): BaseballSnapshot {
    return {
      phase,
      ballT,
      ball: { ...ball },
      ballVel: { ...ballVel },
      swing,
      swingProgress,
      timing,
      quality,
      distanceFt,
      score,
      pitchesLeft,
      homeRuns,
      message,
      over,
      sweetSpot,
      followBall,
      contacted,
    }
  }

  return { swingBat, step, reset, snapshot }
}

export type BaseballMatch = ReturnType<typeof createBaseballMatch>
