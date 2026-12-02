export type Side = 'left' | 'right'
export type Sport = 'bowling' | 'archery'
export type Joint = 'nose' | `${Side}${'Shoulder' | 'Elbow' | 'Wrist' | 'Index' | 'Pinky' | 'Hip' | 'Knee' | 'Ankle'}`
export type Vec2 = { x: number; y: number }
export type Point = { position: Vec2; confidence: number; depth?: number }
export type Joints<T> = Partial<Record<Joint, T>>

export type PoseSample = { tMs: number; joints: Joints<Point> }
export type Calibration = {
  dominantHand: Side
  shoulderWidth: number
  torsoLean?: number
  aimNeutral: Vec2
  drawRange: readonly [ready: number, comfortable: number]
  swing: { readyX: number; readyY: number; range: number; referenceSpeed: number }
}
export type MotionFrame = {
  tMs: number
  tracking: 'acquiring' | 'ready' | 'lost'
  joints: Joints<Point & { velocity: Vec2; depthSpeed?: number }>
  rescaling?: true
  wristOccluded?: true
  torsoTilt?: number
}
export type Launch =
  | { sport: 'bowling'; laneX: number; headingRad: number; power: number; spin?: number }
  | { sport: 'archery'; aim: Vec2; power: number }

export type Attempt = { turnId: number; attempt: number }
export type LaunchEvent = Attempt & { tMs: number; input: Launch }
export type SportInput = { preview: Launch | null; fire: LaunchEvent | null }
export type AttemptResult = Attempt & (
  | { sport: 'bowling'; pins: number }
  | { sport: 'archery'; ringScore: number }
)

export const FRESH_POSE_MS = 220
export const JOINT_CONFIDENCE = 0.6
export const JOINTS: Joint[] = [
  'nose',
  'leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftWrist', 'rightWrist', 'leftHip', 'rightHip',
  'leftIndex', 'rightIndex', 'leftPinky', 'rightPinky',
  'leftKnee', 'rightKnee', 'leftAnkle', 'rightAnkle',
]

export function opposite(side: Side): Side {
  return side === 'left' ? 'right' : 'left'
}

export function clamp(value: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, value))
}
