import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import { playCue, unlockAudio } from '../../shared/audio'
import type { MiiCharacter } from '../../shared/characters'
import { loadCharacter } from '../../shared/characters'
import { YouLoseBanner } from '../../shared/YouLoseBanner'
import type { DifficultyId, SportPlayMode } from '../../shared/difficulty'
import { RoleBanner } from '../../shared/RoleBanner'
import { bestScore, recordScore } from '../../shared/scores'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { createBaseballMatch, type BaseballSnapshot } from './match'
import { BaseballScene } from './BaseballScene'

type Props = {
  onBack?: () => void
  character?: MiiCharacter
  difficulty?: DifficultyId
  mode?: SportPlayMode
  onFinished?: (score: number) => void
}

type Sample = { t: number; x: number; y: number }

/**
 * Webcam preview is mirrored (selfie view). Pose joints are already mirrored
 * in X to match that preview, so the player's RIGHT hand sits on the RIGHT
 * side of the frame — use that hand for a right-handed batter.
 */
function batHand(frame: MotionFrame) {
  const rw = frame.joints.rightWrist
  const lw = frame.joints.leftWrist
  // Mirrored selfie: the batter's right hand is the wrist farther to the
  // right on screen — don't trust MediaPipe L/R labels alone.
  if (rw && lw && rw.confidence >= 0.2 && lw.confidence >= 0.2) {
    return rw.position.x >= lw.position.x ? rw : lw
  }
  if (rw && rw.confidence >= 0.2) return rw
  if (lw && lw.confidence >= 0.2) return lw
  return null
}

/**
 * Deliberate right-handed webcam swing only.
 * Needs a clear right→left whip (mirrored selfie coords).
 */
function createSwingDetector() {
  const history: Sample[] = []
  const WINDOW_MS = 280
  let lastSampleT = -1

  function observe(frame: MotionFrame) {
    if (frame.tMs === lastSampleT) return
    lastSampleT = frame.tMs
    const hand = batHand(frame)
    if (!hand) return
    history.push({ t: frame.tMs, x: hand.position.x, y: hand.position.y })
    while (history.length > 0 && frame.tMs - history[0]!.t > WINDOW_MS) {
      history.shift()
    }
  }

  function detect(frame: MotionFrame): number | null {
    observe(frame)

    const hand = batHand(frame)
    if (!hand) return null
    const elbow =
      hand === frame.joints.rightWrist
        ? frame.joints.rightElbow
        : hand === frame.joints.leftWrist
          ? frame.joints.leftElbow
          : frame.joints.rightElbow

    // Righty cut in mirrored space: negative X velocity (right → left).
    const handVx = hand.velocity.x
    const handSpeed = Math.hypot(hand.velocity.x, hand.velocity.y)
    const elbowVx = elbow && elbow.confidence >= 0.2 ? elbow.velocity.x : 0
    const slash = Math.min(handVx, elbowVx) // more negative = stronger righty slash
    const horiz = Math.max(Math.abs(handVx), Math.abs(elbowVx) * 0.85)

    let travelX = 0
    let deltaX = 0
    if (history.length >= 3) {
      let minX = history[0]!.x
      let maxX = history[0]!.x
      for (const sample of history) {
        minX = Math.min(minX, sample.x)
        maxX = Math.max(maxX, sample.x)
      }
      travelX = maxX - minX
      deltaX = history[history.length - 1]!.x - history[0]!.x
    }

    // Must be a real right-handed cut: travel + speed + right→left direction.
    if (travelX < 0.12 || horiz < 0.75 || handSpeed < 0.85) return null
    if (slash > -0.35 && deltaX > -0.06) return null
    return Math.min(1.2, 0.7 + horiz * 0.22 + travelX * 1.35)
  }

  function reset() {
    history.length = 0
    lastSampleT = -1
  }

  return { detect, reset }
}

export function BaseballApp({
  onBack,
  character,
  difficulty = 'normal',
  mode = 'classic',
  onFinished,
}: Props) {
  const athlete = character ?? loadCharacter()
  const match = useRef(createBaseballMatch({ difficulty, mode }))
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<BaseballSnapshot>(match.current.snapshot())
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const lastSwing = useRef(0)
  const lastPhase = useRef<string>('wait')
  const lastContacted = useRef(false)
  const recorded = useRef(false)
  const latestFrame = useRef<MotionFrame | null>(null)
  const swingDetector = useRef(createSwingDetector())
  const [motionHint, setMotionHint] = useState('Show your arms in frame')
  const high = bestScore('baseball', mode, difficulty)

  const trySwing = (power: number, fromCamera = false) => {
    if (phaseRef.current !== 'play') return false
    if (performance.now() - lastSwing.current < 400) return false
    const live = match.current.snapshot()
    // Webcam: only while the pitch is actually coming in — not on release.
    if (fromCamera) {
      if (live.phase !== 'pitch') return false
      if (live.ballT < 0.4 || live.ballT > 1.05) return false
    }
    const ok = match.current.swingBat(power)
    if (ok) {
      lastSwing.current = performance.now()
      playCue('whoosh')
      setSnap(match.current.snapshot())
      setMotionHint('Swing!')
    }
    return ok
  }

  const session = useMotionSession({
    autoStart: true,
    onFrame: (frame) => {
      latestFrame.current = frame
    },
  })

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (phaseRef.current !== 'play') return
      if (event.repeat) return
      const swingKey =
        event.code === 'Space' ||
        event.key === ' ' ||
        event.key.toLowerCase() === 'k' ||
        event.key.toLowerCase() === 'j'
      if (!swingKey) return
      event.preventDefault()
      trySwing(1)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])

  useEffect(() => {
    if (phase !== 'play') return
    let frame = 0
    let last = performance.now()
    let alive = true
    const tick = (now: number) => {
      if (!alive) return

      // Webcam swings: only evaluate during the pitch approach window.
      if (session.inputMode === 'camera' && latestFrame.current) {
        const live = match.current.snapshot()
        if (live.phase === 'wait') {
          swingDetector.current.reset()
          setMotionHint('Ready on your right — whip right → left')
        } else if (live.phase === 'pitch' && live.ballT >= 0.4 && live.ballT <= 1.05) {
          const power = swingDetector.current.detect(latestFrame.current)
          if (power) trySwing(power, true)
          else setMotionHint('Pitch in — right-hand whip across')
        } else if (live.phase === 'pitch' && live.ballT < 0.4) {
          swingDetector.current.reset()
          setMotionHint('Ball on the way… bat hand on your right')
        } else {
          setMotionHint('Right hand tracked (mirrored)')
        }
      }

      const steps = Math.min(30, Math.floor((now - last) / (1000 / 60)))
      for (let i = 0; i < steps; i += 1) match.current.step()
      if (steps > 0) last += steps * (1000 / 60)
      const next = match.current.snapshot()
      // Ball off the bat — solid crack every contact.
      if (next.contacted && !lastContacted.current) {
        playCue('bat')
        if (next.quality === 'foul') playCue('huh')
      }
      lastContacted.current = next.contacted
      if (next.phase === 'celebrate' && lastPhase.current !== 'celebrate') {
        playCue('homeRun')
      }
      if (
        next.quality === 'miss' &&
        lastPhase.current !== next.phase &&
        next.phase === 'flight'
      ) {
        playCue('whoosh')
        playCue('huh')
      }
      // Between pitches: villager “huh” as the batter resets, then the next pitch comes.
      if (next.phase === 'wait' && lastPhase.current !== 'wait') {
        playCue('huh')
        lastContacted.current = false
      }
      if (next.phase === 'pitch' && lastPhase.current === 'wait') {
        playCue('whoosh')
      }
      lastPhase.current = next.phase
      setSnap(next)
      if (next.over) {
        setPhase('finish')
        if (!recorded.current) {
          recorded.current = true
          recordScore({
            sport: 'baseball',
            mode,
            difficulty,
            score: next.score,
            detail: `${next.homeRuns} HR`,
          })
          onFinished?.(next.score)
        }
        playCue(next.lost ? 'lose' : next.won ? 'win' : 'finish')
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [phase, session.inputMode, difficulty, mode, onFinished])

  const start = async () => {
    await unlockAudio()
    swingDetector.current.reset()
    match.current = createBaseballMatch({ difficulty, mode })
    recorded.current = false
    setSnap(match.current.snapshot())
    setPhase('play')
    playCue('go')
  }

  const contactHint =
    snap.phase === 'pitch' || snap.phase === 'swinging'
      ? `Ball ${Math.round(Math.min(1, snap.ballT) * 100)}% in · swing ${Math.round(snap.swingProgress * 100)}%`
      : snap.phase === 'flight' && snap.contacted
        ? 'Tracking the ball…'
        : snap.phase === 'celebrate'
          ? 'Outta here!'
          : snap.phase === 'wait'
            ? 'Wait for the pitch — don’t swing at release'
            : snap.message

  return (
    <div className="wii-shell">
      <div className="wii-stage">
        <div className="sprint-canvas" aria-hidden="true">
          <BaseballScene snapshot={snap} character={athlete} />
        </div>
        {phase === 'finish' && snap.lost && (
          <YouLoseBanner
            detail={
              snap.strikeOut
                ? 'Three strikes — you’re out!'
                : `Needed ${snap.targetScore} pts · finished with ${snap.score}`
            }
            onAgain={() => {
              match.current = createBaseballMatch({ difficulty, mode })
              setSnap(match.current.snapshot())
              setPhase('ready')
            }}
            onBack={onBack}
          />
        )}
        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Baseball</h1>
            <p className="wii-tagline">
              {mode === 'challenge'
                ? 'Faster pitches · 3 strikes and you’re out'
                : 'Timing swing · 3 strikes and you’re out'}
            </p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
          </header>

          {phase === 'play' && snap.phase === 'celebrate' && (
            <RoleBanner
              title="HOME RUN!"
              detail="Tracked it all the way out of the park"
              tone="bat"
            />
          )}
          {phase === 'play' && snap.phase !== 'celebrate' && (
            <RoleBanner
              title="RIGHT-HANDED BATTER"
              detail="Mirrored cam: swing your RIGHT hand across — Space works too"
              tone="bat"
            />
          )}

          {(phase === 'play' || phase === 'finish') && (
            <div className="wii-stats">
              <div className="wii-bubble">
                <span>Score</span>
                <strong>{snap.score}</strong>
              </div>
              <div className="wii-bubble">
                <span>HR</span>
                <strong>{snap.homeRuns}</strong>
              </div>
              <div className="wii-bubble">
                <span>Strikes</span>
                <strong>
                  {snap.strikes}/3
                </strong>
              </div>
              <div className="wii-bubble">
                <span>{mode === 'challenge' ? 'Heat' : 'Goal'}</span>
                <strong>
                  {mode === 'challenge'
                    ? snap.pitchSpeedLabel
                    : `${snap.targetScore}`}
                </strong>
              </div>
            </div>
          )}

          <div className="wii-dock">
            <WebcamPreview
              video={session.previewVideo}
              tracking={session.tracking}
              joints={session.overlayJoints}
              tip={
                session.inputMode === 'keyboard'
                  ? 'Space or K to swing'
                  : motionHint
              }
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    You are the <strong>right-handed batter</strong>. The webcam
                    is mirrored like a mirror — hold the bat on your{' '}
                    <strong>right</strong> and whip <strong>right → left</strong>{' '}
                    when the pitch comes in (or press Space / K). Keep your arms
                    clearly in
                    frame.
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
                <>
                  <p>{snap.message}</p>
                  <p className="wii-meta">{contactHint}</p>
                  {session.inputMode === 'camera' && (
                    <p className="wii-meta">{motionHint}</p>
                  )}
                  <button
                    type="button"
                    className="wii-btn wii-btn-primary"
                    onClick={() => trySwing(1)}
                  >
                    Swing!
                  </button>
                </>
              )}
              {phase === 'finish' && !snap.lost && (
                <>
                  <p>
                    {snap.message} Final score {snap.score}. Best:{' '}
                    {Math.max(high, snap.score)}.
                  </p>
                  <button
                    type="button"
                    className="wii-btn wii-btn-go"
                    onClick={() => {
                      setPhase('ready')
                      match.current = createBaseballMatch({ difficulty, mode })
                      setSnap(match.current.snapshot())
                    }}
                  >
                    Play Again
                  </button>
                </>
              )}
              {phase === 'finish' && snap.lost && (
                <p className="wii-meta">Camera locked on your batter…</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
