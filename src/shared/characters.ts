export type MiiCharacter = {
  id: string
  name: string
  skin: string
  jersey: string
  accent: string
  hair: string
}

export const CHARACTERS: MiiCharacter[] = [
  {
    id: 'sky',
    name: 'Sky',
    skin: '#f3c7a5',
    jersey: '#3b82f6',
    accent: '#1d4ed8',
    hair: '#1d2430',
  },
  {
    id: 'ember',
    name: 'Ember',
    skin: '#efd0b5',
    jersey: '#ef5b4d',
    accent: '#c2410c',
    hair: '#7c2d12',
  },
  {
    id: 'moss',
    name: 'Moss',
    skin: '#e8b896',
    jersey: '#22c55e',
    accent: '#15803d',
    hair: '#14532d',
  },
  {
    id: 'sun',
    name: 'Sunny',
    skin: '#f6d7b0',
    jersey: '#f59e0b',
    accent: '#b45309',
    hair: '#fbbf24',
  },
  {
    id: 'ink',
    name: 'Ink',
    skin: '#8d6e63',
    jersey: '#1f2937',
    accent: '#111827',
    hair: '#0f172a',
  },
  {
    id: 'pearl',
    name: 'Pearl',
    skin: '#f8dcc8',
    jersey: '#a78bfa',
    accent: '#6d28d9',
    hair: '#ede9fe',
  },
]

const KEY = 'ms-mii'
const NAME_KEY = 'ms-player-name'

export function loadCharacter(): MiiCharacter {
  try {
    const id = localStorage.getItem(KEY)
    const found = CHARACTERS.find((item) => item.id === id)
    if (found) return found
  } catch {
    /* ignore */
  }
  return CHARACTERS[0]!
}

export function saveCharacter(character: MiiCharacter) {
  try {
    localStorage.setItem(KEY, character.id)
  } catch {
    /* ignore */
  }
}

/** Custom display name for online lobbies / roster. */
export function loadPlayerName(fallback = 'Player'): string {
  try {
    const raw = localStorage.getItem(NAME_KEY)?.trim()
    if (raw) return raw.slice(0, 16)
  } catch {
    /* ignore */
  }
  return fallback
}

export function savePlayerName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name.trim().slice(0, 16))
  } catch {
    /* ignore */
  }
}

export type LobbyPlayer = {
  id: string
  name: string
  character: MiiCharacter
  ready: boolean
  you?: boolean
}
