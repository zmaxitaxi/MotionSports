import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import { playCue, unlockAudio } from '../../shared/audio'
import type { MiiCharacter } from '../../shared/characters'
import { loadCharacter } from '../../shared/characters'
import { YouLoseBanner } from '../../shared/YouLoseBanner'
import { RoleBanner } from '../../shared/RoleBanner'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { createBowlingMatch, type BowlingSnapshot } from './match'
import { BowlingScene } from './BowlingScene'

type Props = {
  onBack?: () => void
  character?: MiiCharacter
  onFinished?: (score: number) => void
}

function leanX(frame: MotionFrame): number | null {
  const ls = frame.joints.leftShoulder
  const rs = frame.joints.rightShoulder
  if (!ls || !rs || ls.confidence < 0.25 || rs.confidence < 0.25) return null
  return Math.max(-1, Math.min(1, ((ls.position.x + rs.position.x) / 2 - 0.5) * 3.2))
}

function poseSwing(frame: MotionFrame): 'back' | 'forward' | null {
  const rw = frame.joints.rightWrist
  const lw = frame.joints.leftWrist
  const wrist = rw && rw.confidence > 0.25 ? rw : lw
  if (!wrist || wrist.confidence < 0.25) return null
  if (wrist.velocity.y > 0.85) return 'back'
  if (-wrist.velocity.y > 1.05 || Math.abs(wrist.velocity.x) > 1.2) return 'forward'
  return null
}

export function BowlingApp({ onBack, character, onFinished }: Props) {
  const athlete = character ?? loadCharacter()
  const match = useRef(createBowlingMatch())
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<BowlingSnapshot>(match.current.snapshot())
  const keys = useRef({ left: false, right: false })
  const lastMsg = useRef('')
  const charged = useRef(false)
  const recorded = useRef(false)

  const session = useMotionSession({
    autoStart: true,
    onFrame: (frame) => {
      if (phase !== 'play') return
      const aim = leanX(frame)
      if (aim != null) match.current.setAim(aim)
      const swing = poseSwing(frame)
      if (swing === 'back') {
        if (match.current.beginCharge()) {
          charged.current = true
          playCue('whoosh')
        }
      }
      if (swing === 'forward' && charged.current) {
        charged.current = false
        if (match.current.release()) playCue('bowlRoll')
      }
    },
  })

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === 'a' || event.key === 'ArrowLeft') keys.current.left = true
      if (event.key === 'd' || event.key === 'ArrowRight') keys.current.right = true
      if (event.code === 'Space' && phase === 'play') {
        event.preventDefault()
        const s = match.current.snapshot()
        if (s.phase === 'aim') {
          match.current.beginCharge()
          playCue('whoosh')
        } else if (s.phase === 'charge') {
          if (match.current.release()) playCue('bowlRoll')
        }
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
    const tick = (now: number) => {
      if (!alive) return
      const steps = Math.min(30, Math.floor((now - last) / (1000 / 60)))
      for (let i = 0; i < steps; i += 1) {
        if (session.inputMode === 'keyboard') {
          if (keys.current.left) match.current.setAim(match.current.snapshot().aimX - 0.05)
          if (keys.current.right) match.current.setAim(match.current.snapshot().aimX + 0.05)
        }
        match.current.step()
      }
      if (steps > 0) last += steps * (1000 / 60)
      const next = match.current.snapshot()
      if (next.message !== lastMsg.current) {
        if (next.message === 'STRIKE!') playCue('strike')
        else if (next.phase === 'result' && next.lastKnock > 0) playCue('pins')
        lastMsg.current = next.message
      }
      setSnap(next)
      if (next.over) {
        setPhase('finish')
        if (!recorded.current) {
          recorded.current = true
          onFinished?.(next.score)
        }
        playCue(next.score >= 25 ? 'win' : 'lose')
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [phase, session.inputMode, onFinished])

  const start = async () => {
    await unlockAudio()
    match.current.reset()
    recorded.current = false
    setSnap(match.current.snapshot())
    setPhase('play')
    playCue('go')
  }

  const target = 25

  return (
    <div className="wii-shell">
      <div className="wii-stage">
        <div className="sprint-canvas" aria-hidden="true">
          <BowlingScene snapshot={snap} character={athlete} />
        </div>
        {phase === 'finish' && snap.score < target && (
          <YouLoseBanner
            detail={`Needed ${target} pts · got ${snap.score}`}
            onAgain={() => {
              match.current.reset()
              setSnap(match.current.snapshot())
              setPhase('ready')
            }}
            onBack={onBack}
          />
        )}
        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Bowling</h1>
            <p className="wii-tagline">Aim · swing · beat {target} pts</p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
          </header>

          {phase === 'play' && (
            <RoleBanner
              title="THE BOWLER"
              detail={
                snap.phase === 'charge'
                  ? 'Release to send it!'
                  : snap.rollInFrame === 2
                    ? 'Second roll — pick up the spare'
                    : `Frame ${snap.frame} — aim with lean, swing to roll`
              }
              tone="pitch"
            />
          )}

          {(phase === 'play' || phase === 'finish') && (
            <div className="wii-stats">
              <div className="wii-bubble">
                <span>Score</span>
                <strong>{snap.score}</strong>
              </div>
              <div className="wii-bubble">
                <span>Frame</span>
                <strong>
                  {snap.frame}/{snap.rollInFrame}
                </strong>
              </div>
              <div className="wii-bubble">
                <span>Power</span>
                <strong>{Math.round(snap.power * 100)}</strong>
              </div>
            </div>
          )}

          <div className="wii-dock">
            <WebcamPreview
              video={session.previewVideo}
              tracking={session.tracking}
              joints={session.overlayJoints}
              tip="Lean aim · swing arm"
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    You are the <strong>bowler</strong>. Lean to aim, swing your
                    arm back to charge, then forward (or hold/release Space) to
                    roll. Knock down pins across 5 frames.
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
              {phase === 'finish' && snap.score >= target && (
                <>
                  <p>{snap.message}</p>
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
              {phase === 'finish' && snap.score < target && (
                <p className="wii-meta">YOU LOSE banner is up…</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
