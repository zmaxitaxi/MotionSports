import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { lazy, Suspense, type FormEvent } from 'react'
import { ArrowRight, Camera, Keyboard, RotateCcw, Trophy } from 'lucide-react'
import { matchReducer, newMatch, SPORTS, standings } from '../championship/match'
import type { AvatarVariant, Match, Mode, Player, Turn } from '../championship/match'
import { cameraMessage, connectCamera } from '../motion/camera'
import type { CameraConnection, CameraFrame } from '../motion/camera'
import { createCalibration } from '../motion/tracking'
import type { Calibration, Sport } from '../motion/types'
import { muteAudio, playCue, unlockAudio } from '../shared/audio'
import { personalBest, savePersonalBest } from '../shared/records'
import { bowlingCard } from '../sports/bowling/scoring'
import { ArcadeScreen, Avatar, ConsoleFrame, Podium, TitleScreen, TutorialVisual } from '../visuals/Console'
import type { ArcadeMode } from '../visuals/Console'
import CameraPreview from './CameraPreview'
import Game from './Game'
import './app.css'

import type { PortedSport } from '../visuals/arcadeSports'

const ArcadeGame = lazy(() => import('../visuals/ArcadeGame'))
const HumanTetrisGame = lazy(() => import('../visuals/HumanTetrisGame'))
const BoxingBout = lazy(() => import('../visuals/BoxingBout'))
const BaseballGame = lazy(() => import('../visuals/BaseballGame'))

const variants: { color: AvatarVariant; label: string }[] = [
  { color: 'mint', label: 'Mint' }, { color: 'coral', label: 'Coral' }, { color: 'violet', label: 'Violet' },
]
const makePlayer = (slot: number): Player => ({
  id: 'player-' + slot, name: 'Player ' + slot, avatar: variants[slot - 1].color, dominantHand: 'right',
})
const profileKey = (player: Player) => player.id + ':' + player.name.normalize('NFKC').toLocaleLowerCase() + ':' + player.dominantHand
const tutorial: Record<Sport, string[]> = {
  bowling: ['Use the five seconds to move your throwing hand left or right and aim.', 'Hold your hand inside the ring, then swing back to load.', 'Swing forward and up to release. Snap your wrist left or right at release to hook the ball.'],
  archery: ['Hold your drawing hand anywhere inside the ring to start.', 'Aim with one hand. Pinch thumb and index finger on the other and draw back.', 'When the grip locks, separate thumb and index finger to shoot.'],
}

type InputMode = 'camera' | 'keyboard'
type Page = 'title' | 'profile' | 'arcade' | 'roster' | 'match' | 'ported-game' | 'human-tetris' | 'boxing' | 'baseball'
type DirectSport = 'baseball' | 'boxing' | 'human-tetris'

function entrySport(): DirectSport | null {
  if (typeof window === 'undefined') return null
  const sport = new URLSearchParams(window.location.search).get('sport')
  return sport === 'baseball' || sport === 'boxing' || sport === 'human-tetris' ? sport : null
}

type Target = { kind: 'arcade' } | { kind: 'turn'; id: number } | { kind: 'resume' }
type Setup = { player: Player; target: Target; progress: number }
type Pending = Setup & { engine: ReturnType<typeof createCalibration> }

function ProfileFields({ player, onChange, compact = false }: { player: Player; onChange: (player: Player) => void; compact?: boolean }) {
  return <div className={compact ? 'player-fields compact-fields' : 'player-fields'}>
    <label className="form-field"><span>Name</span>
      <input required maxLength={20} value={player.name} onChange={event => onChange({ ...player, name: event.target.value })}
        aria-label={compact ? player.id.replace('player-', 'Player ') + ' name' : 'Player name'} />
    </label>
    <fieldset>
      <legend>Avatar</legend>
      <div className="avatar-options">{variants.map(({ color, label }) => <button type="button" className="avatar-option"
        aria-label={label + ' avatar'} aria-pressed={player.avatar === color} key={color}
        onClick={() => onChange({ ...player, avatar: color })}>
        <Avatar variant={color} /><span>{label}</span>
      </button>)}</div>
    </fieldset>
    <fieldset>
      <legend>Dominant hand</legend>
      <div className="segmented-control">{(['left', 'right'] as const).map(hand => (
        <button type="button" aria-pressed={player.dominantHand === hand} key={hand}
          onClick={() => onChange({ ...player, dominantHand: hand })}>{hand === 'left' ? 'Left' : 'Right'}</button>
      ))}</div>
    </fieldset>
  </div>
}

function StandingsTable({ match }: { match: Match }) {
  const rows = standings(match.players, match.scores)
  return <div className="result-scroll"><table className="result-table" aria-label="Event scores">
    <thead><tr><th scope="col">Player</th><th scope="col">Bowling</th><th scope="col">Archery</th><th scope="col">Points</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.id}>
      <th scope="row">{row.name}</th>
      {(['bowling', 'archery'] as const).map(sport => <td key={sport}>
        {row.events[sport]?.score ?? '–'}
        {!!row.events[sport]?.points && <span className="event-points"> +{row.events[sport]?.points} pts</span>}
      </td>)}
      <td><strong>{row.points}</strong></td>
    </tr>)}</tbody>
  </table></div>
}

function ResultCard({ match, onAdvance, onAgain, onArcade }: {
  match: Match; onAdvance: () => void; onAgain: () => void; onArcade: () => void
}) {
  const turn = match.turns[match.cursor]
  const result = match.scores.at(-1)!
  const done = match.phase === 'finished'
  const championship = match.mode === 'championship'
  const next = match.turns[match.cursor + 1]
  const best = personalBest(turn.player.name, turn.sport)
  return <main className={'screen-panel result-panel' + (championship ? ' championship-result' : '')}>
    {championship && done ? <>
      <Trophy className="result-trophy" size={30} aria-hidden="true" />
      <h1 className="screen-heading">Championship results</h1>
      <Podium entries={standings(match.players, match.scores)} />
    </> : <>
      <p className="eyebrow">{SPORTS[turn.sport]} · {turn.player.name}</p>
      <h1 className="screen-heading">{championship ? 'Event score' : 'Round complete'}</h1>
      <div className="result-number" aria-label={'Final score ' + result.score}>{result.score}</div>
      <p className="result-best">Personal best <strong>{best ?? result.score}</strong></p>
      {turn.sport === 'bowling' ? <ol className="result-list result-attempts">
        {bowlingCard(result.attempts).frames.map((frame, i) => <li key={i}>
          <span>Frame {i + 1}</span><strong>{frame.marks.join('  ')}</strong><span>{frame.score} pts</span>
        </li>)}
      </ol> : <ol className="result-list result-attempts">
        {result.attempts.map((score, i) => <li key={i}><span>Arrow {i + 1}</span><strong>{score}</strong><span>points</span></li>)}
      </ol>}
    </>}
    {championship && <StandingsTable match={match} />}
    <div className="actions result-actions">
      {done
        ? <button type="button" className="button button-primary" onClick={onAgain}><RotateCcw size={17} /> {championship ? 'Rematch' : 'Play again'}</button>
        : <button type="button" className="button button-primary" onClick={onAdvance}>{next.sport === turn.sport ? 'Next player' : 'Next event'} <ArrowRight size={17} /></button>}
      <button type="button" className="button button-secondary" onClick={onArcade}>Back to arcade</button>
    </div>
  </main>
}

export default function App() {
  const [page, go] = useState<Page>('title')
  const [entry] = useState(entrySport)
  const pendingEntry = useRef(entry)
  const [portedSport, setPortedSport] = useState<PortedSport>('sprint')
  const [mode, setMode] = useState<InputMode>('camera')
  const [player, setPlayer] = useState(() => makePlayer(1))
  const [roster, setRoster] = useState(() => [makePlayer(1), makePlayer(2)])
  const [rosterError, setRosterError] = useState('')
  const [match, dispatch] = useReducer(matchReducer, null)
  const [muted, setMuted] = useState(false)
  const [connection, setConnection] = useState<CameraConnection>()
  const [startingCamera, setStartingCamera] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [setup, setSetup] = useState<Setup | null>(null)
  const [profiles, setProfiles] = useState<Record<string, Calibration>>({})
  const nextTurn = useRef(1)
  const pending = useRef<Pending | null>(null)
  const capture = useRef<AbortController | null>(null)
  const cameraChoice = useRef<string | undefined>(undefined)
  const lastPose = useRef<CameraFrame | null>(null)
  const readPose = useCallback(() => lastPose.current, [])

  useEffect(() => () => capture.current?.abort(), [])

  const enterArcade = useCallback(() => {
    go(pendingEntry.current ?? 'arcade')
    pendingEntry.current = null
  }, [])

  const continueTo = useCallback((target: Target) => {
    setSetup(null)
    if (target.kind === 'arcade') enterArcade()
    if (target.kind === 'turn') dispatch({ type: 'play', turnId: target.id })
  }, [enterArcade])

  const onPose = useCallback((frame: CameraFrame) => {
    lastPose.current = frame
    const current = pending.current
    if (!current) return
    const profile = current.engine.update(frame.sample)
    if (profile) {
      setProfiles(all => ({ ...all, [profileKey(current.player)]: profile }))
      pending.current = null
      playCue('go')
      continueTo(current.target)
    } else {
      const progress = Math.floor(current.engine.progress() * 5) * 20
      if (progress !== current.progress) {
        current.progress = progress
        setSetup({ player: current.player, target: current.target, progress })
      }
    }
  }, [continueTo])

  function stopCamera() {
    capture.current?.abort()
    capture.current = null
    lastPose.current = null
    setConnection(undefined)
    setStartingCamera(false)
    setCameraError('')
  }

  function startCamera(deviceId = cameraChoice.current, keyboardFallback = true) {
    stopCamera()
    unlockAudio()
    const controller = new AbortController()
    capture.current = controller
    setStartingCamera(true)
    const failed = (error: unknown) => {
      if (controller.signal.aborted || capture.current !== controller) return
      lastPose.current = null
      setConnection(undefined)
      setStartingCamera(false)
      setCameraError(cameraMessage(error, keyboardFallback))
    }
    void connectCamera(controller.signal, onPose, failed, deviceId).then(active => {
      if (controller.signal.aborted || capture.current !== controller) active.close()
      else {
        setConnection(active)
        setStartingCamera(false)
      }
    }).catch(failed)
  }

  function calibrate(person: Player, target: Target) {
    const next: Setup = { player: person, target, progress: 0 }
    pending.current = { ...next, engine: createCalibration(person.dominantHand) }
    setSetup(next)
    if (!connection && !startingCamera) startCamera()
  }

  function chooseCamera(id: string) {
    cameraChoice.current = id
    const next = pending.current
    if (next) {
      pending.current = { ...next, progress: 0, engine: createCalibration(next.player.dominantHand) }
      setSetup({ player: next.player, target: next.target, progress: 0 })
    }
    startCamera(id)
  }

  function useKeyboard() {
    const target = pending.current?.target
    pending.current = null
    setSetup(null)
    setMode('keyboard')
    stopCamera()
    if (target) continueTo(target)
  }

  function home() {
    pendingEntry.current = null
    pending.current = null
    setSetup(null)
    stopCamera()
    dispatch({ type: 'clear' })
    go('title')
  }

  function backToArcade() {
    pending.current = null
    setSetup(null)
    if (startingCamera || (page === 'human-tetris' && mode === 'keyboard')) stopCamera()
    dispatch({ type: 'clear' })
    go('arcade')
  }

  function openProfile(nextMode: InputMode) {
    unlockAudio()
    setMode(nextMode)
    go('profile')
  }

  function confirmProfile(event: FormEvent) {
    event.preventDefault()
    const person = { ...player, name: player.name.trim() || 'Player 1' }
    setPlayer(person)
    if (mode === 'camera' && pendingEntry.current === 'human-tetris') {
      enterArcade()
      startCamera(undefined, false)
    } else if (mode === 'camera') calibrate(person, { kind: 'arcade' })
    else enterArcade()
  }

  function launchMatch(selected: Mode, players: Player[]) {
    unlockAudio()
    const fresh = newMatch(selected, players, nextTurn.current)
    nextTurn.current += fresh.turns.length
    dispatch({ type: 'new', match: fresh })
    go('match')
    if (mode === 'camera' && selected !== 'championship') beginTurn(fresh.turns[0])
  }

  function select(selected: ArcadeMode) {
    if (selected === 'boxing' || selected === 'baseball') {
      unlockAudio()
      go(selected)
      return
    }
    if (selected === 'human-tetris') {
      go('human-tetris')
      return
    }
    if (selected === 'sprint' || selected === 'table-tennis') {
      unlockAudio()
      setPortedSport(selected)
      go('ported-game')
      return
    }
    if (selected === 'championship') {
      setRoster(current => [player, ...current.slice(1)])
      setRosterError('')
      go('roster')
    } else launchMatch(selected, [player])
  }

  function confirmRoster(event: FormEvent) {
    event.preventDefault()
    const cleaned = roster.map((person, i) => ({ ...person, name: person.name.trim() || 'Player ' + (i + 1) }))
    if (new Set(cleaned.map(person => person.name.toLocaleLowerCase())).size !== cleaned.length) {
      setRosterError('Choose a different name for each player.')
      return
    }
    setRoster(cleaned)
    setPlayer(cleaned[0])
    launchMatch('championship', cleaned)
  }

  function beginTurn(turn: Turn) {
    unlockAudio()
    if (mode === 'camera' && (!connection || !profiles[profileKey(turn.player)])) {
      calibrate(turn.player, { kind: 'turn', id: turn.id })
    } else dispatch({ type: 'play', turnId: turn.id })
  }

  const turn = match?.turns[match.cursor]
  const playing = page === 'match' && match?.phase === 'playing'
  const Venue = page === 'baseball' ? BaseballGame : page === 'boxing' ? BoxingBout : null
  const cameraStatus = connection ? 'Camera active' : startingCamera ? 'Starting camera'
    : mode === 'keyboard' && page !== 'human-tetris' ? 'Keyboard' : 'Camera off'

  return <ConsoleFrame onHome={home} cameraStatus={cameraStatus} muted={muted} immersive={playing || page === 'ported-game' || !!Venue} showHeader={page !== 'human-tetris'}
    onToggleMute={() => { unlockAudio(); muteAudio(!muted); setMuted(!muted) }}>
    {page === 'title' && <TitleScreen onStart={() => openProfile('camera')} onKeyboard={() => openProfile('keyboard')} initialMode={entry ?? undefined} />}
    {page === 'profile' && !setup && <main className="screen-panel profile-panel">
      <h1 className="screen-heading">Choose your player</h1>
      <form onSubmit={confirmProfile}>
        <ProfileFields player={player} onChange={setPlayer} />
        <div className="actions">
          <button type="submit" className="button button-primary">
            {mode === 'camera' ? <Camera size={18} /> : <ArrowRight size={18} />}
            {mode === 'camera' ? 'Enable camera' : 'Enter arcade'}
          </button>
          {mode === 'camera' && <button type="button" className="button button-secondary" onClick={() => { useKeyboard(); enterArcade() }}>
            <Keyboard size={17} /> Play with keyboard
          </button>}
        </div>
      </form>
    </main>}
    {page === 'arcade' && <ArcadeScreen playerName={player.name} onSelect={select} onEditPlayer={() => go('profile')} />}
    {Venue && <Suspense fallback={<div className="screen-panel" role="status">Opening venue…</div>}>
      <Venue key={page} player={player} mode={mode} calibration={profiles[profileKey(player)]} readPose={readPose} video={connection?.video}
        cameraError={cameraError} onRetryCamera={() => startCamera()} onKeyboard={useKeyboard} onExit={backToArcade} />
    </Suspense>}
    {page === 'ported-game' && <Suspense fallback={<div className="screen-panel" role="status">Opening venue…</div>}>
      <ArcadeGame key={portedSport} sport={portedSport} player={player} mode={mode} calibration={profiles[profileKey(player)]} readPose={readPose} video={connection?.video}
        cameraError={cameraError} onRetryCamera={() => startCamera()} onKeyboard={useKeyboard} onExit={backToArcade} />
    </Suspense>}
    {page === 'human-tetris' && <Suspense fallback={<div className="ht-loading" role="status">Opening Human Tetris…</div>}>
      <HumanTetrisGame video={connection?.video} readPose={readPose} startingCamera={startingCamera} cameraError={cameraError}
        onEnableCamera={() => startCamera(undefined, false)} onExit={backToArcade} />
    </Suspense>}
    {page === 'roster' && <main className="screen-panel roster-panel">
      <h1 className="screen-heading">Championship</h1>
      <p>Bowling → Archery · Pass the camera between turns.</p>
      <form onSubmit={confirmRoster}>
        <div className="roster-grid">
          {roster.map((person, i) => <section className="roster-slot" key={person.id} aria-label={'Player ' + (i + 1)}>
            <h2>Player {i + 1}</h2>
            <ProfileFields compact player={person} onChange={value => {
              setRoster(current => current.map(item => item.id === value.id ? value : item))
              setRosterError('')
            }} />
          </section>)}
        </div>
        {rosterError && <p className="form-error" role="alert">{rosterError}</p>}
        <div className="actions">
          <button type="submit" className="button button-primary"><Trophy size={18} /> Start championship</button>
          <button type="button" className="button button-secondary" onClick={() =>
            setRoster(current => current.length === 2 ? [...current, makePlayer(3)] : current.slice(0, 2))}>
            {roster.length === 2 ? 'Add third player' : 'Remove third player'}
          </button>
          <button type="button" className="button button-text" onClick={backToArcade}>Back to arcade</button>
        </div>
      </form>
    </main>}
    {page === 'match' && match && turn && <>
      {match.phase === 'handoff' && !setup && <main className="screen-panel tutorial-panel">
        <p className="eyebrow">{match.mode === 'championship' ? 'Championship · ' : ''}{turn.player.name}</p>
        <h1 className="screen-heading">{SPORTS[turn.sport]}</h1>
        <TutorialVisual sport={turn.sport} variant={turn.player.avatar} />
        {mode === 'camera' ? <ol className="tutorial-steps">{tutorial[turn.sport].map(instruction => <li key={instruction}>{instruction}</li>)}</ol>
          : <p>Use the arrow keys to aim. {turn.sport === 'bowling' && 'Use A or D to add hook. '}Hold and release Space to launch.</p>}
        <div className="actions">
          <button type="button" className="button button-primary" onClick={() => beginTurn(turn)}>Ready <ArrowRight size={18} /></button>
          <button type="button" className="button button-text" onClick={backToArcade}>Back to arcade</button>
        </div>
      </main>}
      {match.phase === 'playing' && <Game key={turn.id} turn={turn} inputMode={mode} blocked={!!setup}
        readPose={readPose} calibration={profiles[profileKey(turn.player)]} video={connection?.video} cameraError={cameraError}
        onUseKeyboard={useKeyboard} onRetryCamera={() => startCamera()}
        onRecalibrate={() => calibrate(turn.player, { kind: 'resume' })} onExit={backToArcade}
        onFinish={(score, attempts) => {
          savePersonalBest(turn.player.name, turn.sport, score)
          if (match.cursor + 1 === match.turns.length && match.mode === 'championship') playCue('win')
          dispatch({ type: 'score', result: { turnId: turn.id, sport: turn.sport, playerId: turn.player.id, score, attempts } })
        }} />}
      {(match.phase === 'recap' || match.phase === 'finished') && <ResultCard match={match}
        onAdvance={() => dispatch({ type: 'advance' })} onAgain={() => launchMatch(match.mode, match.players)} onArcade={backToArcade} />}
    </>}
    {setup && <div className={playing ? 'modal-backdrop' : 'calibration-wrap'}>
      <section className={playing ? 'modal-panel calibration-panel' : 'screen-panel calibration-panel'}
        role={playing ? 'dialog' : undefined} aria-modal={playing || undefined} aria-labelledby="calibration-heading">
        <p className="eyebrow">Camera setup · {setup.player.name}</p>
        <h1 className="screen-heading" id="calibration-heading">Calibrate</h1>
        <CameraPreview video={connection?.video} readPose={readPose} className="setup-preview" />
        {connection && connection.devices.length > 1 && <label className="form-field camera-device">
          <span>Camera input</span>
          <select value={connection.deviceId} onChange={event => chooseCamera(event.target.value)}>
            {connection.devices.map(device => <option key={device.id} value={device.id}>{device.label}</option>)}
          </select>
        </label>}
        <div className="calibration-instruction" role="status">
          {cameraError ? <p className="form-error">{cameraError}</p>
            : startingCamera ? <p>Waiting for camera and motion model…</p>
              : <><h2>Hold a comfortable pose</h2>
                <p>Rest your hands in front of you. Move back if either shoulder or wrist is outside the preview.</p></>}
        </div>
        {!cameraError && !startingCamera && <progress className="calibration-progress" aria-label="Calibration progress" max={100} value={setup.progress} />}
        <div className="actions">
          {cameraError && <button type="button" className="button button-primary" onClick={() => { cameraChoice.current = undefined; startCamera() }}>Try camera again</button>}
          <button type="button" className="button button-secondary" onClick={useKeyboard}><Keyboard size={17} /> Play with keyboard</button>
          {playing && <button type="button" className="button button-text" onClick={() => {
            pending.current = null
            setSetup(null)
          }}>Cancel</button>}
        </div>
      </section>
    </div>}
  </ConsoleFrame>
}
