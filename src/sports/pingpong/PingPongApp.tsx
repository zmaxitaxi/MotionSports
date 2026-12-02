import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { createPingPongMatch, type PingPongSnapshot } from './match'

type Props = { onBack?: () => void }

function wristToPaddle(frame: MotionFrame): number | null {
  const right = frame.joints.rightWrist
  const left = frame.joints.leftWrist
  const wrist =
    right && right.confidence >= 0.35
      ? right
      : left && left.confidence >= 0.35
        ? left
        : null
  if (!wrist) return null
  // Screen y 0 top → 1 bottom. Map to paddle -1..1 (up positive).
  return 1 - wrist.position.y * 2
}

export function PingPongApp({ onBack }: Props) {
  const match = useRef(createPingPongMatch())
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<PingPongSnapshot>(match.current.snapshot())
  const keys = useRef({ up: false, down: false })
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const session = useMotionSession({
    autoStart: true,
    onFrame: (frame) => {
      if (phase !== 'play') return
      const value = wristToPaddle(frame)
      if (value !== null) match.current.setPlayerY(value)
    },
  })

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === 'ArrowUp' || event.key === 'w') keys.current.up = true
      if (event.key === 'ArrowDown' || event.key === 's') keys.current.down = true
    }
    const up = (event: KeyboardEvent) => {
      if (event.key === 'ArrowUp' || event.key === 'w') keys.current.up = false
      if (event.key === 'ArrowDown' || event.key === 's') keys.current.down = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  useEffect(() => {
    drawTable(canvasRef.current, snap)
  }, [snap])

  useEffect(() => {
    if (phase !== 'play') return
    let frame = 0
    let last = performance.now()
    let alive = true
    let paddle = 0
    const tick = (now: number) => {
      if (!alive) return
      const steps = Math.min(30, Math.floor((now - last) / (1000 / 60)))
      for (let i = 0; i < steps; i += 1) {
        if (keys.current.up) paddle = Math.min(1, paddle + 0.045)
        if (keys.current.down) paddle = Math.max(-1, paddle - 0.045)
        if (session.inputMode === 'keyboard') match.current.setPlayerY(paddle)
        match.current.step()
      }
      if (steps > 0) last += steps * (1000 / 60)
      const next = match.current.snapshot()
      setSnap(next)
      drawTable(canvasRef.current, next)
      if (next.over) {
        setPhase('finish')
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

  const start = () => {
    match.current.reset()
    setSnap(match.current.snapshot())
    setPhase('play')
  }

  return (
    <div className="wii-shell">
      <div className="wii-stage sport-flat">
        <canvas ref={canvasRef} className="sport-canvas" width={960} height={540} />
        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Ping Pong</h1>
            <p className="wii-tagline">First to 7 · wrist up/down or W/S</p>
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
              tip="Move wrist up/down"
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    Raise and lower your wrist to move the paddle. Keyboard:{' '}
                    <kbd>W</kbd>/<kbd>S</kbd> or arrows.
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
                    <button type="button" className="wii-btn wii-btn-go" onClick={start}>
                      Ready!
                    </button>
                  </div>
                  {session.cameraError && (
                    <p className="wii-error">{session.cameraError}</p>
                  )}
                </>
              )}
              {phase === 'play' && <p>Keep the rally alive. Serve flips after each point.</p>}
              {phase === 'finish' && (
                <>
                  <p>
                    {snap.winner === 'player' ? 'You win!' : 'Rival wins.'} Final{' '}
                    {snap.score.player}-{snap.score.rival}.
                  </p>
                  <button type="button" className="wii-btn wii-btn-go" onClick={start}>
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

function drawTable(canvas: HTMLCanvasElement | null, snap: PingPongSnapshot) {
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width: w, height: h } = canvas
  ctx.clearRect(0, 0, w, h)
  const grad = ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, '#74c7ff')
  grad.addColorStop(1, '#7ed957')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  const tableX = w * 0.12
  const tableY = h * 0.18
  const tableW = w * 0.76
  const tableH = h * 0.64
  ctx.fillStyle = '#1f8f6a'
  roundRect(ctx, tableX, tableY, tableW, tableH, 18)
  ctx.fill()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(w / 2, tableY)
  ctx.lineTo(w / 2, tableY + tableH)
  ctx.stroke()

  const toX = (x: number) => tableX + ((x + 0.8) / 1.6) * tableW
  const toY = (y: number) => tableY + ((0.45 - y) / 0.9) * tableH

  ctx.fillStyle = '#4ea1ff'
  roundRect(ctx, toX(-0.76) - 10, toY(snap.playerY) - 46, 18, 92, 8)
  ctx.fill()
  ctx.fillStyle = '#ff8a3d'
  roundRect(ctx, toX(0.76) - 8, toY(snap.rivalY) - 46, 18, 92, 8)
  ctx.fill()

  ctx.fillStyle = '#fffdf7'
  ctx.beginPath()
  ctx.arc(toX(snap.ball.x), toY(snap.ball.y), 12, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#ff8a3d'
  ctx.lineWidth = 3
  ctx.stroke()
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
