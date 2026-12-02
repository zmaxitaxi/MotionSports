const DT = 1 / 60
const COURT_W = 2.2
const WIN_SCORE = 4

export type TennisSnapshot = {
  ball: { x: number; y: number; z: number; vx: number; vz: number }
  playerX: number
  rivalX: number
  score: { player: number; rival: number }
  swingCooldown: number
  over: boolean
  winner: 'player' | 'rival' | null
  message: string
}

export type TennisOptions = {
  humanRival?: boolean
  /** AI chase multiplier (1 = normal). */
  aiSpeed?: number
  /** Extra miss pad for AI returns (higher = easier). */
  aiMissPad?: number
}

export function createTennisMatch(options: TennisOptions = {}) {
  const humanRival = Boolean(options.humanRival)
  const aiSpeed = options.aiSpeed ?? 1
  const aiMissPad = options.aiMissPad ?? 0.42
  let playerX = 0
  let rivalX = 0
  let ball = { x: 0, y: 0.2, z: -0.4, vx: 0, vz: 0 }
  let score = { player: 0, rival: 0 }
  let swingCooldown = 0
  let rivalSwingCooldown = 0
  let over = false
  let winner: 'player' | 'rival' | null = null
  let message = 'Move and swing!'
  let serveTimer = 0.7
  let rallying = false

  function clampX(x: number) {
    return Math.max(-0.85, Math.min(0.85, x))
  }

  function serve() {
    ball = {
      x: playerX * 0.3,
      y: 0.25,
      z: -0.55,
      vx: (Math.random() * 2 - 1) * 0.25,
      vz: 1.15,
    }
    rallying = true
    serveTimer = 0
    message = 'Rally!'
  }

  function setPlayerX(normalized: number) {
    playerX = clampX(normalized * 0.85)
  }

  function setRivalX(normalized: number) {
    rivalX = clampX(normalized * 0.85)
  }

  function swing(power = 1) {
    if (over || swingCooldown > 0 || !rallying) return false
    const near =
      ball.z < -0.15 &&
      ball.z > -0.85 &&
      Math.abs(ball.x - playerX) < 0.38
    if (!near) {
      message = 'Swing closer to the ball'
      return false
    }
    const offset = ball.x - playerX
    ball.vz = Math.abs(ball.vz) * 0.2 + 1.05 + power * 0.35
    ball.vx += offset * -1.2
    ball.y = 0.28
    swingCooldown = 0.35
    message = 'Nice shot!'
    return true
  }

  function rivalSwing(power = 1) {
    if (over || !humanRival || rivalSwingCooldown > 0 || !rallying) return false
    const near =
      ball.z > 0.15 &&
      ball.z < 0.9 &&
      Math.abs(ball.x - rivalX) < 0.4
    if (!near) return false
    const offset = ball.x - rivalX
    ball.vz = -Math.abs(ball.vz) * 0.2 - 1.05 - power * 0.35
    ball.vx += offset * -1.1
    ball.y = 0.28
    rivalSwingCooldown = 0.35
    message = 'P2 returns!'
    return true
  }

  function step() {
    if (over) return
    swingCooldown = Math.max(0, swingCooldown - DT)
    rivalSwingCooldown = Math.max(0, rivalSwingCooldown - DT)

    if (!rallying) {
      serveTimer -= DT
      if (serveTimer <= 0) serve()
      return
    }

    if (!humanRival) {
      rivalX = clampX(
        rivalX +
          Math.sign(ball.x - rivalX) *
            Math.min(1.5 * aiSpeed * DT, Math.abs(ball.x - rivalX)),
      )
    }

    ball.x += ball.vx * DT
    ball.z += ball.vz * DT
    ball.y = 0.18 + Math.abs(Math.sin((ball.z + 1) * 2.2)) * 0.12

    // Far-court return / miss.
    if (ball.z > 0.7 && ball.vz > 0) {
      if (humanRival) {
        // Human must swing; if ball flies past, P1 scores.
        if (ball.z > 1.05) {
          score.player += 1
          rallying = false
          serveTimer = 0.9
          message = 'P1 point!'
          if (score.player >= WIN_SCORE) {
            over = true
            winner = 'player'
            message = 'P1 wins the set!'
          }
        }
      } else if (Math.abs(ball.x - rivalX) < aiMissPad) {
        ball.vz = -Math.abs(ball.vz) * 0.92 - 0.15
        ball.vx += (playerX - ball.x) * 0.15
        ball.z = 0.7
      } else {
        score.player += 1
        rallying = false
        serveTimer = 0.9
        message = 'Point!'
        if (score.player >= WIN_SCORE) {
          over = true
          winner = 'player'
          message = 'You win the set!'
        }
      }
    }

    if (ball.z < -1.05) {
      score.rival += 1
      rallying = false
      serveTimer = 0.9
      message = humanRival ? 'P2 point!' : 'Rival point'
      if (score.rival >= WIN_SCORE) {
        over = true
        winner = 'rival'
        message = humanRival ? 'P2 wins the set!' : 'Rival wins'
      }
    }

    if (Math.abs(ball.x) > COURT_W / 2) {
      ball.vx *= -0.8
      ball.x = Math.sign(ball.x) * (COURT_W / 2 - 0.02)
    }
  }

  function reset() {
    playerX = 0
    rivalX = 0
    ball = { x: 0, y: 0.2, z: -0.4, vx: 0, vz: 0 }
    score = { player: 0, rival: 0 }
    swingCooldown = 0
    rivalSwingCooldown = 0
    over = false
    winner = null
    message = humanRival ? 'P1 near · P2 far — swing!' : 'Move and swing!'
    serveTimer = 0.7
    rallying = false
  }

  function snapshot(): TennisSnapshot {
    return {
      ball: { ...ball },
      playerX,
      rivalX,
      score: { ...score },
      swingCooldown,
      over,
      winner,
      message,
    }
  }

  return {
    setPlayerX,
    setRivalX,
    swing,
    rivalSwing,
    step,
    reset,
    snapshot,
    humanRival,
  }
}

export type TennisMatch = ReturnType<typeof createTennisMatch>
