import { useEffect, useRef, useState } from 'react'
import { DEMO_CALIBRATION } from '../../motion/demoProfile'
import { createStrideRecognizer } from './motion'
import { createSprintRace, type SprintSnapshot } from './race'
import { SprintScene } from './SprintScene'
import './sprint.css'

type Phase = 'ready' | 'countdown' | 'racing' | 'finish'

const emptySnapshot = (): SprintSnapshot => ({
  running: false,
  elapsedMs: 0,
  place: null,
  playerFinished: false,
  allFinished: false,
  runners: [
    { id: 'player', distance: 0, speed: 0, finishTimeMs: null },
    { id: 'rivalA', distance: 0, speed: 0, finishTimeMs: null },
    { id: 'rivalB', distance: 0, speed: 0, finishTimeMs: null },
  ],
})

function formatTime(ms: number): string {
  return (ms / 1000).toFixed(2)
}

function placeLabel(place: number | null): string {
  if (place === 1) return '1st'
  if (place === 2) return '2nd'
  if (place === 3) return '3rd'
  return '—'
}

export function SprintApp() {
  const recognizer = useRef(createStrideRecognizer(DEMO_CALIBRATION))
  const race = useRef(createSprintRace())
  const [phase, setPhase] = useState<Phase>('ready')
  const [countdown, setCountdown] = useState(3)
  const [snapshot, setSnapshot] = useState<SprintSnapshot>(emptySnapshot)
  const [hint, setHint] = useState('Tap Ready, then mash A / D to stride.')

  useEffect(() => {
    if (phase !== 'countdown') return
    setCountdown(3)
    const ticks = [3, 2, 1]
    let index = 0
    const id = window.setInterval(() => {
      index += 1
      if (index >= ticks.length) {
        window.clearInterval(id)
        recognizer.current.reset()
        race.current.reset()
        race.current.start()
        setPhase('racing')
        setHint('Alternate A and D. Keep a steady cadence.')
        return
      }
      setCountdown(ticks[index]!)
    }, 700)
    return () => window.clearInterval(id)
  }, [phase])

  useEffect(() => {
    if (phase !== 'racing') return

    let frame = 0
    let last = performance.now()
    let alive = true

    const tick = (now: number) => {
      if (!alive) return
      const elapsed = now - last
      // Catch up at 60 Hz from wall clock so keyboard play stays fair.
      const steps = Math.min(4, Math.floor(elapsed / (1000 / 60)))
      for (let i = 0; i < steps; i += 1) {
        race.current.step()
      }
      if (steps > 0) last += steps * (1000 / 60)
      const next = race.current.snapshot()
      setSnapshot(next)
      if (next.playerFinished) {
        setPhase('finish')
        setHint('Race complete. Play again when you are ready.')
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (phase !== 'racing') return
      const key = event.key.toLowerCase()
      if (key !== 'a' && key !== 'd') return
      const stride = recognizer.current.keyStride(
        key === 'a' ? 'left' : 'right',
        race.current.snapshot().elapsedMs,
        event.repeat,
      )
      if (stride) race.current.acceptStride(stride)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [phase])

  const onReady = () => {
    recognizer.current.reset()
    race.current.reset()
    setSnapshot(emptySnapshot())
    setPhase('countdown')
    setHint('Get set…')
  }

  const onPlayAgain = () => {
    recognizer.current.reset()
    race.current.reset()
    setSnapshot(emptySnapshot())
    setPhase('ready')
    setHint('Tap Ready, then mash A / D to stride.')
  }

  const player = snapshot.runners.find((runner) => runner.id === 'player')!

  return (
    <div className="sprint-shell">
      <div className="sprint-stage">
        <SprintScene snapshot={snapshot} />
        <div className="sprint-hud">
          <header className="sprint-brand">
            <p className="sprint-kicker">Motion Sports</p>
            <h1>Sprint</h1>
          </header>

          {phase === 'countdown' && (
            <div className="sprint-countdown" aria-live="assertive">
              {countdown}
            </div>
          )}

          {(phase === 'racing' || phase === 'finish') && (
            <div className="sprint-stats">
              <div>
                <span>Place</span>
                <strong>{placeLabel(snapshot.place)}</strong>
              </div>
              <div>
                <span>Time</span>
                <strong>
                  {formatTime(
                    player.finishTimeMs ?? snapshot.elapsedMs,
                  )}
                  s
                </strong>
              </div>
              <div>
                <span>Speed</span>
                <strong>{player.speed.toFixed(1)} m/s</strong>
              </div>
            </div>
          )}

          <div className="sprint-panel">
            {phase === 'ready' && (
              <>
                <p>
                  Sit or stand still. Race 100 m against two computer runners.
                  Alternate <kbd>A</kbd> and <kbd>D</kbd> for left and right
                  strides — same cadence rules as the webcam recognizer.
                </p>
                <button type="button" className="sprint-cta" onClick={onReady}>
                  Ready
                </button>
              </>
            )}
            {phase === 'countdown' && <p>{hint}</p>}
            {phase === 'racing' && (
              <p>
                {hint} Distance {player.distance.toFixed(1)} m.
              </p>
            )}
            {phase === 'finish' && (
              <>
                <p>
                  Finished in{' '}
                  <strong>
                    {formatTime(player.finishTimeMs ?? snapshot.elapsedMs)}s
                  </strong>{' '}
                  — {placeLabel(snapshot.place)} place.
                </p>
                <button
                  type="button"
                  className="sprint-cta"
                  onClick={onPlayAgain}
                >
                  Play Again
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
