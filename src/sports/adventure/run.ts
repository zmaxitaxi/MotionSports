const DT = 1 / 60

export type ObstacleKind = 'rock' | 'barrier'
export type Lane = -1 | 0 | 1

export type AdventureObstacle = {
  id: number
  kind: ObstacleKind
  z: number
  lane: Lane
}

export type AdventureSnapshot = {
  distance: number
  speed: number
  lane: Lane
  y: number
  jumping: boolean
  crouching: boolean
  dodging: boolean
  lives: number
  over: boolean
  obstacles: AdventureObstacle[]
  score: number
}

export function createAdventureRun() {
  let distance = 0
  let speed = 7.5
  let lane: Lane = 0
  let y = 0
  let vy = 0
  let jumping = false
  let crouching = false
  let dodgeTimer = 0
  let lives = 3
  let over = false
  let obstacles: AdventureObstacle[] = []
  let nextId = 1
  let spawnTimer = 1.2
  let invuln = 0

  function setLane(next: Lane) {
    if (over) return
    lane = next
    dodgeTimer = 0.28
  }

  function jump() {
    if (over || jumping || crouching || y > 0.02) return false
    jumping = true
    vy = 5.4
    return true
  }

  function setCrouch(value: boolean) {
    if (over || jumping) return
    crouching = value
    if (value) dodgeTimer = Math.max(dodgeTimer, 0.2)
  }

  function spawn() {
    const kind: ObstacleKind = Math.random() < 0.55 ? 'rock' : 'barrier'
    const laneRoll = Math.floor(Math.random() * 3) - 1
    obstacles.push({
      id: nextId++,
      kind,
      z: -28 - Math.random() * 8,
      lane: laneRoll as Lane,
    })
  }

  function step() {
    if (over) return
    distance += speed * DT
    speed = Math.min(13, 7.5 + distance * 0.015)
    spawnTimer -= DT
    invuln = Math.max(0, invuln - DT)
    dodgeTimer = Math.max(0, dodgeTimer - DT)

    if (spawnTimer <= 0) {
      spawn()
      spawnTimer = Math.max(0.7, 1.35 - distance * 0.004)
    }

    if (jumping || y > 0) {
      vy -= 14 * DT
      y += vy * DT
      if (y <= 0) {
        y = 0
        vy = 0
        jumping = false
      }
    }

    obstacles = obstacles
      .map((obs) => ({ ...obs, z: obs.z + speed * DT }))
      .filter((obs) => obs.z < 4)

    for (const obs of obstacles) {
      if (invuln > 0) continue
      if (obs.z < -1.1 || obs.z > 0.7) continue
      if (obs.lane !== lane) continue
      const cleared =
        (obs.kind === 'rock' && y > 0.55) ||
        (obs.kind === 'barrier' &&
          (crouching || (dodgeTimer > 0 && y < 0.35)))
      if (cleared) continue
      lives -= 1
      invuln = 1.1
      if (lives <= 0) {
        over = true
        lives = 0
      }
      break
    }
  }

  function reset() {
    distance = 0
    speed = 7.5
    lane = 0
    y = 0
    vy = 0
    jumping = false
    crouching = false
    dodgeTimer = 0
    lives = 3
    over = false
    obstacles = []
    nextId = 1
    spawnTimer = 1.2
    invuln = 0
  }

  function snapshot(): AdventureSnapshot {
    return {
      distance,
      speed,
      lane,
      y,
      jumping,
      crouching,
      dodging: dodgeTimer > 0 || crouching,
      lives,
      over,
      obstacles: obstacles.map((obs) => ({ ...obs })),
      score: Math.floor(distance),
    }
  }

  return { setLane, jump, setCrouch, step, reset, snapshot }
}

export type AdventureRun = ReturnType<typeof createAdventureRun>
