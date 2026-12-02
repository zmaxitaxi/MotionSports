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

/** Right-handed swing: prefer the right wrist whipping across. */
function poseSwing(frame: MotionFrame): number | null {
  const wrists = [
    { joint: frame.joints.rightWrist, weight: 1.25 },
    { joint: frame.joints.leftWrist, weight: 0.85 },
  ]
  let best = 0
  for (const entry of wrists) {
    const wrist = entry.joint
    if (!wrist || wrist.confidence < 0.18) continue
    const horiz = Math.abs(wrist.velocity.x)
    const vert = Math.abs(wrist.velocity.y)
    const speed = Math.hypot(wrist.velocity.x, wrist.velocity.y)
    const score = Math.max(speed, horiz * 1.2, vert * 0.85) * entry.weight
    if (score > best) best = score
  }
  if (best < 0.55) return null
  return Math.min(1.2, 0.5 + best * 0.35)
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

  const trySwing = (power: number) => {
    if (phaseRef.current !== 'play') return false
    if (performance.now() - lastSwing.current < 280) return false
    const ok = match.current.swingBat(power)
    if (ok) {
      lastSwing.current = performance.now()
      playCue('whoosh')
      setSnap(match.current.snapshot())
    }
    return ok
  }

  const session = useMotionSession({
    autoStart: true,
    onFrame: (frame) => {
      if (phaseRef.current !== 'play') return
      const power = poseSwing(frame)
      if (power) trySwing(power)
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
      if (next.quality === 'miss' && lastPhase.current !== next.phase && next.phase === 'flight') {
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
  }, [phase])

  const start = async () => {
    await unlockAudio()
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
            ? 'Get ready — you can preload a swing'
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
              detail="Swing through the ball — misses sail past, hits get chased"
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
                  : 'Whip arms across · or Space'
              }
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    You are always the <strong>batter</strong>. When the pitch
                    comes in, whip your arms (or hit <strong>Space</strong> /{' '}
                    <strong>K</strong>). Better timing = farther hit. Perfect =
                    home run.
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
