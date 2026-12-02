import { useMemo, useState } from 'react'
import { BasketballApp } from '../sports/basketball/BasketballApp'
import type { MiiCharacter } from '../shared/characters'
import type { DifficultyId } from '../shared/difficulty'
import { getDifficulty } from '../shared/difficulty'
import { bestScore, recordScore } from '../shared/scores'
import { playCue } from '../shared/audio'
import '../shared/wii.css'

type Props = {
  onBack: () => void
  character: MiiCharacter
  difficulty: DifficultyId
}

/** Three basketball score-attack legs — keeps main venue sports untouched. */
export function TournamentApp({ onBack, character, difficulty }: Props) {
  const profile = getDifficulty(difficulty)
  const [legIndex, setLegIndex] = useState(-1)
  const [scores, setScores] = useState<number[]>([])
  const [done, setDone] = useState(false)
  const high = bestScore('tournament', 'tournament', difficulty)
  const legs = 3

  const total = useMemo(
    () => scores.reduce((sum, n) => sum + n, 0),
    [scores],
  )

  const finishLeg = (score: number) => {
    const next = [...scores, score]
    setScores(next)
    playCue('beep')
    if (legIndex >= legs - 1) {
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
          {scores.map((score, i) => (
            <div key={i} className="arcade-tourney-row">
              <span>Basketball {i + 1}</span>
              <strong>{score}</strong>
            </div>
          ))}
          <div className="arcade-tourney-row arcade-tourney-total">
            <span>Total</span>
            <strong>{total}</strong>
          </div>
        </div>
        <div className="arcade-mode-row">
          <button type="button" className="arcade-chip arcade-chip-hot" onClick={onBack}>
            ← Plaza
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
          <h1>Circuit</h1>
          <p className="arcade-tag">
            {profile.label} · three basketball score-attack legs. Venue arcade sports
            stay on their main look via the plaza cards.
          </p>
        </div>
        <ol className="arcade-tourney-list">
          {[1, 2, 3].map((n) => (
            <li key={n}>
              <strong>Basketball {n}</strong>
              <span>Wrist-flick shooting score attack</span>
            </li>
          ))}
        </ol>
        <div className="arcade-mode-row">
          <button
            type="button"
            className="arcade-chip arcade-chip-hot"
            onClick={() => {
              playCue('go')
              setLegIndex(0)
            }}
          >
            Start circuit
          </button>
          <button type="button" className="arcade-chip" onClick={onBack}>
            ← Plaza
          </button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="arcade-tourney-banner">
        Tourney · Basketball {legIndex + 1}/{legs} · running total {total}
      </div>
      <BasketballApp
        character={character}
        difficulty={difficulty}
        mode="challenge"
        onBack={onBack}
        onFinished={finishLeg}
      />
    </div>
  )
}
