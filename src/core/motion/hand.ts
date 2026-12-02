import type { GestureRecognizer as Recognizer } from '@mediapipe/core-tasks-vision'
import type { CameraFrame } from './camera'
import { clamp, JOINT_CONFIDENCE } from './types'
import type { Side, Vec2 } from './types'

export type GripSample = {
  tMs: number
  state: 'closed' | 'open' | 'unknown'
  confidence: number
  points: Vec2[]
  pinchGap?: number
  palmUp?: boolean
}

type FingerJoint = Vec2 & { z: number }
type GestureLabel = { categoryName: string; score: number }

const distance = (a: FingerJoint, b: FingerJoint) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

export function facesUp(joints: readonly FingerJoint[], side: Side): boolean {
  const wrist = joints[0]
  const index = joints[5]
  const pinky = joints[17]
  if (!wrist || !index || !pinky) return false
  const ax = index.x - wrist.x, ay = index.y - wrist.y, az = index.z - wrist.z
  const bx = pinky.x - wrist.x, by = pinky.y - wrist.y, bz = pinky.z - wrist.z
  const up = (az * bx - ax * bz) * (side === 'right' ? 1 : -1)
  const normalLength = Math.hypot(ay * bz - az * by, up, ax * by - ay * bx)
  return normalLength > 0 && up / normalLength >= 0.55
}

export function classifyGrip(joints: readonly FingerJoint[], gesture?: GestureLabel): Pick<GripSample, 'state' | 'confidence' | 'pinchGap'> {
  const wrist = joints[0]
  const palm = joints[9]
  let pinchGap: number | undefined
  if (joints.length === 21 && wrist && palm) {
    const palmLength = distance(wrist, palm)
    if (palmLength > 0) {
      pinchGap = distance(joints[4], joints[8]) / palmLength
      const thumbToMiddle = distance(joints[4], joints[12]) / palmLength
      let extended = 0
      let curled = 0
      for (const root of [5, 9, 13, 17]) {
        const [base, knuckle, bend, tip] = joints.slice(root, root + 4)
        const reach = distance(base, tip) / (distance(base, knuckle) + distance(knuckle, bend) + distance(bend, tip))
        const spread = distance(wrist, tip) / distance(wrist, knuckle)
        if (reach >= 0.82 && spread >= 1.07) extended++
        if (reach < 0.76 || spread < 0.95) curled++
      }
      if (pinchGap <= 0.31 || curled >= 3) return { state: 'closed', confidence: 0.88, pinchGap }
      if (extended >= 2 && pinchGap >= 0.44 && thumbToMiddle >= 0.38) return { state: 'open', confidence: 0.88, pinchGap }
    }
  }
  if (gesture && gesture.score >= 0.66) {
    if (gesture.categoryName === 'Closed_Fist') return { state: 'closed', confidence: gesture.score, pinchGap }
    if (gesture.categoryName === 'Open_Palm') return { state: 'open', confidence: gesture.score, pinchGap }
  }
  return { state: 'unknown', confidence: 0, pinchGap }
}

export async function createGripTracker() {
  const { FilesetResolver, GestureRecognizer } = await import('@mediapipe/core-tasks-vision')
  const base = import.meta.env.BASE_URL
  const files = await FilesetResolver.forVisionTasks(base + 'vision/core-wasm')
  const recognizer = await GestureRecognizer.createFromOptions(files, {
    runningMode: 'VIDEO', numHands: 2,
    baseOptions: { modelAssetPath: base + 'vision/gesture_recognizer.task', delegate: 'CPU' },
    minHandDetectionConfidence: 0.44, minHandPresenceConfidence: 0.44,
    cannedGesturesClassifierOptions: { categoryAllowlist: ['Closed_Fist', 'Open_Palm'], scoreThreshold: 0.66 },
  })
  return handSampler(recognizer)
}

function handSampler(recognizer: Recognizer) {
  const crop = document.createElement('canvas')
  crop.width = crop.height = 224
  const ctx = crop.getContext('2d')
  let lastAt = -Infinity
  let lastVideoTime = -1

  return {
    close: () => recognizer.close(),
    sample(video: HTMLVideoElement, frame: CameraFrame, hand: Side): GripSample | undefined {
      const { sample, aspect } = frame
      if (!ctx || sample.tMs - lastAt < 85 || video.currentTime === lastVideoTime || !video.videoWidth) return
      const wrist = sample.joints[`${hand}Wrist`]
      const elbow = sample.joints[`${hand}Elbow`]
      const left = sample.joints.leftShoulder?.position
      const right = sample.joints.rightShoulder?.position
      if (!wrist || wrist.confidence < JOINT_CONFIDENCE || !left || !right) return
      lastAt = sample.tMs
      lastVideoTime = video.currentTime
      const w = video.videoWidth
      const h = video.videoHeight
      const shoulder = Math.hypot(right.x - left.x, right.y - left.y) * h
      const edge = clamp(shoulder * 1.40, Math.min(w, h) * 0.27, Math.min(w, h) * 0.92)
      const wristX = (0.5 - wrist.position.x / aspect) * w
      const wristY = (0.5 - wrist.position.y) * h
      let offsetX = 0
      let offsetY = 0
      if (elbow && elbow.confidence >= JOINT_CONFIDENCE) {
        const dx = elbow.position.x - wrist.position.x
        const dy = elbow.position.y - wrist.position.y
        const length = Math.hypot(dx, dy) || 1
        offsetX = dx / length * edge * 0.15
        offsetY = dy / length * edge * 0.15
      }
      const x = clamp(wristX + offsetX - edge * 0.5, 0, w - edge)
      const y = clamp(wristY + offsetY - edge * 0.5, 0, h - edge)
      ctx.drawImage(video, x, y, edge, edge, 0, 0, crop.width, crop.height)
      const result = recognizer.recognizeForVideo(crop, sample.tMs)
      const wristDistance = (point: Vec2) => Math.hypot(x + edge * point.x - wristX, y + edge * point.y - wristY)
      const other = sample.joints[hand === 'right' ? 'leftWrist' : 'rightWrist']
      const otherX = other && (0.5 - other.position.x / aspect) * w
      const otherY = other && (0.5 - other.position.y) * h
      let selected = -1
      let closest = edge * 0.31
      for (const [index, points] of result.landmarks.entries()) {
        const candidate = points[0]
        if (!candidate) continue
        const gap = wristDistance(candidate)
        const closerToAim = otherX !== undefined && otherY !== undefined
          && Math.hypot(x + edge * candidate.x - otherX, y + edge * candidate.y - otherY) + edge * 0.04 < gap
        if (!closerToAim && gap < closest) {
          closest = gap
          selected = index
        }
      }
      if (selected < 0) return { tMs: sample.tMs, state: 'unknown', confidence: 0, points: [] }
      const landmarks = result.landmarks[selected]
      const geometry = result.worldLandmarks?.[selected] ?? landmarks
      const grip = classifyGrip(geometry, result.gestures[selected]?.[0])
      const points = landmarks.map(point => ({ x: 1 - (x + edge * point.x) / w, y: (y + edge * point.y) / h }))
      return { tMs: sample.tMs, ...grip, points, palmUp: grip.state === 'open' && facesUp(geometry, hand) }
    },
  }
}

export type GripTracker = Awaited<ReturnType<typeof createGripTracker>>
