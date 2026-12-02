import type { Calibration, Side } from './types'
import { DEMO_CALIBRATION } from './demoProfile'

/** Build a sprint-friendly profile from measured shoulder width. */
export function createCalibration(options?: {
  dominantHand?: Side
  shoulderWidth?: number
}): Calibration {
  const shoulderWidth = Math.max(
    0.12,
    options?.shoulderWidth ?? DEMO_CALIBRATION.shoulderWidth,
  )
  return {
    dominantHand: options?.dominantHand ?? 'right',
    shoulderWidth,
    aimNeutral: { x: 0, y: 0.18 },
    drawRange: [shoulderWidth * 0.35, shoulderWidth * 1.15],
    swing: {
      readyX: 0,
      readyY: 0.08,
      // Slightly generous range so casual arm pumps register.
      range: Math.max(0.16, shoulderWidth * 0.95),
      referenceSpeed: Math.max(0.55, shoulderWidth * 2.4),
    },
  }
}
