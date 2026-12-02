import { useEffect, useRef, useState } from 'react'
import { connectCamera, type CameraHandle } from '../../motion/camera'
import { createCalibration } from '../../motion/calibration'
import { DEMO_CALIBRATION } from '../../motion/demoProfile'
import {
  createPoseTracker,
  type OverlayJoint,
  type PoseTracker,
} from '../../motion/poseTracker'
import type { Calibration } from '../../motion/types'
import {
  loadMutePreference,
  playCue,
  setMuted,
  unlockAudio,
} from '../../shared/audio'
import { WebcamPreview } from '../../shared/WebcamPreview'
import '../../shared/wii.css'
import { FINISH_M } from './constants'
import {
  createStrideRecognizer,
  legsVisible,
  type StrideRecognizer,
} from './motion'
import {
  createSprintOnlineSession,
  type OnlineMessage,
  type SprintOnlineSession,
} from './online'
import {
  createSprintRace,
  emptySprintSnapshot,
  type HumanId,
  type RaceMode,
  type SprintRace,
  type SprintSnapshot,
} from './race'
import { SprintScene } from './SprintScene'

type Phase = 'ready' | 'countdown' | 'racing' | 'finish'
type InputMode = 'camera' | 'keyboard'
type TrackingState = 'off' | 'acquiring' | 'ready' | 'lost'
type PlayStyle = 'solo' | 'local2' | 'online'

function formatTime(ms: number): string {
  return (ms / 1000).toFixed(2)
}

function placeLabel(place: number | null): string {
  if (place === 1) return '1st'
  if (place === 2) return '2nd'
  if (place === 3) return '3rd'
  return '—'
}

function raceModeFor(style: PlayStyle): RaceMode {
  return style === 'solo' ? 'solo' : 'versus'
}

function loadBest(): number | null {
  try {
    const raw = localStorage.getItem('ms-sprint-best')
    if (!raw) return null
    const value = Number(raw)
    return Number.isFinite(value) ? value : null
  } catch {
    return null
  }
}

function saveBest(ms: number) {
  try {
    const prev = loadBest()
    if (prev === null || ms < prev) {
      localStorage.setItem('ms-sprint-best', String(ms))
    }
  } catch {
    /* ignore */
  }
}

type SprintAppProps = {
  onBack?: () => void
}

export function SprintApp({ onBack }: SprintAppProps = {}) {
  const [playStyle, setPlayStyle] = useState<PlayStyle>('solo')
  const race = useRef<SprintRace>(createSprintRace({ mode: 'solo' }))
  const recognizer = useRef<StrideRecognizer>(
    createStrideRecognizer(DEMO_CALIBRATION),
  )
  const p2Recognizer = useRef<StrideRecognizer>(
    createStrideRecognizer(DEMO_CALIBRATION),
  )
  const calibration = useRef<Calibration>(DEMO_CALIBRATION)
  const cameraRef = useRef<CameraHandle | null>(null)
  const trackerRef = useRef<PoseTracker | null>(null)
  const onlineRef = useRef<SprintOnlineSession | null>(null)
  const onlineRoleRef = useRef<'host' | 'guest' | null>(null)
  const phaseRef = useRef<Phase>('ready')

  const [phase, setPhase] = useState<Phase>('ready')
  const [countdown, setCountdown] = useState(3)
  const [snapshot, setSnapshot] = useState<SprintSnapshot>(emptySprintSnapshot())
  const [hint, setHint] = useState(
    'Run in place with your legs in frame — hands alone won’t move you. Or use A / D.',
  )
  const [inputMode, setInputMode] = useState<InputMode>('camera')
  const [tracking, setTracking] = useState<TrackingState>('off')
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameraBusy, setCameraBusy] = useState(false)
  const [calibrating, setCalibrating] = useState(false)
  const [previewVideo, setPreviewVideo] = useState<HTMLVideoElement | null>(
    null,
  )
  const [overlayJoints, setOverlayJoints] = useState<OverlayJoint[]>([])
  const [strideFlash, setStrideFlash] = useState<'left' | 'right' | null>(null)
  const [muted, setMutedState] = useState(() => loadMutePreference())
  const [bestMs, setBestMs] = useState<number | null>(() => loadBest())
  const [celebrate, setCelebrate] = useState(false)

  const [onlineStatus, setOnlineStatus] = useState('Offline')
  const [onlineLinked, setOnlineLinked] = useState(false)
  const [roomCode, setRoomCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [onlineBusy, setOnlineBusy] = useState(false)
  const [onlineError, setOnlineError] = useState<string | null>(null)
  const [guestReady, setGuestReady] = useState(false)

  phaseRef.current = phase

  useEffect(() => {
    return () => {
      trackerRef.current?.close()
      cameraRef.current?.stop()
      onlineRef.current?.destroy()
    }
  }, [])

  useEffect(() => {
    void enableCamera()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const rebuildRace = (style: PlayStyle) => {
    race.current = createSprintRace({ mode: raceModeFor(style) })
    setSnapshot(emptySprintSnapshot(raceModeFor(style)))
  }

  const applyPlayStyle = (style: PlayStyle) => {
    if (phase !== 'ready') return
    setPlayStyle(style)
    rebuildRace(style)
    playCue('click')
    if (style === 'solo') {
      setHint('Solo dash — legs must be visible; run in place against two CPU runners.')
    } else if (style === 'local2') {
      setHint('Same webcam: stand left (P1) and right (P2) — or A/D vs J/L.')
    } else {
      setHint('Online: host a room or join with a code.')
    }
  }

  const handleOnlineMessage = (message: OnlineMessage) => {
    if (message.type === 'peer-ready') {
      setGuestReady(true)
      setOnlineStatus('Friend is ready')
      return
    }
    if (message.type === 'start-countdown') {
      beginLocalCountdown()
      return
    }
    if (message.type === 'stride') {
      if (onlineRoleRef.current !== 'host') return
      if (phaseRef.current !== 'racing') return
      race.current.acceptStride(
        { side: message.side, tMs: message.tMs },
        message.who,
      )
      return
    }
    if (message.type === 'state') {
      if (onlineRoleRef.current !== 'guest') return
      setSnapshot(message.snap)
      if (message.snap.humansFinished && phaseRef.current === 'racing') {
        finishRace(message.snap)
      }
    }
  }

  const destroyOnline = () => {
    onlineRef.current?.destroy()
    onlineRef.current = null
    onlineRoleRef.current = null
    setOnlineLinked(false)
    setGuestReady(false)
    setRoomCode('')
    setOnlineStatus('Offline')
  }

  const hostOnline = async () => {
    setOnlineBusy(true)
    setOnlineError(null)
    destroyOnline()
    applyPlayStyle('online')
    try {
      await unlockAudio()
      const session = await createSprintOnlineSession({
        role: 'host',
        onMessage: handleOnlineMessage,
        onStatus: setOnlineStatus,
        onConnected: () => setOnlineLinked(true),
        onDisconnected: () => {
          setOnlineLinked(false)
          setGuestReady(false)
        },
      })
      onlineRef.current = session
      onlineRoleRef.current = 'host'
      setRoomCode(session.code)
      setPlayStyle('online')
      rebuildRace('online')
    } catch (error) {
      setOnlineError(
        error instanceof Error ? error.message : 'Could not host room.',
      )
    } finally {
      setOnlineBusy(false)
    }
  }

  const joinOnline = async () => {
    setOnlineBusy(true)
    setOnlineError(null)
    destroyOnline()
    applyPlayStyle('online')
    try {
      await unlockAudio()
      const session = await createSprintOnlineSession({
        role: 'guest',
        code: joinCode,
        onMessage: handleOnlineMessage,
        onStatus: setOnlineStatus,
        onConnected: () => {
          setOnlineLinked(true)
          onlineRef.current?.send({ type: 'peer-ready' })
        },
        onDisconnected: () => setOnlineLinked(false),
      })
      onlineRef.current = session
      onlineRoleRef.current = 'guest'
      setRoomCode(session.code)
      setPlayStyle('online')
      rebuildRace('online')
    } catch (error) {
      setOnlineError(
        error instanceof Error ? error.message : 'Could not join room.',
      )
    } finally {
      setOnlineBusy(false)
    }
  }

  const beginLocalCountdown = () => {
    recognizer.current.reset()
    p2Recognizer.current.reset()
    race.current.reset()
    setSnapshot(emptySprintSnapshot(race.current.mode))
    setCelebrate(false)
    setPhase('countdown')
    setHint('Get set…')
  }

  useEffect(() => {
    if (phase !== 'countdown') return
    setCountdown(3)
    playCue('beep')
    const ticks = [3, 2, 1]
    let index = 0
    const id = window.setInterval(() => {
      index += 1
      if (index >= ticks.length) {
        window.clearInterval(id)
        recognizer.current.reset()
        p2Recognizer.current.reset()
        race.current.reset()
        race.current.start()
        playCue('go')
        setPhase('racing')
        if (playStyle === 'local2') {
          setHint('P1 left / P2 right in frame — or A/D vs J/L!')
        } else if (playStyle === 'online') {
          setHint(
            onlineRoleRef.current === 'guest'
              ? 'You are P2 — run in place or A/D!'
              : 'You are P1 — run in place or A/D!',
          )
        } else {
          setHint(
            inputMode === 'camera'
              ? 'Lift left and right legs — like running in place!'
              : 'Alternate A and D. Keep a steady cadence.',
          )
        }
        return
      }
      playCue('beep')
      setCountdown(ticks[index]!)
    }, 700)
    return () => window.clearInterval(id)
  }, [phase, inputMode, playStyle])

  useEffect(() => {
    if (!previewVideo || !trackerRef.current) return
    let frame = 0
    let alive = true
    let lastInfer = 0
    const tick = (now: number) => {
      if (!alive) return
      if (now - lastInfer >= 45 && trackerRef.current && cameraRef.current) {
        lastInfer = now
        const multi = trackerRef.current.updateMulti(
          cameraRef.current.video,
          now,
        )
        const joints = trackerRef.current.getOverlayJoints()
        setOverlayJoints(joints)
        const primary = multi.players[0]?.frame
        const legsOk = primary ? legsVisible(primary) : false
        // Hands-only is not enough — require legs in frame for sprint tracking.
        setTracking(
          multi.tracking === 'ready' && !legsOk ? 'acquiring' : multi.tracking,
        )
        if (phase === 'racing' && inputMode === 'camera') {
          if (playStyle === 'local2' && multi.players.length >= 2) {
            const p1 = multi.players[0]!.frame
            const p2 = multi.players[1]!.frame
            if (legsVisible(p1)) {
              const s1 = recognizer.current.update(p1)
              if (s1) registerStride('player', s1.side, s1.tMs)
            }
            if (legsVisible(p2)) {
              const s2 = p2Recognizer.current.update(p2)
              if (s2) registerStride('player2', s2.side, s2.tMs)
            }
          } else {
            const who: HumanId =
              onlineRoleRef.current === 'guest' ? 'player2' : 'player'
            const motion =
              multi.players[0]?.frame ??
              trackerRef.current.update(cameraRef.current.video, now)
            if (legsVisible(motion)) {
              const stride = recognizer.current.update(motion)
              if (stride) registerStride(who, stride.side, stride.tMs)
            }
          }
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [previewVideo, phase, inputMode, playStyle])

  const finishRace = (snap: SprintSnapshot) => {
    setPhase('finish')
    const me = snap.runners.find((runner) => runner.id === 'player')
    const myTime = me?.finishTimeMs
    if (myTime != null && onlineRoleRef.current !== 'guest') {
      saveBest(myTime)
      setBestMs(loadBest())
    }
    const won =
      (onlineRoleRef.current === 'guest' ? snap.place2 : snap.place) === 1
    setCelebrate(won)
    playCue(won ? 'win' : 'finish')
    setHint(
      won
        ? 'First place! Rematch when you are ready.'
        : `${FINISH_M} m complete! Play again when you are ready.`,
    )
  }

  useEffect(() => {
    if (phase !== 'racing') return
    // Guest receives authoritative state from host.
    if (onlineRoleRef.current === 'guest') return

    let frame = 0
    let last = performance.now()
    let alive = true
    let lastSend = 0
    const stepMs = 1000 / 60

    const tick = (now: number) => {
      if (!alive) return
      const steps = Math.min(30, Math.floor((now - last) / stepMs))
      for (let i = 0; i < steps; i += 1) race.current.step()
      if (steps > 0) last += steps * stepMs

      const next = race.current.snapshot()
      setSnapshot(next)
      if (
        onlineRoleRef.current === 'host' &&
        onlineRef.current &&
        now - lastSend > 50
      ) {
        lastSend = now
        onlineRef.current.send({ type: 'state', snap: next })
      }
      if (next.humansFinished) {
        if (onlineRoleRef.current === 'host') {
          onlineRef.current?.send({ type: 'state', snap: next })
        }
        finishRace(next)
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [phase])

  useEffect(() => {
    if (!strideFlash) return
    const id = window.setTimeout(() => setStrideFlash(null), 220)
    return () => window.clearTimeout(id)
  }, [strideFlash])

  function registerStride(who: HumanId, side: 'left' | 'right', tMs: number) {
    if (phaseRef.current !== 'racing') return
    const role = onlineRoleRef.current
    if (role === 'guest') {
      onlineRef.current?.send({ type: 'stride', who: 'player2', side, tMs })
      setStrideFlash(side)
      playCue('stride')
      return
    }
    if (role === 'host' && who === 'player2') {
      // Host only accepts guest strides from the wire.
    }
    race.current.acceptStride({ side, tMs }, who)
    setStrideFlash(side)
    playCue('stride')
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (phase !== 'racing') return
      const key = event.key.toLowerCase()
      const role = onlineRoleRef.current

      if (key === 'a' || key === 'd') {
        if (role === 'guest') {
          const stride = recognizer.current.keyStride(
            key === 'a' ? 'left' : 'right',
            performance.now(),
            event.repeat,
          )
          if (stride) registerStride('player2', stride.side, stride.tMs)
          return
        }
        const stride = recognizer.current.keyStride(
          key === 'a' ? 'left' : 'right',
          performance.now(),
          event.repeat,
        )
        if (stride) registerStride('player', stride.side, stride.tMs)
        return
      }

      if (
        (playStyle === 'local2' || playStyle === 'online') &&
        (key === 'j' || key === 'l') &&
        role !== 'guest'
      ) {
        // Local P2 / allow host testing P2 keys only in local2
        if (playStyle !== 'local2') return
        const stride = p2Recognizer.current.keyStride(
          key === 'j' ? 'left' : 'right',
          performance.now(),
          event.repeat,
        )
        if (stride) registerStride('player2', stride.side, stride.tMs)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [phase, playStyle])

  async function enableCamera() {
    setCameraBusy(true)
    setCalibrating(true)
    setCameraError(null)
    try {
      trackerRef.current?.close()
      cameraRef.current?.stop()
      trackerRef.current = null
      cameraRef.current = null
      setPreviewVideo(null)
      setOverlayJoints([])

      const camera = await connectCamera()
      const bootstrap = createCalibration()
      const tracker = await createPoseTracker(bootstrap, { mirrored: true })

      let width: number | null = null
      for (let i = 0; i < 18; i += 1) {
        width = tracker.measureShoulderWidth(
          camera.video,
          performance.now() + i,
        )
        if (width) break
        await new Promise((resolve) => setTimeout(resolve, 40))
      }
      const profile = createCalibration({ shoulderWidth: width ?? undefined })
      calibration.current = profile
      recognizer.current = createStrideRecognizer(profile)

      cameraRef.current = camera
      trackerRef.current = tracker
      setPreviewVideo(camera.video)
      setInputMode('camera')
      setTracking('acquiring')
      setHint(
        width
          ? 'Calibrated — step back until both legs show, then run in place.'
          : 'Camera on — step back so both legs are visible (hands alone won’t count).',
      )
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not open the camera.'
      setCameraError(message)
      setInputMode('keyboard')
      setTracking('off')
      setHint('Camera blocked — use A / D, or allow the camera and try again.')
    } finally {
      setCalibrating(false)
      setCameraBusy(false)
    }
  }

  const useKeyboard = () => {
    trackerRef.current?.close()
    cameraRef.current?.stop()
    trackerRef.current = null
    cameraRef.current = null
    setPreviewVideo(null)
    setOverlayJoints([])
    calibration.current = DEMO_CALIBRATION
    recognizer.current = createStrideRecognizer(DEMO_CALIBRATION)
    setInputMode('keyboard')
    setTracking('off')
    setCameraError(null)
    setHint(
      playStyle === 'local2'
        ? 'Keyboard fallback: P1 A/D · P2 J/L (or share the webcam).'
        : 'Keyboard mode — alternate A and D like left/right strides.',
    )
  }

  const beginRace = async () => {
    await unlockAudio()
    if (inputMode === 'camera' && !cameraRef.current) {
      setCameraError('Turn on the camera first, or switch to keyboard.')
      return
    }
    if (playStyle === 'online') {
      if (!onlineLinked || !onlineRef.current) {
        setOnlineError('Link a friend before starting.')
        return
      }
      if (onlineRoleRef.current === 'guest') {
        onlineRef.current.send({ type: 'peer-ready' })
        setHint('Ready — waiting for host to start…')
        return
      }
      if (!guestReady) {
        setOnlineError('Wait for your friend to press Ready.')
        return
      }
      onlineRef.current.send({ type: 'start-countdown' })
      beginLocalCountdown()
      return
    }
    beginLocalCountdown()
  }

  const onPlayAgain = () => {
    recognizer.current.reset()
    p2Recognizer.current.reset()
    race.current.reset()
    setSnapshot(emptySprintSnapshot(race.current.mode))
    setCelebrate(false)
    setGuestReady(onlineRoleRef.current === 'guest' ? false : guestReady)
    setPhase('ready')
    setHint(
      playStyle === 'local2'
        ? 'Same webcam rematch — stand left (P1) and right (P2).'
        : inputMode === 'camera'
          ? 'Step back so both legs show, then run in place — not just arm pumps.'
          : 'Alternate A and D. Keep a steady cadence.',
    )
  }

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    setMutedState(next)
    if (!next) playCue('click')
  }

  const player = snapshot.runners.find((runner) => runner.id === 'player')!
  const player2 = snapshot.runners.find((runner) => runner.label === 'P2')
  const progress = Math.min(100, (player.distance / FINISH_M) * 100)
  const myPlace =
    onlineRoleRef.current === 'guest' ? snapshot.place2 : snapshot.place
  const myRunner =
    onlineRoleRef.current === 'guest' && player2 ? player2 : player

  return (
    <div className="wii-shell">
      <div className="wii-stage">
        <div className="sprint-canvas" aria-hidden="true">
          <SprintScene snapshot={snapshot} />
        </div>

        {celebrate && <div className="wii-celebrate" aria-hidden="true" />}

        <div className="wii-hud">
          <header className="wii-brand">
            <p className="wii-kicker">Motion Sports</p>
            <h1>Sprint</h1>
            <p className="wii-tagline">{FINISH_M} m · Full body · legs drive it</p>
            {onBack && (
              <button type="button" className="wii-back" onClick={onBack}>
                ← Sports Plaza
              </button>
            )}
            <button
              type="button"
              className="wii-mute"
              onClick={toggleMute}
              aria-pressed={muted}
            >
              {muted ? 'Sound off' : 'Sound on'}
            </button>
          </header>

          {phase === 'countdown' && (
            <div className="wii-countdown" aria-live="assertive">
              {countdown}
            </div>
          )}

          {(phase === 'racing' || phase === 'finish') && (
            <>
              <div className="wii-stats">
                <div className="wii-bubble">
                  <span>Place</span>
                  <strong>{placeLabel(myPlace)}</strong>
                </div>
                <div className="wii-bubble">
                  <span>Time</span>
                  <strong>
                    {formatTime(myRunner.finishTimeMs ?? snapshot.elapsedMs)}s
                  </strong>
                </div>
                <div className="wii-bubble">
                  <span>Speed</span>
                  <strong>{myRunner.speed.toFixed(1)} m/s</strong>
                </div>
                {player2 && (
                  <div className="wii-bubble">
                    <span>P2</span>
                    <strong>{placeLabel(snapshot.place2)}</strong>
                  </div>
                )}
              </div>
              <div className="wii-progress" aria-label="Race progress">
                <div className="wii-progress-track">
                  <div
                    className="wii-progress-fill"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <strong>
                  {player.distance.toFixed(1)} / {FINISH_M} m
                </strong>
              </div>
            </>
          )}

          {strideFlash && (
            <div className={`wii-stride wii-stride--${strideFlash}`}>
              {strideFlash === 'left' ? 'L' : 'R'}
            </div>
          )}

          <div className="wii-dock">
            <WebcamPreview
              video={previewVideo}
              tracking={tracking}
              joints={overlayJoints}
              lastStride={strideFlash}
              dual={playStyle === 'local2'}
              poseCount={playStyle === 'local2' ? 2 : 1}
              tip={
                playStyle === 'local2'
                  ? 'P1 left · P2 right · show legs'
                  : tracking === 'acquiring'
                    ? 'Step back — show both legs'
                    : 'Run in place with legs'
              }
            />

            <div className="wii-panel">
              {phase === 'ready' && (
                <>
                  <div className="wii-mode-row" role="group" aria-label="Play style">
                    <button
                      type="button"
                      className={
                        playStyle === 'solo'
                          ? 'wii-chip wii-chip-on'
                          : 'wii-chip'
                      }
                      onClick={() => applyPlayStyle('solo')}
                    >
                      Solo
                    </button>
                    <button
                      type="button"
                      className={
                        playStyle === 'local2'
                          ? 'wii-chip wii-chip-on'
                          : 'wii-chip'
                      }
                      onClick={() => applyPlayStyle('local2')}
                    >
                      Same Mac 2P
                    </button>
                    <button
                      type="button"
                      className={
                        playStyle === 'online'
                          ? 'wii-chip wii-chip-on'
                          : 'wii-chip'
                      }
                      onClick={() => applyPlayStyle('online')}
                    >
                      Online
                    </button>
                  </div>

                  <p>
                    Dash a full <strong>{FINISH_M} m</strong>.{' '}
                    {playStyle === 'local2'
                      ? 'Share one webcam: stand left (P1) and right (P2), or fall back to A/D vs J/L.'
                      : playStyle === 'online'
                        ? 'Host shares a room code. Each Mac keeps its own camera; only strides sync.'
                        : 'Step back so legs show — hand pumps alone won’t move you.'}
                  </p>

                  {playStyle === 'online' && (
                    <div className="wii-online">
                      <div className="wii-actions">
                        <button
                          type="button"
                          className="wii-btn wii-btn-primary"
                          onClick={() => void hostOnline()}
                          disabled={onlineBusy}
                        >
                          {onlineBusy ? 'Working…' : 'Host room'}
                        </button>
                        <input
                          className="wii-input"
                          value={joinCode}
                          onChange={(event) =>
                            setJoinCode(event.target.value.toUpperCase())
                          }
                          placeholder="ROOM"
                          maxLength={6}
                          aria-label="Join code"
                        />
                        <button
                          type="button"
                          className="wii-btn wii-btn-ghost"
                          onClick={() => void joinOnline()}
                          disabled={onlineBusy || joinCode.trim().length < 4}
                        >
                          Join
                        </button>
                      </div>
                      <p className="wii-mode">
                        {roomCode ? (
                          <>
                            Code: <strong>{roomCode}</strong> · {onlineStatus}
                            {onlineLinked ? ' · linked' : ''}
                          </>
                        ) : (
                          onlineStatus
                        )}
                      </p>
                      {onlineError && <p className="wii-error">{onlineError}</p>}
                    </div>
                  )}

                  <div className="wii-actions">
                    <button
                      type="button"
                      className="wii-btn wii-btn-primary"
                      onClick={() => void enableCamera()}
                      disabled={cameraBusy}
                    >
                      {cameraBusy
                        ? calibrating
                          ? 'Calibrating…'
                          : 'Starting camera…'
                        : previewVideo
                          ? 'Recalibrate camera'
                          : 'Use webcam'}
                    </button>
                    <button
                      type="button"
                      className="wii-btn wii-btn-ghost"
                      onClick={useKeyboard}
                    >
                      Keyboard
                    </button>
                    <button
                      type="button"
                      className="wii-btn wii-btn-go"
                      onClick={() => void beginRace()}
                    >
                      Ready!
                    </button>
                  </div>
                  <p className="wii-mode">
                    Mode:{' '}
                    <strong>
                      {inputMode === 'camera' ? 'Webcam motion' : 'Keyboard'}
                    </strong>
                    {tracking !== 'off' ? ` · ${tracking}` : ''}
                    {bestMs != null ? ` · Best ${formatTime(bestMs)}s` : ''}
                  </p>
                  {cameraError && <p className="wii-error">{cameraError}</p>}
                </>
              )}

              {phase === 'countdown' && <p>{hint}</p>}

              {phase === 'racing' && <p>{hint}</p>}

              {phase === 'finish' && (
                <>
                  <p className={celebrate ? 'wii-win-line' : undefined}>
                    {FINISH_M} m in{' '}
                    <strong>
                      {formatTime(myRunner.finishTimeMs ?? snapshot.elapsedMs)}s
                    </strong>{' '}
                    — {placeLabel(myPlace)} place!
                    {celebrate ? ' Champion!' : ''}
                  </p>
                  <button
                    type="button"
                    className="wii-btn wii-btn-go"
                    onClick={onPlayAgain}
                  >
                    Play Again
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
