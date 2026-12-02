import type { Difficulty } from '../../shared/difficulty'
import type { CameraFrame } from '../../motion/camera'
import type { Calibration, Side } from '../../motion/types'
import { saveSprintResult, sprintRecord } from '../../shared/records'
import { createPingPongMatch } from '../pingpong/match'
import type { PaddleStroke, ReturnTarget, ShotQuality } from '../pingpong/match'
import { createSprintRace } from '../sprint/race'
import { createSprintMotion } from '../sprint/motion'
import { createPaddleMotion } from './motion'

export type ArcadeSport = 'sprint' | 'table-tennis'
type InputMode = 'camera' | 'keyboard'

type Scoreboard = {
  finished: boolean
  tracking: string
  headline: string
  stats: Array<{ label: string; value: string }>
}

export type ArcadeSnapshot = Scoreboard & (
  | { sport: 'sprint'; strides: number; runners: { distance: number; speed: number }[]; elapsed: number }
  | {
      sport: 'table-tennis'
      ball: { x: number; y: number; z: number }
      player: { x: number; y: number }
      rival: { x: number; y: number }
      strikes: number
      bounces: number
      bodyX: number
      swing: number
      stroke?: PaddleStroke
      target?: ReturnTarget | null
      flightTrail?: { quality: ShotQuality; points: { x: number; y: number; z: number }[] }
    }
)

type ReadInput = {
  mode: InputMode
  dt: number
  frame: CameraFrame | null
  presses: readonly string[]
}

type Game = {
  restart(difficulty: Difficulty): void
  read(input: ReadInput): void
  step(dt: number): boolean
  snapshot(): ArcadeSnapshot
}

export type ArcadeEngine = {
  start(difficulty?: Difficulty): void
  update(dtSeconds: number, frame: CameraFrame | null, input: InputMode): void
  key(code: string, down: boolean): void
  snapshot(): ArcadeSnapshot
}

const SPRINT_FRAMING = 'Keep both hands in view'
const FIXED_STEP = 1 / 60
const CONTROL_KEYS = new Set(['KeyA', 'KeyD', 'Space'])

function sprintGame(playerName: string, calibration?: Calibration): Game {
  let record = sprintRecord(playerName)
  let race = createSprintRace()
  let motion = createSprintMotion(calibration)
  let tracking = SPRINT_FRAMING
  let canRace = false

  return {
    restart(difficulty) {
      race = createSprintRace(difficulty)
      motion = createSprintMotion(calibration)
      record = sprintRecord(playerName) ?? record
      tracking = SPRINT_FRAMING
      canRace = false
    },
    read({ mode, dt, frame, presses }) {
      const pose = motion(mode === 'camera' ? frame : null, dt)
      canRace ||= mode === 'keyboard' || pose.ready
      if (mode === 'keyboard') {
        for (const code of presses) {
          if (code === 'KeyA' || code === 'KeyD') race.acceptStride(code === 'KeyA' ? 'left' : 'right')
        }
        tracking = 'Alternate A and D to run'
      } else {
        if (pose.stride) race.acceptStride(pose.stride.side, pose.stride.tMs)
        tracking = pose.ready ? 'Pump your left and right arms in turn' : SPRINT_FRAMING
      }
    },
    step(dt) {
      if (!canRace || !race.step(dt)) return false
      const raceResult = race.snapshot()
      record = saveSprintResult(playerName, { timeMs: Math.round(raceResult.elapsed * 1000), consistency: raceResult.consistency }, record)
      return true
    },
    snapshot() {
      const { elapsed, finish, cadence, consistency, runners, place, strides } = race.snapshot()
      return {
        sport: 'sprint', finished: finish !== null, tracking, headline: `${elapsed.toFixed(2)} s`, elapsed, runners, strides,
        stats: [
          { label: 'Place', value: elapsed > 0 ? `${place} / 3` : '—' },
          { label: 'Cadence', value: `${cadence.toFixed(1)} steps/s` },
          { label: 'Consistency', value: consistency === null ? '—' : `${Math.round(consistency * 100)}%` },
          { label: 'Best', value: record ? `${(record.best.timeMs / 1000).toFixed(2)} s` : '—' },
          { label: 'Races', value: String(record?.races ?? 0) },
        ],
      }
    },
  }
}

function tableGame(hand: Side, calibration?: Calibration): Game {
  let match = createPingPongMatch()
  let motion = createPaddleMotion(hand, calibration)
  let mode: InputMode = 'camera'
  let pose = motion(null, 0)

  return {
    restart(difficulty) {
      match = createPingPongMatch(difficulty)
      motion = createPaddleMotion(hand, calibration)
      pose = motion(null, 0)
      mode = 'camera'
    },
    read(input) {
      if (mode !== input.mode) match.cancelSwing()
      mode = input.mode
      pose = motion(mode === 'camera' ? input.frame : null, input.dt)
      if (mode === 'keyboard') {
        if (input.presses.includes('Space')) match.swing()
      } else if (pose.swing) match.swing(pose.swing)
    },
    step(dt) {
      match.step(dt, mode === 'camera' && !pose.ready)
      return match.finished()
    },
    snapshot() {
      const { ball, player, rival, winner, score, serving, rally, swing, stroke, target, currentShot, lastReturn, trail, strikes, bounces } = match.snapshot()
      let tracking = mode === 'keyboard' ? 'Press Space as the ball reaches the ring' : `Swing your ${hand} arm as the ball reaches the ring`
      if (mode === 'camera' && !pose.ready) tracking = `Keep your shoulders and ${hand} paddle hand in view`
      else if (mode === 'camera' && swing > 0) tracking = stroke === 'forehand' ? 'Forehand' : 'Backhand'
      else if (!winner && swing === 0 && target?.inTime) tracking = 'Swing now'
      const shotLabel = lastReturn === 'slam' ? 'Slam' : lastReturn === 'green' ? 'Green' : lastReturn === 'slow' ? 'Slow' : lastReturn === 'miss' ? 'Miss' : '—'
      return {
        sport: 'table-tennis', finished: winner !== null, headline: `${score.player} – ${score.rival}`,
        tracking, ball, player, rival, strikes, bounces, bodyX: player.x, swing, stroke, target,
        flightTrail: currentShot ? { quality: currentShot, points: trail } : undefined,
        stats: [
          { label: winner ? 'Winner' : 'Serve', value: (winner ?? serving) === 'player' ? 'You' : 'Rival' },
          { label: 'Rally', value: String(rally) },
          { label: 'Shot', value: shotLabel },
        ],
      }
    },
  }
}

export function createArcadeEngine(sport: ArcadeSport, dominantHand: Side, playerName: string, calibration?: Calibration): ArcadeEngine {
  const game = sport === 'sprint' ? sprintGame(playerName, calibration) : tableGame(dominantHand, calibration)
  const keys = new Set<string>()
  const presses: string[] = []
  let started = false
  let mode: InputMode | undefined
  let pending = 0

  return {
    start(difficulty = 'Medium') {
      game.restart(difficulty)
      started = true
      pending = 0
      mode = undefined
      keys.clear()
      presses.length = 0
    },
    update(dtSeconds, frame, input) {
      if (!started || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return
      if (mode !== undefined && mode !== input) {
        keys.clear()
        presses.length = 0
      }
      mode = input
      const dt = Math.min(dtSeconds, 1)
      game.read({ mode, dt, frame, presses })
      presses.length = 0
      pending += dt
      while (pending + 1e-10 >= FIXED_STEP) {
        if (game.step(FIXED_STEP)) {
          started = false
          pending = 0
          break
        }
        pending = Math.max(0, pending - FIXED_STEP)
      }
    },
    key(code, down) {
      const key = /^[ad]$/i.test(code) ? `Key${code.toUpperCase()}` : code === ' ' ? 'Space' : code
      if (!started || !CONTROL_KEYS.has(key)) return
      if (!down) keys.delete(key)
      else if (!keys.has(key)) {
        keys.add(key)
        presses.push(key)
      }
    },
    snapshot: game.snapshot,
  }
}
