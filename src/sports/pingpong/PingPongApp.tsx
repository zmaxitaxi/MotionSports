import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import type { MultiPoseResult } from '../../motion/poseTracker'
import { playCue, unlockAudio } from '../../shared/audio'
import { loadCharacter } from '../../shared/characters'
import { LoseCryOverlay } from '../../shared/CryCloseup'
import {
  getDifficulty,
  type DifficultyId,
} from '../../shared/difficulty'
import { RoleBanner } from '../../shared/RoleBanner'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { createPingPongMatch, type PingPongSnapshot } from './match'
import { TableTennisScene } from './TableTennisScene'

type Props = { onBack?: () => void; difficulty?: DifficultyId }
type PlayStyle = 'solo' | 'webcam2'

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

export function PingPongApp({ onBack, difficulty = 'normal' }: Props) {
  const profile = getDifficulty(difficulty)
  const athlete = loadCharacter()
  const [playStyle, setPlayStyle] = useState<PlayStyle>('solo')
  const match = useRef(createPingPongMatch({ aiSpeed: profile.aiSpeed }))
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<PingPongSnapshot>(match.current.snapshot())
  const keys = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    p2Up: false,
    p2Down: false,
    p2Left: false,
    p2Right: false,
  })

  const onMulti = (result: MultiPoseResult) => {
    if (phase !== 'play') return
    if (playStyle === 'webcam2' && result.players.length >= 2) {
      const p1 = wristToPaddle(result.players[0]!.frame)
      const p2 = wristToPaddle(result.players[1]!.frame)
      if (p1) match.current.setPaddle(p1.x, p1.y)
      if (p2) match.current.setRivalPaddle(p2.x, p2.y)
      return
    }
    const paddle = result.players[0]
      ? wristToPaddle(result.players[0].frame)
      : null
    if (paddle) match.current.setPaddle(paddle.x, paddle.y)
  }

  const session = useMotionSession({
    autoStart: true,
    dual: playStyle === 'webcam2',
    onMultiFrame: onMulti,
  })

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (key === 'arrowup' || key === 'w') keys.current.up = true
      if (key === 'arrowdown' || key === 's') keys.current.down = true
      if (key === 'arrowleft' || key === 'a') keys.current.left = true
      if (key === 'arrowright' || key === 'd') keys.current.right = true
      if (key === 'i') keys.current.p2Up = true
      if (key === 'k') keys.current.p2Down = true
      if (key === 'j') keys.current.p2Left = true
      if (key === 'l') keys.current.p2Right = true
    }
    const up = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (key === 'arrowup' || key === 'w') keys.current.up = false
      if (key === 'arrowdown' || key === 's') keys.current.down = false
      if (key === 'arrowleft' || key === 'a') keys.current.left = false
      if (key === 'arrowright' || key === 'd') keys.current.right = false
      if (key === 'i') keys.current.p2Up = false
      if (key === 'k') keys.current.p2Down = false
      if (key === 'j') keys.current.p2Left = false
      if (key === 'l') keys.current.p2Right = false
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
    let rx = 0
    let ry = 0
    let hits = match.current.snapshot().hitCount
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
          if (playStyle === 'webcam2') {
            if (keys.current.p2Left) rx = Math.max(-1, rx - 0.05)
            if (keys.current.p2Right) rx = Math.min(1, rx + 0.05)
            if (keys.current.p2Up) ry = Math.min(1, ry + 0.05)
            if (keys.current.p2Down) ry = Math.max(-1, ry - 0.05)
            match.current.setRivalPaddle(rx, ry)
          }
        }
        match.current.step()
      }
      if (steps > 0) last += steps * (1000 / 60)
      const next = match.current.snapshot()
      if (next.hitCount > hits) {
        hits = next.hitCount
        playCue('paddle')
      }
      setSnap(next)
      if (next.over) {
        setPhase('finish')
        playCue(next.winner === 'player' ? 'win' : 'lose')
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
    match.current = createPingPongMatch({
      humanRival: style === 'webcam2',
      aiSpeed: profile.aiSpeed,
    })
    setSnap(match.current.snapshot())
    playCue('click')
  }

  const start = async () => {
    await unlockAudio()
    match.current = createPingPongMatch({
      humanRival: playStyle === 'webcam2',
      aiSpeed: profile.aiSpeed,
    })
    match.current.reset()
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
            <p className="wii-tagline">First to 7 · 3D paddles</p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
          </header>
          {phase === 'play' && (
            <RoleBanner
              title={playStyle === 'webcam2' ? 'NEAR-SIDE PADDLE (P1)' : 'THIS END'}
              detail={
                playStyle === 'webcam2'
                  ? 'P1 controls the near paddle · P2 the far end'
                  : 'You control the near paddle — rival is across the table'
              }
              tone="neutral"
            />
          )}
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
              tip={
                playStyle === 'webcam2'
                  ? 'P1 near paddle · P2 far'
                  : 'Move wrist over table'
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
                    {playStyle === 'webcam2'
                      ? 'Face off on one camera: left player drives the near (red) paddle, right player the far (blue) paddle.'
                      : 'Move your wrist to aim the red paddle on a real 3D table (or WASD / arrows).'}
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
              {phase === 'play' && <p>Keep the rally alive across the net.</p>}
              {phase === 'finish' && snap.winner === 'player' && (
                <>
                  <p>
                    P1 wins! Final {snap.score.player}-{snap.score.rival}.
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
      {phase === 'finish' && snap.winner === 'rival' && (
        <LoseCryOverlay
          character={athlete}
          title="You lose…"
          detail={`Final ${snap.score.player}-${snap.score.rival}. Tear time.`}
          onAgain={() => void start()}
          onBack={onBack}
        />
      )}
    </div>
  )
}
