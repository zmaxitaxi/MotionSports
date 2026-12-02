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
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
} as const

type JointKey = keyof typeof IDX

type PrevJoint = { position: Vec2; tMs: number }

export type OverlayJoint = {
  name: JointKey
  x: number
  y: number
  confidence: number
  player?: 0 | 1
}

export type PlayerPose = {
  frame: MotionFrame
  /** Mirrored preview X of shoulder midpoint (0 left … 1 right). */
  centerX: number
  overlay: OverlayJoint[]
}

export type MultiPoseResult = {
  tMs: number
  tracking: MotionFrame['tracking']
  count: number
  /** Sorted left → right on the mirrored webcam preview. */
  players: PlayerPose[]
}

export type PoseTracker = {
  update: (video: HTMLVideoElement, tMs: number) => MotionFrame
  updateMulti: (video: HTMLVideoElement, tMs: number) => MultiPoseResult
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

function shoulderCenterX(
  landmarks: NormalizedLandmark[],
  mirrored: boolean,
): number {
  const left = landmarkPoint(landmarks[IDX.leftShoulder], mirrored)
  const right = landmarkPoint(landmarks[IDX.rightShoulder], mirrored)
  if (left && right && left.confidence >= 0.2 && right.confidence >= 0.2) {
    return (left.position.x + right.position.x) / 2
  }
  if (left && left.confidence >= 0.2) return left.position.x
  if (right && right.confidence >= 0.2) return right.position.x
  return 0.5
}

export async function createPoseTracker(
  _profile: Calibration,
  trackerOptions?: { mirrored?: boolean; maxPoses?: 1 | 2 },
): Promise<PoseTracker> {
  const mirrored = trackerOptions?.mirrored ?? true
  const maxPoses = trackerOptions?.maxPoses ?? 2
  const vision = await FilesetResolver.forVisionTasks(WASM_ROOT)
  const landmarkerOptions = {
    runningMode: 'VIDEO' as const,
    numPoses: maxPoses,
    minPoseDetectionConfidence: 0.4,
    minPosePresenceConfidence: 0.4,
    minTrackingConfidence: 0.4,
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

  const prevBySlot: Array<Partial<Record<Joint, PrevJoint>>> = [{}, {}]
  let readyFrames = 0
  let overlay: OverlayJoint[] = []

  function readJoints(
    landmarks: NormalizedLandmark[],
    tMs: number,
    slot: 0 | 1,
  ) {
    const joints: MotionFrame['joints'] = {}
    const nextOverlay: OverlayJoint[] = []
    let visibleLimbs = 0
    const prev = prevBySlot[slot]!

    for (const key of Object.keys(IDX) as JointKey[]) {
      const point = landmarkPoint(landmarks[IDX[key]], mirrored)
      const joint = key as Joint
      if (!point) continue

      nextOverlay.push({
        name: key,
        x: point.position.x,
        y: point.position.y,
        confidence: point.confidence,
        player: slot,
      })

      if (point.confidence < 0.25) continue

      if (
        (key === 'leftWrist' ||
          key === 'rightWrist' ||
          key === 'leftAnkle' ||
          key === 'rightAnkle' ||
          key === 'leftKnee' ||
          key === 'rightKnee') &&
        point.confidence >= 0.35
      ) {
        visibleLimbs += 1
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

    return { joints, visibleLimbs, overlay: nextOverlay }
  }

  function updateMulti(
    video: HTMLVideoElement,
    tMs: number,
  ): MultiPoseResult {
    if (video.readyState < 2) {
      readyFrames = 0
      overlay = []
      return { tMs, tracking: 'acquiring', count: 0, players: [] }
    }

    const result = landmarker.detectForVideo(video, tMs)
    const poses = result.landmarks ?? []
    if (poses.length === 0) {
      readyFrames = 0
      overlay = []
      return { tMs, tracking: 'lost', count: 0, players: [] }
    }

    const ranked = poses
      .map((landmarks, index) => ({
        landmarks,
        centerX: shoulderCenterX(landmarks, mirrored),
        index,
      }))
      .sort((a, b) => a.centerX - b.centerX)
      .slice(0, 2)

    const players: PlayerPose[] = []
    const allOverlay: OverlayJoint[] = []
    let anyReady = false

    ranked.forEach((entry, slotIndex) => {
      const slot = (slotIndex === 0 ? 0 : 1) as 0 | 1
      const { joints, visibleLimbs, overlay: poseOverlay } = readJoints(
        entry.landmarks,
        tMs,
        slot,
      )
      allOverlay.push(...poseOverlay)
      const tracking =
        visibleLimbs >= 1
          ? readyFrames >= 1
            ? 'ready'
            : 'acquiring'
          : 'acquiring'
      if (visibleLimbs >= 1) anyReady = true
      players.push({
        centerX: entry.centerX,
        overlay: poseOverlay,
        frame: { tMs, tracking, joints },
      })
    })

    overlay = allOverlay
    if (anyReady) readyFrames += 1
    else readyFrames = 0

    return {
      tMs,
      tracking: anyReady
        ? readyFrames >= 2
          ? 'ready'
          : 'acquiring'
        : 'acquiring',
      count: players.length,
      players,
    }
  }

  function update(video: HTMLVideoElement, tMs: number): MotionFrame {
    const multi = updateMulti(video, tMs)
    return (
      multi.players[0]?.frame ?? {
        tMs,
        tracking: multi.tracking,
        joints: {},
      }
    )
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
    updateMulti,
    measureShoulderWidth,
    getOverlayJoints: () => overlay,
    close: () => landmarker.close(),
  }
}
