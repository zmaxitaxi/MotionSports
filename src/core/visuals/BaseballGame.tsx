import { DifficultyPicker } from './DifficultyPicker'
import type { Difficulty } from '../shared/difficulty'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Camera, Keyboard, Pause, RotateCcw } from 'lucide-react'
import CameraPreview from '../app/CameraPreview'
import type { Player } from '../championship/match'
import type { CameraFrame } from '../motion/camera'
import type { Calibration } from '../motion/types'
import { playCue, unlockAudio } from '../shared/audio'
import { BASEBALL_STEP, createBaseballMatch, PITCHES, SOLID_WINDOW, SWING_CUE, SWING_WINDOW } from '../sports/baseball/match'
import type { BaseballSnapshot, HitQuality } from '../sports/baseball/match'
import { createBattingMotion } from '../sports/baseball/motion'
import type { BattingPose } from '../sports/baseball/motion'
import BaseballScene from './BaseballScene'
import './arcade-game.css'
import './score-overlay.css'
import './baseball-game.css'

type Phase = 'intro' | 'playing' | 'paused' | 'results'
type Layout = 'corner' | 'split' | 'hidden'
type Props = {
  player: Player
  mode: 'camera' | 'keyboard'
  readPose: () => CameraFrame | null
  calibration?: Calibration
  video?: HTMLVideoElement
  cameraError: string
  onRetryCamera: () => void
  onKeyboard: () => void
  onExit: () => void
}

const emptyPose: BattingPose = { tracking: false, ready: false, wrist: null, swing: false }
const calls: Record<HitQuality, string> = { miss: 'Miss', foul: 'Foul ball', weak: 'Soft hit', solid: 'Solid hit', perfect: 'Deep drive!' }

function inSwingWindow(snapshot: BaseballSnapshot) {
  return snapshot.phase === 'pitch' && snapshot.ballT >= SWING_WINDOW[0] && snapshot.ballT <= SWING_WINDOW[1]
}

export default function BaseballGame({ player, mode, readPose, calibration, video, cameraError, onRetryCamera, onKeyboard, onExit }: Props) {
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium')
  const [match] = useState(() => createBaseballMatch(player.dominantHand))
  const [view, setView] = useState(match.snapshot)
  const [phase, setPhase] = useState<Phase>('intro')
  const [layout, setLayout] = useState<Layout>('corner')
  const [status, setStatus] = useState('Get ready for the pitch')
  const [callout, setCallout] = useState('')
  const field = useRef<HTMLDivElement>(null)
  const scene = useRef(view)
  const motion = useRef(emptyPose)
  const pendingSwing = useRef(false)
  const tracker = useMemo(() => createBattingMotion(player.dominantHand, calibration), [player.dominantHand, calibration])

  function start() {
    unlockAudio()
    match.reset(difficulty)
    tracker.reset()
    scene.current = match.snapshot()
    motion.current = emptyPose
    setView(scene.current)
    setStatus('Get ready for the pitch')
    setCallout('')
    playCue('go')
    setPhase('playing')
  }

  useEffect(() => {
    if (phase !== 'playing') return
    field.current?.focus({ preventScroll: true })
    let handle = 0
    let last = performance.now()
    let accumulator = 0
    let lastHud = -Infinity
    let clearAt = 0
    let lastStatus = ''
    let lastPhase = scene.current.phase
    let lastQuality = scene.current.quality
    const cameraMode = mode === 'camera'

    function pause() { setPhase('paused') }
    function visibility() { if (document.hidden) pause() }
    function key(event: KeyboardEvent) {
      if (event.code === 'Escape') { event.preventDefault(); pause(); return }
      if (cameraMode || event.code !== 'Space' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.target instanceof HTMLElement && event.target.closest('button, a, input, select, textarea, [contenteditable]')) return
      event.preventDefault()
      pendingSwing.current = true
    }

    function tick(now: number) {
      const windowOpen = inSwingWindow(scene.current)
      motion.current = cameraMode ? tracker.update(readPose(), now, windowOpen) : emptyPose
      if ((motion.current.swing || pendingSwing.current) && windowOpen && match.swingBat()) playCue('swing')
      pendingSwing.current = false
      if (!cameraMode || motion.current.tracking) accumulator += Math.min(.10, (now - last) / 1000)
      last = now
      while (accumulator >= BASEBALL_STEP) {
        match.step()
        accumulator -= BASEBALL_STEP
      }
      const snapshot = match.snapshot()
      scene.current = snapshot

      if (snapshot.phase === 'celebrate' && lastPhase !== 'celebrate') {
        setCallout('Home run!')
        playCue('win')
        clearAt = now + 1750
      } else if (snapshot.quality && snapshot.quality !== lastQuality) {
        setCallout(calls[snapshot.quality])
        if (snapshot.contacted) playCue('bat')
        clearAt = now + 1000
      } else if (clearAt && now >= clearAt) {
        setCallout('')
        clearAt = 0
      }
      const signal = cameraMode && !motion.current.tracking ? 'Move back until your shoulders and batting wrist are in view'
        : cameraMode && (snapshot.phase === 'wait' || (snapshot.phase === 'pitch' && !motion.current.ready)) ? `Hold the bat on your ${player.dominantHand} side`
        : snapshot.phase === 'pitch' ? (Math.abs(snapshot.ballT - SWING_CUE) <= SOLID_WINDOW) ? 'Swing now' : 'Pitch incoming'
        : snapshot.phase === 'wait' ? 'Get ready for the pitch' : snapshot.phase === 'swinging' ? 'Swing' : 'Watch the ball'
      if (signal !== lastStatus) { lastStatus = signal; setStatus(signal) }
      if (snapshot.phase !== lastPhase || now - lastHud >= 75 || snapshot.over) {
        setView(snapshot)
        lastHud = now
      }
      lastPhase = snapshot.phase
      lastQuality = snapshot.quality
      if (snapshot.over) { setPhase('results'); return }
      handle = requestAnimationFrame(tick)
    }

    handle = requestAnimationFrame(tick)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('blur', pause)
    window.addEventListener('keydown', key)
    return () => {
      cancelAnimationFrame(handle)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('blur', pause)
      window.removeEventListener('keydown', key)
      pendingSwing.current = false
      tracker.reset()
      motion.current = emptyPose
    }
  }, [match, mode, phase, player.dominantHand, readPose, tracker])

  const split = mode === 'camera' && layout === 'split' && !!video
  const pitchActive = view.phase === 'pitch' || view.phase === 'swinging'
  const angle = player.dominantHand === 'right' ? 'right to left' : 'left to right'
  return <main className="game-view arcade-game baseball-game" data-sport="baseball" data-layout={split ? 'split' : 'corner'} aria-label="Baseball">
    <div className="game-playfield" ref={field} tabIndex={-1}>
      <div className="game-canvas"><BaseballScene snapshot={scene} motion={motion} avatar={player.avatar} hand={player.dominantHand} /></div>
      <div className="game-hud">
        <div className="game-top"><span className="score-strip">{player.name}</span></div>
        <aside className="ms-scorecard arcade-scorecard" aria-label="Baseball score">
          <div className="ms-scorecard-heading"><span>Baseball</span><span>Score <b>{view.score}</b></span></div>
          <ol className="ms-score-frames">
            <li><small>Home runs</small><b>{view.homeRuns}</b></li>
            <li><small>Pitches left</small><b>{view.pitchesLeft}/{PITCHES}</b></li>
            <li><small>Bats</small><b>{player.dominantHand === 'right' ? 'Right' : 'Left'}</b></li>
          </ol>
        </aside>
        <div className="ms-score-announcer baseball-call" role="status" aria-atomic="true">
          {callout && phase === 'playing' && <div key={callout} className={`ms-score-pop${callout === 'Home run!' ? ' ms-score-pop-special' : ''}`}><strong>{callout}</strong></div>}
        </div>
        {mode === 'camera' && layout === 'corner' && video && <CameraPreview className="arcade-feed" video={video} readPose={readPose} />}
        {phase === 'playing' && <div className="game-bottom">
          <div className="arcade-input-cluster">
            <span className="arcade-cue" data-ready={status === 'Swing now' || undefined}>{cameraError || status}</span>
            {pitchActive && <div className="baseball-timing" aria-label="Batting timing">
              <span>Timing</span><div className="baseball-timing-track">
                <progress aria-label="Pitch progress" max={SWING_WINDOW[1]} value={Math.min(SWING_WINDOW[1], view.ballT)} />
                <i style={{ left: `${(SWING_CUE - SOLID_WINDOW) / SWING_WINDOW[1] * 100}%`, width: `${2 * SOLID_WINDOW / SWING_WINDOW[1] * 100}%` }} aria-hidden="true" />
              </div>
            </div>}
            {mode === 'keyboard' && <button type="button" className="button button-secondary" disabled={!inSwingWindow(view)} onClick={() => { pendingSwing.current = true }}>Swing</button>}
          </div>
          <div className="game-buttons">
            {mode === 'camera' && video && <div className="game-layout" role="group" aria-label="Camera layout">
              {(['corner', 'split', 'hidden'] as const).map((option, i) => <button type="button" key={option} aria-pressed={layout === option} onClick={() => setLayout(option)}>{['Corner', 'Split', 'Hide'][i]}</button>)}
            </div>}
            <button type="button" className="button icon-button" aria-label="Pause game" onClick={() => setPhase('paused')}><Pause size={20} /></button>
          </div>
        </div>}
      </div>
      {phase !== 'playing' && <div className={`arcade-dialog-wrap${phase === 'paused' ? ' arcade-paused' : phase === 'results' ? ' arcade-results' : ''}`}>
        <section className="screen-panel arcade-dialog" aria-labelledby="baseball-heading">
          {phase === 'intro' && <p className="eyebrow">Eight pitches</p>}
          <h1 className="screen-heading" id="baseball-heading">{phase === 'intro' ? 'Baseball' : phase === 'paused' ? 'Paused' : 'Round complete'}</h1>
          {phase === 'results' ? <dl className="arcade-results-list">
            <div><dt>Score</dt><dd>{view.score}</dd></div><div><dt>Home runs</dt><dd>{view.homeRuns}</dd></div>
          </dl> : <p>{mode === 'camera' ? `Start with your hand on your ${player.dominantHand}. A short sweep ${angle} through the green zone counts.` : 'Press Space or tap Swing as the ball reaches the timing zone.'}</p>}
          {cameraError && phase !== 'results' && <p className="form-error" role="status">{cameraError}</p>}
          {phase !== 'paused' && <DifficultyPicker value={difficulty} onChange={setDifficulty} />}
          <div className="actions">
            <button type="button" className="button button-primary" onClick={phase === 'paused' ? () => { setCallout(''); setPhase('playing') } : start}>
              {phase === 'results' ? <RotateCcw size={16} /> : <ArrowRight size={16} />}{phase === 'intro' ? 'Ready' : phase === 'paused' ? 'Resume' : 'Play again'}
            </button>
            <button type="button" className="button button-secondary" onClick={onExit}>Back to arcade</button>
            {mode === 'camera' && phase !== 'results' && <>
              <button type="button" className="button button-text" onClick={onKeyboard}><Keyboard size={16} /> Use keyboard</button>
              {cameraError && <button type="button" className="button button-text" onClick={onRetryCamera}><Camera size={16} /> Retry camera</button>}
            </>}
          </div>
        </section>
      </div>}
    </div>
    {split && <div className="game-split-feed"><CameraPreview video={video} readPose={readPose} className="split-preview" /><span><Camera size={15} aria-hidden="true" /> Camera</span></div>}
  </main>
}
