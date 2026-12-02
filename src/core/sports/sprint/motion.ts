import type { CameraFrame } from '../../motion/camera'
import type { Calibration, Side } from '../../motion/types'

type Stride = { side: Side; tMs: number }
type Wrist = {
  low: number | null
  peak: number | null
  previous: { height: number; tMs: number } | null
}

const SIDES = ['left', 'right'] as const
const MIN_CONFIDENCE = 0.4
const STALE_MS = 280
const MIN_GAP_MS = 120
const MAX_GAP_MS = 650

function freshWrist(): Wrist {
  return { low: null, peak: null, previous: null }
}

export function createSprintMotion(calibration?: Calibration) {
  const wrists = { left: freshWrist(), right: freshWrist() }
  let lastAccepted: Stride | null = null
  let lastFrameMs: number | null = null
  let frameAgeMs = 0
  let visibleFrames = 0
  let shoulderWidth: number | undefined

  function clearWrists() {
    wrists.left = freshWrist()
    wrists.right = freshWrist()
    visibleFrames = 0
  }

  return function update(frame: CameraFrame | null, elapsed: number): { ready: boolean; stride: Stride | null } {
    if (!frame || !Number.isFinite(frame.sample.tMs)) {
      clearWrists()
      return { ready: false, stride: null }
    }

    const { tMs, joints } = frame.sample
    frameAgeMs += elapsed * 1000
    const gap = lastFrameMs === null ? 0 : tMs - lastFrameMs
    if (gap > STALE_MS || gap < 0 || frameAgeMs > STALE_MS) clearWrists()
    if (tMs === lastFrameMs) return { ready: visibleFrames >= 2, stride: null }
    if (gap < 0) lastAccepted = null
    lastFrameMs = tMs
    frameAgeMs = 0

    const left = joints.leftShoulder
    const right = joints.rightShoulder
    const aspect = frame.aspect > 0 ? frame.aspect : 1
    if (left && right && Math.min(left.confidence, right.confidence) >= 0.45) {
      const width = Math.hypot((left.position.x - right.position.x) / aspect, left.position.y - right.position.y)
      if (width >= 0.035) shoulderWidth = shoulderWidth === undefined ? width : shoulderWidth + (width - shoulderWidth) * 0.15
    }
    const width = shoulderWidth ?? (calibration ? calibration.shoulderWidth / aspect : 0.16)
    // The original detector uses screen-height units. Scale its thresholds for players farther back.
    const reachScale = Math.min(1, width / 0.16)
    const range = Math.max(0.16, width * 0.95) * reachScale
    const rise = 0.28 * range
    const fall = 0.16 * range
    const speed = 0.32 * Math.max(0.55, width * 2.4) * reachScale

    let visible = false
    const candidates: { side: Side; speed: number }[] = []
    for (const side of SIDES) {
      const point = joints[`${side}Wrist`]
      if (!point || point.confidence < MIN_CONFIDENCE) {
        // Losing one wrist leaves the other wrist's pump in progress.
        wrists[side] = freshWrist()
        continue
      }
      visible = true
      const wrist = wrists[side]
      const height = point.position.y
      const previous = wrist.previous
      const upSpeed = previous ? (height - previous.height) / ((tMs - previous.tMs) / 1000) : 0
      wrist.previous = { height, tMs }

      if (wrist.peak === null) {
        wrist.low = Math.min(wrist.low ?? height, height)
        if (height - wrist.low >= rise && upSpeed >= speed) {
          candidates.push({ side, speed: upSpeed })
          wrist.peak = height
        }
      } else {
        wrist.peak = Math.max(wrist.peak, height)
        if (wrist.peak - height >= fall) {
          wrist.low = height
          wrist.peak = null
        }
      }
    }

    visibleFrames = visible ? visibleFrames + 1 : 0
    if (visibleFrames < 2) return { ready: false, stride: null }

    candidates.sort((a, b) => b.speed - a.speed)
    for (const { side } of candidates) {
      if (lastAccepted && tMs - lastAccepted.tMs <= MAX_GAP_MS
        && (lastAccepted.side === side || tMs - lastAccepted.tMs < MIN_GAP_MS)) continue
      lastAccepted = { side, tMs }
      return { ready: true, stride: lastAccepted }
    }
    return { ready: true, stride: null }
  }
}
