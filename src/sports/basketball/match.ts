import {
  getDifficulty,
  type DifficultyId,
  type SportPlayMode,
} from '../../shared/difficulty'

const DT = 1 / 60
const CLASSIC_SHOTS = 8
const CHALLENGE_SHOTS = 12
const RIM_Z = 8.2
const RIM_Y = 3.05
const RIM_X = 0

export type BasketballSnapshot = {
  phase: 'wait' | 'set' | 'flying' | 'result' | 'over'
  ball: { x: number; y: number; z: number }
  ballVel: { x: number; y: number; z: number }
  aimX: number
  power: number
  score: number
  makes: number
  shotsLeft: number
  shotIndex: number
  message: string
  over: boolean
  lastMake: boolean | null
  rimScale: number
  followBall: boolean
}

export type BasketballOptions = {
  difficulty?: DifficultyId
  mode?: SportPlayMode
}

/**
 * Pure shooting: set hands up, flick the wrist to release.
 * Aim from lateral lean; power from flick strength.
 */
export function createBasketballMatch(options: BasketballOptions = {}) {
  const difficulty = getDifficulty(options.difficulty ?? 'normal')
  const mode = options.mode ?? 'classic'
  const totalShots = mode === 'challenge' ? CHALLENGE_SHOTS : CLASSIC_SHOTS

  let phase: BasketballSnapshot['phase'] = 'wait'
  let ball = { x: 0, y: 1.35, z: 0.4 }
  let ballVel = { x: 0, y: 0, z: 0 }
  let aimX = 0
  let power = 0.85
  let score = 0
  let makes = 0
  let shotsLeft = totalShots
  let shotIndex = 0
  let message = 'Hands up — flick your wrist to shoot!'
  let over = false
  let waitTimer = 0.7
  let resultTimer = 0
  let lastMake: boolean | null = null
  let followBall = false
  let released = false

  const rimR = 0.42 * difficulty.rimScale

  function holdBall() {
    ball = { x: aimX * 0.35, y: 1.55, z: 0.55 }
    ballVel = { x: 0, y: 0, z: 0 }
  }

  function startSet() {
    if (shotsLeft <= 0) {
      finish()
      return
    }
    phase = 'set'
    released = false
    followBall = false
    lastMake = null
    holdBall()
    message =
      mode === 'challenge'
        ? `Shot ${shotIndex + 1} — rim gets tougher`
        : 'Set… flick when ready'
  }

  function finish() {
    over = true
    phase = 'over'
    followBall = false
    message =
      makes > 0
        ? `Done — ${makes} make${makes === 1 ? '' : 's'} · ${score} pts`
        : 'Done — keep practicing that flick!'
  }

  function afterShot() {
    if (shotsLeft <= 0) {
      finish()
      return
    }
    phase = 'wait'
    waitTimer = 0.55
    message = 'Next shot…'
    holdBall()
  }

  function setAim(normalized: number) {
    aimX = Math.max(-1, Math.min(1, normalized))
    if (phase === 'set') holdBall()
  }

  function setPower(p: number) {
    power = Math.max(0.55, Math.min(1.25, p))
  }

  /** Release from set position. Returns false if not ready. */
  function shoot(flickPower = 1) {
    if (over || phase !== 'set' || released) return false
    released = true
    setPower(flickPower)
    const ramp =
      mode === 'challenge' ? 1 + shotIndex * difficulty.challengeRamp * 0.35 : 1
    const window = difficulty.shotWindow
    // Ideal power ~0.92; miss if way off or aim wide.
    const aimErr = Math.abs(aimX) * (1.15 / window)
    const powerErr = Math.abs(power - 0.92) * (1.4 / window) * ramp
    const lateral = aimX * 2.1 + (Math.random() * 0.12 - 0.06) * ramp
    const up = 6.4 + power * 2.8 - powerErr * 1.8
    const deep = 5.6 + power * 2.2 - aimErr * 0.8

    ball = { x: aimX * 0.2, y: 1.7, z: 0.7 }
    ballVel = { x: lateral * 0.55, y: up, z: deep }
    phase = 'flying'
    followBall = true
    message = 'Up…!'
    return true
  }

  function gradeFlight() {
    const dx = ball.x - RIM_X
    const dy = ball.y - RIM_Y
    const dz = ball.z - RIM_Z
    const through =
      Math.hypot(dx, dz) < rimR * 0.95 &&
      dy < 0.35 &&
      dy > -0.55 &&
      ballVel.y < 1.5
    return through
  }

  function resolveShot(make: boolean) {
    lastMake = make
    shotsLeft = Math.max(0, shotsLeft - 1)
    shotIndex += 1
    if (make) {
      makes += 1
      const pts = mode === 'challenge' ? 100 + shotIndex * 15 : 100
      score += pts
      message = make ? 'SWISH!' : message
    } else {
      message = 'Off the iron…'
      if (mode === 'challenge') {
        // Soft miss penalty keeps chase interesting.
        score = Math.max(0, score - 10)
      }
    }
    phase = 'result'
    resultTimer = make ? 1.35 : 1.05
  }

  function step() {
    if (over) return

    if (phase === 'wait') {
      waitTimer -= DT
      if (waitTimer <= 0) startSet()
      return
    }

    if (phase === 'result') {
      resultTimer -= DT
      ball.y = Math.max(0.22, ball.y - 2.5 * DT)
      if (resultTimer <= 0) afterShot()
      return
    }

    if (phase === 'set') {
      holdBall()
      return
    }

    if (phase === 'flying') {
      ballVel.y -= 14.5 * DT
      ball.x += ballVel.x * DT
      ball.y += ballVel.y * DT
      ball.z += ballVel.z * DT

      // Soft backboard bounce.
      if (ball.z > RIM_Z + 0.35 && ball.y > 2.2 && ball.y < 4.2) {
        ball.z = RIM_Z + 0.35
        ballVel.z *= -0.35
        ballVel.x *= 0.85
        ballVel.y *= 0.9
      }

      if (ball.z > RIM_Z - 0.55 && ball.z < RIM_Z + 0.55 && !lastMake) {
        if (gradeFlight()) {
          ball.x = RIM_X
          ball.z = RIM_Z
          ballVel = { x: 0, y: -2.2, z: 0 }
          resolveShot(true)
          return
        }
      }

      if (ball.y < 0.22 || ball.z > RIM_Z + 3.5 || ball.z < -1) {
        ball.y = Math.max(0.22, ball.y)
        resolveShot(false)
      }
    }
  }

  function reset() {
    phase = 'wait'
    ball = { x: 0, y: 1.35, z: 0.4 }
    ballVel = { x: 0, y: 0, z: 0 }
    aimX = 0
    power = 0.85
    score = 0
    makes = 0
    shotsLeft = totalShots
    shotIndex = 0
    message = 'Hands up — flick your wrist to shoot!'
    over = false
    waitTimer = 0.7
    resultTimer = 0
    lastMake = null
    followBall = false
    released = false
  }

  function snapshot(): BasketballSnapshot {
    return {
      phase,
      ball: { ...ball },
      ballVel: { ...ballVel },
      aimX,
      power,
      score,
      makes,
      shotsLeft,
      shotIndex,
      message,
      over,
      lastMake,
      rimScale: difficulty.rimScale,
      followBall,
    }
  }

  return { setAim, setPower, shoot, step, reset, snapshot }
}

export type BasketballMatch = ReturnType<typeof createBasketballMatch>
