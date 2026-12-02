import { FINISH_M } from './constants'
import type { Stride } from './motion'

const DT = 1 / 60
// Snappy arcade feel: pumping should spike speed immediately.
const MAX_SPEED = 14.5
const SPEED_PER_CADENCE = 4.35
const ACCEL = 9.5
const DECEL = 6.2
const DEFAULT_CADENCE = 2.35
const COAST_MS = 850
const PLACE_TIE_MS = 10

export type RunnerId = 'player' | 'rivalA' | 'rivalB'

export type RunnerSnapshot = {
  id: RunnerId
  distance: number
  speed: number
  finishTimeMs: number | null
}

export type SprintSnapshot = {
  running: boolean
  elapsedMs: number
  place: number | null
  playerFinished: boolean
  allFinished: boolean
  runners: RunnerSnapshot[]
}

type Runner = {
  id: RunnerId
  distance: number
  speed: number
  targetSpeed: number
  finishTimeMs: number | null
  reactionDelayMs: number
  cruiseSpeed: number
}

function makeRunner(
  id: RunnerId,
  cruiseSpeed: number,
  reactionDelayMs: number,
): Runner {
  return {
    id,
    distance: 0,
    speed: 0,
    targetSpeed: 0,
    finishTimeMs: null,
    reactionDelayMs,
    cruiseSpeed,
  }
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function rankPlaces(
  runners: Runner[],
  elapsedMs: number,
): Map<RunnerId, number> {
  const scored = runners.map((runner) => {
    const finished = runner.finishTimeMs !== null
    return {
      id: runner.id,
      finished,
      // Lower is better once finished; while running, farther is better.
      key: finished
        ? runner.finishTimeMs!
        : FINISH_M - Math.min(runner.distance, FINISH_M) + 1e6,
      finishTimeMs: runner.finishTimeMs,
      distance: runner.distance,
    }
  })

  scored.sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1
    if (a.finished && b.finished) {
      return (a.finishTimeMs ?? elapsedMs) - (b.finishTimeMs ?? elapsedMs)
    }
    return b.distance - a.distance
  })

  const places = new Map<RunnerId, number>()
  let index = 0
  while (index < scored.length) {
    const current = scored[index]!
    let end = index + 1
    while (end < scored.length) {
      const next = scored[end]!
      if (current.finished && next.finished) {
        if (
          Math.abs((current.finishTimeMs ?? 0) - (next.finishTimeMs ?? 0)) >
          PLACE_TIE_MS
        ) {
          break
        }
      } else if (
        current.finished !== next.finished ||
        Math.abs(current.distance - next.distance) > 1e-6
      ) {
        break
      }
      end += 1
    }
    const place = index + 1
    for (let i = index; i < end; i += 1) {
      places.set(scored[i]!.id, place)
    }
    index = end
  }
  return places
}

/**
 * Sprint race against two computer runners. One `step()` advances 1/60 s.
 * Call `start()` when the UI countdown hits Go.
 */
export function createSprintRace() {
  let running = false
  let elapsedMs = 0
  // Stride timestamps may be wall-clock (keyboard/webcam). Coasting uses race time.
  let lastStrideStamp: number | null = null
  let lastStrideAtRaceMs: number | null = null
  const strideGapsMs: number[] = []
  let cadence = 0

  const runners: Runner[] = [
    makeRunner('player', 0, 0),
    // Rivals are quick, but a strong pump cadence can still take 1st.
    makeRunner('rivalA', 8.2, 160),
    makeRunner('rivalB', 9.0, 240),
  ]

  function player(): Runner {
    return runners[0]!
  }

  function refreshPlayerTarget() {
    const me = player()
    if (me.finishTimeMs !== null) {
      me.targetSpeed = 0
      return
    }
    if (lastStrideAtRaceMs === null) {
      me.targetSpeed = 0
      return
    }
    if (elapsedMs - lastStrideAtRaceMs > COAST_MS) {
      me.targetSpeed = 0
      return
    }
    const effectiveCadence =
      strideGapsMs.length === 0 ? DEFAULT_CADENCE : cadence
    me.targetSpeed = Math.min(MAX_SPEED, SPEED_PER_CADENCE * effectiveCadence)
  }

  function refreshRivalTargets() {
    for (const runner of runners) {
      if (runner.id === 'player') continue
      if (runner.finishTimeMs !== null) {
        runner.targetSpeed = 0
        continue
      }
      runner.targetSpeed =
        elapsedMs >= runner.reactionDelayMs ? runner.cruiseSpeed : 0
    }
  }

  function integrate(runner: Runner) {
    if (runner.finishTimeMs !== null) {
      runner.distance = FINISH_M
      runner.speed = 0
      runner.targetSpeed = 0
      return
    }

    if (runner.speed < runner.targetSpeed) {
      runner.speed = Math.min(runner.targetSpeed, runner.speed + ACCEL * DT)
    } else if (runner.speed > runner.targetSpeed) {
      runner.speed = Math.max(runner.targetSpeed, runner.speed - DECEL * DT)
    }

    const nextDistance = runner.distance + runner.speed * DT
    if (nextDistance >= FINISH_M && runner.speed > 0) {
      const remain = FINISH_M - runner.distance
      const frac = remain / (runner.speed * DT)
      runner.finishTimeMs = elapsedMs + frac * (DT * 1000)
      runner.distance = FINISH_M
      runner.speed = 0
      runner.targetSpeed = 0
      return
    }
    runner.distance = nextDistance
  }

  function acceptStride(stride: Stride) {
    if (!running) return
    if (player().finishTimeMs !== null) return

    if (lastStrideStamp !== null) {
      const gap = stride.tMs - lastStrideStamp
      if (gap > 0) {
        strideGapsMs.push(gap)
        while (strideGapsMs.length > 4) strideGapsMs.shift()
        cadence = 1000 / mean(strideGapsMs)
      }
    } else {
      cadence = DEFAULT_CADENCE
    }
    lastStrideStamp = stride.tMs
    lastStrideAtRaceMs = elapsedMs
    refreshPlayerTarget()
    // Instant punch so each pump feels fast, not just the target ramp.
    const me = player()
    me.speed = Math.min(MAX_SPEED, Math.max(me.speed, me.targetSpeed * 0.72) + 1.35)
  }

  function step() {
    if (!running) return
    refreshPlayerTarget()
    refreshRivalTargets()
    for (const runner of runners) integrate(runner)
    elapsedMs += DT * 1000
  }

  function start() {
    running = true
    elapsedMs = 0
  }

  function reset() {
    running = false
    elapsedMs = 0
    lastStrideStamp = null
    lastStrideAtRaceMs = null
    strideGapsMs.length = 0
    cadence = 0
    for (const runner of runners) {
      runner.distance = 0
      runner.speed = 0
      runner.targetSpeed = 0
      runner.finishTimeMs = null
    }
  }

  function snapshot(): SprintSnapshot {
    const places = rankPlaces(runners, elapsedMs)
    const me = player()
    return {
      running,
      elapsedMs,
      place: places.get('player') ?? null,
      playerFinished: me.finishTimeMs !== null,
      allFinished: runners.every((runner) => runner.finishTimeMs !== null),
      runners: runners.map((runner) => ({
        id: runner.id,
        distance: runner.distance,
        speed: runner.speed,
        finishTimeMs: runner.finishTimeMs,
      })),
    }
  }

  return { acceptStride, step, start, reset, snapshot }
}

export type SprintRace = ReturnType<typeof createSprintRace>
