import { clamp, FRESH_POSE_MS, JOINT_CONFIDENCE, JOINTS, opposite } from './types'
import type { Calibration, Joint, Joints, MotionFrame, Point, PoseSample, Side, Sport, Vec2 } from './types'

type Body = { center: Vec2; width: number; depth?: number; lean?: number }

export function readShoulderFrame(sample: PoseSample): Body | null {
  const left = sample.joints.leftShoulder
  const right = sample.joints.rightShoulder
  if (!left || !right || Math.min(left.confidence, right.confidence) < JOINT_CONFIDENCE) return null
  const width = Math.hypot(right.position.x - left.position.x, right.position.y - left.position.y)
  if (width < 0.055) return null
  const center = { x: (left.position.x + right.position.x) / 2, y: (left.position.y + right.position.y) / 2 }
  const leftHip = sample.joints.leftHip
  const rightHip = sample.joints.rightHip
  let lean: number | undefined
  if (leftHip && rightHip && Math.min(leftHip.confidence, rightHip.confidence) >= JOINT_CONFIDENCE) {
    const rise = center.y - (leftHip.position.y + rightHip.position.y) / 2
    if (rise > width * 0.50) lean = Math.atan2(center.x - (leftHip.position.x + rightHip.position.x) / 2, rise)
  }
  const depth = left.depth !== undefined && right.depth !== undefined ? (left.depth + right.depth) / 2 : undefined
  return { center, width, lean, depth }
}

function bodyJoints(sample: PoseSample, body: Body, width: number, tilt = 0): Joints<Point> {
  const joints: Joints<Point> = {}
  const cos = Math.cos(tilt)
  const sin = Math.sin(tilt)
  for (const key of JOINTS) {
    const point = sample.joints[key]
    if (!point || point.confidence < JOINT_CONFIDENCE) continue
    const x = (point.position.x - body.center.x) / width
    const y = (point.position.y - body.center.y) / width
    joints[key] = {
      position: { x: x * cos - y * sin, y: x * sin + y * cos },
      confidence: point.confidence,
      depth: point.depth !== undefined && body.depth !== undefined ? (point.depth - body.depth) / width : undefined,
    }
  }
  return joints
}

export function horizontalDraw(joints: Joints<Point>, hand: Side): number {
  const draw = joints[`${hand}Wrist`]
  const aim = joints[`${opposite(hand)}Wrist`]
  if (!draw || !aim) return 0
  const activeShoulder = joints[`${hand}Shoulder`]?.position.x ?? 0
  const otherShoulder = joints[`${opposite(hand)}Shoulder`]?.position.x ?? 0
  const direction = Math.sign(activeShoulder - otherShoulder) || (hand === 'right' ? 1 : -1)
  return (draw.position.x - aim.position.x) * direction
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const midpoint = Math.floor(sorted.length / 2)
  return (sorted[midpoint] + sorted[Math.ceil(sorted.length / 2) - 1]) / 2
}

type SampleWindow = { tMs: number; values: number[] }[]

function stable(window: SampleWindow, tMs: number, values: number[], limits: number[], holdMs: number) {
  if (window.length && tMs - window.at(-1)!.tMs > FRESH_POSE_MS) window.length = 0
  window.push({ tMs, values })
  const ranges = values.map((_, i) => window.map((entry) => entry.values[i]))
  if (ranges.some((range, i) => Math.max(...range) - Math.min(...range) > limits[i])) {
    window.splice(0, window.length - 1)
    return null
  }
  return tMs - window[0].tMs >= holdMs ? ranges.map(median) : null
}

export type CalibrationStep = 'ready' | 'complete'

export function createCalibration(hand: Side) {
  let profile: Calibration | null = null
  const window: SampleWindow = []
  const holdMs = 570

  return {
    step: (): CalibrationStep => profile ? 'complete' : 'ready',
    progress: () => profile ? 1 : clamp(((window.at(-1)?.tMs ?? 0) - (window[0]?.tMs ?? 0)) / holdMs),
    update(sample: PoseSample): Calibration | null {
      if (profile) return profile
      const body = readShoulderFrame(sample)
      const joints = body ? bodyJoints(sample, body, body.width) : {}
      const dominant = joints[`${hand}Wrist`]?.position
      const aim = joints[`${opposite(hand)}Wrist`]?.position
      if (!body || !dominant || !aim) {
        window.length = 0
        return null
      }
      const elbow = joints[`${hand}Elbow`]?.position
      const forearm = elbow ? clamp(Math.hypot(dominant.x - elbow.x, dominant.y - elbow.y), 0.24, 0.73) : 0.45
      const values = stable(
        window, sample.tMs,
        [body.width, horizontalDraw(joints, hand), aim.x, aim.y, dominant.x, dominant.y, forearm, body.lean ?? 0],
        [body.width * 0.18, 0.24, 0.16, 0.16, 0.16, 0.16, 0.24, 0.26],
        holdMs,
      )
      if (!values) return null
      const [shoulderWidth, separation, aimX, aimY, readyX, readyY, reach, torsoLean] = values
      const ready = clamp(separation, -0.25, 0.77)
      const range = clamp(reach * 0.74, 0.21, 0.42)
      profile = {
        dominantHand: hand,
        shoulderWidth,
        torsoLean,
        aimNeutral: { x: aimX, y: aimY },
        drawRange: [ready, ready + clamp(reach * 0.78, 0.24, 0.52)],
        swing: { readyX, readyY, range, referenceSpeed: clamp(range * 4.1, 0.88, 1.8) },
      }
      return profile
    },
  }
}

export function createMotionTracker(profile: Calibration, sport: Sport) {
  const required: Joint[] = ['leftShoulder', 'rightShoulder', `${profile.dominantHand}Wrist`]
  const elbow = `${profile.dominantHand}Elbow` as const
  const wristRecoveryMs = 650
  if (sport === 'archery') required.push(`${opposite(profile.dominantHand)}Wrist`)
  let prior: MotionFrame | undefined
  let validSince: number | null = null
  let lastValid: number | null = null
  let wristOccludedAt: number | null = null
  let width = profile.shoulderWidth
  let tilt = 0
  let newDistance: { width: number; since: number; last: number } | null = null

  return {
    update(sample: PoseSample): MotionFrame {
      const tMs = sample.tMs
      const body = readShoulderFrame(sample)
      if (!body || required.some(key => (sample.joints[key]?.confidence ?? 0) < JOINT_CONFIDENCE)) {
        newDistance = null
        if (sport === 'bowling' && body && lastValid !== null && validSince !== null
          && lastValid - validSince >= 250 && tMs - lastValid <= wristRecoveryMs
          && body.width >= width * 0.72 && body.width <= width * 1.4) {
          const trackedElbow = bodyJoints(sample, body, width, tilt)[elbow]
          if (trackedElbow) {
            wristOccludedAt = tMs
            prior = undefined
            return { tMs, tracking: 'acquiring', wristOccluded: true, joints: { [elbow]: { ...trackedElbow, velocity: { x: 0, y: 0 } } } }
          }
        }
        wristOccludedAt = null
        const lost = lastValid === null || tMs - lastValid >= FRESH_POSE_MS
        if (lost) {
          prior = undefined
          validSince = null
        }
        return { tMs, tracking: lost ? 'lost' : 'acquiring', joints: {} }
      }
      if (body.width < width * 0.72 || body.width > width * 1.4) {
        const stable = newDistance && Math.abs(body.width - newDistance.width) < newDistance.width * 0.13
          && tMs - newDistance.last < FRESH_POSE_MS
        newDistance = stable && newDistance ? { ...newDistance, last: tMs } : { width: body.width, since: tMs, last: tMs }
        prior = undefined
        lastValid = null
        validSince = null
        if (tMs - newDistance.since < 220) return { tMs, tracking: 'lost', joints: {}, rescaling: true }
        width = body.width
      }
      newDistance = null
      const wristReturned = wristOccludedAt !== null && tMs - wristOccludedAt < FRESH_POSE_MS
        && lastValid !== null && tMs - lastValid <= wristRecoveryMs
      wristOccludedAt = null
      if (lastValid === null || (tMs - lastValid >= FRESH_POSE_MS && !wristReturned)) {
        prior = undefined
        validSince = tMs
      }
      lastValid = tMs
      validSince ??= tMs
      const dt = prior ? (tMs - prior.tMs) / 1000 : 0
      width += (1 - Math.exp(-dt / 0.24)) * (body.width - width)
      const targetTilt = body.lean === undefined ? 0 : clamp(body.lean - (profile.torsoLean ?? 0), -0.27, 0.27)
      tilt += (1 - Math.exp(-dt / 0.20)) * (targetTilt - tilt)
      const raw = bodyJoints(sample, body, width, tilt)
      const alpha = dt > 0 ? 1 - Math.exp(-dt / 0.06) : 1
      const next: MotionFrame = { tMs, tracking: tMs - validSince >= 250 ? 'ready' : 'acquiring', joints: {}, torsoTilt: body.lean }

      for (const key of JOINTS) {
        const current = raw[key]
        if (!current) continue
        const previous = prior?.joints[key]?.position
        const position = previous
          ? {
              x: previous.x + alpha * (current.position.x - previous.x),
              y: previous.y + alpha * (current.position.y - previous.y),
            }
          : current.position
        const velocity = dt > 0 && previous
          ? { x: (position.x - previous.x) / dt, y: (position.y - previous.y) / dt }
          : { x: 0, y: 0 }
        const priorDepth = prior?.joints[key]?.depth
        const depth = current.depth === undefined || priorDepth === undefined
          ? current.depth : priorDepth + alpha * (current.depth - priorDepth)
        const depthSpeed = dt > 0 && priorDepth !== undefined && depth !== undefined ? (depth - priorDepth) / dt : undefined
        next.joints[key] = { position, velocity, confidence: current.confidence, depth, depthSpeed }
      }
      prior = next
      return next
    },
  }
}
