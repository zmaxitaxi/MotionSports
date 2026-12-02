import type { Calibration, MotionFrame, Side } from '../../motion/types'

export type Stride = { side: Side; tMs: number }

type WristDetector = {
  low: number | null
  peak: number | null
  armed: boolean
}

const RISE_FRACTION = 0.32
const SPEED_FRACTION = 0.45
const FALL_FRACTION = 0.2
const MIN_GAP_MS = 120
const MAX_GAP_MS = 650
const MIN_CONFIDENCE = 0.6
const STALE_MS = 150

function freshDetector(): WristDetector {
  return { low: null, peak: null, armed: true }
}

/**
 * Pose → stride recognizer. Independent of React and the race loop.
 * Uses screen coordinates (y grows downward), so "up" is -y — matching
 * MediaPipe webcam frames once mirrored.
 */
export function createStrideRecognizer(profile: Calibration) {
  const riseThreshold = RISE_FRACTION * profile.swing.range
  const velocityThreshold = SPEED_FRACTION * profile.swing.referenceSpeed
  const fallThreshold = FALL_FRACTION * profile.swing.range

  let wrists: Record<Side, WristDetector> = {
    left: freshDetector(),
    right: freshDetector(),
  }
  let lastAccepted: Stride | null = null
  let lastFrameMs: number | null = null
  let lastKeyMs = -Infinity

  function clearWrists() {
    wrists = { left: freshDetector(), right: freshDetector() }
  }

  function accept(side: Side, tMs: number): Stride | null {
    if (lastAccepted !== null) {
      const gap = tMs - lastAccepted.tMs
      if (gap > MAX_GAP_MS) {
        lastAccepted = { side, tMs }
        return lastAccepted
      }
      if (side === lastAccepted.side) return null
      if (gap < MIN_GAP_MS) return null
    }
    lastAccepted = { side, tMs }
    return lastAccepted
  }

  function update(frame: MotionFrame): Stride | null {
    const stale =
      lastFrameMs !== null && frame.tMs - lastFrameMs > STALE_MS
    lastFrameMs = frame.tMs

    const leftJoint = frame.joints.leftWrist
    const rightJoint = frame.joints.rightWrist
    if (
      stale ||
      frame.tracking !== 'ready' ||
      !leftJoint ||
      !rightJoint ||
      leftJoint.confidence < MIN_CONFIDENCE ||
      rightJoint.confidence < MIN_CONFIDENCE
    ) {
      clearWrists()
      return null
    }

    const candidates: { side: Side; upSpeed: number }[] = []
    for (const side of ['left', 'right'] as const) {
      const point = side === 'left' ? leftJoint : rightJoint
      // Screen y grows downward, so up is negative y.
      const height = -point.position.y
      const upSpeed = -point.velocity.y
      const detector = wrists[side]

      if (detector.armed) {
        detector.low =
          detector.low === null ? height : Math.min(detector.low, height)
        if (
          height - detector.low >= riseThreshold &&
          upSpeed >= velocityThreshold
        ) {
          candidates.push({ side, upSpeed })
          detector.armed = false
          detector.peak = height
        }
      } else {
        detector.peak = Math.max(detector.peak ?? height, height)
        if (detector.peak - height >= fallThreshold) {
          detector.armed = true
          detector.low = height
          detector.peak = null
        }
      }
    }

    candidates.sort((a, b) => b.upSpeed - a.upSpeed)
    for (const candidate of candidates) {
      const stride = accept(candidate.side, frame.tMs)
      if (stride) return stride
    }
    return null
  }

  /** Keyboard: A → left, D → right. Ignores OS key-repeat bursts. */
  function keyStride(side: Side, tMs: number, repeat = false): Stride | null {
    if (repeat) return null
    if (tMs - lastKeyMs < 8) return null
    lastKeyMs = tMs
    return accept(side, tMs)
  }

  /** Alias used by the standalone UI. */
  function keydown(side: Side, tMs: number, repeat = false): Stride | null {
    return keyStride(side, tMs, repeat)
  }

  function reset() {
    clearWrists()
    lastAccepted = null
    lastFrameMs = null
    lastKeyMs = -Infinity
  }

  return { update, keyStride, keydown, reset }
}

export type StrideRecognizer = ReturnType<typeof createStrideRecognizer>

/** Hooks A/D up to the recognizer. Returns a disposer. */
export function listenForStrideKeys(
  recognizer: StrideRecognizer,
  onStride: (stride: Stride) => void,
): () => void {
  const handler = (event: KeyboardEvent) => {
    if (event.repeat) return
    const key = event.key.toLowerCase()
    const side: Side | null =
      key === 'a' ? 'left' : key === 'd' ? 'right' : null
    if (!side) return
    const stride = recognizer.keyStride(side, performance.now())
    if (stride) onStride(stride)
  }
  window.addEventListener('keydown', handler)
  return () => window.removeEventListener('keydown', handler)
}
