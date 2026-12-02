import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import { playCue, unlockAudio } from '../../shared/audio'
import { RoleBanner } from '../../shared/RoleBanner'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { AdventureScene } from './AdventureScene'
import {
  createAdventureRun,
  type AdventureSnapshot,
  type Lane,
} from './run'

type Props = { onBack?: () => void }

function shoulderMidY(frame: MotionFrame): number | null {
  const ls = frame.joints.leftShoulder
  const rs = frame.joints.rightShoulder
  if (!ls || !rs || ls.confidence < 0.3 || rs.confidence < 0.3) return null
  return (ls.position.y + rs.position.y) / 2
}

function hipMidY(frame: MotionFrame): number | null {
  const lh = frame.joints.leftHip
  const rh = frame.joints.rightHip
  if (!lh || !rh || lh.confidence < 0.25 || rh.confidence < 0.25) return null
  return (lh.position.y + rh.position.y) / 2
}

function poseLane(frame: MotionFrame): Lane | null {
  const ls = frame.joints.leftShoulder
  const rs = frame.joints.rightShoulder
  if (!ls || !rs || ls.confidence < 0.3 || rs.confidence < 0.3) return null
  const mid = (ls.position.x + rs.position.x) / 2
  if (mid < 0.42) return -1
  if (mid > 0.58) return 1
  return 0
}

/** Full-body jump: hips/shoulders rise quickly, or both wrists shoot up. */
function poseJump(frame: MotionFrame, baselineY: number | null): boolean {
  const hips = hipMidY(frame)
  const shoulders = shoulderMidY(frame)
  const bodyY = hips ?? shoulders
  if (bodyY != null && baselineY != null) {
    const lh = frame.joints.leftHip
    const rh = frame.joints.rightHip
    const rising =
      (lh && -lh.velocity.y > 0.55) ||
      (rh && -rh.velocity.y > 0.55) ||
      (frame.joints.leftShoulder && -frame.joints.leftShoulder.velocity.y > 0.7) ||
      (frame.joints.rightShoulder &&
        -frame.joints.rightShoulder.velocity.y > 0.7)
    if (rising && bodyY < baselineY - 0.05) return true
  }
  const lw = frame.joints.leftWrist
  const rw = frame.joints.rightWrist
  if (!lw || !rw) return false
  const bothHigh = lw.position.y < 0.38 && rw.position.y < 0.38
  const rising = -lw.velocity.y > 0.9 || -rw.velocity.y > 0.9
  return bothHigh && rising
}

function poseCrouch(frame: MotionFrame, baselineY: number | null): boolean {
  const bodyY = hipMidY(frame) ?? shoulderMidY(frame)
  if (bodyY == null || baselineY == null) {
    const lw = frame.joints.leftWrist
    const rw = frame.joints.rightWrist
    if (!lw || !rw) return false
    return lw.position.y > 0.72 && rw.position.y > 0.72
  }
  return bodyY > baselineY + 0.07
}

export function AdventureApp({ onBack }: Props) {
  const run = useRef(createAdventureRun())
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<AdventureSnapshot>(run.current.snapshot())
  const lastJump = useRef(0)
  const baselineY = useRef<number | null>(null)
  const baselineSamples = useRef<number[]>([])

  const session = useMotionSession({
    autoStart: true,
    onFrame: (frame) => {
      if (phase !== 'play') return
      const body = hipMidY(frame) ?? shoulderMidY(frame)
      if (body != null && baselineSamples.current.length < 18) {
        baselineSamples.current.push(body)
        if (baselineSamples.current.length === 18) {
          baselineY.current =
            baselineSamples.current.reduce((a, b) => a + b, 0) / 18
        }
      }
      const lane = poseLane(frame)
      if (lane !== null) run.current.setLane(lane)
      const crouch = poseCrouch(frame, baselineY.current)
      run.current.setCrouch(crouch)
      if (
        !crouch &&
        poseJump(frame, baselineY.current) &&
        performance.now() - lastJump.current > 450
      ) {
        lastJump.current = performance.now()
        if (run.current.jump()) playCue('stride')
      }
    },
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (phase !== 'play') return
      if (event.key === 'a' || event.key === 'ArrowLeft') run.current.setLane(-1)
      if (event.key === 'd' || event.key === 'ArrowRight') run.current.setLane(1)
      if (event.key === 's' || event.key === 'ArrowDown') {
        run.current.setLane(0)
        run.current.setCrouch(true)
      }
      if (event.key === 'w' || event.key === 'ArrowUp') {
        run.current.setCrouch(false)
      }
      if (event.code === 'Space') {
        event.preventDefault()
        run.current.setCrouch(false)
        if (run.current.jump()) playCue('stride')
      }
    }
    const onUp = (event: KeyboardEvent) => {
      if (event.key === 's' || event.key === 'ArrowDown') {
        run.current.setCrouch(false)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onUp)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onUp)
    }
  }, [phase])

  useEffect(() => {
    if (phase !== 'play') return
    let frame = 0
    let last = performance.now()
    let alive = true
    const tick = (now: number) => {
      if (!alive) return
      const steps = Math.min(30, Math.floor((now - last) / (1000 / 60)))
      for (let i = 0; i < steps; i += 1) run.current.step()
      if (steps > 0) last += steps * (1000 / 60)
      const next = run.current.snapshot()
      setSnap(next)
      if (next.over) {
        setPhase('finish')
        playCue('finish')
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

  const start = async () => {
    await unlockAudio()
    baselineSamples.current = []
    baselineY.current = null
    run.current.reset()
    setSnap(run.current.snapshot())
    setPhase('play')
    playCue('go')
  }

  return (
    <div className="wii-shell">
      <div className="wii-stage">
        <div className="sprint-canvas" aria-hidden="true">
          <AdventureScene snapshot={snap} />
        </div>
        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Adventure</h1>
            <p className="wii-tagline">Full-body jump · lean · duck</p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
          </header>
          {phase === 'play' && (
            <RoleBanner
              title="THE RUNNER"
              detail="Jump, lean lanes, duck barriers"
              tone="kick"
            />
          )}
          {(phase === 'play' || phase === 'finish') && (
            <div className="wii-stats">
              <div className="wii-bubble">
                <span>Score</span>
                <strong>{snap.score} m</strong>
              </div>
              <div className="wii-bubble">
                <span>Lives</span>
                <strong>{snap.lives}</strong>
              </div>
              <div className="wii-bubble">
                <span>Speed</span>
                <strong>{snap.speed.toFixed(1)}</strong>
              </div>
            </div>
          )}
          <div className="wii-dock">
            <WebcamPreview
              video={session.previewVideo}
              tracking={session.tracking}
              joints={session.overlayJoints}
              tip="Jump with your body"
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    Use your whole body: <strong>lean</strong> to change lanes,{' '}
                    <strong>jump</strong> (hips/shoulders up) over rocks, and{' '}
                    <strong>duck</strong> under barriers. Keyboard: A/D lanes,
                    Space jump, S duck.
                  </p>
                  <div className="wii-actions">
                    <button
                      type="button"
                      className="wii-btn wii-btn-primary"
                      onClick={() => void session.enableCamera()}
                      disabled={session.cameraBusy}
                    >
                      {session.cameraBusy ? 'Starting…' : 'Use webcam'}
                    </button>
                    <button
                      type="button"
                      className="wii-btn wii-btn-ghost"
                      onClick={session.useKeyboard}
                    >
                      Keyboard
                    </button>
                    <button
                      type="button"
                      className="wii-btn wii-btn-go"
                      onClick={() => void start()}
                    >
                      Ready!
                    </button>
                  </div>
                  {session.cameraError && (
                    <p className="wii-error">{session.cameraError}</p>
                  )}
                </>
              )}
              {phase === 'play' && (
                <p>
                  {snap.jumping
                    ? 'Airborne!'
                    : snap.crouching
                      ? 'Ducking…'
                      : 'Lean · jump · duck — keep moving!'}
                </p>
              )}
              {phase === 'finish' && (
                <>
                  <p>
                    Run over — {snap.score} m. Jump higher next time!
                  </p>
                  <button
                    type="button"
                    className="wii-btn wii-btn-go"
                    onClick={() => void start()}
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
