import type { Sport } from '../motion/types'

const key = 'motion-sports.records.v1'

type SprintResult = { timeMs: number; consistency: number | null }
type SprintRecord = { best: SprintResult; last: SprintResult; races: number }

function records(): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>
  } catch {
    // A blocked or cleared storage area leaves records available for the current match.
  }
  return {}
}

function recordKey(name: string, sport: Sport | 'sprint') {
  const event = sport === 'bowling' ? 'bowling-10' : sport
  return event + ':' + name.normalize('NFKC').trim().toLocaleLowerCase()
}

export function personalBest(name: string, sport: Sport): number | null {
  const value = records()[recordKey(name, sport)]
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null
}

export function savePersonalBest(name: string, sport: Sport, score: number) {
  try {
    const data = records()
    const id = recordKey(name, sport)
    const previous = data[id]
    if (typeof previous === 'number' && Number.isInteger(previous) && previous >= score) return
    data[id] = score
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // Users can complete rounds with storage disabled.
  }
}

function isSprintResult(value: unknown): value is SprintResult {
  if (!value || typeof value !== 'object' || !('timeMs' in value) || !('consistency' in value)) return false
  const { timeMs, consistency } = value
  return typeof timeMs === 'number' && Number.isFinite(timeMs) && timeMs > 0 && (consistency === null
    || (typeof consistency === 'number' && consistency >= 0 && consistency <= 1))
}

function asSprintRecord(value: unknown): SprintRecord | null {
  if (!value || typeof value !== 'object' || !('best' in value) || !('last' in value) || !('races' in value)) return null
  const { best, last, races } = value
  return isSprintResult(best) && isSprintResult(last) && typeof races === 'number' && Number.isSafeInteger(races) && races > 0
    ? { best, last, races } : null
}

export function sprintRecord(name: string): SprintRecord | null {
  return asSprintRecord(records()[recordKey(name, 'sprint')])
}

export function saveSprintResult(name: string, result: SprintResult, fallback: SprintRecord | null): SprintRecord {
  const data = records()
  const id = recordKey(name, 'sprint')
  const previous = asSprintRecord(data[id]) ?? fallback
  const next = {
    best: previous && previous.best.timeMs <= result.timeMs ? previous.best : result,
    last: result,
    races: (previous?.races ?? 0) + 1,
  }
  try {
    data[id] = next
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // The current session keeps its race results when storage is unavailable.
  }
  return next
}
