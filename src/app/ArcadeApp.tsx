import { useState } from 'react'
import { AdventureApp } from '../sports/adventure/AdventureApp'
import { BaseballApp } from '../sports/baseball/BaseballApp'
import { BowlingApp } from '../sports/bowling/BowlingApp'
import { PingPongApp } from '../sports/pingpong/PingPongApp'
import { SprintApp } from '../sports/sprint/SprintApp'
import { TennisApp } from '../sports/tennis/TennisApp'
import { CharacterSelect } from '../shared/CharacterSelect'
import {
  loadCharacter,
  saveCharacter,
  type MiiCharacter,
} from '../shared/characters'
import { playCue } from '../shared/audio'
import '../shared/wii.css'
import './arcade.css'

export type SportId =
  | 'sprint'
  | 'pingpong'
  | 'tennis'
  | 'adventure'
  | 'baseball'
  | 'bowling'

const SPORTS: Array<{
  id: SportId
  title: string
  blurb: string
  accent: string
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
    blurb: 'Timing swing · perfect = home run',
    accent: '#f59e0b',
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
  const [character, setCharacter] = useState<MiiCharacter>(() => loadCharacter())

  const pickCharacter = (next: MiiCharacter) => {
    setCharacter(next)
    saveCharacter(next)
    playCue('click')
  }

  const back = () => setSport(null)

  if (sport === 'sprint') {
    return <SprintApp onBack={back} />
  }
  if (sport === 'pingpong') {
    return <PingPongApp onBack={back} />
  }
  if (sport === 'tennis') {
    return <TennisApp onBack={back} />
  }
  if (sport === 'adventure') {
    return <AdventureApp onBack={back} />
  }
  if (sport === 'baseball') {
    return <BaseballApp onBack={back} character={character} />
  }
  if (sport === 'bowling') {
    return <BowlingApp onBack={back} character={character} />
  }

  return (
    <div className="arcade-shell">
      <div className="arcade-hero">
        <p className="wii-kicker">Motion Sports</p>
        <h1>Sports Plaza</h1>
        <p className="arcade-tag">
          Wii Sports energy — pick your Mii, then a game. Webcam or keyboard.
        </p>
      </div>

      <CharacterSelect selected={character} onSelect={pickCharacter} />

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
            <span className="arcade-card-go">Play</span>
          </button>
        ))}
      </div>
      <p className="arcade-note">
        Playing as {character.name}. Each sport spells out your role on screen.
      </p>
    </div>
  )
}
