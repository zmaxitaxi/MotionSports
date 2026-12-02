import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { createTennisMatch, type TennisSnapshot } from './match'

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
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const lastSwing = useRef(0)

  const session = useMotionSession({
    autoStart: true,
    onFrame: (frame) => {
      if (phase !== 'play') return
      const x = poseToCourtX(frame)
      if (x !== null) match.current.setPlayerX(x)
      if (poseSwing(frame) && performance.now() - lastSwing.current > 280) {
        lastSwing.current = performance.now()
        match.current.swing(1)
      }
    },
  })

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === 'a' || event.key === 'ArrowLeft') keys.current.left = true
      if (event.key === 'd' || event.key === 'ArrowRight') keys.current.right = true
      if (event.code === 'Space' && phase === 'play') {
        event.preventDefault()
        match.current.swing(1)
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
    drawCourt(canvasRef.current, snap)
  }, [snap])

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
      drawCourt(canvasRef.current, next)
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
            <h1>Tennis</h1>
            <p className="wii-tagline">First to 4 · lean + swing / A D Space</p>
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
              tip="Lean + flick wrist"
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    Lean left/right to move. Flick a wrist (or press Space) when
                    the ball is near you.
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
              {phase === 'play' && <p>{snap.message}</p>}
              {phase === 'finish' && (
                <>
                  <p>
                    {snap.winner === 'player' ? 'Set won!' : 'Rival takes the set.'}{' '}
                    {snap.score.player}-{snap.score.rival}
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

function drawCourt(canvas: HTMLCanvasElement | null, snap: TennisSnapshot) {
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width: w, height: h } = canvas
  ctx.clearRect(0, 0, w, h)
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#74c7ff')
  sky.addColorStop(1, '#9fe07a')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  const courtX = w * 0.18
  const courtY = h * 0.16
  const courtW = w * 0.64
  const courtH = h * 0.7
  ctx.fillStyle = '#3aa0ff'
  roundRect(ctx, courtX, courtY, courtW, courtH, 16)
  ctx.fill()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 3
  ctx.strokeRect(courtX + 18, courtY + 18, courtW - 36, courtH - 36)
  ctx.beginPath()
  ctx.moveTo(courtX + 18, h / 2)
  ctx.lineTo(courtX + courtW - 18, h / 2)
  ctx.stroke()

  const toX = (x: number) => courtX + courtW / 2 + x * (courtW * 0.38)
  const toZ = (z: number) => courtY + courtH * 0.78 + z * (courtH * 0.45)

  ctx.fillStyle = '#4ea1ff'
  roundRect(ctx, toX(snap.playerX) - 28, toZ(-0.55) - 18, 56, 28, 10)
  ctx.fill()
  ctx.fillStyle = '#ff8a3d'
  roundRect(ctx, toX(snap.rivalX) - 28, toZ(0.65) - 18, 56, 28, 10)
  ctx.fill()

  const ballY = toZ(snap.ball.z) - snap.ball.y * 40
  ctx.fillStyle = '#ffd84d'
  ctx.beginPath()
  ctx.arc(toX(snap.ball.x), ballY, 11, 0, Math.PI * 2)
  ctx.fill()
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
