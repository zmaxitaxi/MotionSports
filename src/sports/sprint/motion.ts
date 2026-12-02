import type { Calibration, MotionFrame, Side } from '../../motion/types'

export type Stride = { side: Side; tMs: number }

type PeakDetector = {
  low: number | null
  peak: number | null
  armed: boolean
}

const RISE_FRACTION = 0.28
const SPEED_FRACTION = 0.32
const FALL_FRACTION = 0.16
/** Legs move a bit less in-frame than arm pumps — slightly looser lift. */
const LEG_RISE_FRACTION = 0.2
const LEG_SPEED_FRACTION = 0.26
const LEG_FALL_FRACTION = 0.12
const MIN_GAP_MS = 120
const MAX_GAP_MS = 650
const MIN_CONFIDENCE = 0.35
const STALE_MS = 280

function freshDetector(): PeakDetector {
  return { low: null, peak: null, armed: true }
}

type LimbSample = {
  height: number
  upSpeed: number
  confidence: number
}

/**
 * Pose → stride recognizer. Full-body: arm pumps (wrists) and
 * running-in-place leg lifts (ankles, with knee fallback).
 * Screen coordinates (y grows downward), so "up" is -y.
 */
export function createStrideRecognizer(profile: Calibration) {
  const armRise = RISE_FRACTION * profile.swing.range
  const armSpeed = SPEED_FRACTION * profile.swing.referenceSpeed
  const armFall = FALL_FRACTION * profile.swing.range
  const legRise = LEG_RISE_FRACTION * profile.swing.range
  const legSpeed = LEG_SPEED_FRACTION * profile.swing.referenceSpeed
  const legFall = LEG_FALL_FRACTION * profile.swing.range

  let wrists: Record<Side, PeakDetector> = {
    left: freshDetector(),
    right: freshDetector(),
  }
  let legs: Record<Side, PeakDetector> = {
    left: freshDetector(),
    right: freshDetector(),
  }
  let lastAccepted: Stride | null = null
  let lastFrameMs: number | null = null
  let lastKeyMs = -Infinity

  function clearDetectors() {
    wrists = { left: freshDetector(), right: freshDetector() }
    legs = { left: freshDetector(), right: freshDetector() }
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

  function sampleLimb(
    frame: MotionFrame,
    side: Side,
    kind: 'arm' | 'leg',
  ): LimbSample | null {
    if (kind === 'arm') {
      const wrist = frame.joints[side === 'left' ? 'leftWrist' : 'rightWrist']
      if (!wrist || wrist.confidence < MIN_CONFIDENCE) return null
      return {
        height: -wrist.position.y,
        upSpeed: -wrist.velocity.y,
        confidence: wrist.confidence,
      }
    }

    const ankle = frame.joints[side === 'left' ? 'leftAnkle' : 'rightAnkle']
    const knee = frame.joints[side === 'left' ? 'leftKnee' : 'rightKnee']
    const hip = frame.joints[side === 'left' ? 'leftHip' : 'rightHip']
    const joint =
      ankle && ankle.confidence >= MIN_CONFIDENCE
        ? ankle
        : knee && knee.confidence >= MIN_CONFIDENCE
          ? knee
          : null
    if (!joint) return null

    // Prefer absolute lift; when hips are visible, also score relative knee drive.
    let height = -joint.position.y
    let upSpeed = -joint.velocity.y
    if (hip && hip.confidence >= 0.25) {
      const relative = hip.position.y - joint.position.y
      height = Math.max(height, relative)
      upSpeed = Math.max(upSpeed, -joint.velocity.y + hip.velocity.y)
    }
    return { height, upSpeed, confidence: joint.confidence }
  }

  function tickDetector(
    detector: PeakDetector,
    sample: LimbSample | null,
    riseThreshold: number,
    velocityThreshold: number,
    fallThreshold: number,
    side: Side,
    candidates: { side: Side; upSpeed: number; source: 'arm' | 'leg' }[],
    source: 'arm' | 'leg',
  ) {
    if (!sample) {
      Object.assign(detector, freshDetector())
      return
    }

    const { height, upSpeed } = sample
    if (detector.armed) {
      detector.low =
        detector.low === null ? height : Math.min(detector.low, height)
      if (
        height - detector.low >= riseThreshold &&
        upSpeed >= velocityThreshold
      ) {
        candidates.push({ side, upSpeed, source })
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

  function update(frame: MotionFrame): Stride | null {
    const stale =
      lastFrameMs !== null && frame.tMs - lastFrameMs > STALE_MS
    lastFrameMs = frame.tMs

    if (stale || frame.tracking === 'lost') {
      clearDetectors()
      return null
    }
    if (frame.tracking !== 'ready') return null

    const candidates: {
      side: Side
      upSpeed: number
      source: 'arm' | 'leg'
    }[] = []

    for (const side of ['left', 'right'] as const) {
      tickDetector(
        wrists[side],
        sampleLimb(frame, side, 'arm'),
        armRise,
        armSpeed,
        armFall,
        side,
        candidates,
        'arm',
      )
      tickDetector(
        legs[side],
        sampleLimb(frame, side, 'leg'),
        legRise,
        legSpeed,
        legFall,
        side,
        candidates,
        'leg',
      )
    }

    if (candidates.length === 0) return null

    // Strongest lift wins this frame (arm or leg). Opposite arm/leg that
    // fire together collapse to one stride so cadence stays natural.
    candidates.sort((a, b) => b.upSpeed - a.upSpeed)
    for (const candidate of candidates) {
      const stride = accept(candidate.side, frame.tMs)
      if (stride) return stride
    }
    return null
  }

  function keyStride(side: Side, tMs: number, repeat = false): Stride | null {
    if (repeat) return null
    if (tMs - lastKeyMs < 8) return null
    lastKeyMs = tMs
    return accept(side, tMs)
  }

  function keydown(side: Side, tMs: number, repeat = false): Stride | null {
    return keyStride(side, tMs, repeat)
  }

  function reset() {
    clearDetectors()
    lastAccepted = null
    lastFrameMs = null
    lastKeyMs = -Infinity
  }

  return { update, keyStride, keydown, reset }
}

export type StrideRecognizer = ReturnType<typeof createStrideRecognizer>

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
