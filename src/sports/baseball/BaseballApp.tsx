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

function poseSwing(frame: MotionFrame): number | null {
  const rw = frame.joints.rightWrist
  const lw = frame.joints.leftWrist
  const wrist = rw && rw.confidence > 0.25 ? rw : lw
  if (!wrist || wrist.confidence < 0.25) return null
  const speed = Math.hypot(wrist.velocity.x, wrist.velocity.y)
  if (speed < 1.15) return null
  return Math.min(1.2, 0.55 + speed * 0.25)
}

export function BaseballApp({ onBack, character }: Props) {
  const athlete = character ?? loadCharacter()
  const match = useRef(createBaseballMatch())
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<BaseballSnapshot>(match.current.snapshot())
  const lastSwing = useRef(0)
  const lastQuality = useRef<string | null>(null)

  const session = useMotionSession({
    autoStart: true,
    onFrame: (frame) => {
      if (phase !== 'play') return
      const power = poseSwing(frame)
      if (power && performance.now() - lastSwing.current > 450) {
        lastSwing.current = performance.now()
        if (match.current.swingBat(power)) playCue('whoosh')
      }
    },
  })

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || phase !== 'play') return
      event.preventDefault()
      if (match.current.swingBat(1)) playCue('whoosh')
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [phase])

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
      if (next.quality && next.quality !== lastQuality.current) {
        lastQuality.current = next.quality
        if (next.quality === 'perfect') playCue('homeRun')
        else if (next.quality === 'miss' || next.quality === 'foul') playCue('whoosh')
        else playCue('bat')
      }
      if (next.phase === 'wait' || next.phase === 'pitch') lastQuality.current = null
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

          {phase === 'play' && (
            <RoleBanner
              title="THE BATTER"
              detail="Swing when the ball reaches the plate"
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
              tip="Swing your arms · Space"
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    You are always the <strong>batter</strong>. Watch the pitch,
                    then swing (webcam arm whip or Space). Better timing sends
                    the ball farther — perfect timing is a home run.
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
                </>
              )}
              {phase === 'play' && <p>{snap.message}</p>}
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
