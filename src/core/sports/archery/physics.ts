import { clamp } from '../../motion/types'
import type { Launch } from '../../motion/types'

export const TARGET = { x: 0, y: 1.5, z: -11, radius: 1.3 }
export const ARROW_ORIGIN = { x: 0, y: 1.48, z: 0.12 }
const gravity = 9.81
const distance = ARROW_ORIGIN.z - TARGET.z
const referenceTime = distance / (15 + 18 * 0.7)

type ArcheryLaunch = Extract<Launch, { sport: 'archery' }>

export function ringScore(x: number, y: number): number {
  const radius = Math.hypot(x - TARGET.x, y - TARGET.y)
  return radius > TARGET.radius + 1e-9
    ? 0
    : clamp(11 - Math.ceil(radius / TARGET.radius * 10 - 1e-9), 1, 10)
}

export function arrowFlight(input: ArcheryLaunch) {
  const speed = 15 + 18 * clamp(input.power)
  const flightTime = distance / speed
  const vx = clamp(input.aim.x, -1, 1) * 1.78 / flightTime
  const vy = (TARGET.y - ARROW_ORIGIN.y + clamp(input.aim.y, -1, 1) * 1.46) / flightTime
    + 0.5 * gravity * referenceTime

  function at(seconds: number) {
    const t = clamp(seconds, 0, flightTime)
    return {
      x: ARROW_ORIGIN.x + vx * t,
      y: ARROW_ORIGIN.y + vy * t - 0.5 * gravity * t * t,
      z: ARROW_ORIGIN.z - speed * t,
    }
  }

  const hit = at(flightTime)
  return {
    at,
    velocity: (elapsed: number) => ({ x: vx, y: vy - gravity * Math.min(elapsed, flightTime), z: -speed }),
    hit, score: ringScore(hit.x, hit.y), flightTime,
  }
}

export type Flight = ReturnType<typeof arrowFlight>
