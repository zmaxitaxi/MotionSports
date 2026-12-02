import type { CameraFrame } from '../../motion/camera'
import { readShoulderFrame } from '../../motion/tracking'
import { clamp, FRESH_POSE_MS, opposite } from '../../motion/types'
import type { Calibration, Joint, Point, PoseSample, Side } from '../../motion/types'
import type { PaddleStroke } from '../pingpong/match'

const SETTLE_MS = 200
const OCCLUSION_GRACE_MS = 155

function poseWindow<T extends { x: number; y: number; width: number }>(
  measure: (sample: PoseSample) => T | null,
  calibration?: Calibration,
) {
  let stamp: number | null = null
  let age = 0
  let settled: { pose: T; tMs: number } | null = null
  let previous: { pose: T; tMs: number } | null = null
  let scale: number | null = null

  function loseTracking() {
    settled = null
    previous = null
  }

  return {
    ready: () => previous !== null,
    read(frame: CameraFrame | null, elapsed: number) {
      age += elapsed * 1000
      if (!frame || !Number.isFinite(frame.sample.tMs)) {
        loseTracking()
        return null
      }
      const sample = frame.sample
      const tMs = sample.tMs
      const gap = stamp === null ? 0 : tMs - stamp
      if (age >= FRESH_POSE_MS || gap >= FRESH_POSE_MS || gap < 0) loseTracking()
      if (tMs === stamp) return null
      stamp = tMs
      age = 0

      const current = measure(sample)
      if (!current) {
        if (!previous || tMs - previous.tMs >= OCCLUSION_GRACE_MS) loseTracking()
        return null
      }
      if (!previous || scale === null) {
        const start = settled?.pose
        const tolerance = current.width * 0.17
        if (!settled || (scale === null && start && (
          Math.abs(start.x - current.x) > tolerance
          || Math.abs(start.y - current.y) > tolerance
          || Math.abs(start.width - current.width) > tolerance
        ))) settled = { pose: current, tMs }
        if (tMs - settled.tMs >= SETTLE_MS) {
          scale ??= clamp(calibration?.shoulderWidth ?? current.width, current.width * 0.87, current.width * 1.13)
          previous = { pose: current, tMs }
        }
        return null
      }

      const prior = previous
      previous = { pose: current, tMs }
      return { current, prior: prior.pose, tMs, scale, seconds: (tMs - prior.tMs) / 1000 }
    },
  }
}

function motionPoint(sample: PoseSample, name: Joint): Point | undefined {
  const point = sample.joints[name]
  return point && point.confidence >= 0.44 ? point : undefined
}

function readPaddlePose(sample: PoseSample, hand: Side) {
  const body = readShoulderFrame(sample)
  const shoulder = motionPoint(sample, `${hand}Shoulder`)
  const otherShoulder = motionPoint(sample, `${opposite(hand)}Shoulder`)
  const wrist = motionPoint(sample, `${hand}Wrist`)
  const elbow = motionPoint(sample, `${hand}Elbow`)
  if (!body || !shoulder || !otherShoulder || (!wrist && !elbow)) return null
  const sign = Math.sign(shoulder.position.x - otherShoulder.position.x) || (hand === 'right' ? 1 : -1)
  const chestX = (shoulder.position.x + otherShoulder.position.x) / 2
  const shoulderY = shoulder.position.y
  const shoulderDepth = shoulder.depth
  function relative(point: Point | undefined) {
    if (!point) return null
    const depth = point.depth !== undefined && shoulderDepth !== undefined ? point.depth - shoulderDepth : undefined
    return { x: (point.position.x - chestX) * sign, y: point.position.y - shoulderY, depth }
  }
  return { ...body.center, width: body.width, wrist: relative(wrist), elbow: relative(elbow) }
}

type PaddlePose = NonNullable<ReturnType<typeof readPaddlePose>>

function recognizeStroke(from: PaddlePose, to: PaddlePose, scale: number, seconds: number): PaddleStroke | null {
  const withWrist = !!(from.wrist && to.wrist)
  const start = withWrist ? from.wrist : from.elbow
  const end = withWrist ? to.wrist : to.elbow
  if (!start || !end) return null

  const across = (end.x - start.x) / scale
  const vertical = (end.y - start.y) / scale
  const depth = start.depth !== undefined && end.depth !== undefined ? (end.depth - start.depth) / scale : 0
  const travel = Math.hypot(across, vertical, depth * 0.68)
  if (travel < (withWrist ? 0.09 : 0.135) || travel / Math.max(0.04, seconds) < 0.82) return null
  if (Math.abs(across) >= 0.032) return across < 0 ? 'forehand' : 'backhand'
  return (to.wrist ?? end).x < 0 ? 'backhand' : 'forehand'
}

export function createPaddleMotion(hand: Side, calibration?: Calibration) {
  const tracking = poseWindow(sample => readPaddlePose(sample, hand), calibration)
  const recent: { pose: PaddlePose; tMs: number }[] = []
  let cooldownUntil = 0

  return function update(frame: CameraFrame | null, elapsed: number) {
    const reading = tracking.read(frame, elapsed)
    const ready = tracking.ready()
    let swing: PaddleStroke | null = null
    if (!ready) recent.length = 0
    if (!reading) return { ready, swing }
    const { current, prior, scale, tMs, seconds } = reading

    while (recent.length && tMs - recent[0].tMs > 170) recent.shift()
    if (tMs >= cooldownUntil) {
      if (!recent.length && seconds <= 0.17) recent.push({ pose: prior, tMs: tMs - seconds * 1000 })
      for (let i = recent.length - 1; i >= 0; i--) {
        const start = recent[i]
        swing = recognizeStroke(start.pose, current, scale, (tMs - start.tMs) / 1000)
        if (swing) {
          cooldownUntil = tMs + 465
          recent.length = 0
          break
        }
      }
      if (!swing) recent.push({ pose: current, tMs })
    }
    return { ready, swing }
  }
}
