const DT = 1 / 60
const TABLE_W = 1.6
const TABLE_H = 0.9
const PADDLE_H = 0.22
const BALL_R = 0.035
const WIN_SCORE = 7

export type PingPongSnapshot = {
  ball: { x: number; y: number; vx: number; vy: number }
  playerY: number
  rivalY: number
  score: { player: number; rival: number }
  serving: 'player' | 'rival'
  rallying: boolean
  over: boolean
  winner: 'player' | 'rival' | null
}

export function createPingPongMatch() {
  let playerY = 0
  let rivalY = 0
  let ball = { x: 0, y: 0, vx: 0, vy: 0 }
  let score = { player: 0, rival: 0 }
  let serving: 'player' | 'rival' = 'player'
  let rallying = false
  let over = false
  let winner: 'player' | 'rival' | null = null
  let serveTimer = 0.6

  function clampPaddle(y: number) {
    const limit = TABLE_H / 2 - PADDLE_H / 2
    return Math.max(-limit, Math.min(limit, y))
  }

  function serve() {
    const dir = serving === 'player' ? 1 : -1
    ball = {
      x: serving === 'player' ? -0.55 : 0.55,
      y: (serving === 'player' ? playerY : rivalY) * 0.4,
      vx: dir * 0.95,
      vy: (Math.random() * 2 - 1) * 0.35,
    }
    rallying = true
    serveTimer = 0
  }

  function setPlayerY(normalized: number) {
    // -1 bottom … 1 top
    playerY = clampPaddle(normalized * (TABLE_H / 2 - PADDLE_H / 2))
  }

  function step() {
    if (over) return
    if (!rallying) {
      serveTimer -= DT
      if (serveTimer <= 0) serve()
      return
    }

    // Simple AI: chase ball with lag.
    const target = ball.y
    rivalY = clampPaddle(rivalY + Math.sign(target - rivalY) * Math.min(1.7 * DT, Math.abs(target - rivalY)))

    ball.x += ball.vx * DT
    ball.y += ball.vy * DT

    if (ball.y > TABLE_H / 2 - BALL_R) {
      ball.y = TABLE_H / 2 - BALL_R
      ball.vy *= -1
    } else if (ball.y < -TABLE_H / 2 + BALL_R) {
      ball.y = -TABLE_H / 2 + BALL_R
      ball.vy *= -1
    }

    const hitPlayer =
      ball.vx < 0 &&
      ball.x - BALL_R <= -0.72 &&
      ball.x >= -0.82 &&
      Math.abs(ball.y - playerY) <= PADDLE_H / 2 + BALL_R
    const hitRival =
      ball.vx > 0 &&
      ball.x + BALL_R >= 0.72 &&
      ball.x <= 0.82 &&
      Math.abs(ball.y - rivalY) <= PADDLE_H / 2 + BALL_R

    if (hitPlayer) {
      const offset = (ball.y - playerY) / (PADDLE_H / 2)
      ball.x = -0.72 + BALL_R
      ball.vx = Math.abs(ball.vx) * 1.05 + 0.05
      ball.vy += offset * 0.55
    } else if (hitRival) {
      const offset = (ball.y - rivalY) / (PADDLE_H / 2)
      ball.x = 0.72 - BALL_R
      ball.vx = -Math.abs(ball.vx) * 1.05 - 0.05
      ball.vy += offset * 0.45
    }

    if (ball.x < -TABLE_W / 2) {
      score.rival += 1
      rallying = false
      serving = 'rival'
      serveTimer = 0.8
      if (score.rival >= WIN_SCORE) {
        over = true
        winner = 'rival'
      }
    } else if (ball.x > TABLE_W / 2) {
      score.player += 1
      rallying = false
      serving = 'player'
      serveTimer = 0.8
      if (score.player >= WIN_SCORE) {
        over = true
        winner = 'player'
      }
    }
  }

  function reset() {
    playerY = 0
    rivalY = 0
    ball = { x: 0, y: 0, vx: 0, vy: 0 }
    score = { player: 0, rival: 0 }
    serving = 'player'
    rallying = false
    over = false
    winner = null
    serveTimer = 0.6
  }

  function snapshot(): PingPongSnapshot {
    return {
      ball: { ...ball },
      playerY,
      rivalY,
      score: { ...score },
      serving,
      rallying,
      over,
      winner,
    }
  }

  return { setPlayerY, step, reset, snapshot }
}

export type PingPongMatch = ReturnType<typeof createPingPongMatch>
