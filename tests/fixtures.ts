import type { Calibration, MotionFrame, Side } from '../src/motion/types'
import { DEMO_CALIBRATION } from '../src/motion/demoProfile'

export { DEMO_CALIBRATION }

type WristSample = {
  /** Screen Y (grows downward). */
  y: number
  /** Screen Y velocity (negative = upward). */
  vy: number
  confidence?: number
}

/** Build a ready tracking frame with both wrists in screen coordinates. */
export function frameAt(
  tMs: number,
  left: WristSample,
  right: WristSample,
  tracking: MotionFrame['tracking'] = 'ready',
): MotionFrame {
  const joint = (sample: WristSample) => ({
    position: { x: 0, y: sample.y },
    confidence: sample.confidence ?? 0.95,
    velocity: { x: 0, y: sample.vy },
  })
  return {
    tMs,
    tracking,
    joints: {
      leftWrist: joint(left),
      rightWrist: joint(right),
      leftShoulder: {
        position: { x: -0.15, y: 0.4 },
        confidence: 0.95,
        velocity: { x: 0, y: 0 },
      },
      rightShoulder: {
        position: { x: 0.15, y: 0.4 },
        confidence: 0.95,
        velocity: { x: 0, y: 0 },
      },
    },
  }
}

/**
 * One arm-pump cycle that should emit a single stride for `side`
 * when the recognizer is armed and cadence rules allow it.
 * Uses screen coordinates: lower y = higher in the frame.
 */
export function strideCycle(
  startMs: number,
  side: Side,
  profile: Calibration = DEMO_CALIBRATION,
  hz = 20,
): MotionFrame[] {
  const dt = 1000 / hz
  const rise = profile.swing.range * 0.4
  const speed = profile.swing.referenceSpeed * 0.7
  // Low in the frame (arms down) has larger screen y.
  const lowScreenY = 0.55
  const highScreenY = lowScreenY - rise
  const other = { y: lowScreenY, vy: 0 }
  const frames: MotionFrame[] = []

  for (let i = 0; i < 3; i += 1) {
    const t = startMs + i * dt
    const active = { y: lowScreenY, vy: 0 }
    frames.push(
      side === 'left'
        ? frameAt(t, active, other)
        : frameAt(t, other, active),
    )
  }

  for (let i = 0; i < 4; i += 1) {
    const t = startMs + (3 + i) * dt
    const y = lowScreenY + ((highScreenY - lowScreenY) * (i + 1)) / 4
    const active = { y, vy: -speed }
    frames.push(
      side === 'left'
        ? frameAt(t, active, other)
        : frameAt(t, other, active),
    )
  }

  for (let i = 0; i < 4; i += 1) {
    const t = startMs + (7 + i) * dt
    const y = highScreenY + ((lowScreenY - highScreenY) * (i + 1)) / 4
    const active = { y, vy: speed * 0.4 }
    frames.push(
      side === 'left'
        ? frameAt(t, active, other)
        : frameAt(t, other, active),
    )
  }

  return frames
}

export function runFrames(
  update: (frame: MotionFrame) => unknown,
  frames: MotionFrame[],
) {
  return frames.map((item) => update(item))
}
