import type RAPIER from '@dimforge/rapier3d-compat'
import { clamp } from '../../motion/types'
import type { Launch } from '../../motion/types'

type Rapier = typeof RAPIER
type RigidBody = RAPIER.RigidBody
type BowlLaunch = Extract<Launch, { sport: 'bowling' }>

export const BOWLING_STEP = 1 / 60
export const BALL_RADIUS = 0.108
export const LANE_HALF_WIDTH = 0.62
export const GUTTER_CENTER_X = 0.739
export const RACK_Z = -8.8
export const BALL_START_Z = 0.92
const HOOK_START = 3.05
const HOOK_END_Z = RACK_Z + 0.32
const HOOK_SPAN = BALL_START_Z - HOOK_END_Z - HOOK_START
const PIN_HALF_HEIGHT = 0.172

export const RACK = Array.from({ length: 4 }, (_, row) => (
  Array.from({ length: row + 1 }, (_, pin) => ({
    x: (pin - row / 2) * 0.244, y: PIN_HALF_HEIGHT, z: RACK_Z - row * 0.215,
  }))
)).flat()

let library: Promise<Rapier> | undefined

export function loadRapier(): Promise<Rapier> {
  library ??= import('@dimforge/rapier3d-compat').then(async ({ default: rapier }) => {
    await rapier.init()
    return rapier
  }).catch((error: unknown) => {
    library = undefined
    throw error
  })
  return library
}

type Pin = { index: number; body: RigidBody; fallen: boolean }
export type BowlingOutcome = { pins: number; gutter: boolean }

function outsideDeck(body: RigidBody) {
  const p = body.translation()
  return Math.abs(p.x) > LANE_HALF_WIDTH + 0.04 || p.z < -11.15 || p.z > -8.02 || p.y < 0.07
}

function tip(body: RigidBody) {
  const rotation = body.rotation()
  return 1 - 2 * (rotation.x ** 2 + rotation.z ** 2) < 0.69
}

export function bowlingVelocity(input: BowlLaunch) {
  const speed = 6.1 + clamp(input.power) * 6.9
  const angle = clamp(input.headingRad, -0.116, 0.116)
  return { x: Math.sin(angle) * speed, y: 0, z: -Math.cos(angle) * speed }
}

function hookAmount(input: BowlLaunch) {
  return clamp(input.spin ?? 0, -1, 1) * (0.58 - 0.23 * clamp(input.power))
}

function hookProgress(travel: number) {
  return clamp((travel - HOOK_START) / HOOK_SPAN)
}

export function bowlingPathX(input: BowlLaunch, travel: number) {
  const { x, z } = bowlingVelocity(input)
  return input.laneX + x / -z * travel + hookAmount(input) * hookProgress(travel) ** 2
}

export function createBowlingWorld(rapier: Rapier, onImpact: (strength: number, kind?: 'rack' | 'pin') => void = () => {}) {
  const world = new rapier.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = BOWLING_STEP
  const queue = new rapier.EventQueue(true)
  world.createCollider(rapier.ColliderDesc.cuboid(LANE_HALF_WIDTH, 0.06, 6.56)
    .setTranslation(0, -0.06, -5.02).setFriction(0.24))
  const ball = world.createRigidBody(rapier.RigidBodyDesc.dynamic()
    .setTranslation(0, BALL_RADIUS, BALL_START_Z).setCcdEnabled(true).setLinearDamping(0.045))
  const ballShape = world.createCollider(rapier.ColliderDesc.ball(BALL_RADIUS)
    .setMass(6.8).setFriction(0.19).setRestitution(0.10), ball)
  const pins: Pin[] = []
  let elapsed = 0
  let contactedRack = false
  let lastImpact = 0
  let settledFor = 0
  let gutter: { time: number; x: number; y: number; side: number } | null = null
  let rolling = false
  let hook = 0
  let headingSlope = 0
  const zero = { x: 0, y: 0, z: 0 }
  const upright = { x: 0, y: 0, z: 0, w: 1 }

  function prepare(fresh: boolean) {
    for (let i = pins.length - 1; i >= 0; i--) {
      const pin = pins[i]
      if (fresh || pin.fallen) {
        world.removeRigidBody(pin.body)
        pins.splice(i, 1)
      }
    }
    if (fresh) {
      RACK.forEach((point, index) => {
        const body = world.createRigidBody(rapier.RigidBodyDesc.dynamic()
          .setTranslation(point.x, point.y, point.z).setLinearDamping(0.34).setAngularDamping(0.58))
        world.createCollider(rapier.ColliderDesc.cylinder(PIN_HALF_HEIGHT, 0.061)
          .setMass(1.23).setFriction(0.27).setRestitution(0.19)
          .setActiveEvents(rapier.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(36), body)
        pins.push({ index, body, fallen: false })
      })
    }
    ballShape.setCollisionGroups(0xffffffff)
    ball.setGravityScale(1, true)
    ball.setTranslation({ x: 0, y: BALL_RADIUS, z: BALL_START_Z }, true)
    ball.setRotation(upright, true)
    ball.setLinvel(zero, true)
    ball.setAngvel(zero, true)
    rolling = false
  }

  function fire(input: BowlLaunch) {
    const velocity = bowlingVelocity(input)
    hook = hookAmount(input)
    headingSlope = velocity.x / -velocity.z
    ball.setTranslation({ x: clamp(input.laneX, -0.49, 0.49), y: BALL_RADIUS + 0.002, z: BALL_START_Z }, true)
    ball.setLinvel(velocity, true)
    ball.setAngvel({ x: velocity.z / BALL_RADIUS, y: hook * 16, z: -velocity.x / BALL_RADIUS }, true)
    rolling = true
    elapsed = 0
    contactedRack = false
    lastImpact = -1
    settledFor = 0
    gutter = null
  }

  function step(): BowlingOutcome | null {
    if (!rolling) return null
    elapsed += BOWLING_STEP
    if (hook !== 0 && !gutter) {
      const { z } = ball.translation()
      if (z > HOOK_END_Z) {
        const velocity = ball.linvel()
        const slope = headingSlope + 2 * hook * hookProgress(BALL_START_Z - z) / HOOK_SPAN
        if (velocity.z < 0) ball.setLinvel({ x: -velocity.z * slope, y: velocity.y, z: velocity.z }, true)
      }
    }
    world.step(queue)
    let impact = 0
    let rackContact = false
    queue.drainContactForceEvents(event => {
      impact = Math.max(impact, event.totalForceMagnitude())
      if (event.collider1() === ballShape.handle || event.collider2() === ballShape.handle) rackContact = true
    })
    if (rackContact && !contactedRack) {
      contactedRack = true
      onImpact(clamp(Math.log(Math.max(impact, 1)) / 8, 0.4, 1), pins.length > 3 ? 'rack' : 'pin')
      lastImpact = elapsed
    } else if (contactedRack && impact > 40 && elapsed - lastImpact > 0.13) {
      onImpact(clamp(Math.log(impact) / 8, 0.25, 1) * 0.55)
      lastImpact = elapsed
    }

    const position = ball.translation()
    if (!gutter && position.z > RACK_Z + 0.2 && Math.abs(position.x) > LANE_HALF_WIDTH - 0.025) {
      gutter = { time: elapsed, x: position.x, y: position.y, side: Math.sign(position.x) }
      ballShape.setCollisionGroups(0)
      ball.setGravityScale(0, true)
      const { z } = ball.linvel()
      ball.setLinvel({ x: 0, y: 0, z }, true)
      ball.setAngvel({ x: z / BALL_RADIUS, y: 0, z: 0 }, true)
    }
    if (gutter) {
      const t = clamp((elapsed - gutter.time) / 0.20)
      const eased = t * t * (3 - 2 * t)
      ball.setTranslation({
        x: gutter.x + (gutter.side * GUTTER_CENTER_X - gutter.x) * eased,
        y: gutter.y + (0.016 - gutter.y) * eased,
        z: position.z,
      }, true)
    }

    const ballDone = position.z < -11.5 || (!gutter && position.y < -0.8)
    const pinsMoving = pins.some(({ body }) => {
      if (outsideDeck(body)) return false
      const move = body.linvel()
      const spin = body.angvel()
      return Math.hypot(move.x, move.y, move.z) > 0.17 || Math.hypot(spin.x, spin.y, spin.z) > 0.85
    })
    settledFor = ballDone && !pinsMoving ? settledFor + BOWLING_STEP : 0
    if (elapsed < 4 && settledFor < 0.25) return null

    rolling = false
    let knocked = 0
    for (const pin of pins) {
      pin.fallen = !gutter && (tip(pin.body) || outsideDeck(pin.body))
      if (pin.fallen) knocked++
      else {
        pin.body.setLinvel(zero, false)
        pin.body.setAngvel(zero, false)
      }
    }
    return { pins: knocked, gutter: gutter !== null }
  }

  prepare(true)
  return { ball, pins, prepare, fire, step, dispose: () => { queue.free(); world.free() } }
}

export type BowlingWorld = ReturnType<typeof createBowlingWorld>
