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
const BALL_R = 0.22
const BOARD_Z = 8.55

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
  /** Consecutive misses — 3 strikes and you're out. */
  strikes: number
  message: string
  over: boolean
  won: boolean
  lost: boolean
  lastMake: boolean | null
  rimScale: number
  followBall: boolean
  bounces: number
}

export type BasketballOptions = {
  difficulty?: DifficultyId
  mode?: SportPlayMode
}

/**
 * Pure shooting with real-ish iron: off-center shots rim out, bank,
 * or sneak in on a bounce. Only a clean center drop is a swish.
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
  let strikes = 0
  let message = 'Hands up — flick your wrist to shoot!'
  let over = false
  let won = false
  let lost = false
  let waitTimer = 0.7
  let resultTimer = 0
  let lastMake: boolean | null = null
  let followBall = false
  let released = false
  let bounces = 0
  let flightAge = 0
  let scored = false
  let touchedIron = false
  let banked = false
  let rimCooldown = 0
  const STRIKE_OUT = 3
  const winScore =
    mode === 'challenge'
      ? 220 + (difficulty.id === 'expert' ? 80 : difficulty.id === 'hard' ? 40 : 0)
      : 200

  // Inner clear radius for a clean drop — smaller than the visual rim.
  const rimR = 0.42 * difficulty.rimScale
  const swishR = rimR * (0.42 + 0.12 * difficulty.shotWindow)
  const scoreR = rimR * (0.72 + 0.08 * difficulty.shotWindow)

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
    bounces = 0
    flightAge = 0
    scored = false
    touchedIron = false
    banked = false
    rimCooldown = 0
    holdBall()
    message =
      mode === 'challenge'
        ? `Shot ${shotIndex + 1} — center it or live with the bounce`
        : 'Set… aim center, then flick'
  }

  function finish(reason: 'complete' | 'strikes' = 'complete') {
    over = true
    phase = 'over'
    followBall = false
    if (reason === 'strikes') {
      lost = true
      won = false
      message = 'Three strikes — you’re out!'
      return
    }
    won = score >= winScore && makes > 0
    lost = !won
    message = won
      ? `Nice — ${makes} make${makes === 1 ? '' : 's'} · ${score} pts`
      : `Not enough points (${score}/${winScore}) — better luck next time`
  }

  function afterShot() {
    if (lost || strikes >= STRIKE_OUT) {
      finish('strikes')
      return
    }
    if (shotsLeft <= 0) {
      finish('complete')
      return
    }
    phase = 'wait'
    waitTimer = 0.55
    message =
      strikes > 0
        ? `Strike ${strikes}/${STRIKE_OUT} — next shot…`
        : 'Next shot…'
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
      mode === 'challenge' ? 1 + shotIndex * difficulty.challengeRamp * 0.45 : 1
    const window = Math.max(0.55, difficulty.shotWindow)

    // Off-center aim throws the ball wide — forgiveness shrinks on hard.
    const aimSpread = (1.15 / window) * ramp
    const powerIdeal = 0.92
    const powerErr = (power - powerIdeal) * (1.55 / window) * ramp
    const jitter = (Math.random() * 2 - 1) * 0.08 * ramp

    const lateral = aimX * 3.4 * aimSpread + jitter
    const up = 6.15 + power * 2.55 - Math.abs(powerErr) * 2.4
    // Short/long misses from power error; aim also pulls depth off.
    const deep =
      5.35 +
      power * 2.05 -
      powerErr * 2.8 -
      Math.abs(aimX) * 0.55 * aimSpread +
      (Math.random() * 0.2 - 0.1) * ramp

    ball = { x: aimX * 0.25, y: 1.7, z: 0.7 }
    ballVel = { x: lateral, y: up, z: Math.max(3.8, deep) }
    phase = 'flying'
    followBall = true
    flightAge = 0
    bounces = 0
    scored = false
    touchedIron = false
    banked = false
    rimCooldown = 0
    message =
      Math.abs(aimX) > 0.35
        ? 'Leaning… hope for a friendly bounce'
        : 'Up…!'
    return true
  }

  function hoopOffset() {
    return {
      dx: ball.x - RIM_X,
      dy: ball.y - RIM_Y,
      dz: ball.z - RIM_Z,
      radial: Math.hypot(ball.x - RIM_X, ball.z - RIM_Z),
    }
  }

  /** Clean drop through the net from above. */
  function tryScore(kind: 'swish' | 'bounce' | 'bank') {
    if (scored) return false
    const { dy, radial } = hoopOffset()
    const limit = kind === 'swish' ? swishR : scoreR
    if (radial > limit) return false
    if (dy > 0.28 || dy < -0.65) return false
    if (ballVel.y > 0.8) return false
    scored = true
    ball.x = RIM_X + (ball.x - RIM_X) * 0.15
    ball.z = RIM_Z
    ballVel = { x: ballVel.x * 0.15, y: -2.4, z: ballVel.z * 0.1 }
    resolveShot(true, kind)
    return true
  }

  function bounceRim() {
    const { dx, dz, radial, dy } = hoopOffset()
    if (rimCooldown > 0) return false
    // Hit the iron ring (not the open hole).
    const inner = rimR * 0.78
    const outer = rimR + BALL_R * 0.95
    if (radial < inner || radial > outer) return false
    if (Math.abs(dy) > BALL_R + 0.12) return false

    touchedIron = true
    bounces += 1
    rimCooldown = 0.12

    // Push outward from rim center + kick up/side with energy loss.
    const nx = radial > 0.001 ? dx / radial : 1
    const nz = radial > 0.001 ? dz / radial : 0
    const outward = radial < rimR ? 1 : -0.35
    const kick = 2.4 + Math.random() * 1.6
    ballVel.x = ballVel.x * 0.35 + nx * kick * outward + (Math.random() - 0.5) * 1.4
    ballVel.z = ballVel.z * 0.25 + nz * kick * outward + (Math.random() - 0.5) * 0.9
    ballVel.y = Math.abs(ballVel.y) * 0.35 + 1.1 + Math.random() * 1.3

    // Nudge off the rim so we don't stick.
    const push = (outer + 0.02) - radial
    if (outward > 0 && push > 0) {
      ball.x += nx * push
      ball.z += nz * push
    }

    message =
      bounces === 1
        ? 'Off the rim…'
        : bounces === 2
          ? 'Rattling…'
          : 'Still alive…!'
    return true
  }

  function bounceBackboard() {
    const onBoard =
      ball.z >= BOARD_Z - 0.08 &&
      ball.y > 2.55 &&
      ball.y < 4.35 &&
      Math.abs(ball.x) < 1.05 &&
      ballVel.z > 0
    if (!onBoard) return false
    banked = true
    bounces += 1
    ball.z = BOARD_Z - 0.1
    // Soft bank: reverse depth, keep some side spin, lose energy.
    ballVel.z = -Math.abs(ballVel.z) * (0.42 + Math.random() * 0.18)
    ballVel.x *= 0.7 + Math.random() * 0.2
    ballVel.y *= 0.78
    // Slight pull toward the hoop center when the bank is decent.
    if (Math.abs(ball.x) < 0.55 && ball.y > RIM_Y - 0.15 && ball.y < RIM_Y + 0.85) {
      ballVel.x += -ball.x * 1.1
      ballVel.z -= 0.35
    }
    message = 'Bank…!'
    return true
  }

  function resolveShot(make: boolean, kind: 'swish' | 'bounce' | 'bank' | 'miss' = 'miss') {
    lastMake = make
    shotsLeft = Math.max(0, shotsLeft - 1)
    shotIndex += 1
    if (make) {
      makes += 1
      strikes = 0
      const bonus =
        kind === 'swish' ? 20 : kind === 'bank' ? 10 : kind === 'bounce' ? 5 : 0
      const base = mode === 'challenge' ? 100 + shotIndex * 15 : 100
      score += base + bonus
      message =
        kind === 'swish'
          ? 'SWISH!'
          : kind === 'bank'
            ? 'Bank shot!'
            : 'Rim and in!'
    } else {
      strikes += 1
      if (!touchedIron && !banked && ball.z < RIM_Z - 0.4) {
        message = `Airball! Strike ${strikes}/${STRIKE_OUT}`
      } else if (bounces >= 2) {
        message = `Rolled out… Strike ${strikes}/${STRIKE_OUT}`
      } else if (banked) {
        message = `Off the glass… Strike ${strikes}/${STRIKE_OUT}`
      } else {
        message = `Off the iron… Strike ${strikes}/${STRIKE_OUT}`
      }
      if (mode === 'challenge') {
        score = Math.max(0, score - 10)
      }
      if (strikes >= STRIKE_OUT) {
        lost = true
        message = 'Strike three — you’re out!'
      }
    }
    phase = 'result'
    resultTimer = make ? 1.35 : strikes >= STRIKE_OUT ? 1.5 : 1.1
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
      flightAge += DT
      rimCooldown = Math.max(0, rimCooldown - DT)

      ballVel.y -= 14.8 * DT
      ball.x += ballVel.x * DT
      ball.y += ballVel.y * DT
      ball.z += ballVel.z * DT

      bounceBackboard()
      bounceRim()

      // Clean swish — must be centered, no iron yet.
      if (!touchedIron && !banked) {
        if (tryScore('swish')) return
      } else {
        // After contact, a softer window can still drop.
        if (tryScore(banked && !touchedIron ? 'bank' : 'bounce')) return
      }

      // Too many rattles or hanging forever → miss.
      if (bounces >= 5 || flightAge > 4.2) {
        resolveShot(false)
        return
      }

      if (ball.y < 0.22 || ball.z > RIM_Z + 4.2 || ball.z < -1.2) {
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
    strikes = 0
    message = 'Hands up — flick your wrist to shoot!'
    over = false
    won = false
    lost = false
    waitTimer = 0.7
    resultTimer = 0
    lastMake = null
    followBall = false
    released = false
    bounces = 0
    flightAge = 0
    scored = false
    touchedIron = false
    banked = false
    rimCooldown = 0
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
      strikes,
      message,
      over,
      won,
      lost,
      lastMake,
      rimScale: difficulty.rimScale,
      followBall,
      bounces,
    }
  }

  return { setAim, setPower, shoot, step, reset, snapshot }
}

export type BasketballMatch = ReturnType<typeof createBasketballMatch>
