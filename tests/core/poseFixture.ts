import type { PoseSample, Side, Vec2 } from '../../src/core/motion/types'

export function poseFixture(
  tMs: number,
  {
    hand = 'right', width = 0.30, draw = { x: 0.26, y: -0.4 },
    aim = { x: -0.30, y: -0.34 }, missing = false, drawDepth = 0, elbowDepth = 0,
  }: { hand?: Side; width?: number; draw?: Vec2; aim?: Vec2; missing?: boolean; drawDepth?: number; elbowDepth?: number } = {},
): PoseSample {
  const sign = hand === 'right' ? 1 : -1
  const point = (x: number, y: number, depth = 0) => ({ position: { x: x * width, y: y * width }, confidence: 0.98, depth: depth * width })
  return {
    tMs,
    joints: {
      leftShoulder: point(-0.5, 0), rightShoulder: point(0.5, 0),
      leftElbow: point(-0.6, -0.47, hand === 'left' ? elbowDepth : 0),
      rightElbow: point(0.6, -0.47, hand === 'right' ? elbowDepth : 0),
      leftWrist: hand === 'right' ? point(aim.x * sign, aim.y) : missing ? undefined : point(draw.x * sign, draw.y, drawDepth),
      rightWrist: hand === 'left' ? point(aim.x * sign, aim.y) : missing ? undefined : point(draw.x * sign, draw.y, drawDepth),
    },
  }
}
