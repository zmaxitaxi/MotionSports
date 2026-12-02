import { useState } from 'react'
import { AdventureApp } from '../sports/adventure/AdventureApp'
import { BaseballApp } from '../sports/baseball/BaseballApp'
import { BasketballApp } from '../sports/basketball/BasketballApp'
import { BowlingApp } from '../sports/bowling/BowlingApp'
import { PingPongApp } from '../sports/pingpong/PingPongApp'
import { SprintApp } from '../sports/sprint/SprintApp'
import { TennisApp } from '../sports/tennis/TennisApp'
import { CharacterSelect } from '../shared/CharacterSelect'
import {
  loadCharacter,
  loadPlayerName,
  saveCharacter,
  savePlayerName,
  type MiiCharacter,
} from '../shared/characters'
import {
  DIFFICULTIES,
  loadDifficulty,
  loadPlayMode,
  saveDifficulty,
  savePlayMode,
  type DifficultyId,
  type SportPlayMode,
} from '../shared/difficulty'
import { bestScore, recentScores } from '../shared/scores'
import { playCue } from '../shared/audio'
import '../shared/wii.css'
import './arcade.css'
import { OnlineLobby } from './OnlineLobby'
import { TournamentApp } from './TournamentApp'

export type SportId =
  | 'sprint'
  | 'pingpong'
  | 'tennis'
  | 'adventure'
  | 'baseball'
  | 'bowling'
  | 'basketball'

type PlazaView = 'plaza' | 'tournament' | 'online'

const SPORTS: Array<{
  id: SportId
  title: string
  blurb: string
  accent: string
  challenge?: boolean
}> = [
  {
    id: 'sprint',
    title: 'Sprint',
    blurb: '200 m · full-body run (legs required)',
    accent: '#4ea1ff',
  },
  {
    id: 'tennis',
    title: 'Tennis',
    blurb: 'Wii court · lean and swing',
    accent: '#7ed957',
  },
  {
    id: 'baseball',
    title: 'Baseball',
    blurb: 'Timing swing · challenge ramps heat',
    accent: '#f59e0b',
    challenge: true,
  },
  {
    id: 'basketball',
    title: 'Basketball',
    blurb: 'Hands up · wrist-flick shoot',
    accent: '#fb923c',
    challenge: true,
  },
  {
    id: 'bowling',
    title: 'Bowling',
    blurb: 'Aim · swing · knock pins down',
    accent: '#fb7185',
  },
  {
    id: 'pingpong',
    title: 'Table Tennis',
    blurb: '3D paddles · wrist aim',
    accent: '#ff8a3d',
  },
  {
    id: 'adventure',
    title: 'Adventure Run',
    blurb: 'Jump, lean, and duck',
    accent: '#a78bfa',
  },
]

export function ArcadeApp() {
  const [sport, setSport] = useState<SportId | null>(null)
  const [view, setView] = useState<PlazaView>('plaza')
  const [character, setCharacter] = useState<MiiCharacter>(() => loadCharacter())
  const [playerName, setPlayerName] = useState(() =>
    loadPlayerName(loadCharacter().name),
  )
  const [difficulty, setDifficulty] = useState<DifficultyId>(() => loadDifficulty())
  const [mode, setMode] = useState<SportPlayMode>(() => loadPlayMode())

  const pickCharacter = (next: MiiCharacter) => {
    setCharacter(next)
    saveCharacter(next)
    playCue('click')
  }

  const pickName = (name: string) => {
    setPlayerName(name)
    savePlayerName(name)
  }

  const pickDifficulty = (id: DifficultyId) => {
    setDifficulty(id)
    saveDifficulty(id)
    playCue('click')
  }

  const pickMode = (next: SportPlayMode) => {
    setMode(next)
    savePlayMode(next)
    playCue('click')
  }

  const back = () => {
    setSport(null)
    setView('plaza')
  }

  if (view === 'tournament') {
    return (
      <TournamentApp
        onBack={back}
        character={character}
        difficulty={difficulty}
      />
    )
  }

  if (view === 'online') {
    return (
      <OnlineLobby
        onBack={back}
        character={character}
        playerName={playerName}
        difficulty={difficulty}
        mode={mode}
      />
    )
  }

  if (sport === 'sprint') return <SprintApp onBack={back} />
  if (sport === 'pingpong') {
    return <PingPongApp onBack={back} difficulty={difficulty} />
  }
  if (sport === 'tennis') {
    return <TennisApp onBack={back} difficulty={difficulty} />
  }
  if (sport === 'adventure') return <AdventureApp onBack={back} />
  if (sport === 'baseball') {
    return (
      <BaseballApp
        onBack={back}
        character={character}
        difficulty={difficulty}
        mode={mode}
      />
    )
  }
  if (sport === 'basketball') {
    return (
      <BasketballApp
        onBack={back}
        character={character}
        difficulty={difficulty}
        mode={mode}
      />
    )
  }
  if (sport === 'bowling') {
    return <BowlingApp onBack={back} character={character} />
  }

  const recents = recentScores(5)
  const tourneyBest = bestScore('tournament', 'tournament', difficulty)

  return (
    <div className="arcade-shell">
      <div className="arcade-hero">
        <p className="wii-kicker">Motion Sports</p>
        <h1>Sports Plaza</h1>
        <p className="arcade-tag">
          Pick your Mii, set the heat, then play — solo, tourney, or friend-code
          online.
        </p>
      </div>

      <CharacterSelect
        selected={character}
        onSelect={pickCharacter}
        playerName={playerName}
        onPlayerName={pickName}
      />

      <section className="arcade-controls">
        <div>
          <p className="arcade-label">Difficulty</p>
          <div className="arcade-mode-row">
            {DIFFICULTIES.map((d) => (
              <button
                key={d.id}
                type="button"
                className={`arcade-chip ${difficulty === d.id ? 'arcade-chip-hot' : ''}`}
                onClick={() => pickDifficulty(d.id)}
                title={d.blurb}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="arcade-label">Play mode</p>
          <div className="arcade-mode-row">
            <button
              type="button"
              className={`arcade-chip ${mode === 'classic' ? 'arcade-chip-hot' : ''}`}
              onClick={() => pickMode('classic')}
            >
              Classic
            </button>
            <button
              type="button"
              className={`arcade-chip ${mode === 'challenge' ? 'arcade-chip-hot' : ''}`}
              onClick={() => pickMode('challenge')}
            >
              Score attack
            </button>
          </div>
          <p className="arcade-hint">
            Score attack: baseball pitches speed up; basketball rim tightens.
            Tennis / table tennis AI scales with difficulty.
          </p>
        </div>
      </section>

      <div className="arcade-mode-row arcade-special">
        <button
          type="button"
          className="arcade-chip arcade-chip-hot"
          onClick={() => {
            playCue('click')
            setView('tournament')
          }}
        >
          Tourney circuit
          {tourneyBest > 0 ? ` · best ${tourneyBest}` : ''}
        </button>
        <button
          type="button"
          className="arcade-chip"
          onClick={() => {
            playCue('click')
            setView('online')
          }}
        >
          Online · friend code
        </button>
      </div>

      <div className="arcade-grid">
        {SPORTS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="arcade-card"
            style={{ ['--card-accent' as string]: item.accent }}
            onClick={() => {
              playCue('click')
              setSport(item.id)
            }}
          >
            <span className="arcade-card-title">{item.title}</span>
            <span className="arcade-card-blurb">{item.blurb}</span>
            <span className="arcade-card-go">
              {item.challenge && mode === 'challenge' ? 'Attack' : 'Play'}
            </span>
          </button>
        ))}
      </div>

      {recents.length > 0 && (
        <div className="arcade-scores">
          <p className="arcade-label">Recent highs</p>
          <ul>
            {recents.map((entry, i) => (
              <li key={`${entry.at}-${i}`}>
                <span>
                  {entry.sport} · {entry.mode} · {entry.difficulty}
                </span>
                <strong>{entry.score}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="arcade-note">
        Playing as {playerName || character.name} on {difficulty}. Online rooms
        are 2 players (friend code). Each sport spells out your role on screen.
      </p>
    </div>
  )
}
