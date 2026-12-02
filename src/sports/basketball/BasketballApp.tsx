import { useEffect, useRef, useState } from 'react'
import type { MotionFrame } from '../../motion/types'
import { playCue, unlockAudio } from '../../shared/audio'
import type { MiiCharacter } from '../../shared/characters'
import { loadCharacter } from '../../shared/characters'
import { LoseCryOverlay } from '../../shared/CryCloseup'
import type { DifficultyId, SportPlayMode } from '../../shared/difficulty'
import { RoleBanner } from '../../shared/RoleBanner'
import { bestScore, recordScore } from '../../shared/scores'
import { useMotionSession } from '../../shared/useMotionSession'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { BasketballScene } from './BasketballScene'
import { createBasketballMatch, type BasketballSnapshot } from './match'

type Props = {
  onBack?: () => void
  character?: MiiCharacter
  difficulty?: DifficultyId
  mode?: SportPlayMode
  onFinished?: (score: number) => void
}

type Sample = { t: number; y: number }

/** Hands-up set + sharp downward wrist flick = shoot. */
function createFlickDetector() {
  let setFrames = 0
  let lastT = -1
  const history: Sample[] = []

  function detect(frame: MotionFrame): number | null {
    if (frame.tMs === lastT) return null
    lastT = frame.tMs
    const rw = frame.joints.rightWrist
    const lw = frame.joints.leftWrist
    const re = frame.joints.rightElbow
    const le = frame.joints.leftElbow
    const wrist =
      rw && lw
        ? rw.position.y <= lw.position.y
          ? rw
          : lw
        : rw || lw
    const elbow =
      wrist === rw ? re : wrist === lw ? le : re || le
    if (!wrist || wrist.confidence < 0.2) {
      setFrames = 0
      return null
    }

    // MediaPipe Y grows downward — raised hands have smaller y.
    const raised =
      wrist.position.y < 0.48 &&
      (!elbow || elbow.confidence < 0.15 || wrist.position.y <= elbow.position.y + 0.02)

    history.push({ t: frame.tMs, y: wrist.position.y })
    while (history.length && frame.tMs - history[0]!.t > 220) history.shift()

    if (raised) setFrames += 1
    else setFrames = Math.max(0, setFrames - 2)

    if (setFrames < 4) return null

    // Flick = sudden downward snap (y increases quickly).
    const vy = wrist.velocity.y
    let travelY = 0
    if (history.length >= 3) {
      travelY = history[history.length - 1]!.y - history[0]!.y
    }
    if (vy < 1.05 && travelY < 0.07) return null

    setFrames = 0
    history.length = 0
    const power = Math.min(1.2, 0.7 + Math.max(vy, travelY * 8) * 0.22)
    return power
  }

  function aim(frame: MotionFrame): number {
    const ls = frame.joints.leftShoulder
    const rs = frame.joints.rightShoulder
    if (ls && rs && ls.confidence > 0.2 && rs.confidence > 0.2) {
      return Math.max(-1, Math.min(1, ((ls.position.x + rs.position.x) / 2 - 0.5) * 3))
    }
    const wrist = frame.joints.rightWrist || frame.joints.leftWrist
    if (wrist && wrist.confidence > 0.2) {
      return Math.max(-1, Math.min(1, (wrist.position.x - 0.5) * 2.4))
    }
    return 0
  }

  function reset() {
    setFrames = 0
    lastT = -1
    history.length = 0
  }

  return { detect, aim, reset }
}

export function BasketballApp({
  onBack,
  character,
  difficulty = 'normal',
  mode = 'classic',
  onFinished,
}: Props) {
  const athlete = character ?? loadCharacter()
  const match = useRef(
    createBasketballMatch({ difficulty, mode }),
  )
  const [phase, setPhase] = useState<'ready' | 'play' | 'finish'>('ready')
  const [snap, setSnap] = useState<BasketballSnapshot>(match.current.snapshot())
  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const lastShot = useRef(0)
  const lastMake = useRef<boolean | null>(null)
  const recorded = useRef(false)
  const latestFrame = useRef<MotionFrame | null>(null)
  const flick = useRef(createFlickDetector())
  const [hint, setHint] = useState('Raise both hands to set')
  const high = bestScore('basketball', mode, difficulty)

  const tryShoot = (power: number) => {
    if (phaseRef.current !== 'play') return false
    if (performance.now() - lastShot.current < 500) return false
    const ok = match.current.shoot(power)
    if (ok) {
      lastShot.current = performance.now()
      playCue('whoosh')
      setSnap(match.current.snapshot())
      setHint('Ball’s up!')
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
      if (event.code === 'Space' || event.key === ' ' || event.key.toLowerCase() === 'k') {
        event.preventDefault()
        tryShoot(1)
      }
      if (event.key === 'ArrowLeft') match.current.setAim(match.current.snapshot().aimX - 0.12)
      if (event.key === 'ArrowRight') match.current.setAim(match.current.snapshot().aimX + 0.12)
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

      if (session.inputMode === 'camera' && latestFrame.current) {
        const live = match.current.snapshot()
        match.current.setAim(flick.current.aim(latestFrame.current))
        if (live.phase === 'set') {
          const power = flick.current.detect(latestFrame.current)
          if (power) tryShoot(power)
          else setHint('Hands up — flick wrist down to shoot')
        } else if (live.phase === 'wait') {
          flick.current.reset()
          setHint('Get set…')
        }
      }

      const steps = Math.min(30, Math.floor((now - last) / (1000 / 60)))
      for (let i = 0; i < steps; i += 1) match.current.step()
      if (steps > 0) last += steps * (1000 / 60)
      const next = match.current.snapshot()
      if (next.lastMake === true && lastMake.current !== true && next.phase === 'result') {
        playCue('swish')
        playCue('cheer')
      } else if (
        next.lastMake === false &&
        lastMake.current !== false &&
        next.phase === 'result'
      ) {
        playCue(next.bounces > 0 ? 'rim' : 'whoosh')
        playCue('villager')
      }
      lastMake.current = next.lastMake
      setSnap(next)
      if (next.over) {
        setPhase('finish')
        if (!recorded.current) {
          recorded.current = true
          recordScore({
            sport: 'basketball',
            mode,
            difficulty,
            score: next.score,
            detail: next.lost
              ? next.strikes >= 3
                ? 'strikeout'
                : 'short'
              : `${next.makes} makes`,
          })
          onFinished?.(next.score)
        }
        playCue(next.lost ? 'lose' : next.won ? 'cheer' : 'finish')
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
    match.current = createBasketballMatch({ difficulty, mode })
    flick.current.reset()
    recorded.current = false
    lastMake.current = null
    setSnap(match.current.snapshot())
    setPhase('play')
    playCue('go')
  }

  if (phase === 'finish' && snap.lost) {
    return (
      <LoseCryOverlay
        character={athlete}
        title="You lose…"
        detail={
          snap.strikes >= 3
            ? 'Three strikes — your Mii needs a moment…'
            : `${snap.message} Your Mii is crushed.`
        }
        onAgain={() => {
          match.current = createBasketballMatch({ difficulty, mode })
          setSnap(match.current.snapshot())
          setPhase('ready')
        }}
        onBack={onBack}
      />
    )
  }

  return (
    <div className="wii-shell">
      <div className="wii-stage">
        <div className="sprint-canvas" aria-hidden="true">
          <BasketballScene snapshot={snap} character={athlete} />
        </div>
        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Basketball</h1>
            <p className="wii-tagline">
              {mode === 'challenge'
                ? 'Score attack · 3 strikes and you’re out'
                : 'Wrist flick · 3 strikes and you’re out'}
            </p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
          </header>

          <RoleBanner
            title="THE SHOOTER"
            detail="Raise hands to set, then flick — miss 3 in a row and you’re out"
            tone="bat"
          />

          {(phase === 'play' || phase === 'finish') && (
            <div className="wii-stats">
              <div className="wii-bubble">
                <span>Score</span>
                <strong>{snap.score}</strong>
              </div>
              <div className="wii-bubble">
                <span>Makes</span>
                <strong>{snap.makes}</strong>
              </div>
              <div className="wii-bubble">
                <span>Strikes</span>
                <strong>
                  {snap.strikes}/3
                </strong>
              </div>
              <div className="wii-bubble">
                <span>Best</span>
                <strong>{Math.max(high, snap.score)}</strong>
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
                  ? 'Space to shoot · ← → aim'
                  : hint
              }
            />
            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <p>
                    Pure shooting. Get into a set (hands up), then{' '}
                    <strong>flick your wrist down</strong> to release. Lean to
                    aim — off-center shots can rim out, bank, or bounce in.
                    <strong> Three misses in a row</strong> and you lose (cry
                    cam). Harder difficulty = smaller rim.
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
                  <p className="wii-meta">{hint}</p>
                  <button
                    type="button"
                    className="wii-btn wii-btn-primary"
                    onClick={() => tryShoot(1)}
                  >
                    Shoot!
                  </button>
                </>
              )}
              {phase === 'finish' && (
                <>
                  <p>
                    {snap.message} Best this difficulty: {Math.max(high, snap.score)}.
                  </p>
                  <button
                    type="button"
                    className="wii-btn wii-btn-go"
                    onClick={() => {
                      setPhase('ready')
                      match.current = createBasketballMatch({ difficulty, mode })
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
