import { PLAYER_MAX_SPEED_MPS } from '../../core/sports/sprint/pace'
import { opponents, type Difficulty } from '../../core/shared/difficulty'
import { FINISH_M } from './constants'
import type { Stride } from './motion'

const DT = 1 / 60
const SPEED_PER_CADENCE = 4.35
const ACCEL = 9.5
const DECEL = 6.2
const DEFAULT_CADENCE = 2.35
const COAST_MS = 850
const PLACE_TIE_MS = 10

export type RaceMode = 'solo' | 'versus'
export type HumanId = 'player' | 'player2'
export type RunnerId = 'player' | 'rivalA' | 'rivalB'

export type RunnerSnapshot = {
  id: RunnerId
  label: string
  human: boolean
  distance: number
  speed: number
  finishTimeMs: number | null
}

export type SprintSnapshot = {
  mode: RaceMode
  running: boolean
  elapsedMs: number
  place: number | null
  place2: number | null
  playerFinished: boolean
  player2Finished: boolean
  humansFinished: boolean
  allFinished: boolean
  runners: RunnerSnapshot[]
}

type Runner = {
  id: RunnerId
  label: string
  human: boolean
  humanKey: HumanId | null
  distance: number
  speed: number
  targetSpeed: number
  finishTimeMs: number | null
  reactionDelayMs: number
  cruiseSpeed: number
}

type HumanCadence = {
  lastStrideStamp: number | null
  lastStrideAtRaceMs: number | null
  strideGapsMs: number[]
  cadence: number
}

function makeRunner(
  id: RunnerId,
  label: string,
  opts: {
    human?: boolean
    humanKey?: HumanId
    cruiseSpeed?: number
    reactionDelayMs?: number
  } = {},
): Runner {
  return {
    id,
    label,
    human: Boolean(opts.human),
    humanKey: opts.humanKey ?? null,
    distance: 0,
    speed: 0,
    targetSpeed: 0,
    finishTimeMs: null,
    reactionDelayMs: opts.reactionDelayMs ?? 0,
    cruiseSpeed: opts.cruiseSpeed ?? 0,
  }
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function emptyCadence(): HumanCadence {
  return {
    lastStrideStamp: null,
    lastStrideAtRaceMs: null,
    strideGapsMs: [],
    cadence: 0,
  }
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

export type SprintRaceOptions = {
  difficulty?: Difficulty
  mode?: RaceMode
}

/**
 * Sprint race. Solo = you + 2 AI. Versus = you + P2 (human) + 1 AI.
 * One `step()` advances 1/60 s. Call `start()` when the UI countdown hits Go.
 */
export function createSprintRace(options: SprintRaceOptions = {}) {
  const mode: RaceMode = options.mode ?? 'solo'
  const rival = opponents[options.difficulty ?? 'Medium']
  let running = false
  let elapsedMs = 0

  const cadences: Record<HumanId, HumanCadence> = {
    player: emptyCadence(),
    player2: emptyCadence(),
  }

  const runners: Runner[] =
    mode === 'versus'
      ? [
          makeRunner('player', 'P1', { human: true, humanKey: 'player' }),
          makeRunner('rivalA', 'P2', { human: true, humanKey: 'player2' }),
          makeRunner('rivalB', 'CPU', {
            cruiseSpeed: 8.6 * rival.runnerPace,
            reactionDelayMs: 200 * rival.reaction,
          }),
        ]
      : [
          makeRunner('player', 'You', { human: true, humanKey: 'player' }),
          makeRunner('rivalA', 'CPU A', {
            cruiseSpeed: 8.2 * rival.runnerPace,
            reactionDelayMs: 160 * rival.reaction,
          }),
          makeRunner('rivalB', 'CPU B', {
            cruiseSpeed: 9.0 * rival.runnerPace,
            reactionDelayMs: 240 * rival.reaction,
          }),
        ]

  function runnerForHuman(who: HumanId): Runner | undefined {
    return runners.find((runner) => runner.humanKey === who)
  }

  function refreshHumanTarget(who: HumanId) {
    const runner = runnerForHuman(who)
    if (!runner || runner.finishTimeMs !== null) {
      if (runner) runner.targetSpeed = 0
      return
    }
    const cadenceState = cadences[who]
    if (cadenceState.lastStrideAtRaceMs === null) {
      runner.targetSpeed = 0
      return
    }
    if (elapsedMs - cadenceState.lastStrideAtRaceMs > COAST_MS) {
      runner.targetSpeed = 0
      return
    }
    const effectiveCadence =
      cadenceState.strideGapsMs.length === 0
        ? DEFAULT_CADENCE
        : cadenceState.cadence
    runner.targetSpeed = Math.min(
      PLAYER_MAX_SPEED_MPS,
      SPEED_PER_CADENCE * effectiveCadence,
    )
  }

  function refreshRivalTargets() {
    for (const runner of runners) {
      if (runner.human) continue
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

  function acceptStride(stride: Stride, who: HumanId = 'player') {
    if (!running) return
    const runner = runnerForHuman(who)
    if (!runner || runner.finishTimeMs !== null) return

    const cadenceState = cadences[who]
    if (cadenceState.lastStrideStamp !== null) {
      const gap = stride.tMs - cadenceState.lastStrideStamp
      if (gap > 0) {
        cadenceState.strideGapsMs.push(gap)
        while (cadenceState.strideGapsMs.length > 4) {
          cadenceState.strideGapsMs.shift()
        }
        cadenceState.cadence = 1000 / mean(cadenceState.strideGapsMs)
      }
    } else {
      cadenceState.cadence = DEFAULT_CADENCE
    }
    cadenceState.lastStrideStamp = stride.tMs
    cadenceState.lastStrideAtRaceMs = elapsedMs
    refreshHumanTarget(who)
    runner.speed = Math.min(
      PLAYER_MAX_SPEED_MPS,
      Math.max(runner.speed, runner.targetSpeed * 0.72) + 1.35,
    )
  }

  function step() {
    if (!running) return
    refreshHumanTarget('player')
    if (mode === 'versus') refreshHumanTarget('player2')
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
    cadences.player = emptyCadence()
    cadences.player2 = emptyCadence()
    for (const runner of runners) {
      runner.distance = 0
      runner.speed = 0
      runner.targetSpeed = 0
      runner.finishTimeMs = null
    }
  }

  function snapshot(): SprintSnapshot {
    const places = rankPlaces(runners, elapsedMs)
    const me = runnerForHuman('player')!
    const p2 = runnerForHuman('player2')
    const humans = runners.filter((runner) => runner.human)
    return {
      mode,
      running,
      elapsedMs,
      place: places.get('player') ?? null,
      place2: p2 ? (places.get(p2.id) ?? null) : null,
      playerFinished: me.finishTimeMs !== null,
      player2Finished: p2 ? p2.finishTimeMs !== null : false,
      humansFinished: humans.every((runner) => runner.finishTimeMs !== null),
      allFinished: runners.every((runner) => runner.finishTimeMs !== null),
      runners: runners.map((runner) => ({
        id: runner.id,
        label: runner.label,
        human: runner.human,
        distance: runner.distance,
        speed: runner.speed,
        finishTimeMs: runner.finishTimeMs,
      })),
    }
  }

  return { acceptStride, step, start, reset, snapshot, mode }
}

export type SprintRace = ReturnType<typeof createSprintRace>

export function emptySprintSnapshot(mode: RaceMode = 'solo'): SprintSnapshot {
  return createSprintRace({ mode }).snapshot()
}
