export type Side = 'left' | 'right'

export type Joint =
  | `${Side}${'Shoulder' | 'Elbow' | 'Wrist' | 'Hip' | 'Knee' | 'Ankle'}`

export type Vec2 = { x: number; y: number }

export type Point = { position: Vec2; confidence: number }

export type Joints<T> = Partial<Record<Joint, T>>

export type PoseSample = { tMs: number; joints: Joints<Point> }

export type Calibration = {
  dominantHand: Side
  shoulderWidth: number
  aimNeutral: Vec2
  drawRange: readonly [ready: number, comfortable: number]
  swing: {
    readyX: number
    readyY: number
    range: number
    referenceSpeed: number
  }
}

export type MotionFrame = {
  tMs: number
  tracking: 'acquiring' | 'ready' | 'lost'
  joints: Joints<Point & { velocity: Vec2 }>
}

export type Launch =
  | { sport: 'bowling'; laneX: number; headingRad: number; power: number }
  | { sport: 'archery'; aim: Vec2; power: number }

export type Attempt = { turnId: number; attempt: number }

export type LaunchEvent = Attempt & { tMs: number; input: Launch }

export type SportInput = { preview: Launch | null; fire: LaunchEvent | null }

export type AttemptResult = Attempt & (
  | { sport: 'bowling'; pins: number }
  | { sport: 'archery'; ringScore: number }
)
