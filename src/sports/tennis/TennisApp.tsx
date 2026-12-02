import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import { playCue, unlockAudio } from '../../shared/audio'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { createTennisMatch, type TennisSnapshot } from './match'
import { TennisScene } from './TennisScene'

type Props = { onBack?: () => void }

function poseToCourtX(frame: MotionFrame): number | null {
  const ls = frame.joints.leftShoulder
  const rs = frame.joints.rightShoulder
  if (!ls || !rs || ls.confidence < 0.3 || rs.confidence < 0.3) return null
  const mid = (ls.position.x + rs.position.x) / 2
  return (mid - 0.5) * 2
}

function poseSwing(frame: MotionFrame): boolean {
  const right = frame.joints.rightWrist
  const left = frame.joints.leftWrist
  const wrist = right?.confidence && right.confidence > 0.35 ? right : left
  if (!wrist) return false
  return Math.abs(wrist.velocity.x) > 1.1 || Math.abs(wrist.velocity.y) > 1.1
}

export function TennisApp({ onBack }: Props) {
  const match = useRef(createTennisMatch())
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<TennisSnapshot>(match.current.snapshot())
  const keys = useRef({ left: false, right: false })
  const lastSwing = useRef(0)

  const session = useMotionSession({
    autoStart: true,
    onFrame: (frame) => {
      if (phase !== 'play') return
      const x = poseToCourtX(frame)
      if (x !== null) match.current.setPlayerX(x)
      if (poseSwing(frame) && performance.now() - lastSwing.current > 280) {
        lastSwing.current = performance.now()
        if (match.current.swing(1)) playCue('stride')
      }
    },
  })

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === 'a' || event.key === 'ArrowLeft') keys.current.left = true
      if (event.key === 'd' || event.key === 'ArrowRight') keys.current.right = true
      if (event.code === 'Space' && phase === 'play') {
        event.preventDefault()
        if (match.current.swing(1)) playCue('stride')
      }
    }
    const up = (event: KeyboardEvent) => {
      if (event.key === 'a' || event.key === 'ArrowLeft') keys.current.left = false
      if (event.key === 'd' || event.key === 'ArrowRight') keys.current.right = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [phase])

  useEffect(() => {
    if (phase !== 'play') return
    let frame = 0
    let last = performance.now()
    let alive = true
    let x = 0
    const tick = (now: number) => {
      if (!alive) return
      const steps = Math.min(30, Math.floor((now - last) / (1000 / 60)))
      for (let i = 0; i < steps; i += 1) {
        if (session.inputMode === 'keyboard') {
          if (keys.current.left) x = Math.max(-1, x - 0.05)
          if (keys.current.right) x = Math.min(1, x + 0.05)
          match.current.setPlayerX(x)
        }
        match.current.step()
      }
      if (steps > 0) last += steps * (1000 / 60)
      const next = match.current.snapshot()
      setSnap(next)
      if (next.over) {
        setPhase('finish')
        playCue(next.winner === 'player' ? 'win' : 'finish')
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
    match.current.reset()
    setSnap(match.current.snapshot())
    setPhase('play')
    playCue('go')
  }

  return (
    <div className="wii-shell">
      <div className="wii-stage">
        <div className="sprint-canvas" aria-hidden="true">
          <TennisScene snapshot={snap} />
        </div>
        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Tennis</h1>
            <p className="wii-tagline">Wii-style court · lean + swing</p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
          </header>
          {(phase === 'play' || phase === 'finish') && (
            <div className="wii-stats">
              <div className="wii-bubble">
                <span>You</span>
                <strong>{snap.score.player}</strong>
              </div>
              <div className="wii-bubble">
                <span>Rival</span>
                <strong>{snap.score.rival}</strong>
              </div>
            </div>
          )}
          <div className="wii-dock">
            <WebcamPreview
              video={session.previewVideo}
              tracking={session.tracking}
              joints={session.overlayJoints}
              tip="Lean + swing arm"
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    Step onto a grass court. Lean left/right to move your Mii,
                    then swing your arm (or press Space) to return the yellow
                    ball — first to 4.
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
              {phase === 'play' && <p>{snap.message}</p>}
              {phase === 'finish' && (
                <>
                  <p>
                    {snap.winner === 'player' ? 'Set won!' : 'Rival takes the set.'}{' '}
                    {snap.score.player}-{snap.score.rival}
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
