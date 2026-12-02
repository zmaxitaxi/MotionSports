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

function leanX(frame: MotionFrame): number | null {
  const ls = frame.joints.leftShoulder
  const rs = frame.joints.rightShoulder
  if (!ls || !rs || ls.confidence < 0.25 || rs.confidence < 0.25) return null
  return ((ls.position.x + rs.position.x) / 2 - 0.5) * 2
}

/** Leg kick: ankle or knee shoots forward/up. */
function poseKick(frame: MotionFrame): number | null {
  const ankles = [frame.joints.leftAnkle, frame.joints.rightAnkle]
  const knees = [frame.joints.leftKnee, frame.joints.rightKnee]
  let best = 0
  for (const joint of [...ankles, ...knees]) {
    if (!joint || joint.confidence < 0.2) continue
    const speed = Math.hypot(joint.velocity.x, joint.velocity.y)
    // Up in screen space is negative y.
    const lift = -joint.velocity.y
    if (speed > best) best = Math.max(speed, lift)
  }
  if (best < 1.15) return null
  return Math.min(1.2, 0.55 + best * 0.25)
}

function poseDive(frame: MotionFrame): number | null {
  const lean = leanX(frame)
  if (lean != null) return lean
  const lw = frame.joints.leftWrist
  const rw = frame.joints.rightWrist
  if (lw && rw && lw.confidence > 0.25 && rw.confidence > 0.25) {
    return ((lw.position.x + rw.position.x) / 2 - 0.5) * 2.4
  }
  return null
}

export function SoccerApp({ onBack }: Props) {
  const [playStyle, setPlayStyle] = useState<PlayStyle>('solo')
  const match = useRef(createSoccerMatch())
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<SoccerSnapshot>(match.current.snapshot())
  const keys = useRef({ left: false, right: false })
  const lastKick = useRef(0)
  const aimRef = useRef(0)
  const diveRef = useRef(0)

  const onMulti = (result: MultiPoseResult) => {
    if (phase !== 'play') return
    const current = match.current.snapshot()
    if (playStyle === 'webcam2' && result.players.length >= 2) {
      const p1 = result.players[0]!.frame
      const p2 = result.players[1]!.frame
      if (current.kicker === 'player') {
        const aim = leanX(p1)
        if (aim != null) {
          aimRef.current = aim
          match.current.setAim(aim)
        }
        const dive = poseDive(p2)
        if (dive != null) {
          diveRef.current = dive
          match.current.setDive(dive)
        }
        const power = poseKick(p1)
        if (power && performance.now() - lastKick.current > 500) {
          lastKick.current = performance.now()
          if (match.current.kick(power)) playCue('stride')
        }
      } else {
        const aim = leanX(p2)
        if (aim != null) {
          aimRef.current = aim
          match.current.setAim(aim)
        }
        const dive = poseDive(p1)
        if (dive != null) {
          diveRef.current = dive
          match.current.setDive(dive)
        }
        const power = poseKick(p2)
        if (power && performance.now() - lastKick.current > 500) {
          lastKick.current = performance.now()
          if (match.current.kick(power)) playCue('stride')
        }
      }
      return
    }

    const frame = result.players[0]?.frame
    if (!frame) return
    if (current.soloStage === 'youKick' || current.kicker === 'player') {
      const aim = leanX(frame)
      if (aim != null) match.current.setAim(aim)
      const power = poseKick(frame)
      if (power && performance.now() - lastKick.current > 500) {
        lastKick.current = performance.now()
        if (match.current.kick(power)) playCue('stride')
      }
    } else {
      const dive = poseDive(frame)
      if (dive != null) match.current.setDive(dive)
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
      if (event.code === 'Space' && phase === 'play') {
        event.preventDefault()
        const s = match.current.snapshot()
        if (s.phase === 'aim' && (s.kicker === 'player' || playStyle === 'webcam2')) {
          if (match.current.kick(1)) playCue('stride')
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
          if (keys.current.left) {
            if (s.soloStage === 'youKeep' || (playStyle === 'webcam2' && s.kicker === 'rival')) {
              diveRef.current = Math.max(-1, diveRef.current - 0.05)
              match.current.setDive(diveRef.current)
            } else {
              aimRef.current = Math.max(-1, aimRef.current - 0.05)
              match.current.setAim(aimRef.current)
            }
          }
          if (keys.current.right) {
            if (s.soloStage === 'youKeep' || (playStyle === 'webcam2' && s.kicker === 'rival')) {
              diveRef.current = Math.min(1, diveRef.current + 0.05)
              match.current.setDive(diveRef.current)
            } else {
              aimRef.current = Math.min(1, aimRef.current + 0.05)
              match.current.setAim(aimRef.current)
            }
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
            <p className="wii-tagline">Penalty shootout · kick & keep</p>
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
                    ? 'Dive with torso'
                    : 'Kick with your leg'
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
                    Penalty shootouts: <strong>aim</strong> with a lean,{' '}
                    <strong>kick</strong> by swinging a leg, then{' '}
                    <strong>dive</strong> with your upper body to save. Same
                    webcam 2P: stand left (P1) and right (P2) and face off.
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
