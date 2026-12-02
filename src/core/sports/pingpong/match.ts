import { opponents, type Difficulty } from '../../shared/difficulty'
import { clamp } from '../../motion/types'

export const TABLE_HEIGHT = 0.76
export const TABLE_HALF_LENGTH = 1.35
export const TABLE_HALF_WIDTH = 0.76

const NET_HEIGHT = TABLE_HEIGHT + 0.16
const BALL_REST_Y = TABLE_HEIGHT + 0.02
const GRAVITY = 3.6
const MAX_POINTS = 7
const SWING_DURATION = 0.56
const CONTACT_Z = 1.18
const SHOT_SPEED = { slow: 1.83, green: 2.45, slam: 3.16 }
const GREEN_WINDOW = 0.155
const SLAM_WINDOW = 0.065
const RIVAL_TARGETS = [0.40, -0.45, 0.52, -0.57, 0.14, -0.28, 0.61, -0.60]

type End = 'player' | 'rival'
type Position = { x: number; y: number; z: number }
type Ball = Position & { vx: number; vy: number; vz: number }
export type PaddleStroke = 'forehand' | 'backhand'
export type ShotQuality = keyof typeof SHOT_SPEED
export type ReturnTarget = { x: number; z: number; inTime: boolean; perfect: boolean }
const other = (end: End): End => end === 'player' ? 'rival' : 'player'
const direction = (end: End) => end === 'player' ? -1 : 1

function readyBall(serving: End): Ball {
  return { x: 0, y: TABLE_HEIGHT + 0.19, z: direction(serving) * 1.08, vx: 0, vy: 0, vz: 0 }
}

export function createPingPongMatch(difficulty: Difficulty = 'Medium') {
  const opponent = opponents[difficulty]
  const player = { x: 0, y: 0.21 }
  const rival = { x: 0, y: 0.21 }
  const score = { player: 0, rival: 0 }
  let serving: End = 'rival'
  let receiver: End = 'player'
  let ball = readyBall(serving)
  let winner: End | null = null
  let serveIn = 0.75
  let strikes = 0
  let bounces = 0
  let shotAge = 0
  let contactX = 0
  let bounced = false
  let animationLeft = 0
  let stroke: PaddleStroke = 'forehand'
  let pendingReturn: ShotQuality | null = null
  let currentShot: ShotQuality | null = null
  let lastReturn: ShotQuality | 'miss' | null = null
  const trail: Position[] = []
  let rally = 0
  let rivalShot = 0

  function launch(to: End, targetX: number, shot: ShotQuality | null) {
    strikes += 1
    receiver = to
    bounced = false
    shotAge = 0
    contactX = targetX
    currentShot = shot
    trail.length = 0
    const speed = (shot ? SHOT_SPEED[shot] : 2.12) * (to === 'player' ? opponent.shotSpeed : 1)
    const sign = direction(to)
    ball.y = Math.max(ball.y, TABLE_HEIGHT + 0.15)
    const toBounce = (0.74 - ball.z * sign) / speed
    const toContact = (CONTACT_Z - ball.z * sign) / speed
    ball.vx = (targetX - ball.x) / toContact
    ball.vy = (BALL_REST_Y - ball.y) / toBounce + 0.5 * GRAVITY * toBounce + 0.035
    ball.vz = speed * sign
  }

  function rivalAim() {
    const x = RIVAL_TARGETS[rivalShot % RIVAL_TARGETS.length]
    rivalShot += 1
    return x * opponent.placement
  }

  function point(to: End) {
    score[to] += 1
    if (score[to] >= MAX_POINTS) winner = to
    serving = other(serving)
    ball = winner ? { ...ball, vx: 0, vy: 0, vz: 0 } : readyBall(serving)
    serveIn = 0.9
    pendingReturn = currentShot = null
    trail.length = 0
    rally = 0
  }

  function receiveTime() {
    return receiver === 'player' && ball.vz < 0 ? (ball.z + CONTACT_Z) / -ball.vz : Infinity
  }

  function timingScale() {
    return currentShot === 'slam' ? 0.78 : 1
  }

  function swing(type: PaddleStroke = 'forehand') {
    if (animationLeft > 0.10 || winner) return
    stroke = type
    animationLeft = SWING_DURATION
    if (pendingReturn) return
    const time = receiveTime() / timingScale()
    if (!Number.isFinite(time)) return
    if (time < -0.225 || time > 0.34) {
      lastReturn = 'miss'
      return
    }
    const error = Math.abs(time)
    pendingReturn = error <= SLAM_WINDOW ? 'slam' : error <= GREEN_WINDOW ? 'green' : 'slow'
  }

  function step(dt: number, waitingForTracking = false) {
    if (winner) return
    animationLeft = Math.max(0, animationLeft - dt)
    if (waitingForTracking) return
    if (ball.vz === 0) {
      rival.x += clamp(-rival.x, -0.95 * dt, 0.95 * dt)
      rival.y = 0.21
      player.x += clamp(-player.x, -1.5 * dt, 1.5 * dt)
      player.y = 0.21
      serveIn -= dt
      if (serveIn <= 0) launch(other(serving), serving === 'rival' ? rivalAim() : 0, null)
      return
    }

    shotAge += dt
    if (receiver === 'rival' && shotAge > .34 * opponent.reaction) rival.x += clamp(contactX - rival.x, -.88 * opponent.paddleSpeed * dt, .88 * opponent.paddleSpeed * dt)
    else rival.x += clamp(-rival.x, -0.45 * dt, 0.45 * dt)
    rival.y = clamp(ball.y - TABLE_HEIGHT, 0.14, 0.34)
    const playerTarget = receiver === 'player' ? contactX : animationLeft > 0 ? player.x : 0
    player.x += clamp(playerTarget - player.x, -2.6 * dt, 2.6 * dt)
    player.y = clamp(ball.y - TABLE_HEIGHT, 0.14, 0.33)
    if (currentShot) {
      trail.push({ x: ball.x, y: ball.y, z: ball.z })
      if (trail.length > 12) trail.shift()
    }
    const previousZ = ball.z
    ball.vy -= GRAVITY * dt
    ball.x += ball.vx * dt
    ball.y += ball.vy * dt
    ball.z += ball.vz * dt

    const sign = direction(receiver)
    const approach = ball.z * sign
    if (previousZ * sign < 0 && approach >= 0 && ball.y < NET_HEIGHT && Math.abs(ball.x) <= TABLE_HALF_WIDTH) {
      point(receiver)
      return
    }

    if (ball.y <= BALL_REST_Y && ball.vy < 0) {
      const onCourt = approach >= 0 && approach <= TABLE_HALF_LENGTH && Math.abs(ball.x) <= TABLE_HALF_WIDTH
      if (!bounced && !onCourt) {
        point(receiver)
        return
      }
      if (bounced) {
        point(other(receiver))
        return
      }
      ball.y = BALL_REST_Y
      ball.vy *= -0.78
      bounces += 1
      bounced = true
    }

    if (bounced) {
      if (receiver === 'player' && pendingReturn && approach >= CONTACT_Z - 0.07) {
        const oppositeSide = (Math.sign(rival.x) || Math.sign(ball.x) || 1) * (pendingReturn === 'slam' ? -0.65 : -0.42)
        lastReturn = pendingReturn
        launch('rival', oppositeSide, pendingReturn)
        pendingReturn = null
        rally += 1
      } else if (receiver === 'rival' && approach >= 1.07 && approach <= 1.39 && Math.abs(ball.x - rival.x) < 0.20) {
        launch('player', rivalAim(), currentShot === 'slow' ? 'slam' : 'green')
      }
    }
    // A return flips the receiver immediately. Score only if the ball is still travelling past its end.
    if (ball.vz * sign > 0 && approach > TABLE_HALF_LENGTH + 0.40) {
      if (receiver === 'player') lastReturn = 'miss'
      point(bounced ? other(receiver) : receiver)
    }
  }

  return {
    step, swing,
    finished: () => winner !== null,
    cancelSwing() { pendingReturn = null; animationLeft = 0 },
    snapshot() {
      const time = receiveTime() / timingScale()
      const approaching = ball.z < 0.26 && time >= -0.225 && Number.isFinite(time)
      const target: ReturnTarget | null = approaching ? {
        x: contactX, z: -CONTACT_Z, inTime: time <= 0.23, perfect: Math.abs(time) <= SLAM_WINDOW,
      } : null
      return {
        ball: { x: ball.x, y: ball.y, z: ball.z }, player: { ...player }, rival: { ...rival }, score: { ...score },
        winner, serving, rally, strikes, bounces, swing: animationLeft / SWING_DURATION, stroke, target, currentShot, lastReturn, trail: [...trail],
      }
    },
  }
}
