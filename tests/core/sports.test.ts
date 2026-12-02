import { beforeAll, describe, expect, it } from 'vitest'
import { arrowFlight, ringScore, TARGET } from '../../src/core/sports/archery/physics'
import { addDelivery, bowlingCard } from '../../src/core/sports/bowling/scoring'
import { createBowlingWorld, GUTTER_CENTER_X, loadRapier } from '../../src/core/sports/bowling/physics'
import { matchReducer, newMatch, standings } from '../../src/core/championship/match'
import type { Player, TurnScore } from '../../src/core/championship/match'

describe('three-frame bowling score', () => {
  it('credits all strikes and final fill balls', () => {
    const card = bowlingCard([10, 10, 10, 10, 10])
    expect(card.complete).toBe(true)
    expect(card.total).toBe(90)
    expect(card.frames.map(({ marks }) => marks)).toEqual([['X'], ['X'], ['X', 'X', 'X']])
  })

  it('keeps a strike pending until the next two deliveries', () => {
    expect(bowlingCard([10, 7]).frames[0].score).toBeNull()
    expect(bowlingCard([10, 7, 3, 9, 0]).total).toBe(48)
  })

  it('keeps standing pins for a non-strike fill and reracks for a spare', () => {
    expect(bowlingCard([2, 3, 4, 5, 10, 7]).rack).toEqual({ fresh: false, standing: 3 })
    expect(bowlingCard([2, 3, 4, 5, 10, 10]).rack).toEqual({ fresh: true, standing: 10 })
    expect(bowlingCard([2, 3, 4, 5, 7, 3]).rack).toEqual({ fresh: true, standing: 10 })
    expect(() => addDelivery([2, 3, 4, 5, 10, 7], 4)).toThrow(RangeError)
  })
})

describe('bowling collision world', () => {
  let rapier: Awaited<ReturnType<typeof loadRapier>>
  beforeAll(async () => { rapier = await loadRapier() })

  it('knocks down real pins and preserves the rest for a second delivery', () => {
    const world = createBowlingWorld(rapier)
    try {
      world.fire({ sport: 'bowling', laneX: 0.35, headingRad: -0.017, power: 0.7 })
      let result
      for (let i = 0; i < 250 && !result; i++) result = world.step()
      expect(result?.gutter).toBe(false)
      expect(result?.pins).toBeGreaterThan(0)
      expect(result?.pins).toBeLessThan(10)
      world.prepare(false)
      expect(world.pins.length).toBe(10 - result!.pins)
      expect(world.step()).toBeNull()
    } finally { world.dispose() }
  })

  it.each([-1, 1])('rolls through gutter %i to the end without pinfall', side => {
    const world = createBowlingWorld(rapier)
    try {
      world.fire({ sport: 'bowling', laneX: side * 0.47, headingRad: side * 0.115, power: 0.55 })
      let result
      for (let i = 0; i < 250 && !result; i++) result = world.step()
      expect(result).toEqual({ pins: 0, gutter: true })
      expect(world.ball.translation().x).toBeCloseTo(side * GUTTER_CENTER_X)
      expect(world.ball.translation().z).toBeLessThan(-11.5)
      world.prepare(false)
      expect(world.pins).toHaveLength(10)
    } finally { world.dispose() }
  })
})

describe('archery flight', () => {
  it('scores center, ring boundaries, and misses', () => {
    expect(ringScore(0, TARGET.y)).toBe(10)
    expect(ringScore(TARGET.radius / 10, TARGET.y)).toBe(10)
    expect(ringScore(TARGET.radius / 10 + 0.001, TARGET.y)).toBe(9)
    expect(ringScore(TARGET.radius, TARGET.y)).toBe(1)
    expect(ringScore(TARGET.radius + 0.001, TARGET.y)).toBe(0)
  })

  it('uses power for speed and gravity drop, with the same preview and hit', () => {
    const aim = { x: 0, y: 0 }
    const slow = arrowFlight({ sport: 'archery', aim, power: 0.32 })
    const fast = arrowFlight({ sport: 'archery', aim, power: 0.70 })
    expect(slow.flightTime).toBeGreaterThan(fast.flightTime)
    expect(slow.hit.y).toBeLessThan(fast.hit.y)
    expect(fast.score).toBe(10)
    expect(fast.at(fast.flightTime)).toEqual(fast.hit)
  })
})

const players: Player[] = ['Harper', 'Jordan', 'Riley'].map((name, i) => ({
  name, id: String(i), avatar: 'mint', dominantHand: 'right',
}))

describe('championship reducer', () => {
  it.each([2, 3])('completes both events for %i players', count => {
    let match = newMatch('championship', players.slice(0, count), 101)
    expect(match.turns.map(({ sport }) => sport)).toEqual([
      ...Array(count).fill('bowling'), ...Array(count).fill('archery'),
    ])
    for (const [i, turn] of match.turns.entries()) {
      const score = { turnId: turn.id, sport: turn.sport, playerId: turn.player.id, score: i, attempts: [] }
      expect(matchReducer(match, { type: 'score', result: score })).toBe(match)
      match = matchReducer(match, { type: 'play', turnId: turn.id })!
      match = matchReducer(match, { type: 'score', result: score })!
      expect(matchReducer(match, { type: 'score', result: score })).toBe(match)
      match = matchReducer(match, { type: 'advance' })!
    }
    expect(match.phase).toBe('finished')
    expect(match.scores).toHaveLength(count * 2)
  })

  it('skips tied placement and awards shared final medals', () => {
    const scores: TurnScore[] = [
      ...[40, 40, 10].map((score, i) => ({ sport: 'bowling' as const, score, playerId: String(i), turnId: i, attempts: [] })),
      ...[26, 26, 10].map((score, i) => ({ sport: 'archery' as const, score, playerId: String(i), turnId: 3 + i, attempts: [] })),
    ]
    expect(standings(players, scores).map(({ rank, points }) => [rank, points])).toEqual([[1, 6], [1, 6], [3, 2]])
  })
})
