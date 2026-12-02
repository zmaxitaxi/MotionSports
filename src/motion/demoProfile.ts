import type { Calibration } from './types'

/** Stable seated-friendly calibration for keyboard and synthetic tests. */
export const DEMO_CALIBRATION: Calibration = {
  dominantHand: 'right',
  shoulderWidth: 0.34,
  aimNeutral: { x: 0, y: 0.18 },
  drawRange: [0.12, 0.42],
  swing: {
    readyX: 0,
    readyY: 0.08,
    range: 0.4,
    referenceSpeed: 1.25,
  },
}
