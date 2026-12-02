import type { Sport } from '../motion/types'

const key = 'motion-sports.records.v1'

function records(): Record<string, number> {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, number>
  } catch {
    // A blocked or cleared storage area leaves records available for the current match.
  }
  return {}
}

function recordKey(name: string, sport: Sport) {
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
    if (Number.isInteger(data[id]) && data[id] >= score) return
    data[id] = score
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // Users can complete rounds with storage disabled.
  }
}
