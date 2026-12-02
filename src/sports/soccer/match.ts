const DT = 1 / 60
const ROUNDS = 5

export type SoccerSnapshot = {
  twoPlayer: boolean
  phase: 'aim' | 'flight' | 'result' | 'over'
  /** Who is taking the kick this shot. */
  kicker: 'player' | 'rival'
  aimX: number
  diveX: number
  ball: { x: number; y: number; z: number }
  power: number
  score: { player: number; rival: number }
  kicksLeft: { player: number; rival: number }
  message: string
  lastResult: 'goal' | 'save' | 'miss' | null
  over: boolean
  winner: 'player' | 'rival' | 'tie' | null
  /** Solo only: youKick then youKeep. */
  soloStage: 'youKick' | 'youKeep'
}

export type SoccerOptions = { twoPlayer?: boolean }

export function createSoccerMatch(options: SoccerOptions = {}) {
  const twoPlayer = Boolean(options.twoPlayer)
  let phase: SoccerSnapshot['phase'] = 'aim'
  let kicker: 'player' | 'rival' = 'player'
  let aimX = 0
  let diveX = 0
  let ball = { x: 0, y: 0.22, z: 0 }
  let power = 0
  let score = { player: 0, rival: 0 }
  let kicksLeft = { player: ROUNDS, rival: ROUNDS }
  let message = 'Aim, then kick!'
  let lastResult: SoccerSnapshot['lastResult'] = null
  let over = false
  let winner: SoccerSnapshot['winner'] = null
  let flightT = 0
  let targetX = 0
  let resultTimer = 0
  let soloStage: 'youKick' | 'youKeep' = 'youKick'
  let aiDive = 0
  let aiKickDelay = 0

  function clamp(v: number, min = -1, max = 1) {
    return Math.max(min, Math.min(max, v))
  }

  function setAim(x: number) {
    if (phase !== 'aim' || over) return
    aimX = clamp(x)
  }

  function setDive(x: number) {
    if (over || phase === 'result' || phase === 'over') return
    diveX = clamp(x)
  }

  function kick(kickPower = 1) {
    if (phase !== 'aim' || over) return false
    // Only human kickers call this; AI uses autoKick.
    if (!twoPlayer && soloStage === 'youKeep') return false
    if (twoPlayer && kicker === 'rival') {
      // P2 kicks — still allowed via this API from the app.
    }
    power = Math.max(0.45, Math.min(1.2, kickPower))
    targetX = aimX * 0.95 + (Math.random() * 0.08 - 0.04)
    if (!twoPlayer && soloStage === 'youKick') {
      aiDive = clamp(targetX + (Math.random() * 0.95 - 0.48))
    }
    phase = 'flight'
    flightT = 0
    ball = { x: 0, y: 0.22, z: 0 }
    message = 'Shot away!'
    return true
  }

  function prepareAiKick() {
    aimX = clamp(Math.random() * 1.8 - 0.9)
    targetX = aimX
    power = 0.75 + Math.random() * 0.35
  }

  function autoKick() {
    power = Math.max(0.45, Math.min(1.2, power || 0.9))
    targetX = aimX
    phase = 'flight'
    flightT = 0
    ball = { x: 0, y: 0.22, z: 0 }
    message = 'AI shoots!'
  }

  function resolveShot() {
    const keepDive =
      !twoPlayer && soloStage === 'youKick' ? aiDive : diveX
    const onTarget = Math.abs(targetX) <= 1.05
    const saved = onTarget && Math.abs(keepDive - targetX) < 0.42
    if (!onTarget) {
      lastResult = 'miss'
      message = 'Wide of the post!'
    } else if (saved) {
      lastResult = 'save'
      message = 'Brilliant save!'
    } else {
      lastResult = 'goal'
      message = 'GOAL!'
      if (kicker === 'player') score.player += 1
      else score.rival += 1
    }
    if (kicker === 'player') kicksLeft.player = Math.max(0, kicksLeft.player - 1)
    else kicksLeft.rival = Math.max(0, kicksLeft.rival - 1)
    phase = 'result'
    resultTimer = 1.2
  }

  function finishMatch() {
    over = true
    phase = 'over'
    if (score.player > score.rival) winner = 'player'
    else if (score.rival > score.player) winner = 'rival'
    else winner = 'tie'
    message =
      winner === 'tie'
        ? 'Shootout draw!'
        : winner === 'player'
          ? twoPlayer
            ? 'P1 wins the shootout!'
            : 'You win the shootout!'
          : twoPlayer
            ? 'P2 wins the shootout!'
            : 'AI wins the shootout!'
  }

  function nextTurn() {
    lastResult = null
    ball = { x: 0, y: 0.22, z: 0 }
    aimX = 0
    diveX = 0
    power = 0
    aiKickDelay = 0

    if (twoPlayer) {
      if (kicksLeft.player <= 0 && kicksLeft.rival <= 0) {
        finishMatch()
        return
      }
      if (kicker === 'player' && kicksLeft.rival > 0) kicker = 'rival'
      else if (kicker === 'rival' && kicksLeft.player > 0) kicker = 'player'
      else if (kicksLeft.player > 0) kicker = 'player'
      else if (kicksLeft.rival > 0) kicker = 'rival'
      else {
        finishMatch()
        return
      }
      phase = 'aim'
      message =
        kicker === 'player'
          ? 'P1 kicks (legs) · P2 dives (upper body)'
          : 'P2 kicks (legs) · P1 dives (upper body)'
      return
    }

    if (soloStage === 'youKick') {
      if (kicksLeft.player > 0) {
        kicker = 'player'
        phase = 'aim'
        message = 'Your penalty — lean to aim, kick with your leg!'
        return
      }
      soloStage = 'youKeep'
      kicksLeft.rival = ROUNDS
      kicker = 'rival'
      prepareAiKick()
      phase = 'aim'
      message = 'You are in goal — lean your torso to dive!'
      return
    }

    if (kicksLeft.rival > 0) {
      kicker = 'rival'
      prepareAiKick()
      phase = 'aim'
      message = 'AI shoots — dive!'
      return
    }
    finishMatch()
  }

  function step() {
    if (over) return

    if (phase === 'aim' && !twoPlayer && soloStage === 'youKeep') {
      aiKickDelay += DT
      if (aiKickDelay > 0.9) {
        aiKickDelay = 0
        autoKick()
      }
      return
    }

    if (phase === 'result') {
      resultTimer -= DT
      if (resultTimer <= 0) nextTurn()
      return
    }

    if (phase !== 'flight') return

    flightT += DT
    const t = Math.min(1, flightT / 0.85)
    ball.x = targetX * t
    ball.y = 0.22 + Math.sin(t * Math.PI) * 0.55
    ball.z = t * 1.2
    if (!twoPlayer && soloStage === 'youKick') {
      diveX += (aiDive - diveX) * 0.1
    }
    if (t >= 1) resolveShot()
  }

  function reset() {
    phase = 'aim'
    kicker = 'player'
    aimX = 0
    diveX = 0
    ball = { x: 0, y: 0.22, z: 0 }
    power = 0
    score = { player: 0, rival: 0 }
    kicksLeft = { player: ROUNDS, rival: ROUNDS }
    message = twoPlayer
      ? 'Same webcam: P1 left kicks, P2 right keeps'
      : 'Lean to aim, kick with your leg!'
    lastResult = null
    over = false
    winner = null
    flightT = 0
    targetX = 0
    resultTimer = 0
    soloStage = 'youKick'
    aiDive = 0
    aiKickDelay = 0
  }

  function snapshot(): SoccerSnapshot {
    return {
      twoPlayer,
      phase,
      kicker,
      aimX,
      diveX,
      ball: { ...ball },
      power,
      score: { ...score },
      kicksLeft: { ...kicksLeft },
      message,
      lastResult,
      over,
      winner,
      soloStage,
    }
  }

  return { setAim, setDive, kick, step, reset, snapshot, twoPlayer }
}

export type SoccerMatch = ReturnType<typeof createSoccerMatch>
