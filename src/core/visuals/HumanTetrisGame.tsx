import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, Camera, Maximize, Minimize, RotateCcw, ScanLine } from 'lucide-react'
import CameraPreview from '../app/CameraPreview'
import type { CameraFrame } from '../motion/camera'
import { fitPoseGuide } from '../sports/human-tetris/guide'
import { createPoseGame, type PoseGameSnapshot } from '../sports/human-tetris/round'
import { playCue, unlockAudio } from '../shared/audio'
import { PosePicture } from './PosePicture'

type Props = {
  video?: HTMLVideoElement
  readPose: () => CameraFrame | null
  startingCamera: boolean
  cameraError: string
  onEnableCamera: () => void
  onExit: () => void
}

function statusFor(view: PoseGameSnapshot) {
  if (view.phase === 'feedback') return 'Next pose coming up.'
  if (view.phase === 'scanning') return 'Hold your pose while the scan finishes.'
  if (!view.visible) return 'Keep as much of your body as you can inside the camera corners.'
  if (view.phase === 'framing') return 'Hold still to start the scan.'
  return 'Line up with the silhouette.'
}

// Key out the dark teal background, then trace the edge with a clear interior.
const guideFilter = <svg className="ht-guide-filter" width="0" height="0" aria-hidden="true" focusable="false">
  <filter id="ht-guide-filter" colorInterpolationFilters="sRGB">
    <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  4 0 0 0 -.82" />
    <feMorphology operator="dilate" radius="3" />
    <feMorphology operator="erode" radius="3" result="silhouette" />
    <feMorphology in="silhouette" operator="dilate" radius="1.5" result="outer" />
    <feMorphology in="silhouette" operator="erode" radius="1" result="inner" />
    <feComposite in="outer" in2="inner" operator="out" result="edge" />
    <feFlood floodColor="#c7ffe8" floodOpacity=".74" result="mint" />
    <feComposite in="mint" in2="edge" operator="in" />
  </filter>
</svg>

function ScoreNumber({ points }: { points: number }) {
  return <strong className="ht-points">{points}<small> / 100</small></strong>
}

function PartScore({ label, score }: { label: string; score: number | null }) {
  return <div><dt>{label}</dt><dd>{score === null ? <small>Out of view</small> : `${score}%`}</dd></div>
}

export default function HumanTetrisGame({ video, readPose, startingCamera, cameraError, onEnableCamera, onExit }: Props) {
  const [game] = useState(createPoseGame)
  const [view, setView] = useState(game.snapshot)
  const [aspect, setAspect] = useState(4 / 3)
  const [fullscreen, setFullscreen] = useState(false)
  const stage = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!video) return
    function measure() {
      if (video?.videoWidth && video.videoHeight) setAspect(video.videoWidth / video.videoHeight)
    }
    measure()
    video.addEventListener('resize', measure)
    return () => video.removeEventListener('resize', measure)
  }, [video])

  const toggleFullscreen = useCallback(() => {
    if (stage.current && document.fullscreenEnabled) {
      const change = document.fullscreenElement === stage.current ? document.exitFullscreen() : stage.current.requestFullscreen()
      void change.catch(() => {})
    }
  }, [])

  useEffect(() => {
    const node = stage.current
    function syncFullscreen() { setFullscreen(document.fullscreenElement === node) }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() === 'f' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) toggleFullscreen()
    }
    document.addEventListener('fullscreenchange', syncFullscreen)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [toggleFullscreen])

  useEffect(() => {
    if (!video) {
      game.cancel()
      game.update(performance.now(), null)
      setView(game.snapshot())
      return
    }
    let handle = 0
    let previous = game.snapshot()
    function update(now: number) {
      if (!document.hidden) game.update(now, readPose())
      const next = game.snapshot()
      if (next.phase !== previous.phase) {
        if (next.phase === 'scanning') playCue('ready')
        if (next.phase === 'feedback') playCue('hit')
        if (next.phase === 'finished') playCue('finish')
      }
      if (next.phase !== previous.phase || next.index !== previous.index || next.visible !== previous.visible
        || next.secondsLeft !== previous.secondsLeft || next.scanProgress !== previous.scanProgress
        || next.results !== previous.results || next.guideBody !== previous.guideBody) {
        previous = next
        setView(next)
      }
      handle = requestAnimationFrame(update)
    }
    function resetHiddenGame() {
      if (!document.hidden) return
      game.cancel()
      previous = game.snapshot()
      setView(previous)
    }
    handle = requestAnimationFrame(update)
    document.addEventListener('visibilitychange', resetHiddenGame)
    return () => {
      cancelAnimationFrame(handle)
      document.removeEventListener('visibilitychange', resetHiddenGame)
    }
  }, [readPose, game, video])

  const scanning = view.phase === 'scanning'
  const finished = view.phase === 'finished'
  const feedback = view.phase === 'feedback' ? view.results.at(-1) : undefined
  const alignment = !finished && view.guideBody ? fitPoseGuide(view.card, view.guideBody, aspect) : null

  function start() {
    unlockAudio()
    playCue('go')
    game.start(performance.now())
    setView(game.snapshot())
  }

  return <main className="ht-game" ref={stage} aria-labelledby="ht-title">
    <CameraPreview className="ht-webcam" video={video} readPose={readPose} blurBackdrop showLegs />
    {video && <div className="ht-camera-frame" style={{ '--ht-camera-aspect': aspect } as CSSProperties}>
      {!finished && <div className="ht-guide" aria-hidden="true" style={alignment ? {
        position: 'absolute', left: `${alignment.left}%`, top: `${alignment.top}%`, width: `${alignment.width}%`,
      } : undefined}>
        {guideFilter}
        <PosePicture card={view.card} />
      </div>}
      {scanning && <div className="ht-scan" aria-hidden="true"><span style={{ top: `${view.scanProgress * 100}%` }} /></div>}
    </div>}
    <header className="ht-header">
      <div className="ht-title">
        <button type="button" className="ht-icon" aria-label="Back to arcade" title="Back to arcade" onClick={onExit}>
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <h1 id="ht-title">Human Tetris</h1>
      </div>
      {document.fullscreenEnabled && <button type="button" className="ht-icon" aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        title={fullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'} onClick={toggleFullscreen}>
        {fullscreen ? <Minimize size={19} aria-hidden="true" /> : <Maximize size={19} aria-hidden="true" />}
      </button>}
    </header>
    {!video && !finished && <div className="ht-center">
      <section className="ht-pop ht-camera-empty" aria-labelledby="ht-camera-heading">
        <Camera size={29} aria-hidden="true" />
        <h2 id="ht-camera-heading">{startingCamera ? 'Starting camera…' : 'Enable your camera'}</h2>
        <p role={cameraError ? 'alert' : undefined}>{cameraError || 'Step back so the camera can see as much of your body as possible.'}</p>
        <button type="button" className="ht-action" onClick={onEnableCamera} disabled={startingCamera}>
          {cameraError ? 'Try camera again' : 'Enable camera'}
        </button>
      </section>
    </div>}
    {(video || finished) && <aside className="ht-side" aria-label="Pose and score">
      {video && !finished && <div className="ht-round">
        <div className="ht-round-info">
          <p>Pose {view.index + 1} of {view.count}</p>
          <h2>{view.card.name}</h2>
        </div>
        {view.phase === 'countdown' && <div className="ht-countdown" role="timer" aria-label={`${view.secondsLeft} seconds until scan`}>
          {view.secondsLeft}<small aria-hidden="true">sec</small>
        </div>}
      </div>}
      {view.average !== null && (finished ? <section className="ht-pop ht-final" aria-labelledby="ht-final-heading" aria-live="polite">
        <h2 id="ht-final-heading">Final average</h2>
        <ScoreNumber points={view.average} />
        <dl className="ht-score-list" aria-label="Pose scores">
          {view.results.map(result => <div key={result.card.name}>
            <dt>{result.card.name}{!result.scores && <small>Missed</small>}</dt><dd>{result.total}</dd>
          </div>)}
        </dl>
        <button type="button" className="ht-action" onClick={start} disabled={!video}>
          <RotateCcw size={18} aria-hidden="true" /> Play again
        </button>
      </section> : <section className={'ht-pop ht-score' + (feedback ? ' ht-feedback' : '')}
        data-missed={feedback && !feedback.scores} aria-label={feedback ? 'Pose result' : 'Average score'} aria-live="polite">
        <h2>{feedback ? (feedback.scores ? 'Pose score' : 'Pose missed') : 'Average score'}</h2>
        <ScoreNumber points={feedback?.total ?? view.average} />
        {feedback?.scores && <dl className="ht-breakdown">
          <PartScore label="Arms" score={feedback.scores.arms} />
          <PartScore label="Legs" score={feedback.scores.legs} />
          <PartScore label="Head & body" score={feedback.scores.body} />
        </dl>}
        {feedback && <p className="ht-average">Average <strong>{view.average} / 100</strong></p>}
      </section>)}
    </aside>}
    {video && !finished && <footer className="ht-footer">
      <div className="ht-instructions">
        <p className="ht-camera-status" role="status"><i className={view.visible ? 'ht-locked' : ''} />{statusFor(view)}</p>
        {!feedback && <p className="ht-pose-cue">{view.card.cue}</p>}
        {scanning && <progress max={1} value={view.scanProgress} aria-label="Pose scan progress" />}
      </div>
      {view.phase === 'ready' ? <button type="button" className="ht-action" onClick={start}>
        <ScanLine size={19} aria-hidden="true" /> Start game
      </button> : <button type="button" className="ht-action ht-secondary" onClick={() => { game.cancel(); setView(game.snapshot()) }}>
        Cancel game
      </button>}
    </footer>}
  </main>
}
