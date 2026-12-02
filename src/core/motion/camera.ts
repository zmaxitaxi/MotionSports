import type { NormalizedLandmark, PoseLandmarker as Landmarker } from '@mediapipe/core-tasks-vision'
import type { Joint, Joints, Point, PoseSample } from './types'

const indices: Record<Joint, number> = {
  nose: 0,
  leftShoulder: 11, rightShoulder: 12, leftElbow: 13, rightElbow: 14, leftWrist: 15, rightWrist: 16, leftHip: 23, rightHip: 24,
  leftIndex: 19, rightIndex: 20, leftPinky: 17, rightPinky: 18,
  leftKnee: 25, rightKnee: 26, leftAnkle: 27, rightAnkle: 28,
}

export type CameraFrame = { sample: PoseSample; aspect: number; inferenceMs: number }
export type CameraConnection = {
  video: HTMLVideoElement
  close: () => void
  deviceId: string
  devices: { id: string; label: string }[]
}

export function adaptPose(landmarks: NormalizedLandmark[], tMs: number, aspect: number): PoseSample {
  const joints: Joints<Point> = {}
  for (const [name, index] of Object.entries(indices)) {
    const point = landmarks[index]
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
      joints[name as Joint] = {
        position: { x: (0.5 - point.x) * aspect, y: 0.5 - point.y },
        confidence: point.visibility,
        depth: Number.isFinite(point.z) ? -point.z * aspect : undefined,
      }
    }
  }
  return { tMs, joints }
}

async function loadPose() {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/core-tasks-vision')
  const base = import.meta.env.BASE_URL
  const files = await FilesetResolver.forVisionTasks(base + 'vision/core-wasm')
  const modelAssetPath = base + 'vision/pose_landmarker_lite.task'
  const settings = { runningMode: 'VIDEO' as const, numPoses: 1, outputSegmentationMasks: false }
  const webKit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg/.test(navigator.userAgent)
  if (webKit) return PoseLandmarker.createFromOptions(files, {
    ...settings, baseOptions: { modelAssetPath, delegate: 'CPU' },
  })
  try {
    return await PoseLandmarker.createFromOptions(files, {
      ...settings, baseOptions: { modelAssetPath, delegate: 'GPU' },
    })
  } catch {
    return PoseLandmarker.createFromOptions(files, {
      ...settings, baseOptions: { modelAssetPath, delegate: 'CPU' },
    })
  }
}

export function cameraMessage(error: unknown, keyboardFallback = true): string {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return keyboardFallback
    ? 'Camera access was blocked. Allow it in the browser or play with keyboard.'
    : 'Camera access was blocked. Allow it in the browser and try again.'
  if (name === 'NotFoundError') return keyboardFallback
    ? 'No webcam was found. Connect one to try again, or play with keyboard.'
    : 'No webcam was found. Connect one and try again.'
  if (name === 'NotReadableError') return 'The webcam is busy. Close other camera apps and try again.'
  return keyboardFallback ? 'The camera or motion model could not start. Try again or play with keyboard.'
    : 'The camera or motion model could not start. Try again.'
}

export async function connectCamera(
  signal: AbortSignal,
  onFrame: (frame: CameraFrame) => void,
  onFailure: (error: unknown) => void,
  deviceId?: string,
): Promise<CameraConnection> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new DOMException('A secure page is required to use the webcam', 'SecurityError')
  }
  signal.throwIfAborted()
  const video = document.createElement('video')
  video.playsInline = true
  video.muted = true
  video.className = 'motion-capture-source'
  video.setAttribute('aria-hidden', 'true')
  let stream: MediaStream | undefined
  let landmarker: Landmarker | undefined
  let callback = 0
  let closed = false
  const interval = new URLSearchParams(location.search).get('pose-hz') === '15' ? 1000 / 15 : 50
  let nextSample = -Infinity
  let lastVideoTime = -1
  let lastVideoProgress = performance.now()
  let lastResume = -Infinity

  function close() {
    if (closed) return
    closed = true
    signal.removeEventListener('abort', close)
    cancelAnimationFrame(callback)
    stream?.getTracks().forEach((track) => track.stop())
    video.pause()
    video.srcObject = null
    video.remove()
    landmarker?.close()
  }

  function fail(error: unknown) {
    if (closed) return
    close()
    onFailure(error)
  }

  function schedule() {
    if (closed) return
    callback = requestAnimationFrame(sample)
  }

  function sample(now: number) {
    if (closed) return
    if (document.visibilityState === 'visible' && (video.paused || now - lastVideoProgress > 1000) && now - lastResume > 900) {
      lastResume = now
      if (!video.paused) video.pause()
      void video.play().catch(() => {})
    }
    if (document.visibilityState === 'visible' && now >= nextSample && !video.paused
      && video.readyState >= 2 && video.currentTime !== lastVideoTime && landmarker) {
      lastVideoTime = video.currentTime
      lastVideoProgress = now
      nextSample = Math.max(now + 26, nextSample + interval, now - 12 + interval)
      const aspect = (video.videoWidth || 640) / (video.videoHeight || 480)
      const start = performance.now()
      try {
        const result = landmarker.detectForVideo(video, now)
        onFrame({ sample: adaptPose(result.landmarks[0] ?? [], now, aspect), aspect, inferenceMs: performance.now() - start })
      } catch (error) {
        fail(error)
        return
      }
    }
    schedule()
  }

  signal.addEventListener('abort', close, { once: true })
  try {
    const camera = navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'user' } }),
        width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 },
      },
    }).then((media) => {
      if (closed) media.getTracks().forEach((track) => track.stop())
      else stream = media
      return media
    })
    const model = loadPose().then((loaded) => {
      if (closed) loaded.close()
      else landmarker = loaded
    })
    await Promise.all([camera, model])
    signal.throwIfAborted()
    if (!stream) throw new DOMException('No camera stream', 'NotFoundError')
    for (const track of stream.getVideoTracks()) {
      track.addEventListener('ended', () => fail(new DOMException('Camera disconnected', 'NotReadableError')), { once: true })
    }
    // Keep the inference element mounted for the session, including menus and hidden preview.
    document.body.append(video)
    video.srcObject = stream
    await video.play()
    lastVideoProgress = performance.now()
    const cameras = await navigator.mediaDevices.enumerateDevices().catch((): MediaDeviceInfo[] => [])
    signal.throwIfAborted()
    schedule()
    return {
      video, close, deviceId: stream.getVideoTracks()[0]?.getSettings().deviceId ?? '',
      devices: cameras.filter(device => device.kind === 'videoinput' && device.deviceId)
        .map((device, index) => ({ id: device.deviceId, label: device.label || 'Camera ' + (index + 1) })),
    }
  } catch (error) {
    close()
    throw error
  }
}
