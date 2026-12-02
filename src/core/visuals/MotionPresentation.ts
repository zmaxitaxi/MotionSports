import { clamp, type Side, type Vec2 } from '../motion/types'
import type { GestureUpdate } from '../motion/gestures'

/** Body-relative coordinates use shoulder widths, with positive x towards the player's right and positive y up. */
export interface MotionPresentation {
  stage: 'adjust' | 'align' | 'armed'
  alignment: number
  adjustmentSeconds: number
  target: Vec2
  matchRadius: number
  hand: Vec2 | null
  leftHand: Vec2 | null
  rightHand: Vec2 | null
  focus: number
}

export function drawFocus(input: GestureUpdate) {
  if (input.presentation) return input.presentation.stage === 'armed' ? clamp(input.presentation.focus) : 0
  return input.armed ? clamp(input.preview?.power ?? 0) : 0
}

/** World-space ring radius. The focused ring is small enough to read the gold center. */
export function sightRadius(focus: number) {
  return .14 + .65 * (1 - focus) ** 1.6
}

export const BOWLER_Z = 1.03

export function bowlerX(laneX: number, hand: Side) {
  return laneX + (hand === 'left' ? .46 : -.46)
}
