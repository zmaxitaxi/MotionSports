const DT = 1 / 60
const ROUNDS = 5

export type SoccerSnapshot = {
  twoPlayer: boolean
  phase: 'aim' | 'flight' | 'result' | 'over'
  kicker: 'player' | 'rival'
  aimX: number
  diveX: number
  /** 0 ground … 1 high jump/reach */
  diveY: number
  /** Visual kick extension 0..1 */
  kickAmount: number
  kickSide: 'left' | 'right'
  /** Goalie arm reach 0..1 */
  reach: number
  ball: { x: number; y: number; z: number }
  power: number
  score: { player: number; rival: number }
  kicksLeft: { player: number; rival: number }
  message: string
  lastResult: 'goal' | 'save' | 'miss' | null
  over: boolean
  winner: 'player' | 'rival' | 'tie' | null
  soloStage: 'youKick' | 'youKeep'
}

export type SoccerOptions = { twoPlayer?: boolean }

export function createSoccerMatch(options: SoccerOptions = {}) {
  const twoPlayer = Boolean(options.twoPlayer)
  let phase: SoccerSnapshot['phase'] = 'aim'
  let kicker: 'player' | 'rival' = 'player'
  let aimX = 0
  let diveX = 0
  let diveY = 0
  let kickAmount = 0
  let kickSide: 'left' | 'right' = 'right'
  let reach = 0
  let ball = { x: 0, y: 0.22, z: 0 }
  let power = 0
  let score = { player: 0, rival: 0 }
  let kicksLeft = { player: ROUNDS, rival: ROUNDS }
  let message = 'Plant, aim with your kicking foot, then strike!'
  let lastResult: SoccerSnapshot['lastResult'] = null
  let over = false
  let winner: SoccerSnapshot['winner'] = null
  let flightT = 0
  let targetX = 0
  let targetY = 0.45
  let resultTimer = 0
  let soloStage: 'youKick' | 'youKeep' = 'youKick'
  let aiDiveX = 0
  let aiDiveY = 0
  let aiKickDelay = 0

  function clamp(v: number, min = -1, max = 1) {
    return Math.max(min, Math.min(max, v))
  }

  function setAim(x: number, side: 'left' | 'right' = 'right') {
    if (phase !== 'aim' || over) return
    aimX = clamp(x)
    kickSide = side
    kickAmount = Math.min(1, kickAmount + 0.08)
  }

  function setDive(x: number, y = 0) {
    if (over || phase === 'result' || phase === 'over') return
    diveX = clamp(x)
    diveY = Math.max(0, Math.min(1, y))
    reach = Math.max(reach * 0.85, diveY)
  }

  function kick(kickPower = 1, side: 'left' | 'right' = kickSide) {
    if (phase !== 'aim' || over) return false
    if (!twoPlayer && soloStage === 'youKeep') return false
    kickSide = side
    kickAmount = 1
    power = Math.max(0.45, Math.min(1.2, kickPower))
    targetX = aimX * 0.95 + (Math.random() * 0.06 - 0.03)
    targetY = 0.25 + power * 0.55
    if (!twoPlayer && soloStage === 'youKick') {
      aiDiveX = clamp(targetX + (Math.random() * 0.9 - 0.45))
      aiDiveY = Math.max(0, Math.min(1, targetY + (Math.random() * 0.4 - 0.15)))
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
    targetY = 0.3 + Math.random() * 0.55
    power = 0.75 + Math.random() * 0.35
    kickSide = Math.random() < 0.5 ? 'left' : 'right'
  }

  function autoKick() {
    power = Math.max(0.45, Math.min(1.2, power || 0.9))
    targetX = aimX
    kickAmount = 1
    phase = 'flight'
    flightT = 0
    ball = { x: 0, y: 0.22, z: 0 }
    message = 'Keeper ready — dive with your hands!'
  }

  function resolveShot() {
    const keepX = !twoPlayer && soloStage === 'youKick' ? aiDiveX : diveX
    const keepY = !twoPlayer && soloStage === 'youKick' ? aiDiveY : diveY
    const onTarget = Math.abs(targetX) <= 1.02
    const reachX = Math.abs(keepX - targetX) < 0.38 + keepY * 0.08
    const reachHeight = Math.abs(keepY - Math.min(1, targetY)) < 0.45
    const saved = onTarget && reachX && reachHeight && keepY > 0.12
    if (!onTarget) {
      lastResult = 'miss'
      message = 'Wide of the post!'
    } else if (saved) {
      lastResult = 'save'
      message = 'Caught it!'
      reach = 1
    } else {
      lastResult = 'goal'
      message = 'GOAL!'
      if (kicker === 'player') score.player += 1
      else score.rival += 1
    }
    if (kicker === 'player') kicksLeft.player = Math.max(0, kicksLeft.player - 1)
    else kicksLeft.rival = Math.max(0, kicksLeft.rival - 1)
    phase = 'result'
    resultTimer = 1.25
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
    diveY = 0
    kickAmount = 0
    reach = 0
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
          ? 'P1: aim with your kicking leg · P2: hands ready in goal'
          : 'P2: aim with your kicking leg · P1: dive/catch with hands'
      return
    }

    if (soloStage === 'youKick') {
      if (kicksLeft.player > 0) {
        kicker = 'player'
        phase = 'aim'
        message = 'Aim with your kicking foot, then strike!'
        return
      }
      soloStage = 'youKeep'
      kicksLeft.rival = ROUNDS
      kicker = 'rival'
      prepareAiKick()
      phase = 'aim'
      message = 'You are keeper — move your hands to dive and catch!'
      return
    }

    if (kicksLeft.rival > 0) {
      kicker = 'rival'
      prepareAiKick()
      phase = 'aim'
      message = 'AI shoots — dive and catch with your hands!'
      return
    }
    finishMatch()
  }

  function step() {
    if (over) return
    kickAmount = Math.max(0, kickAmount - DT * 1.6)
    if (phase !== 'flight' && phase !== 'result') {
      reach = Math.max(0, reach - DT * 0.8)
    }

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
    const t = Math.min(1, flightT / 0.9)
    ball.x = targetX * t
    ball.y = 0.2 + Math.sin(t * Math.PI) * (0.35 + targetY * 0.7)
    ball.z = t * 1.2
    if (!twoPlayer && soloStage === 'youKick') {
      diveX += (aiDiveX - diveX) * 0.12
      diveY += (aiDiveY - diveY) * 0.12
      reach = Math.max(reach, diveY)
    } else {
      reach = Math.max(reach, diveY)
    }
    if (t >= 1) resolveShot()
  }

  function reset() {
    phase = 'aim'
    kicker = 'player'
    aimX = 0
    diveX = 0
    diveY = 0
    kickAmount = 0
    kickSide = 'right'
    reach = 0
    ball = { x: 0, y: 0.22, z: 0 }
    power = 0
    score = { player: 0, rival: 0 }
    kicksLeft = { player: ROUNDS, rival: ROUNDS }
    message = twoPlayer
      ? 'P1 left kicks with legs · P2 right keeps with hands'
      : 'Aim with your kicking leg, then strike!'
    lastResult = null
    over = false
    winner = null
    flightT = 0
    targetX = 0
    targetY = 0.45
    resultTimer = 0
    soloStage = 'youKick'
    aiDiveX = 0
    aiDiveY = 0
    aiKickDelay = 0
  }

  function snapshot(): SoccerSnapshot {
    return {
      twoPlayer,
      phase,
      kicker,
      aimX,
      diveX,
      diveY,
      kickAmount,
      kickSide,
      reach,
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
