import type { CameraFrame } from '../../motion/camera'
import { clamp, JOINT_CONFIDENCE } from '../../motion/types'
import type { Point } from '../../motion/types'
import { createFootworkTracker } from '../../../sports/boxing/footwork'
import type { BoxingAction, RingPosition } from '../../../sports/boxing/match'
import { createBoxingRecognizer } from '../../../sports/boxing/motion'
import type { Calibration, MotionFrame } from '../../../sports/boxing/motion'
import { createPoseScale } from '../../../sports/boxing/poseScale'

const joints = ['leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftWrist', 'rightWrist'] as const
const sides = ['left', 'right'] as const
const staleAfterMs = 150
const framing = 'Move back until your shoulders and wrists are in view'

type Reading = {
  ready: boolean
  message: string
  action: BoxingAction | null
  guard: boolean
  position: RingPosition | null
}

const idle: Reading = { ready: false, message: framing, action: null, guard: false, position: null }

function imagePoint(point: Point | undefined, aspect: number) {
  return point ? {
    x: .5 - point.position.x / aspect,
    y: .5 - point.position.y,
    visibility: point.confidence,
  } : { x: 0, y: 0, visibility: 0 }
}

function hasDepth(point: Point | undefined): point is Point & { depth: number } {
  return !!point && point.confidence >= JOINT_CONFIDENCE && point.depth !== undefined && Number.isFinite(point.depth)
}

function distance(a: Point & { depth: number }, b: Point & { depth: number }) {
  return Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y, a.depth - b.depth)
}

export function createBoxingInput(calibration?: Calibration) {
  const recognizer = createBoxingRecognizer({ swing: {
    range: clamp(calibration?.swing.range ?? .85, .55, 1.15),
    referenceSpeed: clamp(calibration?.swing.referenceSpeed ?? 2, 1.2, 3.3),
  } })
  const footwork = createFootworkTracker()
  let previous: MotionFrame | null = null
  let previousPosition: RingPosition | null = null
  let steppingUntil = 0
  let latest = -Infinity
  let current = idle

  function clearTracking() {
    recognizer.reset()
    previous = null
    previousPosition = null
    steppingUntil = 0
    current = idle
  }

  return {
    reset() {
      clearTracking()
      footwork.reset()
      latest = -Infinity
    },
    update(camera: CameraFrame | null, nowMs: number): Reading {
      if (!camera || !Number.isFinite(camera.sample.tMs) || nowMs - camera.sample.tMs > staleAfterMs) {
        clearTracking()
        return current
      }
      const { sample, aspect } = camera
      const { tMs } = sample
      if (tMs <= latest) return { ...current, action: null }
      if (tMs - latest > staleAfterMs) clearTracking()
      latest = tMs

      const { leftShoulder, rightShoulder, leftAnkle, rightAnkle } = sample.joints
      const left = imagePoint(leftShoulder, aspect)
      const right = imagePoint(rightShoulder, aspect)
      const scale = createPoseScale(left, right, aspect)
      if (!scale || Math.min(left.visibility, right.visibility) < JOINT_CONFIDENCE) {
        clearTracking()
        return current
      }

      const frame: MotionFrame = { tMs, tracking: 'ready', joints: {} }
      const dt = previous ? (tMs - previous.tMs) / 1000 : 0
      for (const name of joints) {
        const point = sample.joints[name]
        if (!point) continue
        const position = scale.normalize(imagePoint(point, aspect))
        const older = previous?.joints[name]?.position
        const velocity = older && dt > 0 ? { x: (position.x - older.x) / dt, y: (position.y - older.y) / dt } : { x: 0, y: 0 }
        frame.joints[name] = { position, velocity, confidence: point.confidence }
      }
      previous = frame

      const span = hasDepth(leftShoulder) && hasDepth(rightShoulder) ? distance(leftShoulder, rightShoulder) : scale.width
      frame.forwardReach = {}
      frame.armExtension = {}
      for (const side of sides) {
        const shoulder = sample.joints[`${side}Shoulder`]
        const elbow = sample.joints[`${side}Elbow`]
        const wrist = sample.joints[`${side}Wrist`]
        if (!hasDepth(shoulder) || !hasDepth(wrist)) continue
        frame.forwardReach[side] = (wrist.depth - shoulder.depth) / span
        if (hasDepth(elbow)) {
          const armLength = distance(shoulder, elbow) + distance(elbow, wrist)
          if (armLength >= span * .4) frame.armExtension[side] = distance(shoulder, wrist) / armLength
        }
      }

      const position = footwork.update(tMs, imagePoint(leftAnkle, aspect), imagePoint(rightAnkle, aspect), scale.width, aspect)
      if (!position) steppingUntil = 0
      if (position && previousPosition && Math.hypot(position.x - previousPosition.x, position.z - previousPosition.z) >= .025) {
        steppingUntil = tMs + 180
      }
      previousPosition = position
      frame.stepping = tMs < steppingUntil
      const { guard, action } = recognizer.update(frame)
      const ready = recognizer.ready()
      const wristsVisible = [frame.joints.leftWrist, frame.joints.rightWrist].every(wrist => (wrist?.confidence ?? 0) >= JOINT_CONFIDENCE)
      const message = guard ? 'Guard active' : ready && wristsVisible ? (position ? 'Tracking live' : 'Keep your ankles in view for footwork')
        : wristsVisible ? 'Hold your wrists apart near shoulder height' : framing
      current = { ready: ready && (wristsVisible || guard), message, guard, action, position }
      return current
    },
  }
}
