const DT = 1 / 60
const TABLE_HALF_L = 1.35
const TABLE_HALF_W = 0.76
const TABLE_Y = 0.76
const WIN_SCORE = 7

export type PingPongSnapshot = {
  ball: { x: number; y: number; z: number; vx: number; vy: number; vz: number }
  /** Player paddle: x lateral, y height above table, z fixed near player end. */
  player: { x: number; y: number }
  rival: { x: number; y: number }
  score: { player: number; rival: number }
  serving: 'player' | 'rival'
  rallying: boolean
  over: boolean
  winner: 'player' | 'rival' | null
  /** Increments on paddle contact for SFX. */
  hitCount: number
  /** Kept for older callers / tests that used 2D paddle Y. */
  playerY: number
  rivalY: number
}

export type PingPongOptions = {
  /** Same-webcam / local 2P — rival paddle is human-driven. */
  humanRival?: boolean
  aiSpeed?: number
}

export function createPingPongMatch(options: PingPongOptions = {}) {
  const humanRival = Boolean(options.humanRival)
  const aiSpeed = options.aiSpeed ?? 1
  let player = { x: 0, y: 0.18 }
  let rival = { x: 0, y: 0.18 }
  let ball = { x: 0, y: TABLE_Y + 0.2, z: -0.6, vx: 0, vy: 0, vz: 0 }
  let score = { player: 0, rival: 0 }
  let serving: 'player' | 'rival' = 'player'
  let rallying = false
  let over = false
  let winner: 'player' | 'rival' | null = null
  let serveTimer = 0.7
  let bounces = 0
  let hitCount = 0

  function clamp(v: number, min: number, max: number) {
    return Math.max(min, Math.min(max, v))
  }

  function serve() {
    const fromPlayer = serving === 'player'
    ball = {
      x: (fromPlayer ? player.x : rival.x) * 0.4,
      y: TABLE_Y + 0.22,
      z: fromPlayer ? -0.9 : 0.9,
      vx: (Math.random() * 2 - 1) * 0.35,
      vy: 0.55,
      vz: fromPlayer ? 1.55 : -1.55,
    }
    rallying = true
    serveTimer = 0
    bounces = 0
  }

  /** Normalize -1..1 for lateral paddle. */
  function setPlayerX(normalized: number) {
    player.x = clamp(normalized, -1, 1) * (TABLE_HALF_W - 0.12)
  }

  /** Normalize -1..1 → paddle height / also used as legacy Y. */
  function setPlayerY(normalized: number) {
    player.y = 0.1 + ((clamp(normalized, -1, 1) + 1) / 2) * 0.35
  }

  function setPaddle(nx: number, ny: number) {
    setPlayerX(nx)
    setPlayerY(ny)
  }

  function setRivalPaddle(nx: number, ny: number) {
    rival.x = clamp(nx, -1, 1) * (TABLE_HALF_W - 0.12)
    rival.y = 0.1 + ((clamp(ny, -1, 1) + 1) / 2) * 0.35
  }

  function point(to: 'player' | 'rival') {
    score[to] += 1
    rallying = false
    serving = to === 'player' ? 'rival' : 'player'
    serveTimer = 0.85
    if (score[to] >= WIN_SCORE) {
      over = true
      winner = to
    }
  }

  function step() {
    if (over) return
    if (!humanRival) {
      // AI tracks ball — speed scales with difficulty.
      rival.x +=
        Math.sign(ball.x - rival.x) *
        Math.min(1.8 * aiSpeed * DT, Math.abs(ball.x - rival.x))
      rival.y +=
        Math.sign(0.18 + Math.max(0, ball.y - TABLE_Y) * 0.2 - rival.y) *
        1.2 *
        aiSpeed *
        DT
    }

    if (!rallying) {
      serveTimer -= DT
      if (serveTimer <= 0) serve()
      return
    }

    ball.vy -= 3.6 * DT
    ball.x += ball.vx * DT
    ball.y += ball.vy * DT
    ball.z += ball.vz * DT

    // Bounce on table surface between ends.
    if (
      ball.y <= TABLE_Y + 0.02 &&
      ball.vy < 0 &&
      Math.abs(ball.x) <= TABLE_HALF_W &&
      Math.abs(ball.z) <= TABLE_HALF_L
    ) {
      ball.y = TABLE_Y + 0.02
      ball.vy = Math.abs(ball.vy) * 0.78
      ball.vx *= 0.98
      ball.vz *= 0.98
      bounces += 1
    }

    // Net clip.
    if (
      Math.abs(ball.z) < 0.04 &&
      ball.y < TABLE_Y + 0.16 &&
      Math.abs(ball.x) < TABLE_HALF_W
    ) {
      ball.vz *= -0.35
      ball.y = TABLE_Y + 0.17
    }

    const playerHit =
      ball.vz < 0 &&
      ball.z <= -1.05 &&
      ball.z >= -1.4 &&
      Math.abs(ball.x - player.x) < 0.28 &&
      Math.abs(ball.y - (TABLE_Y + player.y)) < 0.28

    const rivalHit =
      ball.vz > 0 &&
      ball.z >= 1.05 &&
      ball.z <= 1.4 &&
      Math.abs(ball.x - rival.x) < 0.3 &&
      Math.abs(ball.y - (TABLE_Y + rival.y)) < 0.3

    if (playerHit) {
      const ox = (ball.x - player.x) / 0.28
      ball.z = -1.05
      ball.vz = Math.abs(ball.vz) * 0.92 + 0.35
      ball.vx += ox * 0.9
      ball.vy = 0.65 + player.y * 0.8
      bounces = 0
      hitCount += 1
    } else if (rivalHit) {
      const ox = (ball.x - rival.x) / 0.3
      ball.z = 1.05
      ball.vz = -Math.abs(ball.vz) * 0.9 - 0.3
      ball.vx += ox * 0.7
      ball.vy = 0.55
      bounces = 0
      hitCount += 1
    }

    if (ball.z < -TABLE_HALF_L - 0.35) point('rival')
    else if (ball.z > TABLE_HALF_L + 0.35) point('player')
    else if (ball.y < 0.1) {
      // Floor miss near an end.
      if (ball.z < 0) point('rival')
      else point('player')
    }
  }

  function reset() {
    player = { x: 0, y: 0.18 }
    rival = { x: 0, y: 0.18 }
    ball = { x: 0, y: TABLE_Y + 0.2, z: -0.6, vx: 0, vy: 0, vz: 0 }
    score = { player: 0, rival: 0 }
    serving = 'player'
    rallying = false
    over = false
    winner = null
    serveTimer = 0.7
    bounces = 0
    hitCount = 0
  }

  function snapshot(): PingPongSnapshot {
    return {
      ball: { ...ball },
      player: { ...player },
      rival: { ...rival },
      score: { ...score },
      serving,
      rallying,
      over,
      winner,
      hitCount,
      playerY: player.y,
      rivalY: rival.y,
    }
  }

  return {
    setPlayerX,
    setPlayerY,
    setPaddle,
    setRivalPaddle,
    step,
    reset,
    snapshot,
    humanRival,
  }
}

export type PingPongMatch = ReturnType<typeof createPingPongMatch>
