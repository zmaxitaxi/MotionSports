import { DifficultyPicker } from './DifficultyPicker'
import type { Difficulty } from '../shared/difficulty'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, Camera, Keyboard, Pause, RotateCcw } from 'lucide-react'
import CameraPreview from '../app/CameraPreview'
import type { Player } from '../championship/match'
import type { CameraFrame } from '../motion/camera'
import { opposite } from '../motion/types'
import type { Calibration } from '../motion/types'
import { playCue, unlockAudio } from '../shared/audio'
import { BOXING_ROUND_SECONDS } from '../../sports/boxing/match'
import type { BoxingAction } from '../../sports/boxing/match'
import { createBoxingSession } from '../sports/boxing/session'
import BoxingScene from './BoxingScene'
import './arcade-game.css'
import './score-overlay.css'
import './boxing-bout.css'

type Phase = 'intro' | 'countdown' | 'playing' | 'paused' | 'finish' | 'results'
type Layout = 'corner' | 'split' | 'hidden'
type Action = Omit<BoxingAction, 'tMs'>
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

const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD'])
const resultNames = { win: 'You win!', loss: 'Rival wins', draw: 'Draw' } as const

export default function BoxingBout({ player, mode, readPose, calibration, video, cameraError, onRetryCamera, onKeyboard, onExit }: Props) {
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium')
  const [session] = useState(() => createBoxingSession(calibration))
  const [view, setView] = useState(session.snapshot)
  const [phase, setPhase] = useState<Phase>('intro')
  const [layout, setLayout] = useState<Layout>('corner')
  const [count, setCount] = useState(3)
  const [status, setStatus] = useState('Move back until your shoulders and punching hand are in view')
  const [impact, setImpact] = useState('')
  const field = useRef<HTMLDivElement>(null)
  const scene = useRef(view)
  const finishProgress = useRef(0)
  const nextHand = useRef(player.dominantHand)
  const pending = useRef<Action | undefined>(undefined)
  const held = useRef(new Set<string>())

  function begin() {
    unlockAudio()
    session.reset(difficulty)
    scene.current = session.snapshot()
    setView(scene.current)
    nextHand.current = player.dominantHand
    finishProgress.current = 0
    setImpact('')
    setCount(3)
    setPhase('countdown')
    playCue('tick')
  }

  const punch = useCallback(() => {
    pending.current = { type: 'punch', side: nextHand.current }
    nextHand.current = opposite(nextHand.current)
  }, [])

  useEffect(() => {
    if (phase !== 'countdown' && phase !== 'finish') return
    const start = performance.now()
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const decisive = scene.current.result === 'win' || scene.current.result === 'loss'
    let frame = 0
    let last = 3
    function animate(now: number) {
      const elapsed = now - start
      if (phase === 'countdown') {
        const second = Math.max(0, Math.ceil((3000 - elapsed) / 1000))
        if (!second) { playCue('bell'); setPhase('playing'); return }
        if (second !== last) { last = second; playCue('tick'); setCount(second) }
      } else {
        finishProgress.current = decisive ? reduced ? 1 : Math.min(1, elapsed / 1500) : 0
        if (!decisive || elapsed >= (reduced ? 300 : 2050)) { setPhase('results'); return }
      }
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [phase])

  useEffect(() => {
    if (phase !== 'playing') return
    const keys = held.current
    const cameraMode = mode === 'camera'
    let live = !cameraMode
    let frame = 0
    let last = performance.now()
    let lastHud = -Infinity
    let statusLine = ''
    let clearAt = 0
    field.current?.focus({ preventScroll: true })

    function pause() { setPhase('paused') }
    function visibility() { if (document.hidden) pause() }
    function keyDown(event: KeyboardEvent) {
      if (event.code === 'Escape') { event.preventDefault(); pause(); return }
      if (cameraMode || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.target instanceof HTMLElement && event.target.closest('button, a, input, select, textarea, [contenteditable]')) return
      const code = event.code
      if (movementKeys.has(code) || code.startsWith('Shift')) { event.preventDefault(); keys.add(code); return }
      if (event.repeat || (code !== 'Space' && code !== 'ArrowLeft' && code !== 'ArrowRight')) return
      event.preventDefault()
      if (code === 'Space') punch()
      else pending.current = { type: 'dodge', side: code === 'ArrowLeft' ? 'left' : 'right' }
    }
    function keyUp(event: KeyboardEvent) { keys.delete(event.code) }

    function tick(now: number) {
      const dt = live ? (now - last) / 1000 : 0
      last = now
      const update = session.update({
        dt, nowMs: now, mode, pose: cameraMode ? readPose() : null,
        movement: { x: Number(keys.has('KeyD')) - Number(keys.has('KeyA')), z: Number(keys.has('KeyS')) - Number(keys.has('KeyW')) },
        guard: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('guard-pad'), action: pending.current,
      })
      pending.current = undefined
      live = update.trackingReady
      const next = update.snapshot
      scene.current = next
      const nextStatus = cameraMode && !live ? update.tracking : next.playerPhase === 'guard' ? 'Guard held' : next.rivalPhase === 'windup' ? 'Incoming · Guard or dodge'
        : cameraMode ? update.tracking : 'Space to punch · Shift to guard'
      if (nextStatus !== statusLine) { statusLine = nextStatus; setStatus(nextStatus) }
      if (update.playerLanded || update.rivalLanded) {
        playCue('glove', update.playerLanded ? 1 : .65)
        setImpact(update.playerLanded ? 'Hit!' : next.playerPhase === 'guard' ? 'Guard!' : '')
        clearAt = now + 420
      } else if (clearAt && now >= clearAt) { setImpact(''); clearAt = 0 }
      if (now - lastHud >= 80 || next.result) { lastHud = now; setView(next) }
      if (next.result) {
        if (next.result === 'win') playCue('win')
        setPhase('finish')
        return
      }
      frame = requestAnimationFrame(tick)
    }

    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    window.addEventListener('blur', pause)
    document.addEventListener('visibilitychange', visibility)
    frame = requestAnimationFrame(tick)
    return () => {
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      window.removeEventListener('blur', pause)
      document.removeEventListener('visibilitychange', visibility)
      cancelAnimationFrame(frame)
      keys.clear()
      pending.current = undefined
      session.clearInput()
    }
  }, [mode, phase, punch, readPose, session])

  const seconds = Math.max(0, Math.ceil(BOXING_ROUND_SECONDS - view.elapsed))
  const split = mode === 'camera' && layout === 'split' && !!video
  const overlay = phase === 'intro' || phase === 'paused' || phase === 'results'
  const winner = view.result ? resultNames[view.result] : 'Bout complete'
  const callout = phase === 'countdown' ? String(count) : phase === 'finish' ? (!view.player || !view.rival ? 'Knockout!' : winner) : phase === 'playing' ? impact : ''

  return <main className="game-view arcade-game boxing-bout" data-sport="boxing" data-layout={split ? 'split' : 'corner'} aria-label="Boxing">
    <div className="game-playfield" ref={field} tabIndex={-1}>
      <div className="game-canvas"><BoxingScene snapshot={scene} avatar={player.avatar} finishProgress={finishProgress} /></div>
      <div className="game-hud">
        <aside className="ms-scorecard arcade-scorecard" aria-label="Boxing score">
          <div className="ms-scorecard-heading"><span>Boxing</span><b>0:{String(seconds).padStart(2, '0')}</b></div>
          <div className="boxing-health">
            <label><span>{player.name}</span><meter min={0} max={100} value={view.player} aria-label="Player health" /></label>
            <label><span>Rival</span><meter min={0} max={100} value={view.rival} aria-label="Rival health" /></label>
          </div>
        </aside>
        {mode === 'camera' && layout === 'corner' && video && <CameraPreview className="arcade-feed" video={video} readPose={readPose} showLegs />}
        <div className="ms-score-announcer boxing-call" role="status" aria-atomic="true">
          {callout && <div key={callout} className={`ms-score-pop${phase === 'finish' ? ' ms-score-pop-special' : ''}`}><strong>{callout}</strong></div>}
        </div>
        {phase === 'playing' && <div className="game-bottom">
          <div className="arcade-input-cluster">
            <span className="arcade-cue">{cameraError || status}</span>
            {mode === 'keyboard' && <div className="arcade-pad">
              <button type="button" className="button button-secondary" onClick={punch}>Punch</button>
              <button type="button" className="button button-secondary"
                onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); held.current.add('guard-pad') }}
                onLostPointerCapture={() => held.current.delete('guard-pad')}
                onKeyDown={event => { if (event.code === 'Space' || event.code === 'Enter') held.current.add('guard-pad') }}
                onKeyUp={() => held.current.delete('guard-pad')} onBlur={() => held.current.delete('guard-pad')}>Guard</button>
            </div>}
          </div>
          <div className="game-buttons">
            {mode === 'camera' && video && <div className="game-layout" role="group" aria-label="Camera layout">
              {(['corner', 'split', 'hidden'] as const).map((option, i) => <button type="button" key={option} aria-pressed={layout === option} onClick={() => setLayout(option)}>{['Corner', 'Split', 'Hide'][i]}</button>)}
            </div>}
            <button type="button" className="button icon-button" aria-label="Pause game" onClick={() => setPhase('paused')}><Pause size={20} /></button>
          </div>
        </div>}
      </div>
      {overlay && <div className={`arcade-dialog-wrap${phase === 'paused' ? ' arcade-paused' : phase === 'results' ? ' arcade-results' : ''}`}>
        <section className="screen-panel arcade-dialog" aria-labelledby="boxing-heading">
          {phase === 'intro' && <p className="eyebrow">30-second bout</p>}
          <h1 className="screen-heading" id="boxing-heading">{phase === 'intro' ? 'Boxing' : phase === 'paused' ? 'Paused' : winner}</h1>
          {phase === 'results' ? <dl className="arcade-results-list">
            <div><dt>{player.name}</dt><dd>{view.player} health</dd></div><div><dt>Rival</dt><dd>{view.rival} health</dd></div>
          </dl> : <p>{mode === 'camera' ? 'Move either hand to punch. Hold one wrist with your other hand to guard. Keep your ankles in view to move around the ring.'
            : 'Move with WASD. Press Space to punch, hold Shift to guard, or press left and right arrows to dodge.'}</p>}
          {cameraError && phase !== 'results' && <p className="form-error" role="status">{cameraError}</p>}
          {phase !== 'paused' && <DifficultyPicker value={difficulty} onChange={setDifficulty} />}
          <div className="actions">
            <button type="button" className="button button-primary" onClick={phase === 'paused' ? () => { setImpact(''); setPhase('playing') } : begin}>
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
    {split && <div className="game-split-feed"><CameraPreview video={video} readPose={readPose} className="split-preview" showLegs /><span><Camera size={15} aria-hidden="true" /> Camera</span></div>}
  </main>
}
