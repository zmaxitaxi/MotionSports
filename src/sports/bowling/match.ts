const DT = 1 / 60
const FRAMES = 5

export type BowlingSnapshot = {
  phase: 'aim' | 'charge' | 'roll' | 'result' | 'over'
  aimX: number
  power: number
  ball: { x: number; z: number }
  pins: boolean[]
  frame: number
  rollInFrame: 1 | 2
  score: number
  lastKnock: number
  message: string
  over: boolean
  strike: boolean
}

function pinLayout(): { x: number; z: number }[] {
  // Classic triangle, head pin closest to bowler on -Z lane.
  const rows = [
    [0],
    [-0.28, 0.28],
    [-0.55, 0, 0.55],
    [-0.82, -0.28, 0.28, 0.82],
  ]
  const pins: { x: number; z: number }[] = []
  rows.forEach((row, r) => {
    for (const x of row) pins.push({ x, z: -16.2 - r * 0.55 })
  })
  return pins
}

const PIN_SPOTS = pinLayout()

export function createBowlingMatch() {
  let phase: BowlingSnapshot['phase'] = 'aim'
  let aimX = 0
  let power = 0
  let charging = false
  let ball = { x: 0, z: 2.2 }
  let pins = Array.from({ length: 10 }, () => true)
  let frame = 1
  let rollInFrame: 1 | 2 = 1
  let score = 0
  let lastKnock = 0
  let message = 'You are the BOWLER — aim, then swing!'
  let over = false
  let strike = false
  let resultTimer = 0
  let rollT = 0
  let pathX = 0
  let pathPower = 0

  function standing() {
    return pins.filter(Boolean).length
  }

  function setAim(x: number) {
    if (phase !== 'aim' && phase !== 'charge') return
    aimX = Math.max(-1, Math.min(1, x))
  }

  function beginCharge() {
    if (phase !== 'aim' || over) return false
    phase = 'charge'
    charging = true
    power = 0.15
    message = 'Charging — release to roll!'
    return true
  }

  function release(releasePower?: number) {
    if (over) return false
    if (phase === 'aim') beginCharge()
    if (phase !== 'charge') return false
    charging = false
    pathPower = Math.max(0.35, Math.min(1.15, releasePower ?? power))
    pathX = aimX
    power = pathPower
    phase = 'roll'
    rollT = 0
    ball = { x: pathX * 0.35, z: 2.2 }
    message = 'Ball’s rolling…'
    return true
  }

  function knockPins() {
    const remaining = pins.map((up, i) => {
      if (!up) return false
      const spot = PIN_SPOTS[i]!
      const dx = Math.abs(spot.x - pathX * 1.05)
      const reach = 0.32 + pathPower * 0.55
      const chance = Math.max(0, 1 - dx / reach) * (0.45 + pathPower * 0.55)
      return Math.random() > chance
    })
    const before = standing()
    pins = remaining
    const after = standing()
    lastKnock = before - after
    score += lastKnock
    strike = rollInFrame === 1 && after === 0
  }

  function nextRollOrFrame() {
    const left = standing()
    if (rollInFrame === 1) {
      if (left === 0) {
        // Strike — next frame.
        if (frame >= FRAMES) {
          over = true
          phase = 'over'
          message = `Game over — ${score} pins!`
          return
        }
        frame += 1
        rollInFrame = 1
        pins = Array.from({ length: 10 }, () => true)
      } else {
        rollInFrame = 2
      }
    } else {
      if (frame >= FRAMES) {
        over = true
        phase = 'over'
        message = `Game over — ${score} pins!`
        return
      }
      frame += 1
      rollInFrame = 1
      pins = Array.from({ length: 10 }, () => true)
    }
    phase = 'aim'
    aimX = 0
    power = 0
    ball = { x: 0, z: 2.2 }
    message =
      rollInFrame === 2
        ? 'Second roll — clear the spare!'
        : `Frame ${frame} — aim and swing!`
  }

  function step() {
    if (over) return

    if (phase === 'charge' && charging) {
      power = Math.min(1.15, power + DT * 0.85)
      return
    }

    if (phase === 'result') {
      resultTimer -= DT
      if (resultTimer <= 0) nextRollOrFrame()
      return
    }

    if (phase !== 'roll') return

    rollT += DT
    const t = Math.min(1, rollT / 1.35)
    ball.z = 2.2 - t * 19.2
    ball.x = pathX * 0.35 + pathX * 0.7 * t
    if (t >= 1) {
      knockPins()
      phase = 'result'
      resultTimer = 1.2
      message = strike
        ? 'STRIKE!'
        : lastKnock === 0
          ? 'Gutter… try again!'
          : `Down goes ${lastKnock}!`
    }
  }

  function reset() {
    phase = 'aim'
    aimX = 0
    power = 0
    charging = false
    ball = { x: 0, z: 2.2 }
    pins = Array.from({ length: 10 }, () => true)
    frame = 1
    rollInFrame = 1
    score = 0
    lastKnock = 0
    message = 'You are the BOWLER — aim, then swing!'
    over = false
    strike = false
    resultTimer = 0
    rollT = 0
    pathX = 0
    pathPower = 0
  }

  function snapshot(): BowlingSnapshot {
    return {
      phase,
      aimX,
      power,
      ball: { ...ball },
      pins: [...pins],
      frame,
      rollInFrame,
      score,
      lastKnock,
      message,
      over,
      strike,
    }
  }

  return {
    setAim,
    beginCharge,
    release,
    step,
    reset,
    snapshot,
    pinSpots: PIN_SPOTS,
  }
}

export type BowlingMatch = ReturnType<typeof createBowlingMatch>
