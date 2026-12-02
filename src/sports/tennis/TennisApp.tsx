import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import type { MultiPoseResult } from '../../motion/poseTracker'
import { playCue, unlockAudio } from '../../shared/audio'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { createTennisMatch, type TennisSnapshot } from './match'
import { TennisScene } from './TennisScene'

type Props = { onBack?: () => void }
type PlayStyle = 'solo' | 'webcam2'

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
  const [playStyle, setPlayStyle] = useState<PlayStyle>('solo')
  const match = useRef(createTennisMatch())
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<TennisSnapshot>(match.current.snapshot())
  const keys = useRef({ left: false, right: false, p2Left: false, p2Right: false })
  const lastSwing = useRef(0)
  const lastRivalSwing = useRef(0)

  const onMulti = (result: MultiPoseResult) => {
    if (phase !== 'play') return
    if (playStyle === 'webcam2' && result.players.length >= 2) {
      const p1 = result.players[0]!.frame
      const p2 = result.players[1]!.frame
      const x1 = poseToCourtX(p1)
      const x2 = poseToCourtX(p2)
      if (x1 != null) match.current.setPlayerX(x1)
      if (x2 != null) match.current.setRivalX(x2)
      if (poseSwing(p1) && performance.now() - lastSwing.current > 280) {
        lastSwing.current = performance.now()
        if (match.current.swing(1)) playCue('stride')
      }
      if (poseSwing(p2) && performance.now() - lastRivalSwing.current > 280) {
        lastRivalSwing.current = performance.now()
        if (match.current.rivalSwing(1)) playCue('stride')
      }
      return
    }
    const frame = result.players[0]?.frame
    if (!frame) return
    const x = poseToCourtX(frame)
    if (x != null) match.current.setPlayerX(x)
    if (poseSwing(frame) && performance.now() - lastSwing.current > 280) {
      lastSwing.current = performance.now()
      if (match.current.swing(1)) playCue('stride')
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
      if (event.key === 'j') keys.current.p2Left = true
      if (event.key === 'l') keys.current.p2Right = true
      if (event.code === 'Space' && phase === 'play') {
        event.preventDefault()
        if (match.current.swing(1)) playCue('stride')
      }
      if (event.key === ';' && phase === 'play' && playStyle === 'webcam2') {
        if (match.current.rivalSwing(1)) playCue('stride')
      }
    }
    const up = (event: KeyboardEvent) => {
      if (event.key === 'a' || event.key === 'ArrowLeft') keys.current.left = false
      if (event.key === 'd' || event.key === 'ArrowRight') keys.current.right = false
      if (event.key === 'j') keys.current.p2Left = false
      if (event.key === 'l') keys.current.p2Right = false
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
    let x = 0
    let x2 = 0
    const tick = (now: number) => {
      if (!alive) return
      const steps = Math.min(30, Math.floor((now - last) / (1000 / 60)))
      for (let i = 0; i < steps; i += 1) {
        if (session.inputMode === 'keyboard') {
          if (keys.current.left) x = Math.max(-1, x - 0.05)
          if (keys.current.right) x = Math.min(1, x + 0.05)
          match.current.setPlayerX(x)
          if (playStyle === 'webcam2') {
            if (keys.current.p2Left) x2 = Math.max(-1, x2 - 0.05)
            if (keys.current.p2Right) x2 = Math.min(1, x2 + 0.05)
            match.current.setRivalX(x2)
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
    match.current = createTennisMatch({ humanRival: style === 'webcam2' })
    setSnap(match.current.snapshot())
    playCue('click')
  }

  const start = async () => {
    await unlockAudio()
    match.current = createTennisMatch({ humanRival: playStyle === 'webcam2' })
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
                <span>{playStyle === 'webcam2' ? 'P1' : 'You'}</span>
                <strong>{snap.score.player}</strong>
              </div>
              <div className="wii-bubble">
                <span>{playStyle === 'webcam2' ? 'P2' : 'Rival'}</span>
                <strong>{snap.score.rival}</strong>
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
              tip={playStyle === 'webcam2' ? 'P1 near · P2 far' : 'Lean + swing'}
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
                    {playStyle === 'webcam2'
                      ? 'Stand side by side: left is near-court P1, right is far-court P2. Both lean and swing.'
                      : 'Lean left/right to move, swing your arm (or Space) to return — first to 4.'}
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
                    {snap.message} {snap.score.player}-{snap.score.rival}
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
