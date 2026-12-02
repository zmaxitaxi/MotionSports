import type { CameraFrame } from '../../motion/camera'
import { clamp, FRESH_POSE_MS } from '../../motion/types'
import type { Side, Vec2 } from '../../motion/types'
import { midpoint, trackGuideBody, type GuideBody } from './guide'
import { BODY_POINTS, POSE_CARDS, type BodyPose, type PoseCard } from './poses'

const COUNTDOWN_MS = 5000
const SCAN_MS = 900
const SCAN_WINDOW_MS = 2200
const FEEDBACK_MS = 1600
const MIN_SAMPLES = 3
const LANDMARK_CONFIDENCE = 0.35

type Scores = { arms: number | null; legs: number | null; body: number | null }
type PoseGrade = { total: number; scores: Scores }
type PoseResult = { card: PoseCard; total: number; scores: Scores | null }
type Phase = 'ready' | 'countdown' | 'framing' | 'scanning' | 'feedback' | 'finished'
type PoseWithCenters = Partial<BodyPose & { shoulders: Vec2; hips: Vec2 }>
type Segments = readonly (readonly [keyof PoseWithCenters, keyof PoseWithCenters])[]

const ARM_SEGMENTS: Segments = [
  ['leftShoulder', 'leftElbow'], ['leftElbow', 'leftWrist'], ['leftShoulder', 'leftWrist'],
  ['rightShoulder', 'rightElbow'], ['rightElbow', 'rightWrist'], ['rightShoulder', 'rightWrist'],
]
const LEG_SEGMENTS: Segments = [
  ['leftHip', 'leftKnee'], ['leftKnee', 'leftAnkle'], ['leftHip', 'leftAnkle'],
  ['rightHip', 'rightKnee'], ['rightKnee', 'rightAnkle'], ['rightHip', 'rightAnkle'], ['leftAnkle', 'rightAnkle'],
]
const BODY_SEGMENTS: Segments = [
  ['hips', 'shoulders'], ['shoulders', 'nose'], ['leftShoulder', 'rightShoulder'], ['leftHip', 'rightHip'],
]

function withCenters(pose: Partial<BodyPose>): PoseWithCenters {
  const center = (left: Vec2 | undefined, right: Vec2 | undefined) => left && right ? midpoint(left, right) : left ?? right
  return { ...pose, shoulders: center(pose.leftShoulder, pose.rightShoulder), hips: center(pose.leftHip, pose.rightHip) }
}

function direction(start: Vec2, end: Vec2): Vec2 {
  return { x: end.x - start.x, y: end.y - start.y }
}

function angle(a: Vec2, b: Vec2) {
  const lengths = Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)
  return lengths === 0 ? null : Math.acos(clamp((a.x * b.x + a.y * b.y) / lengths, -1, 1)) * (180 / Math.PI)
}

function angleMatch(difference: number) {
  return 100 * (1 - clamp((Math.abs(difference) - 16) / 88))
}

function kneeAngle(pose: Partial<BodyPose>, side: Side) {
  const hip = pose[`${side}Hip`]
  const knee = pose[`${side}Knee`]
  const ankle = pose[`${side}Ankle`]
  return hip && knee && ankle ? angle(direction(knee, hip), direction(knee, ankle)) : null
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
}

export function matchPose(pose: Partial<BodyPose>, template: BodyPose): Scores {
  const body = withCenters(pose)
  const target = withCenters(template)
  function compareSegments(segments: Segments) {
    const matches: number[] = []
    for (const [a, b] of segments) {
      const start = body[a], end = body[b], expectedStart = target[a], expectedEnd = target[b]
      if (!start || !end || !expectedStart || !expectedEnd) continue
      const difference = angle(direction(start, end), direction(expectedStart, expectedEnd))
      if (difference !== null) matches.push(angleMatch(difference))
    }
    return matches
  }
  const legs = compareSegments(LEG_SEGMENTS)
  const knees: number[] = []
  for (const side of ['left', 'right'] as const) {
    const actual = kneeAngle(pose, side), expected = kneeAngle(template, side)
    if (actual !== null && expected !== null) knees.push(angleMatch(actual - expected))
  }
  const segmentWeight = 0.74 * legs.length / LEG_SEGMENTS.length
  const kneeWeight = 0.13 * knees.length
  const legScore = segmentWeight + kneeWeight > 0
    ? ((average(legs) ?? 0) * segmentWeight + (average(knees) ?? 0) * kneeWeight) / (segmentWeight + kneeWeight)
    : null
  return { arms: average(compareSegments(ARM_SEGMENTS)), legs: legScore, body: average(compareSegments(BODY_SEGMENTS)) }
}

function gradePose(pose: Partial<BodyPose>, target: BodyPose): PoseGrade | null {
  const count = Object.keys(pose).length
  const { hips, shoulders } = withCenters(pose)
  if (count < 6 || !hips || !shoulders || Math.hypot(hips.x - shoulders.x, hips.y - shoulders.y) < 0.045) return null
  const match = matchPose(pose, target)
  if (match.arms === null && match.legs === null) return null

  const scores = {
    arms: match.arms === null ? null : Math.round(match.arms),
    legs: match.legs === null ? null : Math.round(match.legs),
    body: match.body === null ? null : Math.round(match.body),
  }
  const weights = { arms: 0.4, legs: 0.42, body: 0.18 }
  let total = 0
  let weight = 0
  for (const part of ['arms', 'legs', 'body'] as const) {
    const score = scores[part]
    if (score === null) continue
    total += score * weights[part]
    weight += weights[part]
  }
  // A usable partial scan can score, with a ceiling when fewer body regions are visible.
  const limit = scores.arms === null || scores.legs === null ? 78 : Math.min(100, 67 + 3 * count)
  return { total: Math.min(limit, Math.round(total / weight)), scores }
}

function visibleLandmarks(frame: CameraFrame): Partial<BodyPose> {
  const pose: Partial<BodyPose> = {}
  if (!Number.isFinite(frame.aspect) || frame.aspect <= 0) return pose
  for (const key of BODY_POINTS) {
    const joint = frame.sample.joints[key]
    if (!joint || !(joint.confidence >= LANDMARK_CONFIDENCE)) continue
    const { x, y } = joint.position
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x / frame.aspect) > 0.51 || Math.abs(y) > 0.51) continue
    pose[key] = joint.position
  }
  return pose
}

function summarize(samples: PoseGrade[]): PoseGrade | null {
  if (samples.length < MIN_SAMPLES) return null
  const ranked = samples.slice().sort((a, b) => a.total - b.total)
  return ranked[Math.floor((ranked.length - 1) * 0.65)]
}

export type PoseGameSnapshot = {
  phase: Phase
  card: PoseCard
  index: number
  count: number
  secondsLeft: number
  scanProgress: number
  visible: boolean
  guideBody: GuideBody | null
  results: readonly PoseResult[]
  average: number | null
}

export function createPoseGame() {
  let index = 0
  let phase: Phase = 'ready'
  let countdownEnd = 0
  let feedbackEnd = 0
  let clock = 0
  let scanStart = 0
  let frameStamp: number | null = null
  let fullBody = false
  let guideBody: GuideBody | null = null
  let visible = false
  let results: PoseResult[] = []
  const samples: PoseGrade[] = []

  function beginPose(now: number) {
    phase = 'countdown'
    countdownEnd = now + COUNTDOWN_MS
    samples.length = 0
  }

  function finishPose(now: number) {
    const grade = summarize(samples)
    results = [...results, { card: POSE_CARDS[index], total: grade?.total ?? 0, scores: grade?.scores ?? null }]
    phase = results.length === POSE_CARDS.length ? 'finished' : 'feedback'
    feedbackEnd = now + FEEDBACK_MS
  }

  function update(now: number, frame: CameraFrame | null) {
    clock = now
    const stamp = frame?.sample.tMs ?? -Infinity
    const fresh = now - stamp <= FRESH_POSE_MS && stamp - now <= 25
    const newFrame = fresh && frame !== null && (frameStamp === null || stamp > frameStamp)
    const landmarks = newFrame ? visibleLandmarks(frame) : null
    if (frame === null) guideBody = null
    if (landmarks) {
      if (phase !== 'finished') guideBody = trackGuideBody(landmarks, guideBody, stamp - (frameStamp ?? stamp))
      frameStamp = stamp
      fullBody = BODY_POINTS.every(key => landmarks[key])
    }
    visible = fresh && stamp === frameStamp && fullBody

    if (phase === 'feedback' && now >= feedbackEnd) {
      index += 1
      beginPose(now)
    }
    if (phase === 'countdown' && now >= countdownEnd) phase = 'framing'
    if (phase !== 'framing' && phase !== 'scanning') return

    if (now >= countdownEnd + SCAN_WINDOW_MS) {
      finishPose(now)
      return
    }
    if (landmarks && stamp >= countdownEnd) {
      const grade = gradePose(landmarks, POSE_CARDS[index].target)
      if (grade) {
        if (phase === 'framing') {
          phase = 'scanning'
          scanStart = now
        }
        samples.push(grade)
      }
    }
    if (phase === 'scanning' && now - scanStart >= SCAN_MS && samples.length >= MIN_SAMPLES) finishPose(now)
  }

  return {
    update,
    start(now: number) {
      index = 0
      results = []
      clock = now
      beginPose(now)
    },
    cancel() {
      if (phase === 'finished') return
      index = 0
      results = []
      phase = 'ready'
      samples.length = 0
    },
    snapshot(): PoseGameSnapshot {
      return {
        phase, card: POSE_CARDS[index], index, count: POSE_CARDS.length, visible, guideBody, results,
        average: results.length ? Math.round(results.reduce((sum, result) => sum + result.total, 0) / results.length) : null,
        secondsLeft: phase === 'countdown' ? Math.ceil(Math.max(0, countdownEnd - clock) / 1000) : 0,
        scanProgress: phase === 'scanning' ? clamp((clock - scanStart) / SCAN_MS) : 0,
      }
    },
  }
}
