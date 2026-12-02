import { clamp, type Vec2 } from '../../motion/types'
import { POSE_TILE_SIZE, type BodyPose, type PoseCard } from './poses'

export type GuideBody = { hips: Vec2; torso: number; ankleY: number | null }

export function midpoint(a: Vec2, b: Vec2): Vec2 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

export function trackGuideBody(pose: Partial<BodyPose>, previous: GuideBody | null, elapsedMs: number): GuideBody | null {
  const { leftShoulder, rightShoulder, leftHip, rightHip, leftAnkle, rightAnkle } = pose
  if (!leftShoulder || !rightShoulder || !leftHip || !rightHip) return previous

  const hips = midpoint(leftHip, rightHip)
  const shoulders = midpoint(leftShoulder, rightShoulder)
  const torso = Math.hypot(hips.x - shoulders.x, hips.y - shoulders.y)
  if (torso < 0.035) return previous

  const ankleY = leftAnkle && rightAnkle ? Math.min(leftAnkle.y, rightAnkle.y) : null
  if (!previous) return { hips, torso, ankleY }

  const weight = 1 - Math.exp(-elapsedMs / 140)
  const smooth = (before: number, next: number) => before + (next - before) * weight
  return {
    hips: { x: smooth(previous.hips.x, hips.x), y: smooth(previous.hips.y, hips.y) },
    torso: smooth(previous.torso, torso),
    ankleY: ankleY === null ? previous.ankleY : smooth(previous.ankleY ?? ankleY, ankleY),
  }
}

export function fitPoseGuide(card: PoseCard, body: GuideBody, aspect: number) {
  const { target, tile, bounds: [left, top, right, bottom] } = card
  const hips = midpoint(target.leftHip, target.rightHip)
  const shoulders = midpoint(target.leftShoulder, target.rightShoulder)
  const torso = Math.hypot(hips.x - shoulders.x, hips.y - shoulders.y)
  const tileX = (tile % 2) * POSE_TILE_SIZE
  const tileY = Math.floor(tile / 2) * POSE_TILE_SIZE
  const insetX = 0.035 * aspect
  const insetY = 0.035
  // Camera coordinates use frame-height units. Scale the art uniformly so the required angles stay the same.
  const scale = Math.min(body.torso / torso, (aspect - 2 * insetX) / (right - left), (1 - 2 * insetY) / (bottom - top))
  const originX = aspect / 2 + body.hips.x - (hips.x - tileX) * scale
  const targetAnkleY = Math.min(target.leftAnkle.y, target.rightAnkle.y)
  const originY = body.ankleY === null
    ? 0.5 - body.hips.y + (hips.y + tileY) * scale
    : 0.5 - body.ankleY + (targetAnkleY + tileY) * scale

  return {
    left: 100 * clamp(originX, insetX - left * scale, aspect - insetX - right * scale) / aspect,
    top: 100 * clamp(originY, insetY - top * scale, 1 - insetY - bottom * scale),
    width: 100 * POSE_TILE_SIZE * scale / aspect,
  }
}
