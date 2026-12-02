import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import type { MultiPoseResult } from '../../motion/poseTracker'
import { playCue, unlockAudio } from '../../shared/audio'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { createSoccerMatch, type SoccerSnapshot } from './match'
import { SoccerScene } from './SoccerScene'

type Props = { onBack?: () => void }
type PlayStyle = 'solo' | 'webcam2'

function hipMid(frame: MotionFrame): { x: number; y: number } | null {
  const lh = frame.joints.leftHip
  const rh = frame.joints.rightHip
  if (lh && rh && lh.confidence > 0.2 && rh.confidence > 0.2) {
    return {
      x: (lh.position.x + rh.position.x) / 2,
      y: (lh.position.y + rh.position.y) / 2,
    }
  }
  const ls = frame.joints.leftShoulder
  const rs = frame.joints.rightShoulder
  if (!ls || !rs) return null
  return {
    x: (ls.position.x + rs.position.x) / 2,
    y: (ls.position.y + rs.position.y) / 2 + 0.25,
  }
}

/** Aim shot direction from the kicking foot/ankle vs hips. */
function legAim(frame: MotionFrame): {
  x: number
  side: 'left' | 'right'
} | null {
  const hips = hipMid(frame)
  if (!hips) return null
  const left = frame.joints.leftAnkle ?? frame.joints.leftKnee
  const right = frame.joints.rightAnkle ?? frame.joints.rightKnee
  const score = (joint: typeof left) => {
    if (!joint || joint.confidence < 0.15) return -1
    // Prefer the foot that is lifted / moving.
    return -joint.position.y * 1.2 + Math.hypot(joint.velocity.x, joint.velocity.y)
  }
  const useLeft = score(left) > score(right)
  const foot = useLeft ? left : right
  if (!foot || foot.confidence < 0.15) return null
  const x = Math.max(-1, Math.min(1, (foot.position.x - hips.x) * 4.2))
  return { x, side: useLeft ? 'left' : 'right' }
}

/** Kick when a leg swings forward/up quickly. */
function poseKick(frame: MotionFrame): {
  power: number
  side: 'left' | 'right'
} | null {
  const ankles = [
    { joint: frame.joints.leftAnkle, side: 'left' as const },
    { joint: frame.joints.rightAnkle, side: 'right' as const },
    { joint: frame.joints.leftKnee, side: 'left' as const },
    { joint: frame.joints.rightKnee, side: 'right' as const },
  ]
  let best = 0
  let side: 'left' | 'right' = 'right'
  for (const entry of ankles) {
    const joint = entry.joint
    if (!joint || joint.confidence < 0.15) continue
    const speed = Math.hypot(joint.velocity.x, joint.velocity.y)
    const lift = -joint.velocity.y
    const forward = Math.abs(joint.velocity.x)
    const score = Math.max(speed, lift * 1.1, forward)
    if (score > best) {
      best = score
      side = entry.side
    }
  }
  if (best < 1.05) return null
  return { power: Math.min(1.2, 0.55 + best * 0.28), side }
}

/** Goalie: hands set dive X/Y (reach high to jump/catch). */
function handKeeper(frame: MotionFrame): { x: number; y: number } | null {
  const lw = frame.joints.leftWrist
  const rw = frame.joints.rightWrist
  const ls = frame.joints.leftShoulder
  const rs = frame.joints.rightShoulder
  if (!lw || !rw || lw.confidence < 0.2 || rw.confidence < 0.2) return null
  const handX = (lw.position.x + rw.position.x) / 2
  const handY = (lw.position.y + rw.position.y) / 2
  const shoulderY =
    ls && rs ? (ls.position.y + rs.position.y) / 2 : handY + 0.1
  const x = Math.max(-1, Math.min(1, (handX - 0.5) * 2.6))
  // Higher hands (smaller y) => bigger diveY / jump reach.
  const y = Math.max(0, Math.min(1, (shoulderY - handY + 0.05) / 0.28))
  return { x, y }
}

export function SoccerApp({ onBack }: Props) {
  const [playStyle, setPlayStyle] = useState<PlayStyle>('solo')
  const match = useRef(createSoccerMatch())
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<SoccerSnapshot>(match.current.snapshot())
  const keys = useRef({ left: false, right: false, up: false })
  const lastKick = useRef(0)
  const aimRef = useRef(0)
  const diveRef = useRef({ x: 0, y: 0 })

  const applyKicker = (frame: MotionFrame) => {
    const aim = legAim(frame)
    if (aim) {
      aimRef.current = aim.x
      match.current.setAim(aim.x, aim.side)
    }
    const kick = poseKick(frame)
    if (kick && performance.now() - lastKick.current > 520) {
      lastKick.current = performance.now()
      if (match.current.kick(kick.power, kick.side)) playCue('stride')
    }
  }

  const applyKeeper = (frame: MotionFrame) => {
    const dive = handKeeper(frame)
    if (!dive) return
    diveRef.current = dive
    match.current.setDive(dive.x, dive.y)
  }

  const onMulti = (result: MultiPoseResult) => {
    if (phase !== 'play') return
    const current = match.current.snapshot()
    if (playStyle === 'webcam2' && result.players.length >= 2) {
      const p1 = result.players[0]!.frame
      const p2 = result.players[1]!.frame
      if (current.kicker === 'player') {
        applyKicker(p1)
        applyKeeper(p2)
      } else {
        applyKicker(p2)
        applyKeeper(p1)
      }
      return
    }

    const frame = result.players[0]?.frame
    if (!frame) return
    if (current.soloStage === 'youKick' || current.kicker === 'player') {
      applyKicker(frame)
    } else {
      applyKeeper(frame)
    }
  }

  const session = useMotionSession({
    autoStart: true,
    dual: playStyle === 'webcam2',
    onMultiFrame: onMulti,
  })

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === 'a' || event.key === 'ArrowLeft') keys.current.left = true
      if (event.key === 'd' || event.key === 'ArrowRight') keys.current.right = true
      if (event.key === 'w' || event.key === 'ArrowUp') keys.current.up = true
      if (event.code === 'Space' && phase === 'play') {
        event.preventDefault()
        const s = match.current.snapshot()
        if (s.phase === 'aim' && (s.kicker === 'player' || playStyle === 'webcam2')) {
          if (match.current.kick(1, aimRef.current < 0 ? 'left' : 'right')) {
            playCue('stride')
          }
        }
      }
    }
    const up = (event: KeyboardEvent) => {
      if (event.key === 'a' || event.key === 'ArrowLeft') keys.current.left = false
      if (event.key === 'd' || event.key === 'ArrowRight') keys.current.right = false
      if (event.key === 'w' || event.key === 'ArrowUp') keys.current.up = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [phase, playStyle])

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
          const s = match.current.snapshot()
          const keeping =
            s.soloStage === 'youKeep' ||
            (playStyle === 'webcam2' && s.kicker === 'rival')
          if (keeping) {
            if (keys.current.left) diveRef.current.x = Math.max(-1, diveRef.current.x - 0.05)
            if (keys.current.right) diveRef.current.x = Math.min(1, diveRef.current.x + 0.05)
            if (keys.current.up) diveRef.current.y = Math.min(1, diveRef.current.y + 0.06)
            else diveRef.current.y = Math.max(0, diveRef.current.y - 0.04)
            match.current.setDive(diveRef.current.x, diveRef.current.y)
          } else {
            if (keys.current.left) aimRef.current = Math.max(-1, aimRef.current - 0.05)
            if (keys.current.right) aimRef.current = Math.min(1, aimRef.current + 0.05)
            match.current.setAim(
              aimRef.current,
              aimRef.current < 0 ? 'left' : 'right',
            )
          }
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
  }, [phase, session.inputMode, playStyle])

  const applyStyle = (style: PlayStyle) => {
    if (phase !== 'ready') return
    setPlayStyle(style)
    match.current = createSoccerMatch({ twoPlayer: style === 'webcam2' })
    setSnap(match.current.snapshot())
    playCue('click')
  }

  const start = async () => {
    await unlockAudio()
    match.current = createSoccerMatch({ twoPlayer: playStyle === 'webcam2' })
    match.current.reset()
    setSnap(match.current.snapshot())
    setPhase('play')
    playCue('go')
  }

  return (
    <div className="wii-shell">
      <div className="wii-stage">
        <div className="sprint-canvas" aria-hidden="true">
          <SoccerScene snapshot={snap} />
        </div>
        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Soccer</h1>
            <p className="wii-tagline">Penalties · kick with legs · save with hands</p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
          </header>
          {(phase === 'play' || phase === 'finish') && (
            <div className="wii-stats">
              <div className="wii-bubble">
                <span>{playStyle === 'webcam2' ? 'P1' : 'You'}</span>
                <strong>{snap.score.player}</strong>
              </div>
              <div className="wii-bubble">
                <span>{playStyle === 'webcam2' ? 'P2' : 'AI'}</span>
                <strong>{snap.score.rival}</strong>
              </div>
              <div className="wii-bubble">
                <span>Left</span>
                <strong>
                  {snap.kicksLeft.player}/{snap.kicksLeft.rival}
                </strong>
              </div>
            </div>
          )}
          <div className="wii-dock">
            <WebcamPreview
              video={session.previewVideo}
              tracking={session.tracking}
              joints={session.overlayJoints}
              dual={playStyle === 'webcam2'}
              poseCount={session.poseCount}
              tip={
                playStyle === 'webcam2'
                  ? 'P1 left · P2 right'
                  : snap.soloStage === 'youKeep'
                    ? 'Hands dive / catch'
                    : 'Aim & kick with legs'
              }
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <div className="wii-mode-row">
                    <button
                      type="button"
                      className={playStyle === 'solo' ? 'wii-chip wii-chip-on' : 'wii-chip'}
                      onClick={() => applyStyle('solo')}
                    >
                      Solo
                    </button>
                    <button
                      type="button"
                      className={
                        playStyle === 'webcam2' ? 'wii-chip wii-chip-on' : 'wii-chip'
                      }
                      onClick={() => applyStyle('webcam2')}
                    >
                      Same webcam 2P
                    </button>
                  </div>
                  <p>
                    Real penalties: <strong>point your kicking foot</strong> to aim,
                    swing the leg to shoot, then as keeper{' '}
                    <strong>reach with your hands</strong> to dive and catch.
                    No paddles — just a soccer ball and a goal.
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
                    {snap.message} Final {snap.score.player}-{snap.score.rival}.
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
