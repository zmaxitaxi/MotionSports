import type { Vec2 } from '../../motion/types'

export const BODY_POINTS = [
  'nose', 'leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftWrist', 'rightWrist',
  'leftHip', 'rightHip', 'leftKnee', 'rightKnee', 'leftAnkle', 'rightAnkle',
] as const

export type BodyPoint = typeof BODY_POINTS[number]
export type BodyPose = Record<BodyPoint, Vec2>
type PictureBounds = readonly [left: number, top: number, right: number, bottom: number]
export type PoseCard = { name: string; cue: string; tile: number; target: BodyPose; bounds: PictureBounds }
export const POSE_TILE_SIZE = 627

// Mark the joints on the four tiles of human-tetris-poses.png. Camera Y points up.
function poseCard(tile: number, name: string, cue: string, bounds: PictureBounds, joints: Record<BodyPoint, readonly [number, number]>): PoseCard {
  const target = {} as BodyPose
  for (const joint of BODY_POINTS) {
    const [x, y] = joints[joint]
    target[joint] = { x, y: -y }
  }
  return { name, cue, tile, target, bounds }
}

export const POSE_CARDS = [
  poseCard(0, 'Low guard', 'Squat with your feet wide and your fists beside your head.', [148, 104, 475, 553], {
    nose: [314, 145], leftShoulder: [251, 222], rightShoulder: [374, 222],
    leftElbow: [184, 241], rightElbow: [443, 241], leftWrist: [206, 167], rightWrist: [421, 167],
    leftHip: [267, 361], rightHip: [359, 361], leftKnee: [184, 405], rightKnee: [441, 405],
    leftAnkle: [190, 508], rightAnkle: [433, 510],
  }),
  poseCard(1, 'Hook step', 'Lift the knee on the left side of the outline. Hook one arm overhead and reach sideways with the other.', [151, 30, 538, 582], {
    nose: [909, 106], leftShoulder: [861, 151], rightShoulder: [961, 166],
    leftElbow: [843, 52], rightElbow: [1044, 166], leftWrist: [912, 43], rightWrist: [1124, 165],
    leftHip: [880, 284], rightHip: [932, 286], leftKnee: [800, 272], rightKnee: [928, 435],
    leftAnkle: [808, 371], rightAnkle: [924, 542],
  }),
  poseCard(2, 'Side lunge', 'Bend the knee on the right side of the outline. Reach one arm out and bend the other up.', [60, 110, 590, 537], {
    nose: [318, 776], leftShoulder: [254, 847], rightShoulder: [386, 844],
    leftElbow: [178, 862], rightElbow: [464, 847], leftWrist: [178, 795], rightWrist: [544, 844],
    leftHip: [277, 980], rightHip: [369, 989], leftKnee: [196, 1047], rightKnee: [434, 1014],
    leftAnkle: [112, 1121], rightAnkle: [427, 1113],
  }),
  poseCard(3, 'Side bend', 'Plant both feet, bend sideways, and reach your upper arm over your head.', [172, 29, 450, 568], {
    nose: [880, 735], leftShoulder: [884, 819], rightShoulder: [949, 759],
    leftElbow: [886, 906], rightElbow: [917, 675], leftWrist: [875, 974], rightWrist: [850, 672],
    leftHip: [922, 908], rightHip: [987, 901], leftKnee: [879, 1026], rightKnee: [1011, 1030],
    leftAnkle: [834, 1145], rightAnkle: [1044, 1145],
  }),
] as const
