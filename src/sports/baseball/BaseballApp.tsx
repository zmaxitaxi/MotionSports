import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import { playCue, unlockAudio } from '../../shared/audio'
import type { MiiCharacter } from '../../shared/characters'
import { loadCharacter } from '../../shared/characters'
import { RoleBanner } from '../../shared/RoleBanner'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { createBaseballMatch, type BaseballSnapshot } from './match'
import { BaseballScene } from './BaseballScene'

type Props = { onBack?: () => void; character?: MiiCharacter }

type Sample = { t: number; x: number; y: number }

/**
 * Webcam baseball swing detector.
 * Uses both instantaneous velocity and short-window wrist travel — MediaPipe
 * samples are sparse, so velocity-only checks miss a lot of real swings.
 */
function createSwingDetector() {
  const history: Sample[] = []
  const WINDOW_MS = 320
  let lastSampleT = -1

  function observe(frame: MotionFrame) {
    // Only record when MediaPipe actually produced a new sample.
    if (frame.tMs === lastSampleT) return
    lastSampleT = frame.tMs
    const rw = frame.joints.rightWrist
    const lw = frame.joints.leftWrist
    const pick =
      rw && lw
        ? Math.hypot(rw.velocity.x, rw.velocity.y) >=
          Math.hypot(lw.velocity.x, lw.velocity.y)
          ? rw
          : lw
        : rw || lw
    if (!pick || pick.confidence < 0.12) return
    history.push({ t: frame.tMs, x: pick.position.x, y: pick.position.y })
    while (history.length > 0 && frame.tMs - history[0]!.t > WINDOW_MS) {
      history.shift()
    }
  }

  function detect(frame: MotionFrame): number | null {
    observe(frame)

    let bestVel = 0
    const joints = [
      frame.joints.rightWrist,
      frame.joints.leftWrist,
      frame.joints.rightElbow,
      frame.joints.leftElbow,
    ]
    for (const joint of joints) {
      if (!joint || joint.confidence < 0.12) continue
      const speed = Math.hypot(joint.velocity.x, joint.velocity.y)
      const horiz = Math.abs(joint.velocity.x)
      const score = Math.max(speed, horiz * 1.3)
      if (score > bestVel) bestVel = score
    }

    let travel = 0
    if (history.length >= 2) {
      let minX = history[0]!.x
      let maxX = history[0]!.x
      let minY = history[0]!.y
      let maxY = history[0]!.y
      for (const sample of history) {
        minX = Math.min(minX, sample.x)
        maxX = Math.max(maxX, sample.x)
        minY = Math.min(minY, sample.y)
        maxY = Math.max(maxY, sample.y)
      }
      travel = Math.max(maxX - minX, maxY - minY)
    }

    // Loose thresholds for sparse webcam samples.
    if (bestVel < 0.28 && travel < 0.055) return null
    return Math.min(1.2, 0.55 + bestVel * 0.45 + travel * 2.5)
  }

  function reset() {
    history.length = 0
    lastSampleT = -1
  }

  return { detect, reset }
}

export function BaseballApp({ onBack, character }: Props) {
  const athlete = character ?? loadCharacter()
  const match = useRef(createBaseballMatch())
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<BaseballSnapshot>(match.current.snapshot())
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const lastSwing = useRef(0)
  const lastPhase = useRef<string>('wait')
  const lastContacted = useRef(false)
  const latestFrame = useRef<MotionFrame | null>(null)
  const swingDetector = useRef(createSwingDetector())
  const [motionHint, setMotionHint] = useState('Show your arms in frame')

  const trySwing = (power: number) => {
    if (phaseRef.current !== 'play') return false
    if (performance.now() - lastSwing.current < 320) return false
    const ok = match.current.swingBat(power)
    if (ok) {
      lastSwing.current = performance.now()
      playCue('whoosh')
      setSnap(match.current.snapshot())
      setMotionHint('Swing!')
    }
    return ok
  }

  const session = useMotionSession({
    autoStart: true,
    onFrame: (frame) => {
      latestFrame.current = frame
      // Keep detector warm even on the ready screen.
      swingDetector.current.detect(frame)
    },
  })

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (phaseRef.current !== 'play') return
      if (event.repeat) return
      const swingKey =
        event.code === 'Space' ||
        event.key === ' ' ||
        event.key.toLowerCase() === 'k' ||
        event.key.toLowerCase() === 'j'
      if (!swingKey) return
      event.preventDefault()
      trySwing(1)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])

  useEffect(() => {
    if (phase !== 'play') return
    let frame = 0
    let last = performance.now()
    let alive = true
    const tick = (now: number) => {
      if (!alive) return

      // Poll latest webcam pose every game tick (not only on sparse inference).
      if (session.inputMode === 'camera' && latestFrame.current) {
        const power = swingDetector.current.detect(latestFrame.current)
        if (power) {
          trySwing(power)
        } else {
          const wrist =
            latestFrame.current.joints.rightWrist ||
            latestFrame.current.joints.leftWrist
          if (wrist && wrist.confidence > 0.15) {
            setMotionHint('Arms tracked — whip across to swing')
          } else {
            setMotionHint('Step back — keep both arms visible')
          }
        }
      }

      const steps = Math.min(30, Math.floor((now - last) / (1000 / 60)))
      for (let i = 0; i < steps; i += 1) match.current.step()
      if (steps > 0) last += steps * (1000 / 60)
      const next = match.current.snapshot()
      if (next.contacted && !lastContacted.current) {
        playCue(next.quality === 'foul' ? 'villager' : 'bat')
      }
      lastContacted.current = next.contacted
      if (next.phase === 'celebrate' && lastPhase.current !== 'celebrate') {
        playCue('homeRun')
      }
      if (
        next.quality === 'miss' &&
        lastPhase.current !== next.phase &&
        next.phase === 'flight'
      ) {
        playCue('villager')
      }
      lastPhase.current = next.phase
      if (next.phase === 'wait') {
        lastContacted.current = false
      }
      setSnap(next)
      if (next.over) {
        setPhase('finish')
        playCue(next.homeRuns > 0 ? 'win' : 'finish')
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [phase, session.inputMode])

  const start = async () => {
    await unlockAudio()
    swingDetector.current.reset()
    match.current.reset()
    setSnap(match.current.snapshot())
    setPhase('play')
    playCue('go')
  }

  const contactHint =
    snap.phase === 'pitch' || snap.phase === 'swinging'
      ? `Ball ${Math.round(Math.min(1, snap.ballT) * 100)}% in · swing ${Math.round(snap.swingProgress * 100)}%`
      : snap.phase === 'flight' && snap.contacted
        ? 'Tracking the ball…'
        : snap.phase === 'celebrate'
          ? 'Outta here!'
          : snap.phase === 'wait'
            ? 'Get ready — whip your arms or press Space'
            : snap.message

  return (
    <div className="wii-shell">
      <div className="wii-stage">
        <div className="sprint-canvas" aria-hidden="true">
          <BaseballScene snapshot={snap} character={athlete} />
        </div>
        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Baseball</h1>
            <p className="wii-tagline">Timing swing · perfect is a home run</p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
          </header>

          {phase === 'play' && snap.phase === 'celebrate' && (
            <RoleBanner
              title="HOME RUN!"
              detail="Tracked it all the way out of the park"
              tone="bat"
            />
          )}
          {phase === 'play' && snap.phase !== 'celebrate' && (
            <RoleBanner
              title="RIGHT-HANDED BATTER"
              detail="Big arm whip across your body — Space works too"
              tone="bat"
            />
          )}

          {(phase === 'play' || phase === 'finish') && (
            <div className="wii-stats">
              <div className="wii-bubble">
                <span>Score</span>
                <strong>{snap.score}</strong>
              </div>
              <div className="wii-bubble">
                <span>HR</span>
                <strong>{snap.homeRuns}</strong>
              </div>
              <div className="wii-bubble">
                <span>Pitches</span>
                <strong>{snap.pitchesLeft}</strong>
              </div>
            </div>
          )}

          <div className="wii-dock">
            <WebcamPreview
              video={session.previewVideo}
              tracking={session.tracking}
              joints={session.overlayJoints}
              tip={
                session.inputMode === 'keyboard'
                  ? 'Space or K to swing'
                  : motionHint
              }
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    You are the <strong>right-handed batter</strong>. When the
                    pitch comes in, make a <strong>big side-to-side arm whip</strong>{' '}
                    (or press Space / K). Webcam needs your arms clearly in
                    frame.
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
                <>
                  <p>{snap.message}</p>
                  <p className="wii-meta">{contactHint}</p>
                  {session.inputMode === 'camera' && (
                    <p className="wii-meta">{motionHint}</p>
                  )}
                  <button
                    type="button"
                    className="wii-btn wii-btn-primary"
                    onClick={() => trySwing(1)}
                  >
                    Swing!
                  </button>
                </>
              )}
              {phase === 'finish' && (
                <>
                  <p>
                    {snap.message} Final score {snap.score}.
                  </p>
                  <button
                    type="button"
                    className="wii-btn wii-btn-go"
                    onClick={() => {
                      setPhase('ready')
                      match.current.reset()
                      setSnap(match.current.snapshot())
                    }}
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
