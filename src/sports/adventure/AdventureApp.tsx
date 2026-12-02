import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import {
  createAdventureRun,
  type AdventureSnapshot,
  type Lane,
} from './run'

type Props = { onBack?: () => void }

function poseLane(frame: MotionFrame): Lane | null {
  const ls = frame.joints.leftShoulder
  const rs = frame.joints.rightShoulder
  if (!ls || !rs || ls.confidence < 0.3 || rs.confidence < 0.3) return null
  const mid = (ls.position.x + rs.position.x) / 2
  if (mid < 0.42) return -1
  if (mid > 0.58) return 1
  return 0
}

function poseJump(frame: MotionFrame): boolean {
  const lw = frame.joints.leftWrist
  const rw = frame.joints.rightWrist
  if (!lw || !rw) return false
  const bothHigh = lw.position.y < 0.42 && rw.position.y < 0.42
  const rising = -lw.velocity.y > 0.8 || -rw.velocity.y > 0.8
  return bothHigh && rising
}

export function AdventureApp({ onBack }: Props) {
  const run = useRef(createAdventureRun())
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<AdventureSnapshot>(run.current.snapshot())
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const lastJump = useRef(0)

  const session = useMotionSession({
    autoStart: true,
    onFrame: (frame) => {
      if (phase !== 'play') return
      const lane = poseLane(frame)
      if (lane !== null) run.current.setLane(lane)
      if (poseJump(frame) && performance.now() - lastJump.current > 400) {
        lastJump.current = performance.now()
        run.current.jump()
      }
    },
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (phase !== 'play') return
      if (event.key === 'a' || event.key === 'ArrowLeft') run.current.setLane(-1)
      if (event.key === 'd' || event.key === 'ArrowRight') run.current.setLane(1)
      if (event.key === 's' || event.key === 'ArrowDown') run.current.setLane(0)
      if (event.code === 'Space') {
        event.preventDefault()
        run.current.jump()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase])

  useEffect(() => {
    drawTrail(canvasRef.current, snap)
  }, [snap])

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
      drawTrail(canvasRef.current, next)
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
  }, [phase])

  const start = () => {
    run.current.reset()
    setSnap(run.current.snapshot())
    setPhase('play')
  }

  return (
    <div className="wii-shell">
      <div className="wii-stage sport-flat">
        <canvas ref={canvasRef} className="sport-canvas" width={960} height={540} />
        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Adventure</h1>
            <p className="wii-tagline">Jump rocks · dodge barriers</p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
          </header>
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
              tip="Lean + arms up"
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    Auto-run down the trail. Lean left/right to change lanes.
                    Throw both arms up (or Space) to jump rocks. Barriers need a
                    quick lane dodge.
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
              {phase === 'play' && (
                <p>
                  Lane {snap.lane === 0 ? 'center' : snap.lane < 0 ? 'left' : 'right'}
                  {snap.jumping ? ' · jumping!' : ''}
                  {snap.dodging ? ' · dodge!' : ''}
                </p>
              )}
              {phase === 'finish' && (
                <>
                  <p>
                    Trail ended at <strong>{snap.score} m</strong>. Nice run!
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

function drawTrail(canvas: HTMLCanvasElement | null, snap: AdventureSnapshot) {
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width: w, height: h } = canvas
  ctx.clearRect(0, 0, w, h)
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#74c7ff')
  sky.addColorStop(0.55, '#9fd6ff')
  sky.addColorStop(1, '#6fcf4d')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  // Path
  ctx.fillStyle = '#c2a36b'
  ctx.beginPath()
  ctx.moveTo(w * 0.28, h)
  ctx.lineTo(w * 0.42, h * 0.28)
  ctx.lineTo(w * 0.58, h * 0.28)
  ctx.lineTo(w * 0.72, h)
  ctx.closePath()
  ctx.fill()

  const laneX = (lane: number, z: number) => {
    const t = Math.min(1, Math.max(0, (z + 28) / 32))
    const mid = w * 0.5
    const spread = w * (0.08 + t * 0.18)
    return mid + lane * spread
  }
  const laneY = (z: number) => {
    const t = Math.min(1, Math.max(0, (z + 28) / 32))
    return h * 0.28 + t * h * 0.7
  }

  for (const obs of snap.obstacles) {
    const x = laneX(obs.lane, obs.z)
    const y = laneY(obs.z)
    const scale = 0.55 + ((obs.z + 28) / 32) * 0.7
    if (obs.kind === 'rock') {
      ctx.fillStyle = '#6b7280'
      ctx.beginPath()
      ctx.ellipse(x, y, 22 * scale, 14 * scale, 0, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.fillStyle = '#ff8a3d'
      ctx.fillRect(x - 18 * scale, y - 34 * scale, 36 * scale, 40 * scale)
    }
  }

  const px = laneX(snap.lane, 0)
  const py = laneY(0) - snap.y * 55
  ctx.fillStyle = '#4ea1ff'
  ctx.beginPath()
  ctx.ellipse(px, py, 22, 30, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f3c7a5'
  ctx.beginPath()
  ctx.arc(px, py - 28, 14, 0, Math.PI * 2)
  ctx.fill()
}
