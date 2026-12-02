/** Plaza-wide difficulty — speeds, AI, forgiveness. */

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'expert'

export type DifficultyProfile = {
  id: DifficultyId
  label: string
  blurb: string
  /** Baseball / pitch travel time (higher = slower ball). */
  pitchDuration: number
  /** Extra pitch speed growth per challenge pitch. */
  challengeRamp: number
  /** Tennis / table-tennis AI chase multiplier. */
  aiSpeed: number
  /** AI return / hit forgiveness (higher = easier rival misses). */
  aiMissPad: number
  /** Basketball rim radius scale. */
  rimScale: number
  /** Shot timing forgiveness. */
  shotWindow: number
}

export const DIFFICULTIES: DifficultyProfile[] = [
  {
    id: 'easy',
    label: 'Easy',
    blurb: 'Slow pitches · soft AI',
    pitchDuration: 1.55,
    challengeRamp: 0.04,
    aiSpeed: 0.65,
    aiMissPad: 0.55,
    rimScale: 1.18,
    shotWindow: 1.25,
  },
  {
    id: 'normal',
    label: 'Normal',
    blurb: 'Balanced Wii pace',
    pitchDuration: 1.28,
    challengeRamp: 0.07,
    aiSpeed: 1,
    aiMissPad: 0.42,
    rimScale: 1,
    shotWindow: 1,
  },
  {
    id: 'hard',
    label: 'Hard',
    blurb: 'Fast ball · sharp AI',
    pitchDuration: 1.02,
    challengeRamp: 0.1,
    aiSpeed: 1.4,
    aiMissPad: 0.32,
    rimScale: 0.88,
    shotWindow: 0.85,
  },
  {
    id: 'expert',
    label: 'Expert',
    blurb: 'Blazing · ruthless AI',
    pitchDuration: 0.82,
    challengeRamp: 0.13,
    aiSpeed: 1.75,
    aiMissPad: 0.24,
    rimScale: 0.76,
    shotWindow: 0.7,
  },
]

const KEY = 'ms-difficulty'

export function getDifficulty(id: DifficultyId): DifficultyProfile {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1]!
}

export function loadDifficulty(): DifficultyId {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === 'easy' || raw === 'normal' || raw === 'hard' || raw === 'expert') {
      return raw
    }
  } catch {
    /* ignore */
  }
  return 'normal'
}

export function saveDifficulty(id: DifficultyId) {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    /* ignore */
  }
}

export type SportPlayMode = 'classic' | 'challenge'

export function loadPlayMode(): SportPlayMode {
  try {
    const raw = localStorage.getItem('ms-play-mode')
    if (raw === 'classic' || raw === 'challenge') return raw
  } catch {
    /* ignore */
  }
  return 'classic'
}

export function savePlayMode(mode: SportPlayMode) {
  try {
    localStorage.setItem('ms-play-mode', mode)
  } catch {
    /* ignore */
  }
}
