import type { MotionPresentation } from '../visuals/MotionPresentation'
import { clamp } from './types'
import type { Calibration, MotionFrame, Sport, Vec2 } from './types'

const AIM_TIME_MS = 5000

export function createPreparation(sport: Sport, calibration: Calibration) {
  const target = { x: calibration.swing.readyX, y: calibration.swing.readyY }
  const tolerance = sport === 'bowling'
    ? clamp(calibration.swing.range * 1.42, 0.33, 0.46)
    : clamp(calibration.swing.range * 1.30, 0.30, 0.43)
  const holdMs = sport === 'bowling' ? 360 : 300
  let stage: MotionPresentation['stage'] = sport === 'bowling' ? 'adjust' : 'align'
  let adjustmentMs = AIM_TIME_MS
  let hold: { position: Vec2; startedAt: number } | null = null
  let alignment = 0
  let hand: Vec2 | null = null
  let leftHand: Vec2 | null = null
  let rightHand: Vec2 | null = null
  let lane = 0

  function clearHold() {
    if (stage === 'armed') stage = 'align'
    hold = null
    alignment = 0
    hand = leftHand = rightHand = null
  }

  function view(): MotionPresentation {
    return {
      stage, alignment, adjustmentSeconds: stage === 'adjust' ? adjustmentMs / 1000 : 0,
      target, matchRadius: tolerance, hand, leftHand, rightHand, focus: 0,
    }
  }

  return {
    lane: () => lane,
    view,
    advance(dtMs: number) {
      if (stage !== 'adjust') return
      adjustmentMs = Math.max(0, adjustmentMs - dtMs)
      if (adjustmentMs === 0) stage = 'align'
    },
    reset() {
      stage = sport === 'bowling' ? 'adjust' : 'align'
      adjustmentMs = AIM_TIME_MS
      clearHold()
    },
    clearHold,
    update(frame: MotionFrame): MotionPresentation {
      const wrist = frame.joints[`${calibration.dominantHand}Wrist`]
      if (frame.tracking !== 'ready' || !wrist) {
        if (frame.tracking === 'lost' || stage !== 'armed') clearHold()
        else hand = leftHand = rightHand = null
        return view()
      }

      const { tMs } = frame
      leftHand = frame.joints.leftWrist?.position ?? null
      rightHand = frame.joints.rightWrist?.position ?? null
      hand = wrist.position
      if (stage === 'adjust') lane = clamp((hand.x - target.x) / (tolerance * 0.92), -1, 1) * 0.47
      if (stage === 'align') {
        const distance = Math.hypot(hand.x - target.x, hand.y - target.y)
        if (distance > tolerance) hold = null
        else if (!hold || Math.hypot(hand.x - hold.position.x, hand.y - hold.position.y) > tolerance * 0.38) {
          hold = { position: hand, startedAt: tMs }
        }
        alignment = hold ? clamp((tMs - hold.startedAt) / holdMs) : 0
        if (alignment === 1) stage = 'armed'
      }
      return view()
    },
  }
}
