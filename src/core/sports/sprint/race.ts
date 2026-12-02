import { PLAYER_MAX_SPEED_MPS } from './pace'
import { opponents, type Difficulty } from '../../shared/difficulty'
import { clamp } from '../../motion/types'
import type { Side } from '../../motion/types'

export const SPRINT_FINISH_METRES = 200

const SPEED_PER_CADENCE = 4.35
const DEFAULT_CADENCE = 2.35
const MIN_STRIDE_GAP = 0.120
const RHYTHM_GAP = 0.65
const COAST_SECONDS = 0.85
const PLACE_TIE_SECONDS = 0.01

function runner(cruise = 0, reaction = 0) {
  return { distance: 0, speed: 0, finish: null as number | null, cruise, reaction }
}

export function createSprintRace(difficulty: Difficulty = 'Medium') {
  const rival = opponents[difficulty]
  const player = runner()
  const rivals = [runner(8.2 * rival.runnerPace, .16 * rival.reaction), runner(9 * rival.runnerPace, .24 * rival.reaction)]
  const runners = [player, ...rivals]
  let elapsed = 0
  let lastStride: { side: Side; at: number; cameraMs?: number } | null = null
  const recentGaps: number[] = []
  let strides = 0
  let gapCount = 0
  let meanGap = 0
  let gapVarianceSum = 0

  function cadence() {
    if (!lastStride || elapsed - lastStride.at > COAST_SECONDS + 1e-8) return 0
    if (!recentGaps.length) return DEFAULT_CADENCE
    return recentGaps.length / recentGaps.reduce((sum, gap) => sum + gap, 0)
  }

  function acceptStride(side: Side, cameraMs?: number) {
    if (player.finish !== null) return
    if (lastStride) {
      const capturedGap = cameraMs !== undefined && lastStride.cameraMs !== undefined ? (cameraMs - lastStride.cameraMs) / 1000 : 0
      const gap = capturedGap > 0 ? capturedGap : elapsed - lastStride.at
      if (cameraMs === undefined && (side === lastStride.side || gap < MIN_STRIDE_GAP - 1e-8)) return
      if (gap <= 0 || gap > RHYTHM_GAP + 1e-8) recentGaps.length = 0
      else {
        recentGaps.push(gap)
        if (recentGaps.length > 4) recentGaps.shift()
      }
      if (gap > 0) {
        gapCount += 1
        const delta = gap - meanGap
        meanGap += delta / gapCount
        gapVarianceSum += delta * (gap - meanGap)
      }
    }
    strides += 1
    lastStride = { side, at: elapsed, cameraMs }
    const target = Math.min(PLAYER_MAX_SPEED_MPS, cadence() * SPEED_PER_CADENCE)
    player.speed = Math.min(PLAYER_MAX_SPEED_MPS, Math.max(player.speed, target * 0.72) + 1.35)
  }

  function step(dt: number) {
    if (player.finish !== null) return false
    for (const entrant of runners) {
      if (entrant.finish !== null) continue
      const target = entrant === player ? Math.min(PLAYER_MAX_SPEED_MPS, cadence() * SPEED_PER_CADENCE)
        : elapsed >= entrant.reaction ? entrant.cruise : 0
      entrant.speed += clamp(target - entrant.speed, -6.2 * dt, 9.5 * dt)
      const travel = entrant.speed * dt
      if (travel > 0 && entrant.distance + travel >= SPRINT_FINISH_METRES) {
        entrant.finish = elapsed + (SPRINT_FINISH_METRES - entrant.distance) / entrant.speed
        entrant.distance = SPRINT_FINISH_METRES
        entrant.speed = 0
      } else entrant.distance += travel
    }
    elapsed = player.finish ?? (elapsed + dt)
    return player.finish !== null
  }

  function snapshot() {
    const finish = player.finish
    const ahead = rivals.filter(rival => finish === null
      ? rival.distance > player.distance
      : rival.finish !== null && rival.finish < finish - PLACE_TIE_SECONDS)
    return {
      elapsed, finish, strides, cadence: cadence(), place: ahead.length + 1,
      consistency: gapCount >= 2 ? clamp(1 - Math.sqrt(gapVarianceSum / gapCount) / meanGap) : null,
      runners: runners.map(({ distance, speed }) => ({ distance, speed })),
    }
  }

  return { acceptStride, step, snapshot }
}
