import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import { Camera, ChevronRight, Keyboard, Pencil, Play, Users, Volume2, VolumeX } from 'lucide-react'
import { BOWLING_FRAMES } from '../sports/bowling/scoring'
import { POSE_CARDS } from '../sports/human-tetris/poses'
import { arcadeSports, type PortedSport } from './arcadeSports'
import { PosePicture } from './PosePicture'
import './console.css'

export type AvatarVariant = 'mint' | 'coral' | 'violet'
type Sport = 'bowling' | 'archery'
export type ArcadeMode = Sport | 'championship' | PortedSport | 'human-tetris' | 'boxing' | 'baseball'
type Mode = ArcadeMode

const modes: { id: Mode; name: string; format: string; players: string }[] = [
  { id: 'bowling', name: 'Bowling', format: `${BOWLING_FRAMES} frames`, players: '1 player' },
  { id: 'archery', name: 'Archery', format: 'Three arrows', players: '1 player' },
  ...(Object.keys(arcadeSports) as PortedSport[]).map(id => ({ id, name: arcadeSports[id].name, format: arcadeSports[id].format, players: '1 player' })),
  { id: 'boxing', name: 'Boxing', format: '30-second bout', players: '1 player' },
  { id: 'baseball', name: 'Baseball', format: 'Eight pitches', players: '1 player' },
  { id: 'human-tetris', name: 'Human Tetris', format: 'Full-body pose scan', players: '1 player' },
  { id: 'championship', name: 'Championship', format: 'Two events', players: '2–3 players' },
]

const mapDescriptions: Record<Exclude<Mode, 'human-tetris'>, string> = {
  bowling: 'Gameplay view down the bowling lane toward a full rack of pins',
  archery: 'Gameplay view of the bow, forest range, and target',
  sprint: arcadeSports.sprint.description,
  'table-tennis': arcadeSports['table-tennis'].description,
  boxing: 'Behind the local athlete in a brightly lit boxing ring',
  baseball: 'A batter and pitcher in the Motion Sports ballpark',
  championship: 'Three athletes on the championship medal podium',
}
const art = (name: string) => `${import.meta.env.BASE_URL}art/${name}.webp`

function SportPreview({ mode, eager = false }: { mode: Mode; eager?: boolean }) {
  if (mode === 'human-tetris') return <div className="ms-monitor-image ht-menu-preview"><PosePicture card={POSE_CARDS[1]} /></div>
  return <img className="ms-monitor-image" src={art('map-' + mode)} fetchPriority={eager ? 'high' : undefined} alt={mapDescriptions[mode]} />
}

function Wordmark() {
  return <span className="ms-wordmark">Motion <em>Sports</em></span>
}

function SportIcon({ mode }: { mode: Mode }) {
  return <svg viewBox="0 0 48 48" aria-hidden="true" className={`ms-sport-icon ms-symbol-${mode}`}>
    {mode === 'bowling' ? <>
      <path d="M30 5c-3 0-4 3-3 6 2 4 1 7-2 11-4 7-6 14-2 17 3 3 10 4 13 1 4-4 1-11-2-17-2-4-2-8 0-12 1-3 0-6-4-6Z" fill="#fffaf0" stroke="#507085" strokeWidth="1.8"/>
      <path d="m26 17 8 1-.7 3-8-1z" fill="#e57e64"/>
      <circle cx="16" cy="31" r="11" fill="#768cc1"/><path d="M7 32a11 11 0 0 0 19 4 11 11 0 0 1-19-4" fill="#536ba3"/>
      <g fill="#3e547f"><circle cx="13" cy="25" r="1.6"/><circle cx="17" cy="24.5" r="1.5"/><circle cx="16" cy="28.5" r="1.4"/></g>
    </> : mode === 'archery' ? <>
      <circle cx="22" cy="27" r="16" fill="#e97869" stroke="#ad5854" strokeWidth="1.5"/><circle cx="22" cy="27" r="11.4" fill="#fff8e4"/><circle cx="22" cy="27" r="7.2" fill="#ea8b73"/><circle cx="22" cy="27" r="3.5" fill="#f6d473"/>
      <path d="M22 27 39 9" stroke="#3c5867" strokeWidth="2.5" strokeLinecap="round"/><path d="m33 9 6-5 1 5 4 1-6 5-5-1z" fill="#4c9b96"/>
    </> : mode === 'sprint' ? <>
      <path d="m8 30 8-11 9 4 8-4c1 6 4 9 8 10 3 1 3 5-1 6H10c-5 0-5-3-2-5Z" fill="#df895e" stroke="#995940" strokeWidth="1.5"/>
      <path d="m17 24 5 3m-2-6 5 3M8 34h33" stroke="#fff3d3" strokeWidth="2.3"/>
    </> : mode === 'table-tennis' ? <>
      <path d="m20 27-12 12 3 3 13-12" fill="#bd916a" stroke="#846044" strokeWidth="1.5"/>
      <ellipse cx="26" cy="22" rx="10" ry="13" transform="rotate(40 26 22)" fill="#db7668" stroke="#9a564d" strokeWidth="1.7"/>
      <circle cx="37" cy="10" r="4.2" fill="#fff6df" stroke="#8d9ca4" strokeWidth="1.3"/>
    </> : mode === 'boxing' ? <>
      <path d="M13 28V17c0-7 5-11 13-11 9 0 14 6 14 14 0 6-3 9-9 11l-2 9H14l-2-10c-4-1-6-4-6-8s3-7 6-6" fill="#e47a65" stroke="#9e534b" strokeWidth="1.7"/>
      <path d="M14 33h16l-1 7H15Z" fill="#fff3d3"/><path d="M19 15c2-2 5-3 8-3" fill="none" stroke="#ffd3bb" strokeWidth="2.5" strokeLinecap="round"/>
    </> : mode === 'baseball' ? <>
      <path d="m8 37 5 4 27-25c3-3-2-9-5-6Z" fill="#bd9068" stroke="#856048" strokeWidth="1.5"/><path d="m8 36 5 5 5-6-4-4z" fill="#4d737b"/>
      <circle cx="13" cy="14" r="7" fill="#fff8e1" stroke="#8c9aa1" strokeWidth="1.3"/><path d="M9 9c3 2 3 8 0 10m8-10c-3 2-3 8 0 10" stroke="#d27866" strokeWidth="1.1" fill="none"/>
    </> : mode === 'human-tetris' ? <>
      <path d="M6 15V7h8m20 0h8v8M6 33v8h8m20 0h8v-8" fill="none" stroke="#3b8d8c" strokeWidth="2.6" strokeLinecap="round"/>
      <circle cx="24" cy="13" r="4" fill="#268984" />
      <path d="m13 16 4 7 7-3 7 3 4-7m-11 4v10m-1 0-6 8m7-8 7 8" fill="none" stroke="#268984" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </> : <>
      <path d="M15 11H7v5c0 6 4 10 11 11M33 11h8v5c0 6-4 10-11 11" fill="none" stroke="#a48443" strokeWidth="3.4"/>
      <path d="M13 8h22l-2 12c-1 5-4 9-8 10v5l7 3v3H16v-3l7-3v-5c-5-2-8-5-9-10z" fill="#edbf58" stroke="#ad8335" strokeWidth="1.5"/><path d="m18 11 3 14-4-5-1-9z" fill="#fff3aa"/>
    </>}
  </svg>
}

type FrameProps = {
  children: ReactNode
  onHome: () => void
  cameraStatus: string
  muted: boolean
  onToggleMute: () => void
  immersive?: boolean
  showHeader?: boolean
}

export function ConsoleFrame({ children, onHome, cameraStatus, muted, onToggleMute, immersive = false, showHeader = true }: FrameProps) {
  return <div className={`ms-console${immersive ? ' ms-immersive' : ''}`}>
    {showHeader && <header className="ms-header">
      <button type="button" className="ms-brand" onClick={onHome} aria-label="Motion Sports home"><Wordmark /></button>
      <div className="ms-header-tools">
        <span className="ms-camera" role="status"><Camera size={16} aria-hidden="true" />{cameraStatus}</span>
        <span className="ms-tool-rule" aria-hidden="true" />
        <button type="button" className="button icon-button ms-mute" onClick={onToggleMute} aria-label={muted ? 'Unmute sound' : 'Mute sound'} title={muted ? 'Unmute sound' : 'Mute sound'}>
          {muted ? <VolumeX size={19} aria-hidden="true" /> : <Volume2 size={19} aria-hidden="true" />}
        </button>
      </div>
    </header>}
    <div className="ms-content">{children}</div>
  </div>
}

export function TitleScreen({ onStart, onKeyboard, initialMode = 'bowling' }: { onStart: () => void; onKeyboard: () => void; initialMode?: Mode }) {
  const [preview, setPreview] = useState<Mode>(initialMode)
  return <main className="ms-menu ms-launch" aria-labelledby="ms-title">
    <div className="ms-menu-inner">
      <div className="ms-menu-heading"><h1 id="ms-title">Main menu</h1></div>
      <div className="ms-console-grid">
        <div className="ms-launch-controls">
          <h2 className="ms-welcome">Your body. <br />Your controller.</h2>
          <div className="ms-start-options">
            <button type="button" className="ms-choice ms-choice-primary" onClick={onStart}><span className="ms-control-disc"><Camera /></span><span>Play with camera</span><ChevronRight /></button>
            <button type="button" className="ms-choice" onClick={onKeyboard}><span className="ms-control-disc"><Keyboard /></span><span>Play with keyboard</span><ChevronRight /></button>
          </div>
        </div>
        <div className="ms-monitor ms-launch-monitor">
          <SportPreview mode={preview} eager />
          <div className="ms-lineup" role="group" aria-label="Preview a game">{modes.map(mode => <button type="button" key={mode.id} aria-pressed={mode.id === preview} onClick={() => setPreview(mode.id)}><SportIcon mode={mode.id}/><span>{mode.name}</span></button>)}</div>
        </div>
      </div>
    </div>
  </main>
}

export function ArcadeScreen({ playerName, onSelect, onEditPlayer }: {
  playerName: string
  onSelect: (mode: Mode) => void
  onEditPlayer: () => void
}) {
  const [selected, setSelected] = useState<Mode>('bowling')
  const group = useId()
  const current = modes.find(mode => mode.id === selected)!
  return <main className="ms-menu ms-arcade" aria-labelledby="ms-arcade-title">
    <div className="ms-menu-inner">
      <div className="ms-menu-heading">
        <h1 id="ms-arcade-title">Choose a sport</h1>
        <button type="button" className="button button-secondary ms-edit" onClick={onEditPlayer} aria-label={`Edit player ${playerName}`}><Users size={16}/><span>{playerName}</span><Pencil size={14}/></button>
      </div>
      <div className="ms-console-grid">
        <fieldset className="ms-mode-list"><legend className="ms-sr">Sports and championship</legend>
          {modes.map(mode => <label key={mode.id} className="ms-mode-option">
            <input type="radio" name={group} value={mode.id} checked={mode.id === selected} onChange={() => setSelected(mode.id)}/>
            <span className="ms-choice"><span className="ms-control-disc"><SportIcon mode={mode.id}/></span><span>{mode.name}</span><ChevronRight aria-hidden="true"/></span>
          </label>)}
        </fieldset>
        <div className="ms-monitor">
          <SportPreview mode={selected} />
          <div className="ms-preview-footer"><div><strong>{current.name}</strong><span>{current.format} · {current.players}</span></div>
            <button type="button" className="button button-primary" aria-label={`Play ${current.name}`} onClick={() => onSelect(selected)}><Play size={15} fill="currentColor" aria-hidden="true"/>Play</button>
          </div>
        </div>
      </div>
    </div>
  </main>
}

function atlas(variant: AvatarVariant) {
  return { backgroundImage: `url("${art('athlete-' + variant)}")` }
}

export function Avatar({ variant, className = '' }: { variant: AvatarVariant; className?: string }) {
  return <span className={`ms-athlete-sprite ms-avatar ${className}`} style={atlas(variant)} role="img" aria-label={`${variant} athlete`}/>
}

export function TutorialVisual({ sport, variant }: { sport: Sport; variant: AvatarVariant }) {
  const description = sport === 'bowling' ? 'Athlete dips and swings the bowling hand forward and up' : 'Athlete keeps the aiming arm steady, draws back and lowers the drawing wrist'
  return <div className={`ms-tutorial ms-tutorial-${sport}`}><span role="img" aria-label={description} className="ms-athlete-sprite ms-gesture" style={atlas(variant)}/></div>
}

type StandingsEntry = { id: string; name: string; avatar: AvatarVariant; rank: number; points: number }

export function Podium({ entries }: { entries: StandingsEntry[] }) {
  const ordered = [...entries].sort((a, b) => a.rank - b.rank)
  return <ol className="ms-podium" aria-label="Championship podium">
    {ordered.map((entry, index) => {
      const tied = ordered.some(other => other.id !== entry.id && other.rank === entry.rank)
      const style = { '--rise': `${Math.max(0, 3 - entry.rank) * 20}px` } as CSSProperties
      return <li key={entry.id} data-rank={entry.rank} className={`ms-place ms-place-${index}`} style={style}>
        <Avatar variant={entry.avatar} /><div className="ms-step">
          <span className="ms-rank">{tied ? 'Tied ' : ''}{['', '1st', '2nd', '3rd'][entry.rank] ?? entry.rank}</span>
          <strong>{entry.name}</strong><span className="ms-points">{entry.points} {entry.points === 1 ? 'point' : 'points'}</span>
        </div>
      </li>
    })}
  </ol>
}
