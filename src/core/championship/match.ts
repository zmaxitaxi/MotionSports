import type { Side, Sport } from '../motion/types'

export type AvatarVariant = 'mint' | 'coral' | 'violet'
export type Mode = Sport | 'championship'
export type Player = { id: string; name: string; avatar: AvatarVariant; dominantHand: Side }
export type Turn = { id: number; sport: Sport; player: Player }
export type TurnScore = { turnId: number; sport: Sport; playerId: string; score: number; attempts: number[] }
export type Match = {
  mode: Mode
  players: Player[]
  turns: Turn[]
  cursor: number
  phase: 'handoff' | 'playing' | 'recap' | 'finished'
  scores: TurnScore[]
}

export type MatchAction =
  | { type: 'new'; match: Match }
  | { type: 'play'; turnId: number }
  | { type: 'score'; result: TurnScore }
  | { type: 'advance' }
  | { type: 'clear' }

export const SPORTS: Record<Sport, string> = { bowling: 'Bowling', archery: 'Archery' }

export function newMatch(mode: Mode, players: Player[], firstTurnId: number): Match {
  const roster = mode === 'championship' ? players.slice(0, 3) : players.slice(0, 1)
  if (roster.length < (mode === 'championship' ? 2 : 1)) throw new Error('Add a player before starting')
  const sports: Sport[] = mode === 'championship' ? ['bowling', 'archery'] : [mode]
  const turns = sports.flatMap((sport, event) => roster.map((player, index) => ({
    id: firstTurnId + event * roster.length + index, sport, player,
  })))
  return { mode, players: roster, turns, cursor: 0, phase: 'handoff', scores: [] }
}

export function matchReducer(state: Match | null, action: MatchAction): Match | null {
  if (action.type === 'new') return action.match
  if (action.type === 'clear') return null
  if (!state) return state
  const turn = state.turns[state.cursor]
  if (action.type === 'play' && state.phase === 'handoff' && action.turnId === turn.id) {
    return { ...state, phase: 'playing' }
  }
  if (action.type === 'score' && state.phase === 'playing') {
    const { result } = action
    if (result.turnId !== turn.id || result.playerId !== turn.player.id || result.sport !== turn.sport) return state
    return {
      ...state, scores: [...state.scores, result],
      phase: state.cursor + 1 === state.turns.length ? 'finished' : 'recap',
    }
  }
  if (action.type === 'advance' && state.phase === 'recap') {
    return { ...state, cursor: state.cursor + 1, phase: 'handoff' }
  }
  return state
}

export type Standing = Player & {
  rank: number
  points: number
  events: Partial<Record<Sport, { score: number; rank: number; points: number }>>
}

export function standings(players: Player[], scores: TurnScore[]): Standing[] {
  const rows = players.map<Standing>((player) => ({ ...player, rank: 1, points: 0, events: {} }))
  for (const sport of ['bowling', 'archery'] as const) {
    const event = scores.filter((result) => result.sport === sport).sort((a, b) => b.score - a.score)
    const complete = event.length === players.length
    for (const result of event) {
      const row = rows.find(({ id }) => id === result.playerId)
      if (!row) continue
      const rank = complete ? event.findIndex(({ score }) => score === result.score) + 1 : 0
      const points = rank ? 4 - rank : 0
      row.events[sport] = { score: result.score, rank, points }
      row.points += points
    }
  }
  rows.sort((a, b) => b.points - a.points)
  for (const row of rows) row.rank = rows.findIndex(({ points }) => points === row.points) + 1
  return rows
}
