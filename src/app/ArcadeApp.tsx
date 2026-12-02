import { useState } from 'react'
import { AdventureApp } from '../sports/adventure/AdventureApp'
import { PingPongApp } from '../sports/pingpong/PingPongApp'
import { SprintApp } from '../sports/sprint/SprintApp'
import { TennisApp } from '../sports/tennis/TennisApp'
import '../shared/wii.css'
import './arcade.css'

export type SportId = 'sprint' | 'pingpong' | 'tennis' | 'adventure'

const SPORTS: Array<{
  id: SportId
  title: string
  blurb: string
  accent: string
}> = [
  {
    id: 'sprint',
    title: 'Sprint',
    blurb: '200 m dash — pump hard, go fast',
    accent: '#4ea1ff',
  },
  {
    id: 'pingpong',
    title: 'Table Tennis',
    blurb: '3D paddle — wrist aims over the table',
    accent: '#ff8a3d',
  },
  {
    id: 'tennis',
    title: 'Tennis',
    blurb: 'Wii-style court — lean and swing',
    accent: '#7ed957',
  },
  {
    id: 'adventure',
    title: 'Adventure Run',
    blurb: 'Full-body jump, lean, and duck',
    accent: '#ffd84d',
  },
]

export function ArcadeApp() {
  const [sport, setSport] = useState<SportId | null>(null)

  if (sport === 'sprint') {
    return <SprintApp onBack={() => setSport(null)} />
  }
  if (sport === 'pingpong') {
    return <PingPongApp onBack={() => setSport(null)} />
  }
  if (sport === 'tennis') {
    return <TennisApp onBack={() => setSport(null)} />
  }
  if (sport === 'adventure') {
    return <AdventureApp onBack={() => setSport(null)} />
  }

  return (
    <div className="arcade-shell">
      <div className="arcade-hero">
        <p className="wii-kicker">Motion Sports</p>
        <h1>Sports Plaza</h1>
        <p className="arcade-tag">
          Your body. Your controller. Pick a game — webcam or keyboard.
        </p>
      </div>
      <div className="arcade-grid">
        {SPORTS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="arcade-card"
            style={{ ['--card-accent' as string]: item.accent }}
            onClick={() => setSport(item.id)}
          >
            <span className="arcade-card-title">{item.title}</span>
            <span className="arcade-card-blurb">{item.blurb}</span>
            <span className="arcade-card-go">Play</span>
          </button>
        ))}
        <a className="arcade-card arcade-card-core" href={`${import.meta.env.BASE_URL}core/?sport=boxing`}>
          <span className="arcade-card-title">Boxing</span>
          <span className="arcade-card-blurb">Punch, block, and dodge in a 30-second match.</span>
          <span className="arcade-card-go">Play</span>
        </a>
        <a className="arcade-card arcade-card-core" href={`${import.meta.env.BASE_URL}core/?sport=baseball`}>
          <span className="arcade-card-title">Baseball</span>
          <span className="arcade-card-blurb">Time your swing and chase a home run over eight pitches.</span>
          <span className="arcade-card-go">Play</span>
        </a>
        <a className="arcade-card arcade-card-core" href={`${import.meta.env.BASE_URL}core/?sport=human-tetris`}>
          <span className="arcade-card-title">Human Tetris</span>
          <span className="arcade-card-blurb">Match the outline before the camera scans your pose.</span>
          <span className="arcade-card-go">Play</span>
        </a>
        <a className="arcade-card arcade-card-swordplay" href={`${import.meta.env.BASE_URL}src/sports/swordplay/`}>
          <span className="arcade-card-title">Swordplay</span>
          <span className="arcade-card-blurb">Swing, block, and knock your rival into the water. Best of three.</span>
          <span className="arcade-card-go">Play</span>
        </a>
        <a className="arcade-card arcade-card-core" href={`${import.meta.env.BASE_URL}core/`}>
          <span className="arcade-card-title">Motion Sports Arcade</span>
          <span className="arcade-card-blurb">Play Bowling, Archery, the solo sports, and the local championship with your avatar.</span>
          <span className="arcade-card-go">Play</span>
        </a>
      </div>
      <p className="arcade-note">
        Sprint includes Solo, Same-Mac 2P, and Online rooms — open Sprint to try.
      </p>
    </div>
  )
}
