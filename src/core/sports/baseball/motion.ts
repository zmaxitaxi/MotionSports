import type { CameraFrame } from '../../motion/camera'
import { readShoulderFrame } from '../../motion/tracking'
import { clamp, opposite } from '../../motion/types'
import type { Calibration, Point, Side, Vec2 } from '../../motion/types'

type Sample = Vec2 & { tMs: number; elbowX?: number }
export type BattingPose = { tracking: boolean; ready: boolean; wrist: Vec2 | null; swing: boolean }

const WINDOW_MS = 280
const MAX_SAMPLE_GAP_MS = 160
const START_X = .18
const idle: BattingPose = { tracking: false, ready: false, wrist: null, swing: false }

function visible(point: Point | undefined): point is Point {
  return !!point && point.confidence >= .48
}

/** Adapt the mirrored, across-body swing to the shared webcam samples. */
export function createBattingMotion(hand: Side, calibration?: Calibration) {
  const sign = hand === 'right' ? 1 : -1
  const minTravel = clamp((calibration?.swing.range ?? .85) * .60, .37, .66)
  const minSpeed = clamp((calibration?.swing.referenceSpeed ?? 2.6) * .90, 1.65, 3.10)
  const history: Sample[] = []
  let locked: Side | null = null
  let lastSeen = -Infinity
  let fired = false
  let reading = idle

  function clearStroke() {
    history.length = 0
    locked = null
  }

  return {
    reset() {
      clearStroke()
      lastSeen = -Infinity
      fired = false
      reading = idle
    },
    update(camera: CameraFrame | null, nowMs: number, inWindow: boolean): BattingPose {
      if (!inWindow) {
        clearStroke()
        fired = false
      }
      if (!camera || !Number.isFinite(camera.sample.tMs) || nowMs - camera.sample.tMs > MAX_SAMPLE_GAP_MS) {
        clearStroke()
        reading = idle
        return reading
      }
      const { sample } = camera
      const tMs = sample.tMs
      if (tMs <= lastSeen) return { ...reading, swing: false }
      if (tMs - lastSeen > MAX_SAMPLE_GAP_MS) clearStroke()
      lastSeen = tMs
      const body = readShoulderFrame(sample)
      const primary = sample.joints[`${hand}Wrist`]
      const secondary = sample.joints[`${opposite(hand)}Wrist`]
      if (!body || (!visible(primary) && !visible(secondary))) {
        clearStroke()
        reading = idle
        return reading
      }

      const xOf = (point: Point) => (point.position.x - body.center.x) / body.width * sign
      const preferred = visible(secondary) && (!visible(primary) || (xOf(primary) < START_X && xOf(secondary) >= START_X)) ? opposite(hand) : hand
      const side = locked ?? preferred
      const wrist = sample.joints[`${side}Wrist`]
      if (!visible(wrist)) {
        clearStroke()
        reading = idle
        return reading
      }
      const x = xOf(wrist)
      const y = (wrist.position.y - body.center.y) / body.width
      const atStart = x >= START_X
      const tracked = { tracking: true, ready: atStart || locked !== null, wrist: { x, y }, swing: false }
      if (!inWindow || fired || (!atStart && locked === null)) {
        reading = tracked
        return reading
      }

      locked = side
      const elbow = sample.joints[`${side}Elbow`]
      while (history.length && tMs - history[0].tMs > WINDOW_MS) history.shift()
      const before = history.at(-1)
      history.push({ x, y, tMs, elbowX: visible(elbow) ? xOf(elbow) : undefined })
      if (!before || history.length < 3) {
        reading = tracked
        return reading
      }

      const seconds = (tMs - before.tMs) / 1000
      const wristSpeed = (before.x - x) / seconds
      const elbowSpeed = visible(elbow) && before.elbowX !== undefined ? (before.elbowX - xOf(elbow)) / seconds : 0
      const travel = Math.max(...history.map(point => point.x)) - x
      fired = travel >= minTravel && wristSpeed >= minSpeed * .52 && Math.max(wristSpeed, elbowSpeed * .85) >= minSpeed
      reading = { ...tracked, swing: fired }
      return reading
    },
  }
}
