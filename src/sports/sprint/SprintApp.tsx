import { useEffect, useRef, useState } from 'react'
import { connectCamera, type CameraHandle } from '../../motion/camera'
import { createCalibration } from '../../motion/calibration'
import { DEMO_CALIBRATION } from '../../motion/demoProfile'
import {
  createPoseTracker,
  type OverlayJoint,
  type PoseTracker,
} from '../../motion/poseTracker'
import type { Calibration } from '../../motion/types'
import { FINISH_M } from './constants'
import { createStrideRecognizer, type StrideRecognizer } from './motion'
import { createSprintRace, type SprintSnapshot } from './race'
import { SprintScene } from './SprintScene'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'

type Phase = 'ready' | 'countdown' | 'racing' | 'finish'
type InputMode = 'camera' | 'keyboard'
type TrackingState = 'off' | 'acquiring' | 'ready' | 'lost'

const emptySnapshot = (): SprintSnapshot => ({
  running: false,
  elapsedMs: 0,
  place: null,
  playerFinished: false,
  allFinished: false,
  runners: [
    { id: 'player', distance: 0, speed: 0, finishTimeMs: null },
    { id: 'rivalA', distance: 0, speed: 0, finishTimeMs: null },
    { id: 'rivalB', distance: 0, speed: 0, finishTimeMs: null },
  ],
})

function formatTime(ms: number): string {
  return (ms / 1000).toFixed(2)
}

function placeLabel(place: number | null): string {
  if (place === 1) return '1st'
  if (place === 2) return '2nd'
  if (place === 3) return '3rd'
  return '—'
}

type SprintAppProps = {
  onBack?: () => void
}

export function SprintApp({ onBack }: SprintAppProps = {}) {
  const race = useRef(createSprintRace())
  const recognizer = useRef<StrideRecognizer>(
    createStrideRecognizer(DEMO_CALIBRATION),
  )
  const calibration = useRef<Calibration>(DEMO_CALIBRATION)
  const cameraRef = useRef<CameraHandle | null>(null)
  const trackerRef = useRef<PoseTracker | null>(null)

  const [phase, setPhase] = useState<Phase>('ready')
  const [countdown, setCountdown] = useState(3)
  const [snapshot, setSnapshot] = useState<SprintSnapshot>(emptySnapshot)
  const [hint, setHint] = useState(
    'Pump your arms in front of the webcam — or use A / D.',
  )
  const [inputMode, setInputMode] = useState<InputMode>('camera')
  const [tracking, setTracking] = useState<TrackingState>('off')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameraBusy, setCameraBusy] = useState(false)
  const [previewVideo, setPreviewVideo] = useState<HTMLVideoElement | null>(
    null,
  )
  const [overlayJoints, setOverlayJoints] = useState<OverlayJoint[]>([])
  const [strideFlash, setStrideFlash] = useState<'left' | 'right' | null>(null)

  useEffect(() => {
    return () => {
      trackerRef.current?.close()
      cameraRef.current?.stop()
    }
  }, [])

  // Auto-start webcam so the first play is motion-first.
  useEffect(() => {
    void enableCamera()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (phase !== 'countdown') return
    setCountdown(3)
    const ticks = [3, 2, 1]
    let index = 0
    const id = window.setInterval(() => {
      index += 1
      if (index >= ticks.length) {
        window.clearInterval(id)
        recognizer.current.reset()
        race.current.reset()
        race.current.start()
        setPhase('racing')
        setHint(
          inputMode === 'camera'
            ? 'Pump left, then right — like running in place!'
            : 'Alternate A and D. Keep a steady cadence.',
        )
        return
      }
      setCountdown(ticks[index]!)
    }, 700)
    return () => window.clearInterval(id)
  }, [phase, inputMode])

  // Keep skeleton overlay live whenever the camera is on.
  useEffect(() => {
    if (!previewVideo || !trackerRef.current) return
    let frame = 0
    let alive = true
    let lastInfer = 0
    const tick = (now: number) => {
      if (!alive) return
      if (now - lastInfer >= 45 && trackerRef.current && cameraRef.current) {
        lastInfer = now
        const motion = trackerRef.current.update(cameraRef.current.video, now)
        setTracking(motion.tracking)
        setOverlayJoints(trackerRef.current.getOverlayJoints())
        if (phase === 'racing') {
          const stride = recognizer.current.update(motion)
          if (stride) {
            race.current.acceptStride(stride)
            setStrideFlash(stride.side)
          }
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [previewVideo, phase])

  useEffect(() => {
    if (phase !== 'racing') return

    let frame = 0
    let last = performance.now()
    let alive = true
    const stepMs = 1000 / 60

    const tick = (now: number) => {
      if (!alive) return
      const steps = Math.min(30, Math.floor((now - last) / stepMs))
      for (let i = 0; i < steps; i += 1) race.current.step()
      if (steps > 0) last += steps * stepMs

      const next = race.current.snapshot()
      setSnapshot(next)
      if (next.playerFinished) {
        setPhase('finish')
        setHint(`${FINISH_M} m complete! Play again when you are ready.`)
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [phase])

  useEffect(() => {
    if (!strideFlash) return
    const id = window.setTimeout(() => setStrideFlash(null), 220)
    return () => window.clearTimeout(id)
  }, [strideFlash])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (phase !== 'racing') return
      const key = event.key.toLowerCase()
      if (key !== 'a' && key !== 'd') return
      const stride = recognizer.current.keyStride(
        key === 'a' ? 'left' : 'right',
        performance.now(),
        event.repeat,
      )
      if (stride) {
        race.current.acceptStride(stride)
        setStrideFlash(stride.side)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [phase])

  async function enableCamera() {
    setCameraBusy(true)
    setCameraError(null)
    try {
      trackerRef.current?.close()
      cameraRef.current?.stop()
      trackerRef.current = null
      cameraRef.current = null
      setPreviewVideo(null)
      setOverlayJoints([])

      const camera = await connectCamera()
      const bootstrap = createCalibration()
      const tracker = await createPoseTracker(bootstrap, { mirrored: true })

      let width: number | null = null
      for (let i = 0; i < 18; i += 1) {
        width = tracker.measureShoulderWidth(
          camera.video,
          performance.now() + i,
        )
        if (width) break
        await new Promise((resolve) => setTimeout(resolve, 40))
      }
      const profile = createCalibration({ shoulderWidth: width ?? undefined })
      calibration.current = profile
      recognizer.current = createStrideRecognizer(profile)

      cameraRef.current = camera
      trackerRef.current = tracker
      setPreviewVideo(camera.video)
      setInputMode('camera')
      setTracking('acquiring')
      setHint('Center your torso in the yellow guide, then pump both arms.')
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not open the camera.'
      setCameraError(message)
      setInputMode('keyboard')
      setTracking('off')
      setHint('Camera blocked — use A / D, or allow the camera and try again.')
    } finally {
      setCameraBusy(false)
    }
  }

  const useKeyboard = () => {
    trackerRef.current?.close()
    cameraRef.current?.stop()
    trackerRef.current = null
    cameraRef.current = null
    setPreviewVideo(null)
    setOverlayJoints([])
    calibration.current = DEMO_CALIBRATION
    recognizer.current = createStrideRecognizer(DEMO_CALIBRATION)
    setInputMode('keyboard')
    setTracking('off')
    setCameraError(null)
    setHint('Keyboard mode — alternate A and D like running arms.')
  }

  const beginRace = () => {
    if (inputMode === 'camera' && !cameraRef.current) {
      setCameraError('Turn on the camera first, or switch to keyboard.')
      return
    }
    recognizer.current.reset()
    race.current.reset()
    setSnapshot(emptySnapshot())
    setPhase('countdown')
    setHint('Get set…')
  }

  const onPlayAgain = () => {
    recognizer.current.reset()
    race.current.reset()
    setSnapshot(emptySnapshot())
    setPhase('ready')
    setHint(
      inputMode === 'camera'
        ? 'Center yourself, then pump left and right arms.'
        : 'Alternate A and D. Keep a steady cadence.',
    )
  }

  const player = snapshot.runners.find((runner) => runner.id === 'player')!
  const progress = Math.min(100, (player.distance / FINISH_M) * 100)

  return (
    <div className="wii-shell">
      <div className="wii-stage">
        <div className="sprint-canvas" aria-hidden="true">
          <SprintScene snapshot={snapshot} />
        </div>

        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Sprint</h1>
            <p className="wii-tagline">{FINISH_M} m · Pump hard, go fast.</p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
          </header>

          {phase === 'countdown' && (
            <div className="wii-countdown" aria-live="assertive">
              {countdown}
            </div>
          )}

          {(phase === 'racing' || phase === 'finish') && (
            <>
              <div className="wii-stats">
                <div className="wii-bubble">
                  <span>Place</span>
                  <strong>{placeLabel(snapshot.place)}</strong>
                </div>
                <div className="wii-bubble">
                  <span>Time</span>
                  <strong>
                    {formatTime(player.finishTimeMs ?? snapshot.elapsedMs)}s
                  </strong>
                </div>
                <div className="wii-bubble">
                  <span>Speed</span>
                  <strong>{player.speed.toFixed(1)} m/s</strong>
                </div>
              </div>
              <div className="wii-progress" aria-label="Race progress">
                <div className="wii-progress-track">
                  <div
                    className="wii-progress-fill"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <strong>
                  {player.distance.toFixed(1)} / {FINISH_M} m
                </strong>
              </div>
            </>
          )}

          {strideFlash && (
            <div className={`wii-stride wii-stride--${strideFlash}`}>
              {strideFlash === 'left' ? 'L' : 'R'}
            </div>
          )}

          <div className="wii-dock">
            <WebcamPreview
              video={previewVideo}
              tracking={tracking}
              joints={overlayJoints}
              lastStride={strideFlash}
            />

            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    Dash a full <strong>{FINISH_M} m</strong>. Pump hard — speed jumps with
                    your cadence. Stand in the guide oval; green wrist dots mean
                    the camera sees you.
                  </p>
                  <div className="wii-actions">
                    <button
                      type="button"
                      className="wii-btn wii-btn-primary"
                      onClick={() => void enableCamera()}
                      disabled={cameraBusy}
                    >
                      {cameraBusy
                        ? 'Starting camera…'
                        : previewVideo
                          ? 'Recalibrate camera'
                          : 'Use webcam'}
                    </button>
                    <button
                      type="button"
                      className="wii-btn wii-btn-ghost"
                      onClick={useKeyboard}
                    >
                      Play with keyboard
                    </button>
                    <button
                      type="button"
                      className="wii-btn wii-btn-go"
                      onClick={beginRace}
                    >
                      Ready!
                    </button>
                  </div>
                  <p className="wii-mode">
                    Mode:{' '}
                    <strong>
                      {inputMode === 'camera' ? 'Webcam motion' : 'Keyboard A/D'}
                    </strong>
                    {tracking !== 'off' ? ` · ${tracking}` : ''}
                  </p>
                  {cameraError && <p className="wii-error">{cameraError}</p>}
                </>
              )}

              {phase === 'countdown' && <p>{hint}</p>}

              {phase === 'racing' && <p>{hint}</p>}

              {phase === 'finish' && (
                <>
                  <p>
                    {FINISH_M} m in{' '}
                    <strong>
                      {formatTime(player.finishTimeMs ?? snapshot.elapsedMs)}s
                    </strong>{' '}
                    — {placeLabel(snapshot.place)} place!
                  </p>
                  <button
                    type="button"
                    className="wii-btn wii-btn-go"
                    onClick={onPlayAgain}
                  >
                    Play Again
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
