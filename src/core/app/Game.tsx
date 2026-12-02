import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Keyboard, Pause, Video } from 'lucide-react'
import { SPORTS } from '../championship/match'
import type { Turn } from '../championship/match'
import type { CameraFrame } from '../motion/camera'
import { createGesture } from '../motion/gestures'
import type { GestureUpdate } from '../motion/gestures'
import { createGripTracker } from '../motion/hand'
import type { GripSample, GripTracker } from '../motion/hand'
import { createPreparation } from '../motion/preparation'
import { createMotionTracker } from '../motion/tracking'
import { clamp, FRESH_POSE_MS } from '../motion/types'
import type { Calibration, Launch, MotionFrame, SportInput } from '../motion/types'
import { playCue } from '../shared/audio'
import { createKeyboard } from '../shared/keyboard'
import { createBowlingWorld, loadRapier } from '../sports/bowling/physics'
import type { BowlingWorld } from '../sports/bowling/physics'
import { MotionGuide } from '../visuals/MotionGuide'
import type { MotionPresentation } from '../visuals/MotionPresentation'
import CameraPreview from './CameraPreview'
import { createRound } from './round'
import type { Round, RoundSnapshot } from './round'

const Playfield = lazy(() => import('./Playfield'))
const blank: GestureUpdate = { preview: null, launch: null, armed: false }
const start: RoundSnapshot = { phase: 'ready', attempt: 0, score: 0, attempts: [], feedback: null }
const cues = {
  hold: 'Hold your throwing hand still',
  backswing: 'Swing your hand back to load',
  sweep: 'Backswing loaded · swing forward and up',
  reset: 'Return to your starting pose',
  pinch: 'Pinch thumb and index finger on your drawing hand',
  draw: 'Keep pinching and draw back',
  release: 'Pinch to lock · or lower your drawing wrist',
  open: 'Grip locked · open thumb and index finger to shoot',
}

type Layout = 'corner' | 'split' | 'hidden'
type Props = {
  turn: Turn
  inputMode: 'camera' | 'keyboard'
  blocked: boolean
  readPose: () => CameraFrame | null
  calibration?: Calibration
  video?: HTMLVideoElement
  cameraError: string
  onUseKeyboard: () => void
  onRetryCamera: () => void
  onRecalibrate: () => void
  onExit: () => void
  onFinish: (score: number, attempts: number[]) => void
}

function percentile(values: number[], index: number): number {
  return [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(index * values.length) - 1)] ?? 0
}

export default function Game({
  turn, inputMode, blocked, readPose, calibration, video, cameraError,
  onUseKeyboard, onRetryCamera, onRecalibrate, onExit, onFinish,
}: Props) {
  const { sport } = turn
  const [round, setRound] = useState<Round | null>(null)
  const [snapshot, setSnapshot] = useState(start)
  const [loadError, setLoadError] = useState(false)
  const [reload, setReload] = useState(0)
  const [countdown, setCountdown] = useState(() => inputMode === 'keyboard' ? 3 : 0)
  const useCountIn = useRef(inputMode === 'keyboard')
  const [paused, setPaused] = useState(false)
  const [layout, setLayout] = useState<Layout>('corner')
  const [status, setStatus] = useState('Find your stance')
  const [tracking, setTracking] = useState<'looking' | 'live' | 'adjusting'>('looking')
  const [setupStage, setSetupStage] = useState<MotionPresentation['stage']>(sport === 'bowling' ? 'adjust' : 'align')
  const [cameraStalled, setCameraStalled] = useState(false)
  const [metrics, setMetrics] = useState('')
  const display = useRef<GestureUpdate>(blank)
  const gripTracker = useRef<GripTracker | null>(null)
  const handPose = useRef<GripSample | null>(null)
  const readHand = useCallback(() => handPose.current, [])
  const sportInput = useRef<SportInput>({ preview: null, fire: null })
  const meter = useRef<HTMLSpanElement>(null)
  const speedValue = useRef<HTMLSpanElement>(null)
  const hookValue = useRef<HTMLElement>(null)
  const committedSpeed = useRef(0)
  const committedSpin = useRef(0)
  const activeField = useRef<HTMLDivElement>(null)
  const finish = useRef(onFinish)
  finish.current = onFinish
  const keyboard = useMemo(() => createKeyboard(sport), [sport])
  const preparation = useMemo(() => inputMode === 'camera' && calibration ? createPreparation(sport, calibration) : null, [sport, calibration, inputMode])
  const monitor = useMemo(() => new URLSearchParams(location.search).has('diagnostics'), [])

  useEffect(() => {
    let closed = false
    let world: BowlingWorld | null = null
    async function initialize() {
      if (sport === 'bowling') {
        const rapier = await loadRapier()
        if (closed) return
        world = createBowlingWorld(rapier, (strength, kind) => playCue(kind ?? 'impact', strength))
      }
      if (!closed) setRound(createRound(sport, turn.id, world, setSnapshot, (score, attempts) => finish.current(score, attempts)))
    }
    void initialize().catch(() => { if (!closed) setLoadError(true) })
    return () => { closed = true; world?.dispose() }
  }, [sport, turn.id, reload])

  useEffect(() => {
    if (sport !== 'archery' || inputMode !== 'camera') return
    let closed = false
    void createGripTracker().then(engine => {
      if (closed) engine.close()
      else gripTracker.current = engine
    }).catch(() => { /* Wrist-drop release stays available. */ })
    return () => {
      closed = true
      gripTracker.current?.close()
      gripTracker.current = null
      handPose.current = null
    }
  }, [sport, inputMode, turn.id])

  useEffect(() => {
    if (!round || !useCountIn.current) return
    const goAt = performance.now() + 3000
    let timer = 0
    function tick() {
      const remaining = goAt - performance.now()
      setCountdown(Math.max(0, Math.ceil(remaining / 1000)))
      if (remaining > 0) timer = window.setTimeout(tick, Math.min(1000, remaining + 5))
    }
    timer = window.setTimeout(tick, 1000)
    return () => window.clearTimeout(timer)
  }, [round])

  useEffect(() => {
    if (!round) return
    playCue(countdown > 0 ? 'tick' : 'go')
    if (!countdown) activeField.current?.focus({ preventScroll: true })
  }, [countdown, round])

  const canInput = !blocked && !paused && countdown === 0
  const showSwingSpeed = sport === 'bowling' && inputMode === 'camera'
  const framing = sport === 'bowling'
    ? 'Move back until your shoulders and throwing wrist are in view'
    : 'Move back until both shoulders and wrists are in view'

  useEffect(() => {
    if (!round) return
    const tracker = calibration ? createMotionTracker(calibration, sport) : null
    const gesture = calibration ? createGesture(sport, calibration) : null
    let handle = 0
    let lastFrame = 0
    let lastPose = -Infinity
    let trackingNote = ''
    let lastTracking: typeof tracking | undefined
    let lastStage: typeof setupStage | undefined
    let stalled: boolean | undefined
    let wasArmed = false
    let reportAt = 0
    let frameTimes: number[] = []
    let responseTimes: number[] = []
    let modelTimes: number[] = []

    function note(next: string) {
      if (next === trackingNote) return
      trackingNote = next
      setStatus(next)
    }
    function trackingStatus(next: typeof tracking) {
      if (next === lastTracking) return
      lastTracking = next
      setTracking(next)
    }
    function syncStage(stage: typeof setupStage) {
      if (stage === lastStage) return
      lastStage = stage
      setSetupStage(stage)
    }
    function publish(launch: Launch, timestamp: number) {
      if (!round || round.phase() !== 'ready') return
      sportInput.current.fire = { turnId: turn.id, attempt: round.attempt(), tMs: timestamp, input: launch }
    }
    function updateGesture(frame: MotionFrame, camera: CameraFrame) {
      if (!gesture || !preparation) return
      const presentation = preparation.update(frame)
      const stage = presentation.stage
      syncStage(stage)
      const armed = frame.tracking === 'ready' && stage === 'armed'
      let grip: GripSample | undefined
      if (frame.tracking === 'ready' && gripTracker.current && video) {
        try {
          grip = gripTracker.current.sample(video, camera, turn.player.dominantHand)
          if (grip) handPose.current = grip
        } catch {
          gripTracker.current.close()
          gripTracker.current = null
          handPose.current = null
        }
      } else handPose.current = null
      const result = gesture.update(frame, grip)
      if (stage !== 'armed') gesture.reset()
      const adjustLane = (input: Launch | null): Launch | null => {
        if (input?.sport !== 'bowling') return input
        const laneX = preparation.lane()
        const headingRad = laneX * 0.14 + (armed ? input.headingRad - input.laneX * 0.14 : 0)
        return { ...input, laneX, headingRad: clamp(headingRad, -0.116, 0.116), power: armed ? input.power : 0, spin: armed ? input.spin : 0 }
      }
      const preview = adjustLane(result.preview)
      const launch = armed ? adjustLane(result.launch) : null
      display.current = {
        ...result, preview, launch, armed: armed && result.armed,
        presentation: { ...presentation, focus: armed && sport === 'archery' ? preview?.power ?? 0 : 0 },
      }
      if (frame.tracking !== 'ready') note(frame.rescaling ? 'Hold still while tracking adjusts' : framing)
      else if (stage === 'adjust') note('Move your throwing hand left or right to aim')
      else if (stage === 'align') note('Hold your hand inside the ring')
      else note(cues[result.cue ?? (sport === 'bowling' ? 'hold' : 'draw')])
      if (launch) publish(launch, frame.tMs)
    }
    function update(now: number) {
      if (!round) return
      const elapsedMs = lastFrame ? now - lastFrame : 0
      lastFrame = now
      const visible = document.visibilityState === 'visible'
      const camera = readPose()
      const stalledNow = !!(visible && canInput && inputMode === 'camera' && video && camera && now - camera.sample.tMs > 1200)
      if (stalledNow !== stalled) {
        stalled = stalledNow
        setCameraStalled(stalledNow)
      }
      if (visible && !paused) round.advance(elapsedMs / 1000)
      const cameraMode = inputMode === 'camera'
      const fresh = visible && camera && now - camera.sample.tMs < FRESH_POSE_MS
      let motion: MotionFrame | null = null
      if (cameraMode && tracker && fresh && camera.sample.tMs > lastPose) {
        lastPose = camera.sample.tMs
        motion = tracker.update(camera.sample)
        trackingStatus(motion.rescaling ? 'adjusting' : motion.tracking === 'ready' ? 'live' : 'looking')
        if (monitor) modelTimes.push(camera.inferenceMs)
      } else if (cameraMode && !fresh) trackingStatus('looking')

      if (!visible || !canInput || round.phase() !== 'ready') {
        display.current = blank
        sportInput.current.preview = null
        sportInput.current.fire = null
        if (!visible || !canInput) {
          gesture?.reset()
          preparation?.clearHold()
          handPose.current = null
          keyboard.reset()
        }
      } else if (inputMode === 'keyboard') {
        display.current = { preview: keyboard.preview(now), launch: null, armed: keyboard.hasCharge() }
      } else {
        preparation?.advance(Math.min(elapsedMs, 180))
        if (fresh && motion) updateGesture(motion, camera)
        else {
          if (!fresh) {
            gesture?.reset()
            preparation?.clearHold()
            handPose.current = null
            display.current = blank
            note(cameraError || (stalledNow ? 'Camera paused · reconnect' : framing))
          }
          const current = preparation?.view()
          if (current) {
            syncStage(current.stage)
            display.current = { ...display.current, presentation: { ...current, focus: display.current.presentation?.focus ?? 0 } }
          }
        }
      }

      sportInput.current.preview = display.current.preview
      const event = sportInput.current.fire
      sportInput.current.fire = null
      if (visible && canInput && event && round.launch(event)) {
        committedSpeed.current = display.current.swingSpeed ?? 0
        if (event.input.sport === 'bowling') committedSpin.current = event.input.spin ?? 0
        preparation?.reset()
        gesture?.reset()
        handPose.current = null
        if (monitor) responseTimes.push(Math.max(0, performance.now() - event.tMs))
      }
      if (display.current.armed && !wasArmed && inputMode === 'camera') playCue('ready')
      wasArmed = display.current.armed
      const ready = round.phase() === 'ready'
      const level = showSwingSpeed
        ? (ready ? display.current.swingSpeed ?? 0 : committedSpeed.current)
        : display.current.preview?.power ?? 0
      if (meter.current) {
        meter.current.style.transform = 'scaleX(' + level + ')'
        const percent = String(Math.round(level * 100))
        const gauge = meter.current.parentElement
        if (gauge?.getAttribute('aria-valuenow') !== percent) gauge?.setAttribute('aria-valuenow', percent)
        if (speedValue.current && speedValue.current.textContent !== percent + '%') speedValue.current.textContent = percent + '%'
      }
      if (hookValue.current) {
        const preview = display.current.preview
        const spin = ready ? (preview?.sport === 'bowling' ? preview.spin ?? 0 : 0) : committedSpin.current
        const label = spin === 0 ? 'Straight' : `${spin < 0 ? 'Left' : 'Right'} ${Math.round(Math.abs(spin) * 100)}%`
        if (hookValue.current.textContent !== label) hookValue.current.textContent = label
      }
      if (monitor && elapsedMs > 0 && visible) {
        frameTimes.push(elapsedMs)
        if (now - reportAt > 1000) {
          const ms = percentile(frameTimes, 0.5)
          const model = modelTimes.length ? Math.round(percentile(modelTimes, 0.95)) + ' ms' : '–'
          const response = responseTimes.length ? Math.round(percentile(responseTimes, 0.95)) + ' ms' : '–'
          setMetrics(Math.round(1000 / ms) + ' fps · inference p95 ' + model + ' · launch p95 ' + response)
          reportAt = now
          frameTimes = []
          modelTimes = []
          responseTimes = responseTimes.slice(-40)
        }
      }
      handle = requestAnimationFrame(update)
    }
    function resetFrameClock() { lastFrame = 0 }
    document.addEventListener('visibilitychange', resetFrameClock)
    handle = requestAnimationFrame(update)
    return () => {
      document.removeEventListener('visibilitychange', resetFrameClock)
      cancelAnimationFrame(handle)
      keyboard.reset()
      sportInput.current.fire = null
      display.current = blank
    }
  }, [round, readPose, calibration, sport, turn.id, turn.player.dominantHand, inputMode, canInput, paused, cameraError, keyboard, monitor, video, preparation, framing, showSwingSpeed])

  function releaseKeyboard(time: number) {
    const launch = keyboard.release(time)
    if (round && launch && canInput && round.phase() === 'ready') {
      sportInput.current.fire = { turnId: turn.id, attempt: round.attempt(), tMs: time, input: launch }
    }
  }

  useEffect(() => {
    function down(event: KeyboardEvent) {
      if (event.code === 'Escape' && !blocked && countdown === 0) {
        if (!event.repeat) setPaused(value => !value)
        return
      }
      if (inputMode !== 'keyboard' || !canInput || round?.phase() !== 'ready'
        || (event.target instanceof HTMLElement && event.target.closest('button, input, select, a, [contenteditable]'))) return
      if (event.code === 'Space') {
        event.preventDefault()
        if (!event.repeat) keyboard.press(performance.now())
      } else if (event.code.startsWith('Arrow') || (sport === 'bowling' && (event.code === 'KeyA' || event.code === 'KeyD'))) {
        event.preventDefault()
        keyboard.move(event.code)
      }
    }
    function up(event: KeyboardEvent) {
      if (event.code !== 'Space' || inputMode !== 'keyboard' || !keyboard.hasCharge()) return
      event.preventDefault()
      releaseKeyboard(performance.now())
    }
    const cancel = () => { keyboard.reset(); sportInput.current.fire = null }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', cancel)
    }
  })

  const liveVideo = inputMode === 'camera' && !blocked ? video : undefined
  const split = !!liveVideo && layout === 'split'
  const title = SPORTS[sport]
  const note = inputMode === 'keyboard' ? (sport === 'bowling' ? 'Arrow keys to aim · A/D to hook · hold and release Space' : 'Arrow keys to aim · hold and release Space')
    : snapshot.phase === 'flight' ? (sport === 'bowling' ? 'Ball rolling' : 'Arrow away')
      : snapshot.phase === 'feedback' ? (sport === 'bowling' ? 'Return your throwing hand' : 'Pinch again for the next arrow')
        : status
  const matchingOutline = inputMode === 'camera' && tracking === 'live' && setupStage === 'align' && snapshot.phase === 'ready'
  const reviewingFrame = snapshot.feedback?.completedFrame !== undefined
  const meterLabel = showSwingSpeed ? 'Swing speed' : sport === 'archery' ? 'Draw strength' : 'Power'

  return <main className="game-view" aria-label={title + ' gameplay'} data-sport={sport} data-layout={split ? 'split' : 'full'}
    data-motion-stage={inputMode === 'camera' ? setupStage : undefined} data-frame-recap={reviewingFrame || undefined}>
    <div className="game-playfield" ref={activeField} tabIndex={-1}>
      <div className="game-canvas">
        {round && <Suspense fallback={<div className="game-loading">Loading {title}…</div>}>
          <Playfield sport={sport} round={round} display={display} avatar={turn.player.avatar}
            dominantHand={turn.player.dominantHand} snapshot={snapshot} />
        </Suspense>}
      </div>
      {round && inputMode === 'camera' && <MotionGuide round={round} display={display} dominantHand={turn.player.dominantHand} />}
      <div className="game-hud">
        <div className="game-top">
          <div className="score-strip game-player"><span>{turn.player.name}</span></div>
          {liveVideo && layout === 'corner' && <CameraPreview video={liveVideo} readPose={readPose} readHand={readHand} />}
        </div>
        {(round && countdown > 0) && <div className="game-countdown" role="status" aria-label={'Starting in ' + countdown}>{countdown}</div>}
        <div className="game-bottom">
          <div className="game-helper">
            {inputMode === 'camera' && <div className="tracking-note tracking-signal" role="status" data-tracking={tracking}>
              <i aria-hidden="true" />
              {tracking === 'live' ? 'Tracking you' : tracking === 'adjusting' ? 'Adjusting to your distance' : 'Looking for your pose'}
            </div>}
            {!matchingOutline && !reviewingFrame && <div className="tracking-note shot-cue" role="status"
              data-ready={note === cues.release || note === cues.open || note === cues.sweep}>{note}</div>}
            <div className="game-power">
              <span>{meterLabel}</span>
              <div className="power-meter" role="meter" aria-label={meterLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
                <span ref={meter} />
              </div>
              {showSwingSpeed && <span ref={speedValue} className="speed-value" aria-hidden="true">0%</span>}
            </div>
            {sport === 'bowling' && <div className="game-hook"><span>Hook</span><strong ref={hookValue}>Straight</strong></div>}
            {monitor && metrics && <output className="tracking-note">{metrics}</output>}
          </div>
          <div className="game-buttons">
            {inputMode === 'keyboard' && <button type="button" className="button charge-button"
              disabled={!canInput || snapshot.phase !== 'ready'}
              onPointerDown={event => {
                event.currentTarget.setPointerCapture(event.pointerId)
                keyboard.press(performance.now())
              }}
              onPointerUp={() => releaseKeyboard(performance.now())} onPointerCancel={keyboard.reset}
              onKeyDown={event => {
                if (event.code !== 'Space' && event.code !== 'Enter') return
                event.preventDefault()
                if (!event.repeat) keyboard.press(performance.now())
              }}
              onKeyUp={event => {
                if (event.code !== 'Space' && event.code !== 'Enter') return
                event.stopPropagation()
                event.preventDefault()
                releaseKeyboard(performance.now())
              }}><Keyboard size={16} /> Hold to launch</button>}
            {liveVideo && <div className="game-layout" role="group" aria-label="Camera view">
              <button type="button" aria-pressed={layout === 'corner'} onClick={() => setLayout('corner')}>Corner</button>
              <button type="button" aria-pressed={layout === 'split'} onClick={() => setLayout('split')}>Split screen</button>
              <button type="button" aria-pressed={layout === 'hidden'} onClick={() => setLayout('hidden')}>Hide camera</button>
            </div>}
            {inputMode === 'camera' && sport === 'bowling' && canInput && snapshot.phase === 'ready' && setupStage !== 'adjust'
              && <button type="button" className="button charge-button" onClick={() => {
                preparation?.reset()
                setSetupStage('adjust')
              }}>Re-aim</button>}
            <button type="button" className="button icon-button" aria-label="Pause game" title="Pause game"
              onClick={() => setPaused(true)}><Pause size={18} /></button>
          </div>
        </div>
      </div>
      {!round && <div className="game-loading">
        {loadError ? <div><p>The physics engine could not start.</p>
          <button type="button" className="button" onClick={() => { setLoadError(false); setReload(value => value + 1) }}>Try again</button>
          <button type="button" className="button" onClick={onExit}>Back to arcade</button>
        </div> : 'Setting up ' + title + '…'}
      </div>}
      {inputMode === 'camera' && !paused && !blocked && snapshot.phase === 'ready' && (cameraError || cameraStalled) && <div className="game-recovery">
        <p>{cameraError || 'The camera stopped sending frames.'}</p>
        <button type="button" className="button button-primary" onClick={onRetryCamera}>Reconnect camera</button>
        <button type="button" className="button" onClick={onUseKeyboard}>Play with keyboard</button>
      </div>}
    </div>
    {split && <aside className="game-split-feed" aria-label="Player camera">
      <CameraPreview video={liveVideo} readPose={readPose} readHand={readHand} className="split-preview" />
      <span><Video size={18} /> {turn.player.name}</span>
    </aside>}
    {paused && <div className="modal-backdrop">
      <section className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="pause-heading">
        <h2 className="screen-heading" id="pause-heading">Paused</h2>
        <div className="actions">
          <button type="button" autoFocus className="button button-primary" onClick={() => { setPaused(false); activeField.current?.focus() }}>Resume</button>
          {inputMode === 'camera' && <button type="button" className="button" onClick={() => { setPaused(false); onRecalibrate() }}>Recalibrate</button>}
          {inputMode === 'camera' && <button type="button" className="button" onClick={() => { onUseKeyboard(); setPaused(false) }}>Play with keyboard</button>}
          <button type="button" className="button button-text" onClick={onExit}><ArrowLeft size={16} /> Arcade</button>
        </div>
      </section>
    </div>}
  </main>
}
