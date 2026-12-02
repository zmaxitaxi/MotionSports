import { DifficultyPicker } from '../../core/visuals/DifficultyPicker'
import type { Difficulty } from '../../core/shared/difficulty'
import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import { playCue, unlockAudio } from '../../shared/audio'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { createPingPongMatch, type PingPongSnapshot } from './match'
import { TableTennisScene } from './TableTennisScene'

type Props = { onBack?: () => void }

function wristToPaddle(frame: MotionFrame): { x: number; y: number } | null {
  const right = frame.joints.rightWrist
  const left = frame.joints.leftWrist
  const wrist =
    right && right.confidence >= 0.35
      ? right
      : left && left.confidence >= 0.35
        ? left
        : null
  if (!wrist) return null
  return {
    x: (wrist.position.x - 0.5) * 2,
    y: 1 - wrist.position.y * 2,
  }
}

export function PingPongApp({ onBack }: Props) {
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium')
  const match = useRef(createPingPongMatch())
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<PingPongSnapshot>(match.current.snapshot())
  const keys = useRef({ up: false, down: false, left: false, right: false })

  const session = useMotionSession({
    autoStart: true,
    onFrame: (frame) => {
      if (phase !== 'play') return
      const paddle = wristToPaddle(frame)
      if (paddle) match.current.setPaddle(paddle.x, paddle.y)
    },
  })

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (key === 'arrowup' || key === 'w') keys.current.up = true
      if (key === 'arrowdown' || key === 's') keys.current.down = true
      if (key === 'arrowleft' || key === 'a') keys.current.left = true
      if (key === 'arrowright' || key === 'd') keys.current.right = true
    }
    const up = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (key === 'arrowup' || key === 'w') keys.current.up = false
      if (key === 'arrowdown' || key === 's') keys.current.down = false
      if (key === 'arrowleft' || key === 'a') keys.current.left = false
      if (key === 'arrowright' || key === 'd') keys.current.right = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  useEffect(() => {
    if (phase !== 'play') return
    let frame = 0
    let last = performance.now()
    let alive = true
    let px = 0
    let py = 0
    const tick = (now: number) => {
      if (!alive) return
      const steps = Math.min(30, Math.floor((now - last) / (1000 / 60)))
      for (let i = 0; i < steps; i += 1) {
        if (session.inputMode === 'keyboard') {
          if (keys.current.left) px = Math.max(-1, px - 0.05)
          if (keys.current.right) px = Math.min(1, px + 0.05)
          if (keys.current.up) py = Math.min(1, py + 0.05)
          if (keys.current.down) py = Math.max(-1, py - 0.05)
          match.current.setPaddle(px, py)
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
    match.current = createPingPongMatch(difficulty)
    setSnap(match.current.snapshot())
    setPhase('play')
    playCue('go')
  }

  return (
    <div className="wii-shell">
      <div className="wii-stage">
        <div className="sprint-canvas" aria-hidden="true">
          <TableTennisScene snapshot={snap} />
        </div>
        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Table Tennis</h1>
            <p className="wii-tagline">First to 7 · move the paddle in 3D</p>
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
              tip="Move wrist over the table"
            />
            <div className="wii-panel">
              {phase !== 'play' && <DifficultyPicker value={difficulty} onChange={setDifficulty} />}
              {phase === 'ready' && (
                <>
                  <p>
                    Real table tennis — blue table, net, and paddles. Move your
                    wrist left/right and up/down to aim the red paddle (or use
                    WASD / arrows).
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
                <p>Keep the rally alive. Serve flips after each point.</p>
              )}
              {phase === 'finish' && (
                <>
                  <p>
                    {snap.winner === 'player' ? 'You win!' : 'Rival wins.'} Final{' '}
                    {snap.score.player}-{snap.score.rival}.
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
