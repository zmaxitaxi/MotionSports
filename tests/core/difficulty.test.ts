import { describe, expect, it } from 'vitest'
import { DIFFICULTIES } from '../../src/core/shared/difficulty'
import { createSprintRace } from '../../src/core/sports/sprint/race'
import { createPingPongMatch } from '../../src/core/sports/pingpong/match'
import { createBaseballMatch } from '../../src/core/sports/baseball/match'
import { createBoxingMatch } from '../../src/sports/boxing/match'

describe('opponent difficulty', () => {
  it('makes rival runners cover more ground without changing player movement', () => {
    const races = DIFFICULTIES.map(level => {
      const race = createSprintRace(level)
      race.acceptStride('left')
      for (let i = 0; i < 300; i++) race.step(1/60)
      return race.snapshot().runners
    })
    expect(races[0][0]).toEqual(races[2][0])
    expect(races[0][1].distance).toBeLessThan(races[1][1].distance)
    expect(races[1][1].distance).toBeLessThan(races[2][1].distance)
  })
  it('has both Hard Sprint rivals cross 200 m within 11 seconds', () => {
    const race = createSprintRace('Hard')
    for (let tick = 0; tick < 11 * 60; tick++) race.step(1 / 60)
    expect(race.snapshot().runners.slice(1).map(runner => runner.distance)).toEqual([200, 200])
  })

  it('places faster and wider rival serves at higher levels', () => {
    const serves = DIFFICULTIES.map(level => {
      const match = createPingPongMatch(level)
      for (let i = 0; i < 65; i++) match.step(1/60)
      return match.snapshot().ball
    })
    for (const index of [1,2]) {
      expect(serves[index].z).toBeLessThan(serves[index-1].z)
      expect(Math.abs(serves[index].x)).toBeGreaterThan(Math.abs(serves[index-1].x))
    }
  })
  it('shortens the delivery while retaining the batting gesture and scoring window', () => {
    const times = DIFFICULTIES.map(level => {
      const match = createBaseballMatch()
      match.reset(level)
      let ticks = 0
      while (match.snapshot().ballT < .78 && ticks < 240) { match.step(); ticks++ }
      expect(match.swingBat()).toBe(true)
      for (let i=0; i<60 && !match.snapshot().quality; i++) match.step()
      expect(match.snapshot().quality).toBe('perfect')
      return ticks
    })
    expect(times[0]).toBeGreaterThan(times[1])
    expect(times[1]).toBeGreaterThan(times[2])
  })
  it('telegraphs and lands exactly one rival attack per cycle at every level', () => {
    const counts = DIFFICULTIES.map(level => {
      const match = createBoxingMatch(1, level)
      match.setGuard(true)
      let hits = 0
      for (let i = 0; i < 660; i++) {
        const before = match.snapshot()
        match.step()
        if (match.snapshot().contact) {
          expect(before.rivalPhase).toBe('windup')
          hits++
        }
      }
      return hits
    })
    expect(counts[0]).toBeLessThan(counts[1])
    expect(counts[1]).toBeLessThan(counts[2])
  })
})
