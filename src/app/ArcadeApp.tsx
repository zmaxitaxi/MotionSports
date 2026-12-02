import { useState } from 'react'
import { PingPongApp } from '../sports/pingpong/PingPongApp'
import { SoccerApp } from '../sports/soccer/SoccerApp'
import { SprintApp } from '../sports/sprint/SprintApp'
import { TennisApp } from '../sports/tennis/TennisApp'
import '../shared/wii.css'
import './arcade.css'

export type SportId = 'sprint' | 'pingpong' | 'tennis' | 'soccer'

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
    id: 'pingpong',
    title: 'Table Tennis',
    blurb: '3D table · face off on one webcam',
    accent: '#ff8a3d',
  },
  {
    id: 'tennis',
    title: 'Tennis',
    blurb: 'Wii court · same-webcam doubles feel',
    accent: '#7ed957',
  },
  {
    id: 'soccer',
    title: 'Soccer',
    blurb: 'Penalties — kick with legs, catch with hands',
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
  if (sport === 'soccer') {
    return <SoccerApp onBack={() => setSport(null)} />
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
      </div>
      <p className="arcade-note">
        Same-webcam 2P works in every sport — stand left for P1, right for P2.
      </p>
    </div>
  )
}
