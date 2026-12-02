import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision'
import type { Calibration, Joint, MotionFrame, Vec2 } from './types'

const WASM_ROOT = '/vision/wasm'
const MODEL_PATH = '/vision/pose_landmarker_lite.task'

const IDX = {
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
} as const

type JointKey = keyof typeof IDX

type PrevJoint = { position: Vec2; tMs: number }

export type OverlayJoint = {
  name: JointKey
  x: number
  y: number
  confidence: number
}

export type PoseTracker = {
  update: (video: HTMLVideoElement, tMs: number) => MotionFrame
  measureShoulderWidth: (video: HTMLVideoElement, tMs: number) => number | null
  getOverlayJoints: () => OverlayJoint[]
  close: () => void
}

function mirrorX(x: number): number {
  return 1 - x
}

function landmarkPoint(
  landmark: NormalizedLandmark | undefined,
  mirrored: boolean,
): { position: Vec2; confidence: number } | null {
  if (!landmark) return null
  const visibility = landmark.visibility ?? 0
  return {
    position: {
      x: mirrored ? mirrorX(landmark.x) : landmark.x,
      y: landmark.y,
    },
    confidence: visibility,
  }
}

export async function createPoseTracker(
  _profile: Calibration,
  trackerOptions?: { mirrored?: boolean },
): Promise<PoseTracker> {
  const mirrored = trackerOptions?.mirrored ?? true
  const vision = await FilesetResolver.forVisionTasks(WASM_ROOT)
  const landmarkerOptions = {
    runningMode: 'VIDEO' as const,
    numPoses: 1,
    minPoseDetectionConfidence: 0.45,
    minPosePresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
  }
  let landmarker: PoseLandmarker
  try {
    landmarker = await PoseLandmarker.createFromOptions(vision, {
      ...landmarkerOptions,
      baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'GPU' },
    })
  } catch {
    landmarker = await PoseLandmarker.createFromOptions(vision, {
      ...landmarkerOptions,
      baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'CPU' },
    })
  }

  const prev: Partial<Record<Joint, PrevJoint>> = {}
  let readyFrames = 0
  let overlay: OverlayJoint[] = []

  function readJoints(landmarks: NormalizedLandmark[], tMs: number) {
    const joints: MotionFrame['joints'] = {}
    const nextOverlay: OverlayJoint[] = []
    let visibleWrists = 0

    for (const key of Object.keys(IDX) as JointKey[]) {
      const point = landmarkPoint(landmarks[IDX[key]], mirrored)
      const joint = key as Joint
      if (!point) continue

      nextOverlay.push({
        name: key,
        x: point.position.x,
        y: point.position.y,
        confidence: point.confidence,
      })

      if (point.confidence < 0.25) continue

      if (
        (key === 'leftWrist' || key === 'rightWrist') &&
        point.confidence >= 0.35
      ) {
        visibleWrists += 1
      }

      const previous = prev[joint]
      let velocity: Vec2 = { x: 0, y: 0 }
      if (previous) {
        const dt = Math.max(1, tMs - previous.tMs) / 1000
        velocity = {
          x: (point.position.x - previous.position.x) / dt,
          y: (point.position.y - previous.position.y) / dt,
        }
      }
      prev[joint] = { position: point.position, tMs }
      joints[joint] = {
        position: point.position,
        confidence: point.confidence,
        velocity,
      }
    }

    overlay = nextOverlay
    return { joints, visibleWrists }
  }

  function update(video: HTMLVideoElement, tMs: number): MotionFrame {
    if (video.readyState < 2) {
      readyFrames = 0
      overlay = []
      return { tMs, tracking: 'acquiring', joints: {} }
    }

    const result = landmarker.detectForVideo(video, tMs)
    const pose = result.landmarks[0]
    if (!pose) {
      readyFrames = 0
      overlay = []
      return { tMs, tracking: 'lost', joints: {} }
    }

    const { joints, visibleWrists } = readJoints(pose, tMs)
    if (visibleWrists < 1) {
      readyFrames = 0
      return { tMs, tracking: 'acquiring', joints }
    }

    readyFrames += 1
    return {
      tMs,
      tracking: readyFrames >= 2 ? 'ready' : 'acquiring',
      joints,
    }
  }

  function measureShoulderWidth(
    video: HTMLVideoElement,
    tMs: number,
  ): number | null {
    if (video.readyState < 2) return null
    const result = landmarker.detectForVideo(video, tMs)
    const pose = result.landmarks[0]
    if (!pose) return null
    const left = landmarkPoint(pose[IDX.leftShoulder], mirrored)
    const right = landmarkPoint(pose[IDX.rightShoulder], mirrored)
    if (
      !left ||
      !right ||
      left.confidence < 0.45 ||
      right.confidence < 0.45
    ) {
      return null
    }
    return Math.hypot(
      left.position.x - right.position.x,
      left.position.y - right.position.y,
    )
  }

  return {
    update,
    measureShoulderWidth,
    getOverlayJoints: () => overlay,
    close: () => landmarker.close(),
  }
}
