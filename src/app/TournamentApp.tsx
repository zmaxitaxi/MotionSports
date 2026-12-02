import { useMemo, useState } from 'react'
import { BaseballApp } from '../sports/baseball/BaseballApp'
import { BasketballApp } from '../sports/basketball/BasketballApp'
import { BowlingApp } from '../sports/bowling/BowlingApp'
import type { MiiCharacter } from '../shared/characters'
import type { DifficultyId } from '../shared/difficulty'
import { getDifficulty } from '../shared/difficulty'
import { bestScore, recordScore } from '../shared/scores'
import { playCue } from '../shared/audio'
import '../shared/wii.css'

type LegId = 'basketball' | 'baseball' | 'bowling'

const LEGS: Array<{ id: LegId; title: string; blurb: string }> = [
  {
    id: 'basketball',
    title: 'Basketball',
    blurb: 'Wrist-flick shooting score attack',
  },
  {
    id: 'baseball',
    title: 'Baseball',
    blurb: 'Escalating pitch speed challenge',
  },
  {
    id: 'bowling',
    title: 'Bowling',
    blurb: 'Knock down as many as you can',
  },
]

type Props = {
  onBack: () => void
  character: MiiCharacter
  difficulty: DifficultyId
}

export function TournamentApp({ onBack, character, difficulty }: Props) {
  const profile = getDifficulty(difficulty)
  const [legIndex, setLegIndex] = useState(-1)
  const [scores, setScores] = useState<number[]>([])
  const [done, setDone] = useState(false)
  const high = bestScore('tournament', 'tournament', difficulty)

  const total = useMemo(
    () => scores.reduce((sum, n) => sum + n, 0),
    [scores],
  )

  const finishLeg = (score: number) => {
    const next = [...scores, score]
    setScores(next)
    playCue('beep')
    if (legIndex >= LEGS.length - 1) {
      recordScore({
        sport: 'tournament',
        mode: 'tournament',
        difficulty,
        score: next.reduce((a, b) => a + b, 0),
        detail: next.join('+'),
      })
      setDone(true)
      playCue('win')
      return
    }
    setLegIndex((i) => i + 1)
  }

  if (done) {
    return (
      <div className="arcade-shell">
        <div className="arcade-hero">
          <p className="wii-kicker">Sports Tourney</p>
          <h1>Final Card</h1>
          <p className="arcade-tag">
            {profile.label} · total {total} pts
            {total >= high ? ' · NEW BEST!' : ` · best ${high}`}
          </p>
        </div>
        <div className="arcade-tourney-card">
          {LEGS.map((leg, i) => (
            <div key={leg.id} className="arcade-tourney-row">
              <span>{leg.title}</span>
              <strong>{scores[i] ?? 0}</strong>
            </div>
          ))}
          <div className="arcade-tourney-row arcade-tourney-total">
            <span>Total</span>
            <strong>{total}</strong>
          </div>
        </div>
        <div className="arcade-mode-row">
          <button type="button" className="arcade-chip" onClick={onBack}>
            Back to Plaza
          </button>
          <button
            type="button"
            className="arcade-chip arcade-chip-hot"
            onClick={() => {
              setScores([])
              setDone(false)
              setLegIndex(0)
              playCue('go')
            }}
          >
            Run it back
          </button>
        </div>
      </div>
    )
  }

  if (legIndex < 0) {
    return (
      <div className="arcade-shell">
        <div className="arcade-hero">
          <p className="wii-kicker">Sports Tourney</p>
          <h1>3-Game Circuit</h1>
          <p className="arcade-tag">
            Basketball → Baseball → Bowling on {profile.label}. Chase the high
            score.
          </p>
        </div>
        <ol className="arcade-tourney-list">
          {LEGS.map((leg) => (
            <li key={leg.id}>
              <strong>{leg.title}</strong>
              <span>{leg.blurb}</span>
            </li>
          ))}
        </ol>
        <div className="arcade-mode-row">
          <button type="button" className="arcade-chip" onClick={onBack}>
            Cancel
          </button>
          <button
            type="button"
            className="arcade-chip arcade-chip-hot"
            onClick={() => {
              setLegIndex(0)
              playCue('go')
            }}
          >
            Start tourney
          </button>
        </div>
      </div>
    )
  }

  const leg = LEGS[legIndex]!
  const bridge = (
    <div className="arcade-tourney-banner">
      Leg {legIndex + 1}/{LEGS.length}: {leg.title} · running total {total}
    </div>
  )

  if (leg.id === 'basketball') {
    return (
      <>
        {bridge}
        <BasketballApp
          character={character}
          difficulty={difficulty}
          mode="challenge"
          onBack={onBack}
          onFinished={finishLeg}
        />
      </>
    )
  }
  if (leg.id === 'baseball') {
    return (
      <>
        {bridge}
        <BaseballApp
          character={character}
          difficulty={difficulty}
          mode="challenge"
          onBack={onBack}
          onFinished={finishLeg}
        />
      </>
    )
  }
  return (
    <>
      {bridge}
      <BowlingApp
        character={character}
        onBack={onBack}
        onFinished={finishLeg}
      />
    </>
  )
}
