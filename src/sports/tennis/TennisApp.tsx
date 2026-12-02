import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import {
  createPlayerLocker,
  relativeLean,
  type PlayerLocker,
} from '../../motion/playerLock'
import type { MultiPoseResult, OverlayJoint } from '../../motion/poseTracker'
import { playCue, unlockAudio } from '../../shared/audio'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { createTennisMatch, type TennisSnapshot } from './match'
import { TennisScene } from './TennisScene'

type Props = { onBack?: () => void }
type PlayStyle = 'solo' | 'webcam2'
type Phase =
  | 'ready'
  | 'claim-p1'
  | 'claim-p2'
  | 'countdown'
  | 'play'
  | 'finish'

function poseSwing(frame: MotionFrame): boolean {
  const right = frame.joints.rightWrist
  const left = frame.joints.leftWrist
  const wrist = right?.confidence && right.confidence > 0.35 ? right : left
  if (!wrist) return false
  return Math.abs(wrist.velocity.x) > 1.05 || Math.abs(wrist.velocity.y) > 1.05
}

function poseToCourtX(frame: MotionFrame): number | null {
  const ls = frame.joints.leftShoulder
  const rs = frame.joints.rightShoulder
  if (!ls || !rs || ls.confidence < 0.3 || rs.confidence < 0.3) return null
  const mid = (ls.position.x + rs.position.x) / 2
  return (mid - 0.5) * 2
}

export function TennisApp({ onBack }: Props) {
  const [playStyle, setPlayStyle] = useState<PlayStyle>('solo')
  const match = useRef(createTennisMatch())
  const locker = useRef<PlayerLocker>(createPlayerLocker())
  const [phase, setPhase] = useState<Phase>('ready')
  const [snap, setSnap] = useState<TennisSnapshot>(match.current.snapshot())
  const [claimHold, setClaimHold] = useState(0)
  const [claimHint, setClaimHint] = useState('')
  const [boundOverlay, setBoundOverlay] = useState<OverlayJoint[]>([])
  const [poseCount, setPoseCount] = useState(0)
  const keys = useRef({
    left: false,
    right: false,
    p2Left: false,
    p2Right: false,
  })
  const lastSwing = useRef(0)
  const lastRivalSwing = useRef(0)
  const raiseHold = useRef(0)
  const phaseRef = useRef(phase)
  phaseRef.current = phase

  const onMulti = (result: MultiPoseResult) => {
    setPoseCount(result.count)
    const current = phaseRef.current

    if (current === 'claim-p1' || current === 'claim-p2') {
      const slot = current === 'claim-p1' ? 0 : 1
      const raised = locker.current.findRaisedHand(result, slot)
      if (raised) {
        raiseHold.current += 1
        setClaimHold(Math.min(100, Math.round((raiseHold.current / 14) * 100)))
        if (raiseHold.current >= 14) {
          locker.current.claim(slot, raised)
          playCue('beep')
          raiseHold.current = 0
          setClaimHold(0)
          if (slot === 0) {
            setPhase('claim-p2')
            setClaimHint('P2: raise one hand high and hold…')
          } else {
            setClaimHint('Both locked — get ready!')
            setPhase('countdown')
          }
        }
      } else {
        raiseHold.current = Math.max(0, raiseHold.current - 2)
        setClaimHold(Math.min(100, Math.round((raiseHold.current / 14) * 100)))
      }
      // Show raw overlays during claim with temporary colors by sort order.
      setBoundOverlay(
        result.players.flatMap((pose, index) =>
          pose.overlay.map((joint) => ({
            ...joint,
            player: (index === 0 ? 0 : 1) as 0 | 1,
          })),
        ),
      )
      return
    }

    if (current !== 'play' && current !== 'countdown') {
      setBoundOverlay(result.players.flatMap((p) => p.overlay))
      return
    }

    if (playStyle === 'webcam2' && locker.current.bothReady()) {
      const bound = locker.current.bind(result)
      setBoundOverlay(bound.overlay)
      if (current !== 'play') return

      const p1Lock = locker.current.get(0)!
      const p2Lock = locker.current.get(1)!
      if (bound.p1) {
        match.current.setPlayerX(relativeLean(bound.p1.frame, p1Lock))
        if (poseSwing(bound.p1.frame) && performance.now() - lastSwing.current > 300) {
          lastSwing.current = performance.now()
          if (match.current.swing(1)) playCue('stride')
        }
      }
      if (bound.p2) {
        match.current.setRivalX(relativeLean(bound.p2.frame, p2Lock))
        if (
          poseSwing(bound.p2.frame) &&
          performance.now() - lastRivalSwing.current > 300
        ) {
          lastRivalSwing.current = performance.now()
          if (match.current.rivalSwing(1)) playCue('stride')
        }
      }
      return
    }

    // Solo
    const frame = result.players[0]?.frame
    setBoundOverlay(result.players[0]?.overlay ?? [])
    if (current !== 'play' || !frame) return
    const x = poseToCourtX(frame)
    if (x != null) match.current.setPlayerX(x)
    if (poseSwing(frame) && performance.now() - lastSwing.current > 280) {
      lastSwing.current = performance.now()
      if (match.current.swing(1)) playCue('stride')
    }
  }

  const session = useMotionSession({
    autoStart: true,
    dual: true,
    onMultiFrame: onMulti,
  })

  useEffect(() => {
    if (phase !== 'countdown') return
    playCue('beep')
    const id = window.setTimeout(() => {
      playCue('go')
      setPhase('play')
    }, 900)
    return () => window.clearTimeout(id)
  }, [phase])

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
    if (phase !== 'ready' && phase !== 'finish') return
    setPlayStyle(style)
    locker.current.clear()
    match.current = createTennisMatch({ humanRival: style === 'webcam2' })
    setSnap(match.current.snapshot())
    setPhase('ready')
    playCue('click')
  }

  const begin = async () => {
    await unlockAudio()
    match.current = createTennisMatch({ humanRival: playStyle === 'webcam2' })
    match.current.reset()
    setSnap(match.current.snapshot())
    if (playStyle === 'webcam2') {
      if (session.inputMode === 'keyboard') {
        // Keyboard 2P skips Kinect claim.
        locker.current.clear()
        setPhase('play')
        playCue('go')
        return
      }
      locker.current.clear()
      raiseHold.current = 0
      setClaimHold(0)
      setClaimHint('P1: step in and raise one hand high')
      setPhase('claim-p1')
      playCue('beep')
      return
    }
    setPhase('play')
    playCue('go')
  }

  const split = playStyle === 'webcam2' && (phase === 'play' || phase === 'countdown')
  const claiming = phase === 'claim-p1' || phase === 'claim-p2'

  return (
    <div className="wii-shell">
      <div className={`wii-stage ${split ? 'tennis-split-stage' : ''}`}>
        {split ? (
          <div className="tennis-split" aria-hidden="true">
            <div className="tennis-pane tennis-pane-p1">
              <div className="tennis-pane-label">P1</div>
              <TennisScene snapshot={snap} view="p1" />
            </div>
            <div className="tennis-pane tennis-pane-p2">
              <div className="tennis-pane-label tennis-pane-label-p2">P2</div>
              <TennisScene snapshot={snap} view="p2" />
            </div>
          </div>
        ) : (
          <div className="sprint-canvas" aria-hidden="true">
            <TennisScene snapshot={snap} view="solo" />
          </div>
        )}

        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Tennis</h1>
            <p className="wii-tagline">
              {playStyle === 'webcam2'
                ? 'Split screen · Kinect-style claim'
                : 'Wii-style court · lean + swing'}
            </p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
          </header>

          {(phase === 'play' || phase === 'finish' || phase === 'countdown') && (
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
              joints={boundOverlay.length ? boundOverlay : session.overlayJoints}
              dual={playStyle === 'webcam2'}
              poseCount={poseCount}
              tip={
                claiming
                  ? phase === 'claim-p1'
                    ? 'P1 raise hand'
                    : 'P2 raise hand'
                  : playStyle === 'webcam2'
                    ? 'Locked identities'
                    : 'Lean + swing'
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
                      ? 'Kinect-style setup: P1 raises a hand to claim the blue Mii, then P2 raises a hand for orange. Split screen follows — lean relative to your claim spot so the camera won’t swap you.'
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
                      onClick={() => void begin()}
                    >
                      Ready!
                    </button>
                  </div>
                  {session.cameraError && (
                    <p className="wii-error">{session.cameraError}</p>
                  )}
                </>
              )}

              {claiming && (
                <>
                  <p>
                    <strong>{phase === 'claim-p1' ? 'Player 1' : 'Player 2'}</strong>
                    : {claimHint}
                  </p>
                  <div className="wii-progress" aria-label="Claim progress">
                    <div className="wii-progress-track">
                      <div
                        className="wii-progress-fill"
                        style={{ width: `${claimHold}%` }}
                      />
                    </div>
                    <strong>{claimHold}%</strong>
                  </div>
                  <p className="wii-mode">
                    Seen in frame: <strong>{poseCount}</strong>
                  </p>
                </>
              )}

              {phase === 'countdown' && <p>Identities locked — play!</p>}
              {phase === 'play' && <p>{snap.message}</p>}

              {phase === 'finish' && (
                <>
                  <p>
                    {snap.message} {snap.score.player}-{snap.score.rival}
                  </p>
                  <button
                    type="button"
                    className="wii-btn wii-btn-go"
                    onClick={() => {
                      setPhase('ready')
                      locker.current.clear()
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
