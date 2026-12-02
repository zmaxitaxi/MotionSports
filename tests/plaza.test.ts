import { describe, expect, it } from 'vitest'
import { createBaseballMatch } from '../src/sports/baseball/match'
import { createBasketballMatch } from '../src/sports/basketball/match'
import { getDifficulty } from '../src/shared/difficulty'
import { createTennisMatch } from '../src/sports/tennis/match'
import { createPingPongMatch } from '../src/sports/pingpong/match'

describe('difficulty profiles', () => {
  it('makes expert pitches faster than easy', () => {
    expect(getDifficulty('expert').pitchDuration).toBeLessThan(
      getDifficulty('easy').pitchDuration,
    )
    expect(getDifficulty('hard').aiSpeed).toBeGreaterThan(
      getDifficulty('easy').aiSpeed,
    )
  })
})

describe('baseball challenge ramp', () => {
  it('exposes challenge mode and speeds labels', () => {
    const match = createBaseballMatch({
      difficulty: 'hard',
      mode: 'challenge',
    })
    expect(match.snapshot().mode).toBe('challenge')
    expect(match.snapshot().pitchesLeft).toBe(12)
    expect(match.snapshot().pitchSpeedLabel.length).toBeGreaterThan(0)
  })
})

describe('baseball strikeouts', () => {
  it('ends as a loss after three looking strikes', () => {
    const match = createBaseballMatch({ difficulty: 'normal', mode: 'classic' })
    for (let n = 0; n < 4; n += 1) {
      for (let i = 0; i < 200 && match.snapshot().phase !== 'pitch'; i += 1) {
        if (match.snapshot().over) break
        match.step()
      }
      if (match.snapshot().over) break
      while (!match.snapshot().over && match.snapshot().phase === 'pitch') {
        match.step()
      }
      for (let i = 0; i < 240 && !match.snapshot().over; i += 1) match.step()
      if (match.snapshot().over) break
    }
    expect(match.snapshot().strikes).toBeGreaterThanOrEqual(3)
    expect(match.snapshot().lost).toBe(true)
    expect(match.snapshot().strikeOut).toBe(true)
  })
})

describe('basketball shooting', () => {
  it('releases a shot from set and resolves', () => {
    const match = createBasketballMatch({
      difficulty: 'normal',
      mode: 'classic',
    })
    for (let i = 0; i < 90 && match.snapshot().phase !== 'set'; i += 1) {
      match.step()
    }
    expect(match.snapshot().phase).toBe('set')
    expect(match.shoot(1)).toBe(true)
    expect(match.snapshot().phase).toBe('flying')
    for (let i = 0; i < 60 * 8; i += 1) match.step()
    const snap = match.snapshot()
    expect(['result', 'wait', 'set', 'over']).toContain(snap.phase)
  })

  it('off-center aim is more likely to miss cleanly', () => {
    let misses = 0
    for (let n = 0; n < 12; n += 1) {
      const match = createBasketballMatch({
        difficulty: 'normal',
        mode: 'classic',
      })
      for (let i = 0; i < 90 && match.snapshot().phase !== 'set'; i += 1) {
        match.step()
      }
      match.setAim(0.9)
      match.shoot(0.7)
      let resolved: boolean | null = null
      for (let i = 0; i < 60 * 8; i += 1) {
        match.step()
        const snap = match.snapshot()
        if (snap.phase === 'result' || snap.phase === 'over') {
          resolved = snap.lastMake
          break
        }
      }
      if (resolved === false) misses += 1
    }
    expect(misses).toBeGreaterThan(4)
  })
})

describe('AI difficulty wiring', () => {
  it('accepts ai speed options', () => {
    const tennis = createTennisMatch({ aiSpeed: 1.5, aiMissPad: 0.3 })
    expect(tennis.snapshot().score.player).toBe(0)
    const ping = createPingPongMatch({ aiSpeed: 1.6 })
    expect(ping.snapshot().score.player).toBe(0)
  })
})
