import { useCallback, useEffect, useRef, useState } from 'react'
import { connectCamera, type CameraHandle } from '../motion/camera'
import { createCalibration } from '../motion/calibration'
import { DEMO_CALIBRATION } from '../motion/demoProfile'
import {
  createPoseTracker,
  type OverlayJoint,
  type PoseTracker,
} from '../motion/poseTracker'
import type { Calibration, MotionFrame } from '../motion/types'

export type TrackingState = 'off' | 'acquiring' | 'ready' | 'lost'
export type InputMode = 'camera' | 'keyboard'

type Options = {
  autoStart?: boolean
  onFrame?: (frame: MotionFrame) => void
}

export function useMotionSession(options: Options = {}) {
  const { autoStart = true, onFrame } = options
  const cameraRef = useRef<CameraHandle | null>(null)
  const trackerRef = useRef<PoseTracker | null>(null)
  const onFrameRef = useRef(onFrame)
  onFrameRef.current = onFrame

  const [profile, setProfile] = useState<Calibration>(DEMO_CALIBRATION)
  const [inputMode, setInputMode] = useState<InputMode>('camera')
  const [tracking, setTracking] = useState<TrackingState>('off')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameraBusy, setCameraBusy] = useState(false)
  const [previewVideo, setPreviewVideo] = useState<HTMLVideoElement | null>(
    null,
  )
  const [overlayJoints, setOverlayJoints] = useState<OverlayJoint[]>([])

  const stopCamera = useCallback(() => {
    trackerRef.current?.close()
    cameraRef.current?.stop()
    trackerRef.current = null
    cameraRef.current = null
    setPreviewVideo(null)
    setOverlayJoints([])
    setTracking('off')
  }, [])

  const enableCamera = useCallback(async () => {
    setCameraBusy(true)
    setCameraError(null)
    try {
      stopCamera()
      const camera = await connectCamera()
      const tracker = await createPoseTracker(DEMO_CALIBRATION, {
        mirrored: true,
      })

      let width: number | null = null
      for (let i = 0; i < 18; i += 1) {
        width = tracker.measureShoulderWidth(
          camera.video,
          performance.now() + i,
        )
        if (width) break
        await new Promise((resolve) => setTimeout(resolve, 40))
      }
      const nextProfile = createCalibration({
        shoulderWidth: width ?? undefined,
      })
      setProfile(nextProfile)

      cameraRef.current = camera
      trackerRef.current = tracker
      setPreviewVideo(camera.video)
      setInputMode('camera')
      setTracking('acquiring')
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not open the camera.'
      setCameraError(message)
      setInputMode('keyboard')
      setTracking('off')
    } finally {
      setCameraBusy(false)
    }
  }, [stopCamera])

  const useKeyboard = useCallback(() => {
    stopCamera()
    setProfile(DEMO_CALIBRATION)
    setInputMode('keyboard')
    setCameraError(null)
  }, [stopCamera])

  useEffect(() => {
    if (autoStart) void enableCamera()
    return () => stopCamera()
  }, [autoStart, enableCamera, stopCamera])

  useEffect(() => {
    if (!previewVideo) return
    let frame = 0
    let alive = true
    let lastInfer = 0
    const tick = (now: number) => {
      if (!alive) return
      if (
        now - lastInfer >= 45 &&
        trackerRef.current &&
        cameraRef.current
      ) {
        lastInfer = now
        const motion = trackerRef.current.update(cameraRef.current.video, now)
        setTracking(motion.tracking)
        setOverlayJoints(trackerRef.current.getOverlayJoints())
        onFrameRef.current?.(motion)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [previewVideo])

  return {
    profile,
    inputMode,
    tracking,
    cameraError,
    cameraBusy,
    previewVideo,
    overlayJoints,
    enableCamera,
    useKeyboard,
    stopCamera,
  }
}
