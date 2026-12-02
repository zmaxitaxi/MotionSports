import type { DifficultyId } from './difficulty'

export type ScoreSport =
  | 'baseball'
  | 'basketball'
  | 'bowling'
  | 'tennis'
  | 'pingpong'
  | 'sprint'
  | 'adventure'
  | 'tournament'

export type ScoreEntry = {
  sport: ScoreSport
  mode: 'classic' | 'challenge' | 'tournament'
  difficulty: DifficultyId
  score: number
  detail?: string
  at: number
}

const KEY = 'ms-high-scores-v1'

function readAll(): ScoreEntry[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as ScoreEntry[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeAll(entries: ScoreEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries.slice(0, 80)))
  } catch {
    /* ignore */
  }
}

export function recordScore(entry: Omit<ScoreEntry, 'at'> & { at?: number }) {
  const next: ScoreEntry = { ...entry, at: entry.at ?? Date.now() }
  const all = readAll()
  all.unshift(next)
  writeAll(all)
  return next
}

export function bestScore(
  sport: ScoreSport,
  mode: ScoreEntry['mode'],
  difficulty?: DifficultyId,
): number {
  const all = readAll()
  let best = 0
  for (const entry of all) {
    if (entry.sport !== sport || entry.mode !== mode) continue
    if (difficulty && entry.difficulty !== difficulty) continue
    if (entry.score > best) best = entry.score
  }
  return best
}

export function recentScores(limit = 8): ScoreEntry[] {
  return readAll().slice(0, limit)
}
